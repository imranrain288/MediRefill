import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth-guard';
import { getManagedPharmacy } from '@/lib/pharmacy-access';
import { InventoryItem } from '@/models/InventoryItem';
import { StockMovement } from '@/models/StockMovement';
import { StockMovementCreateSchema } from '@/lib/validators/pharmacy';
import { recordAudit } from '@/lib/audit';
import { extractClientIp } from '@/lib/rate-limit';

export async function GET() {
  const { auth, error } = await requireAuth(['pharmacy_owner', 'pharmacy_staff', 'admin']);
  if (error) return error;

  await connectDB();
  const pharmacy = await getManagedPharmacy(auth.userId);
  if (!pharmacy) {
    return NextResponse.json({ movements: [] });
  }

  const movements = await StockMovement.find({ pharmacyId: pharmacy._id })
    .sort({ occurredAt: -1 })
    .limit(100)
    .lean();

  return NextResponse.json({
    movements: movements.map((m) => ({
      id: m._id.toString(),
      inventoryItemId: m.inventoryItemId.toString(),
      medicineName: m.medicineNameSnapshot,
      batchNumber: m.batchNumberSnapshot,
      type: m.type,
      quantityDelta: m.quantityDelta,
      quantityBefore: m.quantityBefore,
      quantityAfter: m.quantityAfter,
      unitPrice: m.unitPrice ?? null,
      reason: m.reason || '',
      occurredAt: m.occurredAt.toISOString(),
    })),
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

  const parsed = StockMovementCreateSchema.safeParse(body);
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

  const d = parsed.data;
  const item = await InventoryItem.findOne({ _id: d.inventoryItemId, pharmacyId: pharmacy._id });
  if (!item) {
    return NextResponse.json({ error: 'Inventory batch not found.' }, { status: 404 });
  }

  const isDecrease =
    d.type === 'sold' ||
    d.type === 'expired_discarded' ||
    (d.type === 'adjusted' && d.direction === 'decrease');

  const delta = isDecrease ? -d.quantity : d.quantity;
  const quantityBefore = item.quantity;
  const quantityAfter = quantityBefore + delta;

  if (quantityAfter < 0) {
    return NextResponse.json(
      { error: `Cannot deduct ${d.quantity}; only ${quantityBefore} available in this batch.` },
      { status: 400 }
    );
  }

  item.quantity = quantityAfter;
  await item.save();

  const movement = await StockMovement.create({
    pharmacyId: pharmacy._id,
    inventoryItemId: item._id,
    performedByUserId: auth.userId,
    medicineNameSnapshot: item.medicineName,
    batchNumberSnapshot: item.batchNumber,
    type: d.type,
    quantityDelta: delta,
    quantityBefore,
    quantityAfter,
    unitPrice: d.unitPrice,
    reason: d.reason,
  });

  pharmacy.lastInventoryUpdatedAt = new Date();
  await pharmacy.save();

  await recordAudit({
    actorUserId: auth.userId,
    actorRole: auth.role,
    action: `pharmacy.movement.${d.type}`,
    targetType: 'StockMovement',
    targetId: movement._id.toString(),
    ip: extractClientIp(request),
    metadata: { quantityDelta: delta },
  });

  return NextResponse.json(
    {
      movement: {
        id: movement._id.toString(),
        type: movement.type,
        quantityDelta: movement.quantityDelta,
        quantityBefore: movement.quantityBefore,
        quantityAfter: movement.quantityAfter,
        occurredAt: movement.occurredAt.toISOString(),
      },
    },
    { status: 201 }
  );
}
