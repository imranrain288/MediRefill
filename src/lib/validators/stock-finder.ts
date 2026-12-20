import { z } from 'zod';

export const StockFinderQuerySchema = z.object({
  q: z.string().trim().min(2, 'Enter at least 2 characters').max(120),
  district: z.string().trim().max(80).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().min(1).max(100).default(15),
});

export const StockNotifySubscribeSchema = z.object({
  medicineQuery: z.string().trim().min(2).max(120),
  district: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
});
