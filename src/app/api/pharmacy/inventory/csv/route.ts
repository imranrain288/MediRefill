import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth-guard';
import { getManagedPharmacy } from '@/lib/pharmacy-access';
import { InventoryItem } from '@/models/InventoryItem';
import { StockMovement } from '@/models/StockMovement';
import { parseInventoryCsv, serializeInventoryCsv } from '@/lib/csv';
import { recordAudit } from '@/lib/audit';
import { extractClientIp } from '@/lib/rate-limit';

export async function GET() {
  const { auth, error } = await requireAuth(['pharmacy_owner', 'pharmacy_staff', 'admin']);
  if (error) return error;

  await connectDB();
  const pharmacy = await getManagedPharmacy(auth.userId);
  if (!pharmacy) {
    return NextResponse.json({ error: 'Pharmacy profile not found.' }, { status: 404 });
  }

  const items = await InventoryItem.find({ pharmacyId: pharmacy._id }).sort({ expiryDate: 1 }).lean();
  const csv = serializeInventoryCsv(items);

  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="medirefill-inventory-${new Date().toISOString().slice(0, 10)}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}

export async function POST(request: Request) {
  const { auth, error } = await requireAuth(['pharmacy_owner', 'pharmacy_staff', 'admin']);
  if (error) return error;

  await connectDB();
  const pharmacy = await getManagedPharmacy(auth.userId);
  if (!pharmacy) {
    return NextResponse.json({ error: 'Complete your pharmacy profile first.' }, { status: 400 });
  }

  const contentType = request.headers.get('content-type') || '';
  let csvText = '';

  if (contentType.includes('multipart/form-data')) {
    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Missing CSV file upload.' }, { status: 400 });
    }
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: 'CSV file must be 5 MB or smaller.' }, { status: 400 });
    }
    csvText = await file.text();
  } else {
    const body = await request.json().catch(() => null);
    csvText = typeof body?.csv === 'string' ? body.csv : '';
  }

  if (!csvText.trim()) {
    return NextResponse.json({ error: 'CSV content is empty.' }, { status: 400 });
  }

  const { validRows, errors } = parseInventoryCsv(csvText);

  let createdCount = 0;
  let updatedCount = 0;

  for (const row of validRows) {
    const batch = row.batchNumber.toUpperCase();
    const existing = await InventoryItem.findOne({
      pharmacyId: pharmacy._id,
      medicineName: row.medicineName,
      batchNumber: batch,
    });

    if (existing) {
      const before = existing.quantity;
      existing.genericName = row.genericName;
      existing.strength = row.strength;
      existing.form = row.form;
      existing.quantity = row.quantity;
      existing.lowStockThreshold = row.lowStockThreshold;
      existing.purchasePrice = row.purchasePrice;
      existing.sellingPrice = row.sellingPrice;
      existing.mrp = row.mrp;
      existing.manufactureDate = new Date(row.manufactureDate);
      existing.expiryDate = new Date(row.expiryDate);
      existing.supplier = row.supplier;
      await existing.save();

      if (before !== row.quantity) {
        await StockMovement.create({
          pharmacyId: pharmacy._id,
          inventoryItemId: existing._id,
          performedByUserId: auth.userId,
          medicineNameSnapshot: existing.medicineName,
          batchNumberSnapshot: existing.batchNumber,
          type: 'adjusted',
          quantityDelta: row.quantity - before,
          quantityBefore: before,
          quantityAfter: row.quantity,
          reason: 'CSV import update',
        });
      }
      updatedCount++;
    } else {
      const created = await InventoryItem.create({
        pharmacyId: pharmacy._id,
        medicineName: row.medicineName,
        genericName: row.genericName,
        strength: row.strength,
        form: row.form,
        batchNumber: batch,
        quantity: row.quantity,
        lowStockThreshold: row.lowStockThreshold,
        purchasePrice: row.purchasePrice,
        sellingPrice: row.sellingPrice,
        mrp: row.mrp,
        manufactureDate: new Date(row.manufactureDate),
        expiryDate: new Date(row.expiryDate),
        supplier: row.supplier,
      });

      if (created.quantity > 0) {
        await StockMovement.create({
          pharmacyId: pharmacy._id,
          inventoryItemId: created._id,
          performedByUserId: auth.userId,
          medicineNameSnapshot: created.medicineName,
          batchNumberSnapshot: created.batchNumber,
          type: 'purchased',
          quantityDelta: created.quantity,
          quantityBefore: 0,
          quantityAfter: created.quantity,
          unitPrice: created.purchasePrice,
          reason: 'CSV import',
        });
      }
      createdCount++;
    }
  }

  pharmacy.lastInventoryUpdatedAt = new Date();
  await pharmacy.save();

  await recordAudit({
    actorUserId: auth.userId,
    actorRole: auth.role,
    action: 'pharmacy.inventory.csv_import',
    targetType: 'Pharmacy',
    targetId: pharmacy._id.toString(),
    ip: extractClientIp(request),
    metadata: { createdCount, updatedCount, errorCount: errors.length },
  });

  return NextResponse.json({
    createdCount,
    updatedCount,
    errorCount: errors.length,
    errors: errors.slice(0, 50),
  });
}
