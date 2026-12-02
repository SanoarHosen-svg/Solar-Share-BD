import { z } from 'zod';

export const searchSolarSchema = z.object({
  area: z.string().optional(),
  city: z.string().optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radius: z.coerce.number().positive().default(5).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  systemType: z.enum(['ROOFTOP', 'GROUND_MOUNT', 'COMMUNITY']).optional(),
  minCapacityKw: z.coerce.number().min(0).optional(),
  maxCapacityKw: z.coerce.number().min(0).optional(),
  features: z.string().optional(), // Comma-separated
  rating: z.coerce.number().min(0).max(5).optional(),
  sortBy: z.enum(['price', 'rating', 'distance']).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20).optional(),
  nextToken: z.string().optional(),
  providerId: z.string().optional(),
});

export type SearchSolarParams = z.infer<typeof searchSolarSchema>;
