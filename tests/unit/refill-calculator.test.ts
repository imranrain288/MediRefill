import { describe, expect, it } from 'vitest';
import {
  applyRefillStockUpdate,
  calculateRefillStatus,
  getDueLeadDays,
} from '@/lib/refill-calculator';
import { adToBs, formatNepalDate, getNepalDateKey } from '@/lib/timezone';

describe('Refill date & countdown calculator (Asia/Kathmandu)', () => {
  it('calculates exact remaining days and projected run-out date', () => {
    // 2026-04-14 08:00 NPT (+05:45) == 2026-04-14T02:15:00Z
    const started = new Date('2026-04-14T02:15:00.000Z');
    const tenDaysLater = new Date('2026-04-24T05:00:00.000Z');

    const res = calculateRefillStatus(
      {
        quantityOnHand: 30,
        dailyDose: 1,
        asOfDate: started,
        now: tenDaysLater,
      },
      7
    );

    expect(res.estimatedQuantityLeft).toBe(20);
    expect(res.daysRemaining).toBe(20);
    expect(res.isOverdue).toBe(false);
    expect(res.status).toBe('ok');
    expect(getNepalDateKey(res.runsOutAt)).toBe('2026-05-14');
  });

  it('flags low status when <= 2 days remain and upcoming when <= leadDays', () => {
    const started = new Date('2026-04-01T03:00:00.000Z');

    const upcoming = calculateRefillStatus(
      {
        quantityOnHand: 30,
        dailyDose: 1,
        asOfDate: started,
        now: new Date('2026-04-25T03:00:00.000Z'), // 24 days elapsed -> 6 days left
      },
      7
    );
    expect(upcoming.daysRemaining).toBe(6);
    expect(upcoming.status).toBe('upcoming');

    const low = calculateRefillStatus(
      {
        quantityOnHand: 30,
        dailyDose: 1,
        asOfDate: started,
        now: new Date('2026-04-28T03:00:00.000Z'), // 27 days elapsed -> 3? Wait: 30 - 27 = 3; test day 29 -> 2 days left
      },
      7
    );
    expect(low.daysRemaining).toBe(3);

    const urgent = calculateRefillStatus(
      {
        quantityOnHand: 30,
        dailyDose: 1,
        asOfDate: started,
        now: new Date('2026-04-29T03:00:00.000Z'), // 28 days elapsed -> 2 days left
      },
      7
    );
    expect(urgent.daysRemaining).toBe(2);
    expect(urgent.status).toBe('low');
  });

  it('handles fractional / twice-daily doses conservatively with floor()', () => {
    const started = new Date('2026-05-01T04:00:00.000Z');
    const res = calculateRefillStatus({
      quantityOnHand: 15,
      dailyDose: 2,
      asOfDate: started,
      now: started,
    });
    expect(res.daysRemaining).toBe(7); // floor(15 / 2) = 7 full days
  });

  it('preserves remaining stock on hand when marking a medicine as refilled', () => {
    const started = new Date('2026-05-01T04:00:00.000Z');
    const refillDate = new Date('2026-05-26T04:00:00.000Z'); // 25 days elapsed, 5 tablets left

    const updated = applyRefillStockUpdate({
      previousQuantityOnHand: 30,
      dailyDose: 1,
      lastStockDate: started,
      refilledQuantity: 30,
      refillDate,
    });

    expect(updated.newQuantityOnHand).toBe(35);
    expect(updated.daysRemaining).toBe(35);
    expect(getNepalDateKey(updated.nextRefillDate)).toBe('2026-06-30');
  });

  it('returns matching due lead days without duplicates', () => {
    expect(getDueLeadDays(10, [7, 2])).toEqual([]);
    expect(getDueLeadDays(7, [7, 2])).toEqual([7]);
    expect(getDueLeadDays(2, [7, 2, 7])).toEqual([7, 2]);
    expect(getDueLeadDays(0, [7, 2])).toEqual([7, 2]);
  });

  it('accurately converts Gregorian dates in Asia/Kathmandu to Bikram Sambat (BS)', () => {
    // 2024-04-13 in Nepal is Baisakh 1, 2081 BS
    const baisakh2081 = adToBs(new Date('2024-04-13T06:00:00.000Z'));
    expect(baisakh2081).toMatchObject({ year: 2081, month: 1, day: 1, monthNameEn: 'Baisakh' });

    // 2025-04-14 in Nepal is Baisakh 1, 2082 BS
    const baisakh2082 = adToBs(new Date('2025-04-14T06:00:00.000Z'));
    expect(baisakh2082).toMatchObject({ year: 2082, month: 1, day: 1 });

    // 2026-04-14 in Nepal is Baisakh 1, 2083 BS
    const baisakh2083 = adToBs(new Date('2026-04-14T06:00:00.000Z'));
    expect(baisakh2083).toMatchObject({ year: 2083, month: 1, day: 1 });

    // Devanagari formatted BS string
    const formattedNe = formatNepalDate(new Date('2026-04-14T06:00:00.000Z'), {
      locale: 'ne',
      calendar: 'BS',
    });
    expect(formattedNe).toContain('२०८३');
    expect(formattedNe).toContain('वैशाख');
  });
});
