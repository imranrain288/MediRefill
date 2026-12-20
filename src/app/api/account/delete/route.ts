import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth-guard';
import {
  User,
  FamilyMember,
  PatientMedicine,
  RefillEvent,
  Reminder,
  NotificationLog,
  StockAlertSubscription,
  Pharmacy,
  InventoryItem,
  StockMovement,
} from '@/models';
import { DeleteAccountSchema } from '@/lib/validators/auth';
import { recordAudit } from '@/lib/audit';
import { extractClientIp } from '@/lib/rate-limit';

/**
 * Permanently erases the authenticated user's account and all associated health/pharmacy data.
 */
export async function POST(request: Request) {
  const { auth, error } = await requireAuth();
  if (error) return error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = DeleteAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Confirmation phrase mismatch.', details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  await connectDB();

  // Delete all patient-side health records
  await Promise.all([
    FamilyMember.deleteMany({ userId: auth.userId }),
    PatientMedicine.deleteMany({ userId: auth.userId }),
    RefillEvent.deleteMany({ userId: auth.userId }),
    Reminder.deleteMany({ userId: auth.userId }),
    NotificationLog.deleteMany({ recipientUserId: auth.userId }),
    StockAlertSubscription.deleteMany({ userId: auth.userId }),
  ]);

  // If pharmacy owner, erase owned pharmacy, inventory, and stock movements
  if (auth.role === 'pharmacy_owner') {
    const ownedPharmacies = await Pharmacy.find({ ownerUserId: auth.userId }).select('_id');
    const pharmacyIds = ownedPharmacies.map((p) => p._id);
    if (pharmacyIds.length > 0) {
      await Promise.all([
        InventoryItem.deleteMany({ pharmacyId: { $in: pharmacyIds } }),
        StockMovement.deleteMany({ pharmacyId: { $in: pharmacyIds } }),
        NotificationLog.deleteMany({ pharmacyId: { $in: pharmacyIds } }),
        Pharmacy.deleteMany({ _id: { $in: pharmacyIds } }),
      ]);
    }
  }

  await User.deleteOne({ _id: auth.userId });

  await recordAudit({
    actorRole: auth.role,
    action: 'account.permanent_delete',
    targetType: 'User',
    targetId: auth.userId,
    ip: extractClientIp(request),
    metadata: { deleted: true },
  });

  return NextResponse.json({ deleted: true });
}
