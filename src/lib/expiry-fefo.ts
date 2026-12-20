import { diffNepalDays } from './timezone';

export type ExpiryBucket = 'expired' | 'expiring_30' | 'expiring_60' | 'expiring_90' | 'safe';

export interface InventoryAlertItem {
  id: string;
  medicineName: string;
  genericName: string;
  batchNumber: string;
  quantity: number;
  lowStockThreshold: number;
  expiryDate: Date;
  mrp: number;
  sellingPrice: number;
  supplier?: string;
}

export interface EvaluatedInventoryItem extends InventoryAlertItem {
  daysToExpiry: number;
  expiryBucket: ExpiryBucket;
  isLowStock: boolean;
  isOutOfStock: boolean;
  fefoPriorityRank: number; // 1 = sell first among sellable (non-expired, qty > 0) batches
  fefoAction: 'discard_do_not_sell' | 'sell_first_urgent' | 'sell_priority' | 'normal' | 'restock';
}

/**
 * Classifies an item's expiry status using Asia/Kathmandu calendar days.
 */
export function classifyExpiryBucket(expiryDate: Date, now: Date = new Date()): {
  daysToExpiry: number;
  bucket: ExpiryBucket;
} {
  const daysToExpiry = diffNepalDays(expiryDate, now);
  if (daysToExpiry <= 0) {
    return { daysToExpiry, bucket: 'expired' };
  }
  if (daysToExpiry <= 30) {
    return { daysToExpiry, bucket: 'expiring_30' };
  }
  if (daysToExpiry <= 60) {
    return { daysToExpiry, bucket: 'expiring_60' };
  }
  if (daysToExpiry <= 90) {
    return { daysToExpiry, bucket: 'expiring_90' };
  }
  return { daysToExpiry, bucket: 'safe' };
}

/**
 * Evaluates pharmacy inventory items and sorts them by nearest expiry (FEFO: First-Expired, First-Out).
 *
 * - Expired batches with stock > 0 are flagged `discard_do_not_sell` and excluded from sell-first ranks.
 * - Active non-expired batches with quantity > 0 are ranked 1..N in ascending expiryDate order,
 *   highlighting batches expiring within 30 or 60 days as urgent/priority to dispense first.
 */
export function evaluateFefoInventory(
  items: InventoryAlertItem[],
  now: Date = new Date()
): EvaluatedInventoryItem[] {
  const evaluated = items.map((item) => {
    const { daysToExpiry, bucket } = classifyExpiryBucket(item.expiryDate, now);
    const isOutOfStock = item.quantity <= 0;
    const isLowStock = !isOutOfStock && item.quantity <= item.lowStockThreshold;

    let fefoAction: EvaluatedInventoryItem['fefoAction'] = 'normal';
    if (bucket === 'expired' && item.quantity > 0) {
      fefoAction = 'discard_do_not_sell';
    } else if (isOutOfStock) {
      fefoAction = 'restock';
    } else if (bucket === 'expiring_30') {
      fefoAction = 'sell_first_urgent';
    } else if (bucket === 'expiring_60' || bucket === 'expiring_90') {
      fefoAction = 'sell_priority';
    }

    return {
      ...item,
      daysToExpiry,
      expiryBucket: bucket,
      isLowStock,
      isOutOfStock,
      fefoPriorityRank: 0,
      fefoAction,
    };
  });

  // Sort strictly by nearest expiry date first, then lowest quantity for tie-breaking
  evaluated.sort((a, b) => {
    const diff = a.daysToExpiry - b.daysToExpiry;
    if (diff !== 0) return diff;
    return a.quantity - b.quantity;
  });

  // Assign FEFO sell-first rank only to sellable (non-expired, in-stock) batches
  let rank = 1;
  for (const item of evaluated) {
    if (item.expiryBucket !== 'expired' && item.quantity > 0) {
      item.fefoPriorityRank = rank++;
    }
  }

  return evaluated;
}

export interface PharmacyAlertSummary {
  expired: EvaluatedInventoryItem[];
  expiring30: EvaluatedInventoryItem[];
  expiring60: EvaluatedInventoryItem[];
  expiring90: EvaluatedInventoryItem[];
  lowStock: EvaluatedInventoryItem[];
  outOfStock: EvaluatedInventoryItem[];
  sellFirstRecommendations: EvaluatedInventoryItem[];
}

export function buildPharmacyAlertSummary(
  items: InventoryAlertItem[],
  now: Date = new Date()
): PharmacyAlertSummary {
  const evaluated = evaluateFefoInventory(items, now);

  return {
    expired: evaluated.filter((i) => i.expiryBucket === 'expired' && i.quantity > 0),
    expiring30: evaluated.filter((i) => i.expiryBucket === 'expiring_30' && i.quantity > 0),
    expiring60: evaluated.filter((i) => i.expiryBucket === 'expiring_60' && i.quantity > 0),
    expiring90: evaluated.filter((i) => i.expiryBucket === 'expiring_90' && i.quantity > 0),
    lowStock: evaluated.filter((i) => i.isLowStock && i.expiryBucket !== 'expired'),
    outOfStock: evaluated.filter((i) => i.isOutOfStock),
    sellFirstRecommendations: evaluated
      .filter((i) => i.fefoPriorityRank > 0 && i.expiryBucket !== 'safe')
      .slice(0, 15),
  };
}
