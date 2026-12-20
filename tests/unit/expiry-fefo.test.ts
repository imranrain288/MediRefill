import { describe, expect, it } from 'vitest';
import {
  buildPharmacyAlertSummary,
  classifyExpiryBucket,
  evaluateFefoInventory,
} from '@/lib/expiry-fefo';
import { parseInventoryCsv, serializeInventoryCsv } from '@/lib/csv';

const DAY_MS = 86_400_000;

describe('Pharmacy expiry bucketing, FEFO ordering, and CSV validation', () => {
  const now = new Date('2026-06-01T06:00:00.000Z'); // Asia/Kathmandu 2026-06-01 11:45

  it('classifies expired, 30d, 60d, 90d, and safe expiry buckets', () => {
    expect(classifyExpiryBucket(new Date(now.getTime() - 2 * DAY_MS), now).bucket).toBe('expired');
    expect(classifyExpiryBucket(new Date(now.getTime() + 15 * DAY_MS), now).bucket).toBe('expiring_30');
    expect(classifyExpiryBucket(new Date(now.getTime() + 45 * DAY_MS), now).bucket).toBe('expiring_60');
    expect(classifyExpiryBucket(new Date(now.getTime() + 80 * DAY_MS), now).bucket).toBe('expiring_90');
    expect(classifyExpiryBucket(new Date(now.getTime() + 180 * DAY_MS), now).bucket).toBe('safe');
  });

  it('ranks sellable batches strictly by FEFO and quarantines expired stock', () => {
    const evaluated = evaluateFefoInventory(
      [
        {
          id: 'safe-1',
          medicineName: 'Atorva 10',
          genericName: 'Atorvastatin',
          batchNumber: 'B3',
          quantity: 100,
          lowStockThreshold: 20,
          expiryDate: new Date(now.getTime() + 200 * DAY_MS),
          mrp: 12,
          sellingPrice: 11,
        },
        {
          id: 'expired-1',
          medicineName: 'Glycomet 500',
          genericName: 'Metformin',
          batchNumber: 'B0',
          quantity: 5,
          lowStockThreshold: 10,
          expiryDate: new Date(now.getTime() - 5 * DAY_MS),
          mrp: 5,
          sellingPrice: 4.5,
        },
        {
          id: 'urgent-30',
          medicineName: 'Amlod-5',
          genericName: 'Amlodipine',
          batchNumber: 'B1',
          quantity: 12,
          lowStockThreshold: 20,
          expiryDate: new Date(now.getTime() + 20 * DAY_MS),
          mrp: 6.5,
          sellingPrice: 6,
        },
        {
          id: 'soon-60',
          medicineName: 'Thyronorm 50',
          genericName: 'Levothyroxine',
          batchNumber: 'B2',
          quantity: 50,
          lowStockThreshold: 20,
          expiryDate: new Date(now.getTime() + 50 * DAY_MS),
          mrp: 165,
          sellingPrice: 155,
        },
      ],
      now
    );

    // Order must be nearest expiry first
    expect(evaluated.map((i) => i.id)).toEqual(['expired-1', 'urgent-30', 'soon-60', 'safe-1']);

    // Expired item must NEVER receive a sell-first rank
    expect(evaluated[0].fefoPriorityRank).toBe(0);
    expect(evaluated[0].fefoAction).toBe('discard_do_not_sell');

    // Urgent 30-day item is FEFO Rank #1 and also flagged as low stock
    expect(evaluated[1].fefoPriorityRank).toBe(1);
    expect(evaluated[1].fefoAction).toBe('sell_first_urgent');
    expect(evaluated[1].isLowStock).toBe(true);

    // 60-day item is FEFO Rank #2
    expect(evaluated[2].fefoPriorityRank).toBe(2);
    expect(evaluated[2].fefoAction).toBe('sell_priority');

    const summary = buildPharmacyAlertSummary(evaluated, now);
    expect(summary.expired).toHaveLength(1);
    expect(summary.expiring30).toHaveLength(1);
    expect(summary.expiring60).toHaveLength(1);
    expect(summary.lowStock).toHaveLength(1);
    expect(summary.sellFirstRecommendations.map((r) => r.id)).toEqual(['urgent-30', 'soon-60']);
  });

  it('parses valid inventory CSV rows and rejects inverted manufacture/expiry dates', () => {
    const csv = serializeInventoryCsv([
      {
        medicineName: 'Cetamol 500',
        genericName: 'Paracetamol',
        strength: '500 mg',
        form: 'tablet',
        batchNumber: 'CET-01',
        quantity: 200,
        lowStockThreshold: 30,
        purchasePrice: 1.2,
        sellingPrice: 1.8,
        mrp: 2.0,
        manufactureDate: '2026-01-01',
        expiryDate: '2028-01-01',
        supplier: 'Nepal Drugs Ltd',
      },
      {
        medicineName: 'BadBatch',
        genericName: 'Test',
        strength: '10 mg',
        form: 'tablet',
        batchNumber: 'BAD-01',
        quantity: 10,
        lowStockThreshold: 5,
        purchasePrice: 1,
        sellingPrice: 2,
        mrp: 2,
        manufactureDate: '2027-01-01',
        expiryDate: '2026-01-01', // invalid: expiry before manufacture
        supplier: 'Test Supplier',
      },
    ]);

    const parsed = parseInventoryCsv(csv);
    expect(parsed.validRows).toHaveLength(1);
    expect(parsed.validRows[0].medicineName).toBe('Cetamol 500');
    expect(parsed.errors).toHaveLength(1);
    expect(parsed.errors[0].message).toContain('expiryDate');
  });
});
