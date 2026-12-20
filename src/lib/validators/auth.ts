import { z } from 'zod';

export const RegisterSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your full name').max(120),
  email: z.string().trim().email('Please enter a valid email address').max(160),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/(?=.*\d)(?=.*[a-z])(?=.*[A-Z])/, 'Include uppercase, lowercase, and a number'),
  phone: z.string().trim().max(25).optional(),
  role: z.enum(['patient', 'pharmacy_owner']).default('patient'),
  preferredLocale: z.enum(['en', 'ne']).default('en'),
  preferredCalendar: z.enum(['AD', 'BS']).default('AD'),
  consentAccepted: z.literal(true, {
    error: 'You must accept the privacy and non-medical-advice consent to continue.',
  }),
});

export const ConsentUpdateSchema = z.object({
  accepted: z.boolean(),
  preferredLocale: z.enum(['en', 'ne']).optional(),
  preferredCalendar: z.enum(['AD', 'BS']).optional(),
  notificationChannels: z.array(z.enum(['email', 'sms', 'viber', 'whatsapp'])).min(1).optional(),
});

export const DeleteAccountSchema = z.object({
  confirmPhrase: z.literal('DELETE MY ACCOUNT', {
    error: 'Type DELETE MY ACCOUNT exactly to confirm permanent deletion.',
  }),
});
