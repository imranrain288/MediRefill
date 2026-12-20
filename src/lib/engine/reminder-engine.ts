import { PatientMedicine } from '@/models/PatientMedicine';
import { Reminder } from '@/models/Reminder';
import { User, type NotificationChannelType } from '@/models/User';
import { FamilyMember } from '@/models/FamilyMember';
import { calculateRefillStatus, getDueLeadDays } from '@/lib/refill-calculator';
import { formatNepalDate, getNepalDateKey } from '@/lib/timezone';
import { dispatchNotification } from '@/lib/notifications/dispatcher';
import { logger } from '@/lib/logger';

function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && (err as { code?: number }).code === 11000;
}

export interface ReminderRunSummary {
  nepalDateKey: string;
  medicinesScanned: number;
  refillRemindersQueued: number;
  dailyDoseRemindersQueued: number;
  sentOrStubbed: number;
  retried: number;
  failed: number;
  duplicatesSkipped: number;
}

const DISCLAIMER_EN =
  'Reminder only — MediRefill does not provide medical advice, dosage suggestions, or substitutions. Always follow your doctor or pharmacist instructions.';
const DISCLAIMER_NE =
  'यो केवल स्मरण सन्देश हो — MediRefill ले चिकित्सकीय सल्लाह, मात्रा सुझाव वा औषधि परिवर्तन सिफारिस गर्दैन। सधैँ डाक्टर वा फार्मासिस्टको निर्देशन पालना गर्नुहोस्।';

/**
 * Runs the idempotent Patient Refill & Optional Daily Dose Reminder Engine.
 *
 * Guarantees:
 * 1. Deduplication: Every reminder uses a deterministic `idempotencyKey` with a MongoDB
 *    unique index. Re-running the cron job multiple times on the same cycle never sends duplicates.
 * 2. Retries with exponential backoff: Previously failed reminders with `attempts < maxAttempts`
 *    and `nextRetryAt <= now` are automatically retried (backoff: 15m -> 60m -> 240m).
 * 3. Privacy: Never logs decrypted medicine names or patient notes.
 */
