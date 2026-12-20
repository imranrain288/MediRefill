import { z } from 'zod';

export const PharmacyProfileSchema = z.object({
  name: z.string().trim().min(2).max(160),
  ddaLicenseNumber: z.string().trim().max(60).optional().default(''),
  address: z.string().trim().min(3).max(240),
  district: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(7).max(30),
  digestEmail: z.string().trim().email(),
  openingHours: z.string().trim().min(3).max(120),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  stockFinderOptIn: z.boolean().default(false),
  showPricesInFinder: z.boolean().default(false),
  showExactQuantitiesInFinder: z.boolean().default(false),
  dailyDigestEnabled: z.boolean().default(true),
});

export const InventoryItemCreateSchema = z
  .object({
    catalogId: z.string().trim().optional().nullable(),
    medicineName: z.string().trim().min(1).max(140),
    genericName: z.string().trim().min(1).max(140),
    strength: z.string().trim().max(60).optional().default(''),
    form: z
      .enum(['tablet', 'capsule', 'syrup', 'inhaler', 'injection', 'drops', 'ointment', 'powder', 'other'])
      .default('tablet'),
    batchNumber: z.string().trim().min(1).max(60),
    quantity: z.coerce.number().min(0).max(1_000_000),
    lowStockThreshold: z.coerce.number().min(0).max(100_000).default(20),
    purchasePrice: z.coerce.number().min(0),
    sellingPrice: z.coerce.number().min(0),
    mrp: z.coerce.number().min(0),
    manufactureDate: z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'Invalid manufacture date'),
    expiryDate: z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'Invalid expiry date'),
    supplier: z.string().trim().min(1).max(160),
  })
  .refine((data) => Date.parse(data.expiryDate) > Date.parse(data.manufactureDate), {
    message: 'Expiry date must be after manufacture date.',
    path: ['expiryDate'],
  });

export const InventoryItemUpdateSchema = z.object({
  medicineName: z.string().trim().min(1).max(140).optional(),
  genericName: z.string().trim().min(1).max(140).optional(),
  strength: z.string().trim().max(60).optional(),
  form: z
    .enum(['tablet', 'capsule', 'syrup', 'inhaler', 'injection', 'drops', 'ointment', 'powder', 'other'])
    .optional(),
  batchNumber: z.string().trim().min(1).max(60).optional(),
  quantity: z.coerce.number().min(0).max(1_000_000).optional(),
  lowStockThreshold: z.coerce.number().min(0).max(100_000).optional(),
  purchasePrice: z.coerce.number().min(0).optional(),
  sellingPrice: z.coerce.number().min(0).optional(),
  mrp: z.coerce.number().min(0).optional(),
  manufactureDate: z.string().refine((s) => !Number.isNaN(Date.parse(s))).optional(),
  expiryDate: z.string().refine((s) => !Number.isNaN(Date.parse(s))).optional(),
  supplier: z.string().trim().min(1).max(160).optional(),
});

export const StockMovementCreateSchema = z.object({
  inventoryItemId: z.string().trim().min(1),
  type: z.enum(['sold', 'purchased', 'adjusted', 'expired_discarded']),
  quantity: z.coerce.number().positive('Quantity must be greater than 0'),
  direction: z.enum(['increase', 'decrease']).optional(), // used when type === 'adjusted'
  unitPrice: z.coerce.number().min(0).optional(),
  reason: z.string().trim().max(240).optional(),
});
