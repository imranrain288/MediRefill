import { Pharmacy } from '@/models/Pharmacy';
import { InventoryItem } from '@/models/InventoryItem';
import { NotificationLog } from '@/models/NotificationLog';
import { buildPharmacyAlertSummary } from '@/lib/expiry-fefo';
import { formatNepalDate, getNepalDateKey } from '@/lib/timezone';
import { dispatchNotification } from '@/lib/notifications/dispatcher';
import { logger } from '@/lib/logger';

export interface PharmacyDigestRunSummary {
  nepalDateKey: string;
  pharmaciesChecked: number;
  digestsSentOrStubbed: number;
  skippedNoAlerts: number;
  duplicatesSkipped: number;
  failed: number;
}

/**
 * Runs the Daily Pharmacy Expiry (expired / 30 / 60 / 90 days) & Low-Stock Email Digest.
 * Idempotent per pharmacy per Asia/Kathmandu calendar day.
 */
export async function runPharmacyDailyDigest(
  now: Date = new Date()
): Promise<PharmacyDigestRunSummary> {
  const nepalDateKey = getNepalDateKey(now);
  const summary: PharmacyDigestRunSummary = {
    nepalDateKey,
    pharmaciesChecked: 0,
    digestsSentOrStubbed: 0,
    skippedNoAlerts: 0,
    duplicatesSkipped: 0,
    failed: 0,
  };

  const pharmacies = await Pharmacy.find({ dailyDigestEnabled: true });
  summary.pharmaciesChecked = pharmacies.length;

  for (const pharmacy of pharmacies) {
    const idempotencyKey = `pharmacy-digest:${pharmacy._id.toString()}:${nepalDateKey}`;
    const alreadySent = await NotificationLog.findOne({
      idempotencyKey,
      status: { $in: ['sent', 'stubbed'] },
    });

    if (alreadySent) {
      summary.duplicatesSkipped++;
      continue;
    }

    const items = await InventoryItem.find({ pharmacyId: pharmacy._id });
    const alerts = buildPharmacyAlertSummary(
      items.map((item) => ({
        id: item._id.toString(),
        medicineName: item.medicineName,
        genericName: item.genericName,
        batchNumber: item.batchNumber,
        quantity: item.quantity,
        lowStockThreshold: item.lowStockThreshold,
        expiryDate: item.expiryDate,
        mrp: item.mrp,
        sellingPrice: item.sellingPrice,
        supplier: item.supplier,
      })),
      now
    );

    const totalAlerts =
      alerts.expired.length +
      alerts.expiring30.length +
      alerts.expiring60.length +
      alerts.expiring90.length +
      alerts.lowStock.length +
      alerts.outOfStock.length;

    if (totalAlerts === 0) {
      summary.skippedNoAlerts++;
      continue;
    }

    const dateLabel = formatNepalDate(now, { locale: 'en', calendar: 'AD' });
    const bsLabel = formatNepalDate(now, { locale: 'en', calendar: 'BS' });

    const lines = [
      `MediRefill Daily Pharmacy Stock & Expiry Digest — ${pharmacy.name}`,
      `Date: ${dateLabel} (${bsLabel})`,
      '',
      `• Already Expired (DO NOT SELL — quarantine/discard): ${alerts.expired.length} batch(es)`,
      `• Expiring within 30 days (FEFO Urgent): ${alerts.expiring30.length} batch(es)`,
      `• Expiring within 31–60 days: ${alerts.expiring60.length} batch(es)`,
      `• Expiring within 61–90 days: ${alerts.expiring90.length} batch(es)`,
      `• Low Stock (at or below threshold): ${alerts.lowStock.length} batch(es)`,
      `• Out of Stock: ${alerts.outOfStock.length} batch(es)`,
      '',
      'Top FEFO Sell-First Priorities:',
      ...alerts.sellFirstRecommendations.slice(0, 8).map(
        (r) =>
          `  #${r.fefoPriorityRank} ${r.medicineName} (Batch ${r.batchNumber}) — Qty: ${r.quantity}, Expires in ${r.daysToExpiry} day(s)`
      ),
      '',
      'Sign in to your MediRefill Pharmacy Dashboard to record stock movements or discard expired batches.',
    ];

    const res = await dispatchNotification('email', {
      to: pharmacy.digestEmail,
      subject: `[MediRefill] Daily Stock & Expiry Digest (${alerts.expired.length} expired, ${alerts.expiring30.length} <30d, ${alerts.lowStock.length} low)`,
      textBody: lines.join('\n'),
      locale: 'en',
      category: 'pharmacy_digest',
      idempotencyKey,
      pharmacyId: pharmacy._id.toString(),
    });

    if (res.status === 'sent' || res.status === 'stubbed') {
      summary.digestsSentOrStubbed++;
    } else {
      summary.failed++;
    }
  }

  logger.info('cron.pharmacy_digest.completed', { ...summary });
  return summary;
}