export async function runPatientReminderEngine(now: Date = new Date()): Promise<ReminderRunSummary> {
  const nepalDateKey = getNepalDateKey(now);
  const summary: ReminderRunSummary = {
    nepalDateKey,
    medicinesScanned: 0,
    refillRemindersQueued: 0,
    dailyDoseRemindersQueued: 0,
    sentOrStubbed: 0,
    retried: 0,
    failed: 0,
    duplicatesSkipped: 0,
  };

  // Phase A: Scan active medicines whose nextRefillDate is within the max 60-day horizon
  const horizonDate = new Date(now.getTime() + 60 * 86_400_000);
  const activeMedicines = await PatientMedicine.find({
    active: true,
    $or: [{ nextRefillDate: { $lte: horizonDate } }, { dailyDoseReminderEnabled: true }],
  });

  summary.medicinesScanned = activeMedicines.length;

  for (const med of activeMedicines) {
    const user = await User.findOne({ _id: med.userId, isActive: true });
    if (!user) continue;

    const dto = med.toDecryptedDTO();
    const calc = calculateRefillStatus(
      {
        quantityOnHand: med.quantityOnHand,
        dailyDose: med.dailyDose,
        asOfDate: med.lastStockUpdateAt || med.dateStarted,
        now,
      },
      Math.max(...(med.reminderLeadDays.length ? med.reminderLeadDays : [7]))
    );

    const familyMember = med.familyMemberId
      ? await FamilyMember.findById(med.familyMemberId)
      : null;
    const recipientProfileLabel = familyMember ? `${familyMember.name} (${familyMember.relation})` : user.fullName;

    const channels: NotificationChannelType[] = med.reminderChannels?.length
      ? med.reminderChannels
      : user.notificationChannels;

    // 1. Refill lead-time reminders (e.g., 7 days and 2 days before depletion)
    const dueLeads = getDueLeadDays(calc.daysRemaining, med.reminderLeadDays || [7, 2]);
    const cycleDateKey = getNepalDateKey(calc.runsOutAt);

    for (const leadDays of dueLeads) {
      for (const channel of channels) {
        const idempotencyKey = `refill:${med._id.toString()}:lead${leadDays}:cycle${cycleDateKey}:${channel}`;

        // Atomic dedup via unique index to prevent duplicate sends across concurrent cron triggers
        let reminder;
        try {
          reminder = await Reminder.create({
            userId: user._id,
            patientMedicineId: med._id,
            type: 'refill_lead',
            leadDays,
            channel,
            scheduledFor: now,
            idempotencyKey,
            status: 'pending',
            attempts: 0,
            maxAttempts: 3,
          });
        } catch (err) {
          if (isDuplicateKeyError(err)) {
            summary.duplicatesSkipped++;
            continue;
          }
          throw err;
        }
        summary.refillRemindersQueued++;

        await deliverSingleReminder({
          reminderId: reminder._id.toString(),
          user,
          dto,
          recipientProfileLabel,
          daysRemaining: calc.daysRemaining,
          runsOutAt: calc.runsOutAt,
          type: 'refill_lead',
          channel,
          idempotencyKey,
          summary,
        });
      }
    }

    // 2. Optional daily dose reminder (off by default)
    if (med.dailyDoseReminderEnabled) {
      for (const channel of channels) {
        const idempotencyKey = `daily:${med._id.toString()}:${nepalDateKey}:${channel}`;
        let reminder;
        try {
          reminder = await Reminder.create({
            userId: user._id,
            patientMedicineId: med._id,
            type: 'daily_dose',
            channel,
            scheduledFor: now,
            idempotencyKey,
            status: 'pending',
            attempts: 0,
            maxAttempts: 3,
          });
        } catch (err) {
          if (isDuplicateKeyError(err)) {
            summary.duplicatesSkipped++;
            continue;
          }
          throw err;
        }
        summary.dailyDoseRemindersQueued++;

        await deliverSingleReminder({
          reminderId: reminder._id.toString(),
          user,
          dto,
          recipientProfileLabel,
          daysRemaining: calc.daysRemaining,
          runsOutAt: calc.runsOutAt,
          type: 'daily_dose',
          channel,
          idempotencyKey,
          summary,
        });
      }
    }
  }

  // Phase B: Retry previously failed reminders eligible for backoff retry
  const retryable = await Reminder.find({
    status: 'failed',
    nextRetryAt: { $lte: now },
    $expr: { $lt: ['$attempts', '$maxAttempts'] },
  }).limit(100);

  for (const rem of retryable) {
    const [user, med] = await Promise.all([
      User.findOne({ _id: rem.userId, isActive: true }),
      PatientMedicine.findOne({ _id: rem.patientMedicineId, active: true }),
    ]);
    if (!user || !med) {
      rem.status = 'skipped';
      await rem.save();
      continue;
    }

    const dto = med.toDecryptedDTO();
    const calc = calculateRefillStatus({
      quantityOnHand: med.quantityOnHand,
      dailyDose: med.dailyDose,
      asOfDate: med.lastStockUpdateAt || med.dateStarted,
      now,
    });
    const familyMember = med.familyMemberId
      ? await FamilyMember.findById(med.familyMemberId)
      : null;

    summary.retried++;
    await deliverSingleReminder({
      reminderId: rem._id.toString(),
      user,
      dto,
      recipientProfileLabel: familyMember ? `${familyMember.name} (${familyMember.relation})` : user.fullName,
      daysRemaining: calc.daysRemaining,
      runsOutAt: calc.runsOutAt,
      type: rem.type,
      channel: rem.channel,
      idempotencyKey: rem.idempotencyKey,
      summary,
    });
  }

  logger.info('cron.reminders.completed', { ...summary });
  return summary;
}

