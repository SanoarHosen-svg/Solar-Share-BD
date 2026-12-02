import { z } from 'zod';

export const createSubscriptionSchema = z.object({
  listingId: z.string().min(1, 'Listing ID is required'),
  monthlyKwh: z.number().positive('Monthly energy share must be greater than 0'),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be in YYYY-MM-DD format')
    .optional(),
});

export const cancelSubscriptionSchema = z.object({
  reason: z.string().max(500).optional(),
});

export const processBillingSchema = z.object({
  asOf: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .optional(),
});

export type CreateSubscriptionParams = z.infer<typeof createSubscriptionSchema>;
export type CancelSubscriptionParams = z.infer<typeof cancelSubscriptionSchema>;
