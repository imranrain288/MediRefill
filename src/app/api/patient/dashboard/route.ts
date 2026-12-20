import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth-guard';
import { FamilyMember, PatientMedicine, RefillEvent } from '@/models';
import { calculateRefillStatus } from '@/lib/refill-calculator';

export async function GET() {
  const { auth, error } = await requireAuth(['patient', 'admin']);
  if (error) return error;

  await connectDB();
  const now = new Date();

  const [familyMembers, meds, recentRefills] = await Promise.all([
    FamilyMember.find({ userId: auth.userId }).sort({ createdAt: 1 }),
    PatientMedicine.find({ userId: auth.userId, active: true }).sort({ nextRefillDate: 1 }),
    RefillEvent.find({ userId: auth.userId }).sort({ refilledAt: -1 }).limit(15),
  ]);

  const familyMap = new Map(familyMembers.map((f) => [f._id.toString(), f.toSafeDTO()]));
  const medNameMap = new Map<string, string>();

  const enrichedMedicines = meds.map((med) => {
    const dto = med.toDecryptedDTO();
    medNameMap.set(dto.id, `${dto.brandName} (${dto.strength})`);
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
      familyMember: dto.familyMemberId ? familyMap.get(dto.familyMemberId) ?? null : null,
      computed: {
        estimatedQuantityLeft: calc.estimatedQuantityLeft,
        daysRemaining: calc.daysRemaining,
        isOverdue: calc.isOverdue,
        runsOutAt: calc.runsOutAt.toISOString(),
        status: calc.status,
      },
    };
  });

  enrichedMedicines.sort((a, b) => a.computed.daysRemaining - b.computed.daysRemaining);

  return NextResponse.json({
    summary: {
      totalActive: enrichedMedicines.length,
      runningLowCount: enrichedMedicines.filter(
        (m) => m.computed.status === 'out' || m.computed.status === 'low'
      ).length,
      upcomingRefillsCount: enrichedMedicines.filter((m) => m.computed.status === 'upcoming').length,
      familyProfilesCount: familyMembers.length,
    },
    familyMembers: familyMembers.map((f) => f.toSafeDTO()),
    medicines: enrichedMedicines,
    runningLow: enrichedMedicines.filter(
      (m) => m.computed.status === 'out' || m.computed.status === 'low'
    ),
    upcomingRefills: enrichedMedicines.filter((m) => m.computed.status === 'upcoming'),
    recentRefills: recentRefills.map((r) => {
      const dto = r.toSafeDTO();
      return {
        ...dto,
        medicineLabel: medNameMap.get(dto.patientMedicineId) ?? 'Medicine',
      };
    }),
  });
}
