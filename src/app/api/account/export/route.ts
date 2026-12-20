import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth-guard';
import {
  User,
  FamilyMember,
  PatientMedicine,
  RefillEvent,
  Reminder,
  Pharmacy,
  InventoryItem,
  StockMovement,
} from '@/models';
import { recordAudit } from '@/lib/audit';
import { extractClientIp } from '@/lib/rate-limit';

/**
 * Exports all personal and account-owned data as a downloadable JSON file.
 * Decrypts encrypted health fields only for the authenticated owner.
 */
export async function GET(request: Request) {
  const { auth, error } = await requireAuth();
  if (error) return error;

  await connectDB();

  const user = await User.findById(auth.userId);
  if (!user) {
    return NextResponse.json({ error: 'Account not found.' }, { status: 404 });
  }

  const [familyMembers, medicines, refillEvents, reminders] = await Promise.all([
    FamilyMember.find({ userId: user._id }),
    PatientMedicine.find({ userId: user._id }),
    RefillEvent.find({ userId: user._id }).sort({ refilledAt: -1 }),
    Reminder.find({ userId: user._id }).sort({ scheduledFor: -1 }).limit(200),
  ]);

  let pharmacyExport: Record<string, unknown> | null = null;
  if (user.role === 'pharmacy_owner' || user.role === 'pharmacy_staff') {
    const pharmacy = await Pharmacy.findOne({
      $or: [{ ownerUserId: user._id }, { staffUserIds: user._id }],
    });
    if (pharmacy) {
      const [inventory, movements] = await Promise.all([
        InventoryItem.find({ pharmacyId: pharmacy._id }).lean(),
        StockMovement.find({ pharmacyId: pharmacy._id }).sort({ occurredAt: -1 }).limit(500).lean(),
      ]);
      pharmacyExport = {
        profile: pharmacy.toObject(),
        inventory,
        stockMovements: movements,
      };
    }
  }

  const exportPayload = {
    exportedAt: new Date().toISOString(),
    disclaimer:
      'MediRefill personal data export. This file contains sensitive personal medication records — store it securely.',
    account: {
      id: user._id.toString(),
      email: user.email,
      fullName: user.fullName,
      phone: user.phone || null,
      role: user.role,
      preferredLocale: user.preferredLocale,
      preferredCalendar: user.preferredCalendar,
      notificationChannels: user.notificationChannels,
      consent: user.consent,
      createdAt: user.createdAt.toISOString(),
    },
    familyMembers: familyMembers.map((f) => f.toSafeDTO()),
    medicines: medicines.map((m) => m.toDecryptedDTO()),
    refillEvents: refillEvents.map((r) => r.toSafeDTO()),
    reminders: reminders.map((r) => ({
      id: r._id.toString(),
      type: r.type,
      leadDays: r.leadDays,
      channel: r.channel,
      status: r.status,
      scheduledFor: r.scheduledFor.toISOString(),
      sentAt: r.sentAt?.toISOString() ?? null,
    })),
    ...(pharmacyExport ? { pharmacy: pharmacyExport } : {}),
  };

  await recordAudit({
    actorUserId: auth.userId,
    actorRole: auth.role,
    action: 'account.data_export',
    targetType: 'User',
    targetId: auth.userId,
    ip: extractClientIp(request),
    metadata: {
      familyCount: familyMembers.length,
      medicineCount: medicines.length,
    },
  });

  return new NextResponse(JSON.stringify(exportPayload, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="medirefill-data-export-${new Date().toISOString().slice(0, 10)}.json"`,
      'Cache-Control': 'no-store',
    },
  });
}
