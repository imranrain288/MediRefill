import { NEPAL_UTC_OFFSET_MINUTES, diffNepalDays, getNepalDateParts } from './timezone';

const MS_PER_DAY = 86_400_000;

export interface RefillCalculationInput {
  quantityOnHand: number;
  dailyDose: number; // total units (tablets/ml/etc.) consumed per day
  asOfDate: Date; // date when quantityOnHand was recorded (dateStarted or lastRefilledAt)
  now?: Date; // current timestamp for projecting remaining stock
}

export interface RefillCalculationResult {
  estimatedQuantityLeft: number;
  daysRemaining: number; // whole Nepal calendar days until depletion (0 if already out)
  isOverdue: boolean;
  runsOutAt: Date; // UTC date corresponding to start of Asia/Kathmandu depletion day
  status: 'ok' | 'upcoming' | 'low' | 'out';
}

/**
 * Pure, deterministic refill-date engine.
 *
 * Projects current quantity remaining from `asOfDate` to `now` using Asia/Kathmandu
 * calendar days (so timezone shifts never skew a patient's refill countdown), then
 * computes how many full days of supply remain and the projected run-out date.
 *
 * NOTE: This performs arithmetic only on user-entered schedule quantities.
 * It NEVER recommends or alters medical dosages.
 */
export function calculateRefillStatus(
  input: RefillCalculationInput,
  leadDaysThreshold = 7
): RefillCalculationResult {
  const now = input.now ?? new Date();
  const safeDailyDose = Math.max(0.01, input.dailyDose);
  const safeStartQty = Math.max(0, input.quantityOnHand);

  // Elapsed Nepal days since stock count was last updated (clamped at >= 0 if future start date)
  const elapsedDays = Math.max(0, diffNepalDays(now, input.asOfDate));
  const consumed = elapsedDays * safeDailyDose;
  const estimatedQuantityLeft = Math.max(0, Number((safeStartQty - consumed).toFixed(2)));

  // Floor days so we warn conservatively (never tell a patient they have more days than reality)
  const daysRemaining =
    estimatedQuantityLeft <= 0 ? 0 : Math.floor(estimatedQuantityLeft / safeDailyDose);

  // Compute runsOutAt as midnight Asia/Kathmandu on (asOfDate + floor(safeStartQty / safeDailyDose))
  const totalDaysFromAsOf = Math.floor(safeStartQty / safeDailyDose);
  const asOfParts = getNepalDateParts(input.asOfDate);
  const runsOutUtcMidnight =
    Date.UTC(asOfParts.year, asOfParts.month - 1, asOfParts.day) + totalDaysFromAsOf * MS_PER_DAY;
  const runsOutAt = new Date(runsOutUtcMidnight - NEPAL_UTC_OFFSET_MINUTES * 60_000);

  const isOverdue = estimatedQuantityLeft <= 0 || diffNepalDays(runsOutAt, now) <= 0;

  let status: RefillCalculationResult['status'] = 'ok';
  if (isOverdue || daysRemaining === 0) {
    status = 'out';
  } else if (daysRemaining <= 2) {
    status = 'low';
  } else if (daysRemaining <= leadDaysThreshold) {
    status = 'upcoming';
  }

  return {
    estimatedQuantityLeft,
    daysRemaining,
    isOverdue,
    runsOutAt,
    status,
  };
}

/**
 * Calculates updated quantityOnHand after a patient taps "Mark as refilled".
 * Preserves any estimated remaining stock on hand and adds the newly purchased units.
 */
export function applyRefillStockUpdate(params: {
  previousQuantityOnHand: number;
  dailyDose: number;
  lastStockDate: Date;
  refilledQuantity: number;
  refillDate?: Date;
}): {
  newQuantityOnHand: number;
  nextRefillDate: Date;
  daysRemaining: number;
} {
  const refillDate = params.refillDate ?? new Date();
  const current = calculateRefillStatus({
    quantityOnHand: params.previousQuantityOnHand,
    dailyDose: params.dailyDose,
    asOfDate: params.lastStockDate,
    now: refillDate,
  });

  const newQuantityOnHand = Number(
    (current.estimatedQuantityLeft + Math.max(0, params.refilledQuantity)).toFixed(2)
  );

  const projected = calculateRefillStatus({
    quantityOnHand: newQuantityOnHand,
    dailyDose: params.dailyDose,
    asOfDate: refillDate,
    now: refillDate,
  });

  return {
    newQuantityOnHand,
    nextRefillDate: projected.runsOutAt,
    daysRemaining: projected.daysRemaining,
  };
}

/**
 * Determines which configured reminder lead-times (e.g. [7, 2]) are currently due
 * for a given medicine on `now`.
 */
export function getDueLeadDays(daysRemaining: number, configuredLeadDays: number[]): number[] {
  const uniqueSorted = [...new Set(configuredLeadDays)].sort((a, b) => b - a);
  return uniqueSorted.filter((lead) => daysRemaining <= lead);
}
