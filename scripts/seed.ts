/**
 * Seeds MediRefill with realistic Nepal medicines, demo patient & family profiles,
 * and two Kathmandu Valley pharmacies with FEFO expiry & low-stock scenarios.
 *
 * Run: npm run seed
 */

import fs from 'node:fs';
if (fs.existsSync('.env.local') && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile('.env.local');
} else if (fs.existsSync('.env') && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile('.env');
}
import bcrypt from 'bcryptjs';
import { connectDB } from '../src/lib/db';
import {
  User,
  FamilyMember,
  MedicineCatalog,
  PatientMedicine,
  Pharmacy,
  InventoryItem,
  StockMovement,
} from '../src/models';
import { calculateRefillStatus } from '../src/lib/refill-calculator';

const DAY_MS = 86_400_000;

async function main() {
  await connectDB();
  console.log('Connected to MongoDB. Seeding MediRefill Nepal sample dataset...');

  // 1. Seed Nepal Medicine Catalog (common chronic & regular medicines)
  const catalogEntries = [
    {
      genericName: 'Amlodipine',
      brandNames: ['Amlod-5', 'Amlogard', 'Stamlo'],
      strength: '5 mg',
      form: 'tablet' as const,
      unit: 'tablets',
      isPrescriptionOnly: true,
      therapeuticCategory: 'Antihypertensive',
    },
    {
      genericName: 'Metformin Hydrochloride',
      brandNames: ['Glycomet 500', 'Metfor', 'Gluconorm'],
      strength: '500 mg',
      form: 'tablet' as const,
      unit: 'tablets',
      isPrescriptionOnly: true,
      therapeuticCategory: 'Antidiabetic',
    },
    {
      genericName: 'Levothyroxine Sodium',
      brandNames: ['Thyronorm 50', 'Eltroxin 50'],
      strength: '50 mcg',
      form: 'tablet' as const,
      unit: 'tablets',
      isPrescriptionOnly: true,
      therapeuticCategory: 'Thyroid Hormone',
    },
    {
      genericName: 'Atorvastatin',
      brandNames: ['Atorva 10', 'Lipitor', 'Storvas 10'],
      strength: '10 mg',
      form: 'tablet' as const,
      unit: 'tablets',
      isPrescriptionOnly: true,
      therapeuticCategory: 'Lipid Lowering',
    },
    {
      genericName: 'Losartan Potassium',
      brandNames: ['Losar 50', 'Repace 50'],
      strength: '50 mg',
      form: 'tablet' as const,
      unit: 'tablets',
      isPrescriptionOnly: true,
      therapeuticCategory: 'Antihypertensive',
    },
    {
      genericName: 'Salbutamol',
      brandNames: ['Asthalin Inhaler', 'Ventolin'],
      strength: '100 mcg/puff',
      form: 'inhaler' as const,
      unit: 'puffs',
      isPrescriptionOnly: true,
      therapeuticCategory: 'Bronchodilator',
    },
    {
      genericName: 'Paracetamol',
      brandNames: ['Cetamol', 'Niko', 'Flexon-P'],
      strength: '500 mg',
      form: 'tablet' as const,
      unit: 'tablets',
      isPrescriptionOnly: false,
      therapeuticCategory: 'Analgesic / Antipyretic',
    },
  ];

  for (const entry of catalogEntries) {
    await MedicineCatalog.updateOne(
      { genericName: entry.genericName, strength: entry.strength, form: entry.form },
      { $set: entry },
      { upsert: true }
    );
  }
  console.log(`Seeded ${catalogEntries.length} medicine catalog entries.`);

  // 2. Demo Patient Account (Suman Adhikari, managing medicines for self + mother)
  const demoPasswordHash = await bcrypt.hash('DemoPass123!', 12);
  let patientUser = await User.findOne({ email: 'patient@medirefill.com.np' });
  if (!patientUser) {
    patientUser = await User.create({
      email: 'patient@medirefill.com.np',
      passwordHash: demoPasswordHash,
      fullName: 'Suman Adhikari',
      phone: '+977-9841000001',
      role: 'patient',
      preferredLocale: 'en',
      preferredCalendar: 'BS',
      notificationChannels: ['email'],
      consent: { accepted: true, acceptedAt: new Date(), version: '2026-01' },
    });
  }

  let motherProfile = await FamilyMember.findOne({
    userId: patientUser._id,
    relation: 'parent',
  });
  if (!motherProfile) {
    motherProfile = await FamilyMember.create({
      userId: patientUser._id,
      name: 'Sita Adhikari (Aama)',
      relation: 'parent',
      dateOfBirthEncrypted: '1958-05-12',
      notesEncrypted: 'Regular morning blood pressure & thyroid checkup at TUTH',
    });
  }

  const existingMeds = await PatientMedicine.countDocuments({ userId: patientUser._id });
  if (existingMeds === 0) {
    const now = new Date();
    const twentyFiveDaysAgo = new Date(now.getTime() - 25 * DAY_MS);
    const calc1 = calculateRefillStatus({
      quantityOnHand: 30,
      dailyDose: 1,
      asOfDate: twentyFiveDaysAgo,
      now,
    });
    const calc2 = calculateRefillStatus({
      quantityOnHand: 30,
      dailyDose: 2,
      asOfDate: new Date(now.getTime() - 14 * DAY_MS),
      now,
    });

    await PatientMedicine.create([
      {
        userId: patientUser._id,
        familyMemberId: motherProfile._id,
        brandNameEncrypted: 'Amlod-5',
        genericNameEncrypted: 'Amlodipine',
        strength: '5 mg',
        unit: 'tablets',
        dosageScheduleEncrypted: '1 tablet every morning after breakfast',
        dailyDose: 1,
        quantityPerPack: 30,
        dateStarted: twentyFiveDaysAgo,
        quantityOnHand: 30,
        lastStockUpdateAt: twentyFiveDaysAgo,
        nextRefillDate: calc1.runsOutAt,
        reminderLeadDays: [7, 2],
        reminderChannels: ['email'],
        dailyDoseReminderEnabled: false,
      },
      {
        userId: patientUser._id,
        familyMemberId: motherProfile._id,
        brandNameEncrypted: 'Glycomet 500',
        genericNameEncrypted: 'Metformin Hydrochloride',
        strength: '500 mg',
        unit: 'tablets',
        dosageScheduleEncrypted: '1 tablet twice daily with meals',
        dailyDose: 2,
        quantityPerPack: 30,
        dateStarted: new Date(now.getTime() - 14 * DAY_MS),
        quantityOnHand: 30,
        lastStockUpdateAt: new Date(now.getTime() - 14 * DAY_MS),
        nextRefillDate: calc2.runsOutAt,
        reminderLeadDays: [7, 2],
        reminderChannels: ['email'],
        dailyDoseReminderEnabled: true,
        dailyDoseReminderTimes: ['08:00', '20:00'],
      },
    ]);
  }

  // 3. Demo Pharmacy Owner & 2 Sample Pharmacies (Kathmandu + Lalitpur)
  let pharmacyOwner = await User.findOne({ email: 'pharmacy@medirefill.com.np' });
  if (!pharmacyOwner) {
    pharmacyOwner = await User.create({
      email: 'pharmacy@medirefill.com.np',
      passwordHash: demoPasswordHash,
      fullName: 'Ramesh Shrestha',
      phone: '+977-9851000002',
      role: 'pharmacy_owner',
      preferredLocale: 'en',
      preferredCalendar: 'AD',
      notificationChannels: ['email'],
      consent: { accepted: true, acceptedAt: new Date(), version: '2026-01' },
    });
  }

  let ktmPharmacy = await Pharmacy.findOne({ ownerUserId: pharmacyOwner._id });
  if (!ktmPharmacy) {
    ktmPharmacy = await Pharmacy.create({
      ownerUserId: pharmacyOwner._id,
      name: 'Himalaya Care Pharmacy',
      ddaLicenseNumber: 'DDA-KTM-2081-0452',
      address: 'Maharajgunj Chowk, Ward 3',
      district: 'Kathmandu',
      phone: '+977-01-4412345',
      digestEmail: 'pharmacy@medirefill.com.np',
      openingHours: 'Sun-Sat 6:30 AM - 9:30 PM',
      location: { type: 'Point', coordinates: [85.3312, 27.7365] },
      stockFinderOptIn: true,
      showPricesInFinder: false,
      showExactQuantitiesInFinder: false,
      dailyDigestEnabled: true,
    });
    await User.updateOne({ _id: pharmacyOwner._id }, { $set: { pharmacyId: ktmPharmacy._id } });
  }

  const existingInv = await InventoryItem.countDocuments({ pharmacyId: ktmPharmacy._id });
  if (existingInv === 0) {
    const now = Date.now();
    const batches = await InventoryItem.create([
      {
        pharmacyId: ktmPharmacy._id,
        medicineName: 'Amlod-5',
        genericName: 'Amlodipine',
        strength: '5 mg',
        form: 'tablet',
        batchNumber: 'AML-2401',
        quantity: 14,
        lowStockThreshold: 20,
        purchasePrice: 4.5,
        sellingPrice: 6.0,
        mrp: 6.5,
        manufactureDate: new Date(now - 700 * DAY_MS),
        expiryDate: new Date(now + 18 * DAY_MS), // Expiring within 30d + low stock
        supplier: 'Deurali-Janta Pharmaceuticals',
      },
      {
        pharmacyId: ktmPharmacy._id,
        medicineName: 'Glycomet 500',
        genericName: 'Metformin Hydrochloride',
        strength: '500 mg',
        form: 'tablet',
        batchNumber: 'GLY-2309',
        quantity: 6,
        lowStockThreshold: 15,
        purchasePrice: 3.0,
        sellingPrice: 4.2,
        mrp: 4.5,
        manufactureDate: new Date(now - 800 * DAY_MS),
        expiryDate: new Date(now - 10 * DAY_MS), // Already expired -> DO NOT SELL
        supplier: 'Kathmandu Medico Distributors',
      },
      {
        pharmacyId: ktmPharmacy._id,
        medicineName: 'Thyronorm 50',
        genericName: 'Levothyroxine Sodium',
        strength: '50 mcg',
        form: 'tablet',
        batchNumber: 'THY-2504',
        quantity: 95,
        lowStockThreshold: 25,
        purchasePrice: 120,
        sellingPrice: 155,
        mrp: 165,
        manufactureDate: new Date(now - 200 * DAY_MS),
        expiryDate: new Date(now + 52 * DAY_MS), // Expiring 31-60d
        supplier: 'Nepal Pharma Supply',
      },
      {
        pharmacyId: ktmPharmacy._id,
        medicineName: 'Atorva 10',
        genericName: 'Atorvastatin',
        strength: '10 mg',
        form: 'tablet',
        batchNumber: 'ATR-2510',
        quantity: 220,
        lowStockThreshold: 30,
        purchasePrice: 8.0,
        sellingPrice: 11.0,
        mrp: 12.0,
        manufactureDate: new Date(now - 100 * DAY_MS),
        expiryDate: new Date(now + 410 * DAY_MS), // Safe
        supplier: 'Lomus Pharmaceuticals',
      },
    ]);

    await StockMovement.create(
      batches.map((b) => ({
        pharmacyId: ktmPharmacy!._id,
        inventoryItemId: b._id,
        performedByUserId: pharmacyOwner!._id,
        medicineNameSnapshot: b.medicineName,
        batchNumberSnapshot: b.batchNumber,
        type: 'purchased',
        quantityDelta: b.quantity,
        quantityBefore: 0,
        quantityAfter: b.quantity,
        unitPrice: b.purchasePrice,
        reason: 'Seed initial inventory',
      }))
    );
  }

  console.log('Seed complete.');
  console.log('Demo Patient:  patient@medirefill.com.np / DemoPass123!');
  console.log('Demo Pharmacy: pharmacy@medirefill.com.np / DemoPass123!');
  process.exit(0);
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
