import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth-guard';
import { getManagedPharmacy } from '@/lib/pharmacy-access';
import { InventoryItem } from '@/models/InventoryItem';
import { StockMovement } from '@/models/StockMovement';
import { InventoryItemCreateSchema } from '@/lib/validators/pharmacy';
import { classifyExpiryBucket } from '@/lib/expiry-fefo';
import { recordAudit } from '@/lib/audit';
import { extractClientIp } from '@/lib/rate-limit';

export async function GET(request: Request) {
  const { auth, error } = await requireAuth(['pharmacy_owner', 'pharmacy_staff', 'admin']);
  if (error) return error;

  await connectDB();
  const pharmacy = await getManagedPharmacy(auth.userId);
  if (!pharmacy) {
    return NextResponse.json({ error: 'Complete your pharmacy profile first.' }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get('q') || '').trim();

  const filter: Record<string, unknown> = { pharmacyId: pharmacy._id };
  if (q) {
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { medicineName: { $regex: escaped, $options: 'i' } },
      { genericName: { $regex: escaped, $options: 'i' } },
      { batchNumber: { $regex: escaped, $options: 'i' } },
      { supplier: { $regex: escaped, $options: 'i' } },
    ];
  }

  const items = await InventoryItem.find(filter).sort({ expiryDate: 1 }).lean();
  const now = new Date();

  return NextResponse.json({
    items: items.map((item) => {
      const { daysToExpiry, bucket } = classifyExpiryBucket(item.expiryDate, now);
      return {
        id: item._id.toString(),
        medicineName: item.medicineName,
        genericName: item.genericName,
        strength: item.strength,
        form: item.form,
        batchNumber: item.batchNumber,
        quantity: item.quantity,
        lowStockThreshold: item.lowStockThreshold,
        purchasePrice: item.purchasePrice,
        sellingPrice: item.sellingPrice,
        mrp: item.mrp,
        manufactureDate: item.manufactureDate.toISOString(),
        expiryDate: item.expiryDate.toISOString(),
        supplier: item.supplier,
        daysToExpiry,
        expiryBucket: bucket,
        isLowStock: item.quantity > 0 && item.quantity <= item.lowStockThreshold,
        isOutOfStock: item.quantity <= 0,
      };
    }),
  });
}

export async function POST(request: Request) {
  const { auth, error } = await requireAuth(['pharmacy_owner', 'pharmacy_staff', 'admin']);
  if (error) return error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = InventoryItemCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed.', details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  await connectDB();
  const pharmacy = await getManagedPharmacy(auth.userId);
  if (!pharmacy) {
    return NextResponse.json({ error: 'Complete your pharmacy profile first.' }, { status: 400 });
  }

  const d = parsed.data;

  try {
    const item = await InventoryItem.create({
      pharmacyId: pharmacy._id,
      catalogId: d.catalogId || undefined,
      medicineName: d.medicineName,
      genericName: d.genericName,
      strength: d.strength,
      form: d.form,
      batchNumber: d.batchNumber.toUpperCase(),
      quantity: d.quantity,
      lowStockThreshold: d.lowStockThreshold,
      purchasePrice: d.purchasePrice,
      sellingPrice: d.sellingPrice,
      mrp: d.mrp,
      manufactureDate: new Date(d.manufactureDate),
      expiryDate: new Date(d.expiryDate),
      supplier: d.supplier,
    });

    if (item.quantity > 0) {
      await StockMovement.create({
        pharmacyId: pharmacy._id,
        inventoryItemId: item._id,
        performedByUserId: auth.userId,
        medicineNameSnapshot: item.medicineName,
        batchNumberSnapshot: item.batchNumber,
        type: 'purchased',
        quantityDelta: item.quantity,
        quantityBefore: 0,
        quantityAfter: item.quantity,
        unitPrice: item.purchasePrice,
        reason: 'Initial batch intake',
      });
    }

    pharmacy.lastInventoryUpdatedAt = new Date();
    await pharmacy.save();

    await recordAudit({
      actorUserId: auth.userId,
      actorRole: auth.role,
      action: 'pharmacy.inventory.create',
      targetType: 'InventoryItem',
      targetId: item._id.toString(),
      ip: extractClientIp(request),
    });

    return NextResponse.json({ id: item._id.toString() }, { status: 201 });
  } catch (err: unknown) {
    if (typeof err === 'object' && err !== null && 'code' in err && (err as { code: number }).code === 11000) {
      return NextResponse.json(
        { error: 'A batch with this medicine name and batch number already exists.' },
        { status: 409 }
      );
    }
    throw err;
  }
}
