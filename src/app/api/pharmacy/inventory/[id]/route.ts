import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth-guard';
import { getManagedPharmacy } from '@/lib/pharmacy-access';
import { InventoryItem } from '@/models/InventoryItem';
import { StockMovement } from '@/models/StockMovement';
import { InventoryItemUpdateSchema } from '@/lib/validators/pharmacy';
import { recordAudit } from '@/lib/audit';
import { extractClientIp } from '@/lib/rate-limit';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { auth, error } = await requireAuth(['pharmacy_owner', 'pharmacy_staff', 'admin']);
  if (error) return error;

  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = InventoryItemUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed.', details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  await connectDB();
  const pharmacy = await getManagedPharmacy(auth.userId);
  if (!pharmacy) {
    return NextResponse.json({ error: 'Pharmacy profile not found.' }, { status: 404 });
  }

  const item = await InventoryItem.findOne({ _id: id, pharmacyId: pharmacy._id });
  if (!item) {
    return NextResponse.json({ error: 'Inventory item not found.' }, { status: 404 });
  }

  const d = parsed.data;
  const previousQuantity = item.quantity;

  if (d.medicineName !== undefined) item.medicineName = d.medicineName;
  if (d.genericName !== undefined) item.genericName = d.genericName;
  if (d.strength !== undefined) item.strength = d.strength;
  if (d.form !== undefined) item.form = d.form;
  if (d.batchNumber !== undefined) item.batchNumber = d.batchNumber.toUpperCase();
  if (d.quantity !== undefined) item.quantity = d.quantity;
  if (d.lowStockThreshold !== undefined) item.lowStockThreshold = d.lowStockThreshold;
  if (d.purchasePrice !== undefined) item.purchasePrice = d.purchasePrice;
  if (d.sellingPrice !== undefined) item.sellingPrice = d.sellingPrice;
  if (d.mrp !== undefined) item.mrp = d.mrp;
  if (d.manufactureDate !== undefined) item.manufactureDate = new Date(d.manufactureDate);
  if (d.expiryDate !== undefined) item.expiryDate = new Date(d.expiryDate);
  if (d.supplier !== undefined) item.supplier = d.supplier;

  await item.save();

  // Record an automatic adjustment movement if quantity was edited directly
  if (d.quantity !== undefined && d.quantity !== previousQuantity) {
    await StockMovement.create({
      pharmacyId: pharmacy._id,
      inventoryItemId: item._id,
      performedByUserId: auth.userId,
      medicineNameSnapshot: item.medicineName,
      batchNumberSnapshot: item.batchNumber,
      type: 'adjusted',
      quantityDelta: d.quantity - previousQuantity,
      quantityBefore: previousQuantity,
      quantityAfter: d.quantity,
      reason: 'Manual inventory edit',
    });
  }

  pharmacy.lastInventoryUpdatedAt = new Date();
  await pharmacy.save();

  await recordAudit({
    actorUserId: auth.userId,
    actorRole: auth.role,
    action: 'pharmacy.inventory.update',
    targetType: 'InventoryItem',
    targetId: item._id.toString(),
    ip: extractClientIp(request),
  });

  return NextResponse.json({ id: item._id.toString(), quantity: item.quantity });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { auth, error } = await requireAuth(['pharmacy_owner', 'admin']);
  if (error) return error;

  const { id } = await params;
  await connectDB();

  const pharmacy = await getManagedPharmacy(auth.userId);
  if (!pharmacy) {
    return NextResponse.json({ error: 'Pharmacy profile not found.' }, { status: 404 });
  }

  const deleted = await InventoryItem.findOneAndDelete({ _id: id, pharmacyId: pharmacy._id });
  if (!deleted) {
    return NextResponse.json({ error: 'Inventory item not found.' }, { status: 404 });
  }

  pharmacy.lastInventoryUpdatedAt = new Date();
  await pharmacy.save();

  await recordAudit({
    actorUserId: auth.userId,
    actorRole: auth.role,
    action: 'pharmacy.inventory.delete',
    targetType: 'InventoryItem',
    targetId: id,
    ip: extractClientIp(request),
  });

  return NextResponse.json({ deleted: true });
}
