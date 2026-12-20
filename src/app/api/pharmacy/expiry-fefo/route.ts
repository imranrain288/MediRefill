import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth-guard';
import { getManagedPharmacy } from '@/lib/pharmacy-access';
import { InventoryItem } from '@/models/InventoryItem';
import { buildPharmacyAlertSummary, evaluateFefoInventory } from '@/lib/expiry-fefo';

export async function GET() {
  const { auth, error } = await requireAuth(['pharmacy_owner', 'pharmacy_staff', 'admin']);
  if (error) return error;

  await connectDB();
  const pharmacy = await getManagedPharmacy(auth.userId);
  if (!pharmacy) {
    return NextResponse.json({ error: 'Complete your pharmacy profile first.' }, { status: 400 });
  }

  const items = await InventoryItem.find({ pharmacyId: pharmacy._id }).lean();
  const mapped = items.map((i) => ({
    id: i._id.toString(),
    medicineName: i.medicineName,
    genericName: i.genericName,
    batchNumber: i.batchNumber,
    quantity: i.quantity,
    lowStockThreshold: i.lowStockThreshold,
    expiryDate: i.expiryDate,
    mrp: i.mrp,
    sellingPrice: i.sellingPrice,
    supplier: i.supplier,
  }));

  const now = new Date();
  const fefoQueue = evaluateFefoInventory(mapped, now);
  const summary = buildPharmacyAlertSummary(mapped, now);

  return NextResponse.json({
    counts: {
      expired: summary.expired.length,
      expiring30: summary.expiring30.length,
      expiring60: summary.expiring60.length,
      expiring90: summary.expiring90.length,
      lowStock: summary.lowStock.length,
      outOfStock: summary.outOfStock.length,
    },
    fefoQueue: fefoQueue.map((item) => ({
      ...item,
      expiryDate: item.expiryDate.toISOString(),
    })),
    sellFirstRecommendations: summary.sellFirstRecommendations.map((item) => ({
      ...item,
      expiryDate: item.expiryDate.toISOString(),
    })),
  });
}
