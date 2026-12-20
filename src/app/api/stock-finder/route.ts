import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Pharmacy } from '@/models/Pharmacy';
import { InventoryItem } from '@/models/InventoryItem';
import { StockFinderQuerySchema } from '@/lib/validators/stock-finder';

/**
 * Phase 2 Public Stock Finder API (scaffolded & privacy-hardened):
 * - Returns ONLY pharmacies where `stockFinderOptIn === true`.
 * - Returns status (`in_stock` | `low` | `out_of_stock`) — NEVER exact quantities or prices
 *   unless the pharmacy explicitly opted in.
 * - Excludes expired batches from available stock.
 * - Includes `updatedHoursAgo` so patients can judge data freshness.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const parsed = StockFinderQuerySchema.safeParse({
    q: searchParams.get('q') ?? '',
    district: searchParams.get('district') || undefined,
    lat: searchParams.get('lat') || undefined,
    lng: searchParams.get('lng') || undefined,
    radiusKm: searchParams.get('radiusKm') || undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid search query.', details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const { q, district, lat, lng, radiusKm } = parsed.data;
  await connectDB();

  let pharmacies: Array<{
    _id: { toString(): string };
    name: string;
    address: string;
    district: string;
    phone: string;
    openingHours: string;
    showPricesInFinder: boolean;
    showExactQuantitiesInFinder: boolean;
    lastInventoryUpdatedAt: Date;
    distanceMeters?: number;
  }> = [];

  if (lat !== undefined && lng !== undefined) {
    pharmacies = await Pharmacy.aggregate([
      {
        $geoNear: {
          near: { type: 'Point', coordinates: [lng, lat] },
          distanceField: 'distanceMeters',
          maxDistance: radiusKm * 1000,
          query: { stockFinderOptIn: true, ...(district ? { district } : {}) },
          spherical: true,
        },
      },
      { $limit: 40 },
    ]);
  } else {
    pharmacies = await Pharmacy.find({
      stockFinderOptIn: true,
      ...(district ? { district } : {}),
    })
      .limit(40)
      .lean();
  }

  if (pharmacies.length === 0) {
    return NextResponse.json({ results: [] });
  }

  const now = new Date();
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pharmacyIds = pharmacies.map((p) => p._id);

  // Only non-expired batches count toward public availability
  const matchingItems = await InventoryItem.find({
    pharmacyId: { $in: pharmacyIds },
    expiryDate: { $gt: now },
    $or: [
      { medicineName: { $regex: escaped, $options: 'i' } },
      { genericName: { $regex: escaped, $options: 'i' } },
    ],
  }).lean();

  const byPharmacy = new Map<string, typeof matchingItems>();
  for (const item of matchingItems) {
    const key = item.pharmacyId.toString();
    const list = byPharmacy.get(key) ?? [];
    list.push(item);
    byPharmacy.set(key, list);
  }

  const results = pharmacies.map((p) => {
    const batches = byPharmacy.get(p._id.toString()) ?? [];
    const totalQty = batches.reduce((acc, b) => acc + b.quantity, 0);
    const maxThreshold = batches.reduce((acc, b) => Math.max(acc, b.lowStockThreshold), 0);

    let stockStatus: 'in_stock' | 'low' | 'out_of_stock' = 'out_of_stock';
    if (totalQty > maxThreshold && totalQty > 0) {
      stockStatus = 'in_stock';
    } else if (totalQty > 0) {
      stockStatus = 'low';
    }

    const updatedHoursAgo = Math.max(
      0,
      Math.round((now.getTime() - new Date(p.lastInventoryUpdatedAt).getTime()) / 3_600_000)
    );

    return {
      pharmacyId: p._id.toString(),
      pharmacyName: p.name,
      address: p.address,
      district: p.district,
      phone: p.phone,
      openingHours: p.openingHours,
      distanceKm: p.distanceMeters !== undefined ? Number((p.distanceMeters / 1000).toFixed(2)) : null,
      stockStatus,
      updatedHoursAgo,
      // Respect pharmacy opt-in for price and exact quantity visibility
      ...(p.showExactQuantitiesInFinder ? { quantity: totalQty } : {}),
      ...(p.showPricesInFinder && batches[0] ? { mrp: batches[0].mrp } : {}),
    };
  });

  return NextResponse.json({
    disclaimer:
      'Stock visibility only — MediRefill does not sell or deliver prescription medicines. Call the pharmacy to confirm before visiting.',
    results,
  });
}