async function deliverSingleReminder(params: {
  reminderId: string;
  user: {
    _id: { toString(): string };
    email: string;
    phone?: string;
    preferredLocale: 'en' | 'ne';
    preferredCalendar: 'AD' | 'BS';
  };
  dto: ReturnType<import('@/models/PatientMedicine').IPatientMedicine['toDecryptedDTO']>;
  recipientProfileLabel: string;
  daysRemaining: number;
  runsOutAt: Date;
  type: 'refill_lead' | 'daily_dose';
  channel: NotificationChannelType;
  idempotencyKey: string;
  summary: ReminderRunSummary;
}) {
  const reminder = await Reminder.findById(params.reminderId);
  if (!reminder) return;

  const destination = params.channel === 'email' ? params.user.email : params.user.phone || params.user.email;
  const formattedDate = formatNepalDate(params.runsOutAt, {
    locale: params.user.preferredLocale,
    calendar: params.user.preferredCalendar,
  });

  const isNe = params.user.preferredLocale === 'ne';
  const isRefill = params.type === 'refill_lead';

  // Privacy-conscious subject line: avoids putting exact medicine names into inbox previews
  const subject = isRefill
    ? isNe
      ? 'MediRefill: औषधि रिफिल सम्झना'
      : 'MediRefill: Upcoming Medicine Refill Reminder'
    : isNe
      ? 'MediRefill: दैनिक औषधि तालिका सम्झना'
      : 'MediRefill: Daily Medicine Schedule Reminder';

  const textBody = isRefill
    ? isNe
      ? `${params.recipientProfileLabel} को औषधि (${params.dto.brandName} / ${params.dto.genericName} ${params.dto.strength}) लगभग ${params.daysRemaining} दिनमा (${formattedDate}) सकिँदैछ।\n\nरिफिल गरेपछि MediRefill मा "Refilled" अपडेट गर्नुहोस्।\n\n${DISCLAIMER_NE}`
      : `Reminder for ${params.recipientProfileLabel}: ${params.dto.brandName} (${params.dto.genericName} ${params.dto.strength}) is projected to run out in ${params.daysRemaining} day(s) (around ${formattedDate}).\n\nOnce you refill at your pharmacy, open MediRefill and tap "Mark as refilled".\n\n${DISCLAIMER_EN}`
    : isNe
      ? `${params.recipientProfileLabel} को नियमित तालिका सम्झना: ${params.dto.brandName} (${params.dto.dosageSchedule})।\n\n${DISCLAIMER_NE}`
      : `Daily reminder for ${params.recipientProfileLabel}: ${params.dto.brandName} (${params.dto.strength}) — your recorded schedule: ${params.dto.dosageSchedule}.\n\n${DISCLAIMER_EN}`;

  const attemptNum = reminder.attempts + 1;
  const result = await dispatchNotification(
    params.channel,
    {
      to: destination,
      subject,
      textBody,
      locale: params.user.preferredLocale,
      category: isRefill ? 'refill_reminder' : 'daily_dose',
      idempotencyKey: params.idempotencyKey,
      recipientUserId: params.user._id.toString(),
    },
    attemptNum
  );

  reminder.attempts = attemptNum;
  if (result.status === 'sent' || result.status === 'stubbed') {
    reminder.status = 'sent';
    reminder.sentAt = new Date();
    reminder.nextRetryAt = undefined;
    reminder.lastErrorCode = undefined;
    params.summary.sentOrStubbed++;
  } else {
    reminder.status = 'failed';
    reminder.lastErrorCode = result.errorSummary || 'DISPATCH_FAILED';
    // Exponential backoff: 15m -> 60m -> 240m
    const backoffMinutes = 15 * Math.pow(4, Math.max(0, attemptNum - 1));
    reminder.nextRetryAt = new Date(Date.now() + backoffMinutes * 60_000);
    params.summary.failed++;
  }
  await reminder.save();
}
