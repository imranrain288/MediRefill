import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth-guard';
import { PatientMedicine } from '@/models/PatientMedicine';
import { FamilyMember } from '@/models/FamilyMember';
import { PatientMedicineCreateSchema } from '@/lib/validators/patient';
import { calculateRefillStatus } from '@/lib/refill-calculator';
import { recordAudit } from '@/lib/audit';
import { extractClientIp } from '@/lib/rate-limit';

export async function GET(request: Request) {
  // Strictly patient/admin — pharmacies can NEVER access patient medicine lists
  const { auth, error } = await requireAuth(['patient', 'admin']);
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const familyMemberId = searchParams.get('familyMemberId');

  await connectDB();

  const query: Record<string, unknown> = { userId: auth.userId, active: true };
  if (familyMemberId) query.familyMemberId = familyMemberId;

  const meds = await PatientMedicine.find(query).sort({ nextRefillDate: 1 });
  const now = new Date();

  return NextResponse.json({
    medicines: meds.map((med) => {
      const dto = med.toDecryptedDTO();
      const maxLead = Math.max(...(dto.reminderLeadDays.length ? dto.reminderLeadDays : [7]));
      const calc = calculateRefillStatus(
        {
          quantityOnHand: med.quantityOnHand,
          dailyDose: med.dailyDose,
          asOfDate: med.lastStockUpdateAt || med.dateStarted,
          now,
        },
        maxLead
      );
      return {
        ...dto,
        computed: {
          estimatedQuantityLeft: calc.estimatedQuantityLeft,
          daysRemaining: calc.daysRemaining,
          isOverdue: calc.isOverdue,
          runsOutAt: calc.runsOutAt.toISOString(),
          status: calc.status,
        },
      };
    }),
  });
}

export async function POST(request: Request) {
  const { auth, error } = await requireAuth(['patient', 'admin']);
  if (error) return error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = PatientMedicineCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed.', details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const d = parsed.data;
  await connectDB();

  if (d.familyMemberId) {
    const ownedMember = await FamilyMember.findOne({ _id: d.familyMemberId, userId: auth.userId });
    if (!ownedMember) {
      return NextResponse.json({ error: 'Invalid family member selected.' }, { status: 400 });
    }
  }

  const startDate = new Date(d.dateStarted);
  const calc = calculateRefillStatus({
    quantityOnHand: d.quantityOnHand,
    dailyDose: d.dailyDose,
    asOfDate: startDate,
    now: new Date(),
  });

  const med = await PatientMedicine.create({
    userId: auth.userId,
    familyMemberId: d.familyMemberId || undefined,
    catalogId: d.catalogId || undefined,
    brandNameEncrypted: d.brandName,
    genericNameEncrypted: d.genericName,
    strength: d.strength,
    unit: d.unit,
    dosageScheduleEncrypted: d.dosageSchedule,
    dailyDose: d.dailyDose,
    quantityPerPack: d.quantityPerPack,
    dateStarted: startDate,
    quantityOnHand: d.quantityOnHand,
    lastStockUpdateAt: startDate,
    nextRefillDate: calc.runsOutAt,
    reminderLeadDays: d.reminderLeadDays,
    reminderChannels: d.reminderChannels,
    dailyDoseReminderEnabled: d.dailyDoseReminderEnabled,
    dailyDoseReminderTimes: d.dailyDoseReminderTimes,
    notesEncrypted: d.notes,
  });

  // Audit strictly without medicine name / PHI
  await recordAudit({
    actorUserId: auth.userId,
    actorRole: auth.role,
    action: 'patient.medicine.create',
    targetType: 'PatientMedicine',
    targetId: med._id.toString(),
    ip: extractClientIp(request),
    metadata: {
      hasFamilyMember: Boolean(d.familyMemberId),
      dailyDoseReminderEnabled: d.dailyDoseReminderEnabled,
    },
  });

  return NextResponse.json(
    {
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
    },
    { status: 201 }
  );
}
