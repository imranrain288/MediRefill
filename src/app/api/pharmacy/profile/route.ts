import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth-guard';
import { Pharmacy } from '@/models/Pharmacy';
import { User } from '@/models/User';
import { getManagedPharmacy } from '@/lib/pharmacy-access';
import { PharmacyProfileSchema } from '@/lib/validators/pharmacy';
import { recordAudit } from '@/lib/audit';
import { extractClientIp } from '@/lib/rate-limit';

export async function GET() {
  const { auth, error } = await requireAuth(['pharmacy_owner', 'pharmacy_staff', 'admin']);
  if (error) return error;

  await connectDB();
  const pharmacy = await getManagedPharmacy(auth.userId);
  if (!pharmacy) {
    return NextResponse.json({ pharmacy: null });
  }

  return NextResponse.json({
    pharmacy: {
      id: pharmacy._id.toString(),
      name: pharmacy.name,
      ddaLicenseNumber: pharmacy.ddaLicenseNumber || '',
      address: pharmacy.address,
      district: pharmacy.district,
      phone: pharmacy.phone,
      digestEmail: pharmacy.digestEmail,
      openingHours: pharmacy.openingHours,
      latitude: pharmacy.location.coordinates[1],
      longitude: pharmacy.location.coordinates[0],
      stockFinderOptIn: pharmacy.stockFinderOptIn,
      showPricesInFinder: pharmacy.showPricesInFinder,
      showExactQuantitiesInFinder: pharmacy.showExactQuantitiesInFinder,
      dailyDigestEnabled: pharmacy.dailyDigestEnabled,
      lastInventoryUpdatedAt: pharmacy.lastInventoryUpdatedAt.toISOString(),
    },
  });
}

export async function PUT(request: Request) {
  const { auth, error } = await requireAuth(['pharmacy_owner', 'admin']);
  if (error) return error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = PharmacyProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed.', details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const d = parsed.data;
  await connectDB();

  let pharmacy = await getManagedPharmacy(auth.userId);
  const isNew = !pharmacy;

  if (!pharmacy) {
    pharmacy = await Pharmacy.create({
      ownerUserId: auth.userId,
      name: d.name,
      ddaLicenseNumber: d.ddaLicenseNumber || undefined,
      address: d.address,
      district: d.district,
      phone: d.phone,
      digestEmail: d.digestEmail,
      openingHours: d.openingHours,
      location: {
        type: 'Point',
        coordinates: [d.longitude, d.latitude],
      },
      stockFinderOptIn: d.stockFinderOptIn,
      showPricesInFinder: d.showPricesInFinder,
      showExactQuantitiesInFinder: d.showExactQuantitiesInFinder,
      dailyDigestEnabled: d.dailyDigestEnabled,
    });

    await User.updateOne({ _id: auth.userId }, { $set: { pharmacyId: pharmacy._id } });
  } else {
    pharmacy.name = d.name;
    pharmacy.ddaLicenseNumber = d.ddaLicenseNumber || undefined;
    pharmacy.address = d.address;
    pharmacy.district = d.district;
    pharmacy.phone = d.phone;
    pharmacy.digestEmail = d.digestEmail;
    pharmacy.openingHours = d.openingHours;
    pharmacy.location = {
      type: 'Point',
      coordinates: [d.longitude, d.latitude],
    };
    pharmacy.stockFinderOptIn = d.stockFinderOptIn;
    pharmacy.showPricesInFinder = d.showPricesInFinder;
    pharmacy.showExactQuantitiesInFinder = d.showExactQuantitiesInFinder;
    pharmacy.dailyDigestEnabled = d.dailyDigestEnabled;
    await pharmacy.save();
  }

  await recordAudit({
    actorUserId: auth.userId,
    actorRole: auth.role,
    action: isNew ? 'pharmacy.profile.create' : 'pharmacy.profile.update',
    targetType: 'Pharmacy',
    targetId: pharmacy._id.toString(),
    ip: extractClientIp(request),
    metadata: { district: pharmacy.district, stockFinderOptIn: pharmacy.stockFinderOptIn },
  });

  return NextResponse.json(
    {
      pharmacy: {
        id: pharmacy._id.toString(),
        name: pharmacy.name,
        ddaLicenseNumber: pharmacy.ddaLicenseNumber || '',
        address: pharmacy.address,
        district: pharmacy.district,
        phone: pharmacy.phone,
        digestEmail: pharmacy.digestEmail,
        openingHours: pharmacy.openingHours,
        latitude: pharmacy.location.coordinates[1],
        longitude: pharmacy.location.coordinates[0],
        stockFinderOptIn: pharmacy.stockFinderOptIn,
        showPricesInFinder: pharmacy.showPricesInFinder,
        showExactQuantitiesInFinder: pharmacy.showExactQuantitiesInFinder,
        dailyDigestEnabled: pharmacy.dailyDigestEnabled,
        lastInventoryUpdatedAt: pharmacy.lastInventoryUpdatedAt.toISOString(),
      },
    },
    { status: isNew ? 201 : 200 }
  );
}
