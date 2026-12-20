import { z } from 'zod';

export const FamilyMemberCreateSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  relation: z.enum(['self', 'parent', 'child', 'spouse', 'grandparent', 'other']),
  dateOfBirth: z.string().trim().max(20).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
});

export const PatientMedicineCreateSchema = z.object({
  familyMemberId: z.string().trim().optional().nullable(),
  catalogId: z.string().trim().optional().nullable(),
  brandName: z.string().trim().min(1, 'Brand name is required').max(140),
  genericName: z.string().trim().min(1, 'Generic name is required').max(140),
  strength: z.string().trim().min(1, 'Strength is required').max(60),
  unit: z.string().trim().min(1).max(30).default('tablets'),
  dosageSchedule: z.string().trim().min(1, 'Dosage schedule is required').max(160),
  dailyDose: z.coerce.number().min(0.05).max(100),
  quantityPerPack: z.coerce.number().min(1).max(2000),
  dateStarted: z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'Invalid start date'),
  quantityOnHand: z.coerce.number().min(0).max(10000),
  reminderLeadDays: z.array(z.coerce.number().int().min(1).max(60)).min(1).max(5).default([7, 2]),
  reminderChannels: z
    .array(z.enum(['email', 'sms', 'viber', 'whatsapp']))
    .min(1)
    .default(['email']),
  dailyDoseReminderEnabled: z.boolean().default(false),
  dailyDoseReminderTimes: z
    .array(z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:mm format'))
    .max(6)
    .default(['08:00']),
  notes: z.string().trim().max(500).optional().default(''),
});

export const PatientMedicineUpdateSchema = PatientMedicineCreateSchema.partial().extend({
  active: z.boolean().optional(),
});

export const MarkRefilledSchema = z.object({
  quantityAdded: z.coerce.number().min(0.5, 'Quantity added must be positive').max(5000),
  refilledAt: z
    .string()
    .refine((s) => !Number.isNaN(Date.parse(s)), 'Invalid refill date')
    .optional(),
  notes: z.string().trim().max(300).optional().default(''),
});
