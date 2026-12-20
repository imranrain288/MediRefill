import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth-guard';
import { PatientMedicine } from '@/models/PatientMedicine';
import { RefillEvent } from '@/models/RefillEvent';
import { MarkRefilledSchema } from '@/lib/validators/patient';
import { applyRefillStockUpdate, calculateRefillStatus } from '@/lib/refill-calculator';
import { recordAudit } from '@/lib/audit';
import { extractClientIp } from '@/lib/rate-limit';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { auth, error } = await requireAuth(['patient', 'admin']);
  if (error) return error;

  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = MarkRefilledSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed.', details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  await connectDB();
  const med = await PatientMedicine.findOne({ _id: id, userId: auth.userId });
  if (!med) {
    return NextResponse.json({ error: 'Medicine not found.' }, { status: 404 });
  }

  const refillDate = parsed.data.refilledAt ? new Date(parsed.data.refilledAt) : new Date();
  const previousQty = med.quantityOnHand;

  const updated = applyRefillStockUpdate({
    previousQuantityOnHand: previousQty,
    dailyDose: med.dailyDose,
    lastStockDate: med.lastStockUpdateAt || med.dateStarted,
    refilledQuantity: parsed.data.quantityAdded,
    refillDate,
  });

  med.quantityOnHand = updated.newQuantityOnHand;
  med.lastStockUpdateAt = refillDate;
  med.nextRefillDate = updated.nextRefillDate;
  await med.save();

  const refillEvent = await RefillEvent.create({
    userId: auth.userId,
    patientMedicineId: med._id,
    familyMemberId: med.familyMemberId,
    refilledAt: refillDate,
    quantityAdded: parsed.data.quantityAdded,
    previousQuantityOnHand: previousQty,
    newQuantityOnHand: updated.newQuantityOnHand,
    notesEncrypted: parsed.data.notes,
  });

  const calc = calculateRefillStatus({
    quantityOnHand: med.quantityOnHand,
    dailyDose: med.dailyDose,
    asOfDate: med.lastStockUpdateAt,
    now: new Date(),
  });

  await recordAudit({
    actorUserId: auth.userId,
    actorRole: auth.role,
    action: 'patient.medicine.refill',
    targetType: 'RefillEvent',
    targetId: refillEvent._id.toString(),
    ip: extractClientIp(request),
    metadata: { quantityAdded: parsed.data.quantityAdded },
  });

  return NextResponse.json({
    medicine: {
      ...med.toDecryptedDTO(),
      computed: {
        estimatedQuantityLeft: calc.estimatedQuantityLeft,
        daysRemaining: calc.daysRemaining,
        isOverdue: calc.isOverdue,
        runsOutAt: calc.runsOutAt.toISOString(),
        status: calc.status,
      },
    },
    refillEvent: refillEvent.toSafeDTO(),
  });
}
