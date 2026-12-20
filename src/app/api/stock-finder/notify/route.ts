import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth-guard';
import { getManagedPharmacy } from '@/lib/pharmacy-access';
import { StockAlertSubscription } from '@/models/StockAlertSubscription';
import { StockNotifySubscribeSchema } from '@/lib/validators/stock-finder';
import { hashIdentifier } from '@/lib/crypto';
import { checkRateLimit, extractClientIp } from '@/lib/rate-limit';

/**
 * Phase 2: Patient taps "Notify me when available".
 */
export async function POST(request: Request) {
  const ip = extractClientIp(request);
  const rl = checkRateLimit(`stock-notify:${ip}`, { windowMs: 15 * 60_000, maxRequests: 20 });
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Rate limit exceeded.' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = StockNotifySubscribeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed.', details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  await connectDB();
  const d = parsed.data;

  await StockAlertSubscription.create({
    contactEmailHash: hashIdentifier(d.email),
    medicineQuery: d.medicineQuery,
    medicineQueryNormalized: d.medicineQuery.toLowerCase(),
    district: d.district,
    ...(d.lat !== undefined && d.lng !== undefined
      ? { location: { type: 'Point', coordinates: [d.lng, d.lat] } }
      : {}),
    active: true,
  });

  return NextResponse.json({ subscribed: true }, { status: 201 });
}

/**
 * Phase 2: Aggregate anonymous demand visible to opted-in pharmacies in their district.
 * Never returns individual user IDs or email hashes.
 */
export async function GET() {
  const { auth, error } = await requireAuth(['pharmacy_owner', 'pharmacy_staff', 'admin']);
  if (error) return error;

  await connectDB();
  const pharmacy = await getManagedPharmacy(auth.userId);
  if (!pharmacy) {
    return NextResponse.json({ demand: [] });
  }

  const aggregate = await StockAlertSubscription.aggregate([
    { $match: { active: true, district: pharmacy.district } },
    {
      $group: {
        _id: '$medicineQueryNormalized',
        sampleLabel: { $first: '$medicineQuery' },
        requestCount: { $sum: 1 },
      },
    },
    { $sort: { requestCount: -1 } },
    { $limit: 20 },
  ]);

  return NextResponse.json({
    district: pharmacy.district,
    demand: aggregate.map((row) => ({
      medicine: row.sampleLabel,
      anonymousRequests: row.requestCount,
    })),
  });
}
