import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth-guard';
import { PatientMedicine } from '@/models/PatientMedicine';
import { FamilyMember } from '@/models/FamilyMember';
import { PatientMedicineUpdateSchema } from '@/lib/validators/patient';
import { calculateRefillStatus } from '@/lib/refill-calculator';
import { recordAudit } from '@/lib/audit';
import { extractClientIp } from '@/lib/rate-limit';

export async function PATCH(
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

  const parsed = PatientMedicineUpdateSchema.safeParse(body);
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

  const d = parsed.data;
  if (d.familyMemberId !== undefined) {
    if (d.familyMemberId) {
      const ownedMember = await FamilyMember.findOne({ _id: d.familyMemberId, userId: auth.userId });
      if (!ownedMember) {
        return NextResponse.json({ error: 'Invalid family member selected.' }, { status: 400 });
      }
      med.familyMemberId = ownedMember._id;
    } else {
      med.familyMemberId = undefined;
    }
  }
  if (d.brandName !== undefined) med.brandNameEncrypted = d.brandName;
  if (d.genericName !== undefined) med.genericNameEncrypted = d.genericName;
  if (d.strength !== undefined) med.strength = d.strength;
  if (d.unit !== undefined) med.unit = d.unit;
  if (d.dosageSchedule !== undefined) med.dosageScheduleEncrypted = d.dosageSchedule;
  if (d.dailyDose !== undefined) med.dailyDose = d.dailyDose;
  if (d.quantityPerPack !== undefined) med.quantityPerPack = d.quantityPerPack;
  if (d.dateStarted !== undefined) med.dateStarted = new Date(d.dateStarted);
  if (d.quantityOnHand !== undefined) {
    med.quantityOnHand = d.quantityOnHand;
    med.lastStockUpdateAt = new Date();
  }
  if (d.reminderLeadDays !== undefined) med.reminderLeadDays = d.reminderLeadDays;
  if (d.reminderChannels !== undefined) med.reminderChannels = d.reminderChannels;
  if (d.dailyDoseReminderEnabled !== undefined) {
    med.dailyDoseReminderEnabled = d.dailyDoseReminderEnabled;
  }
  if (d.dailyDoseReminderTimes !== undefined) {
    med.dailyDoseReminderTimes = d.dailyDoseReminderTimes;
  }
  if (d.notes !== undefined) med.notesEncrypted = d.notes;
  if (d.active !== undefined) med.active = d.active;

  const calc = calculateRefillStatus({
    quantityOnHand: med.quantityOnHand,
    dailyDose: med.dailyDose,
    asOfDate: med.lastStockUpdateAt || med.dateStarted,
    now: new Date(),
  });
  med.nextRefillDate = calc.runsOutAt;

  await med.save();

  await recordAudit({
    actorUserId: auth.userId,
    actorRole: auth.role,
    action: 'patient.medicine.update',
    targetType: 'PatientMedicine',
    targetId: med._id.toString(),
    ip: extractClientIp(request),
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
  });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { auth, error } = await requireAuth(['patient', 'admin']);
  if (error) return error;

  const { id } = await params;
  await connectDB();

  const deleted = await PatientMedicine.findOneAndDelete({ _id: id, userId: auth.userId });
  if (!deleted) {
    return NextResponse.json({ error: 'Medicine not found.' }, { status: 404 });
  }

  await recordAudit({
    actorUserId: auth.userId,
    actorRole: auth.role,
    action: 'patient.medicine.delete',
    targetType: 'PatientMedicine',
    targetId: id,
    ip: extractClientIp(request),
  });

  return NextResponse.json({ deleted: true });
}
