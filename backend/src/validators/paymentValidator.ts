import { z } from 'zod';

export const createPaymentSchema = z.object({
  subscriptionId: z.string().min(1, 'Subscription ID is required'),
  amount: z.number().positive().optional(), // Ignored by backend (server uses subscription.totalAmount)
  currency: z.string().default('BDT').optional(),
  period: z.string().regex(/^\d{4}-\d{2}$/, 'Period must be in YYYY-MM format').optional(),
});

export const processPaymentSchema = z.object({
  providerRef: z.string().optional(),
  force_failure: z.string().optional(),
  failure_reason: z.string().optional(),
});

export type CreatePaymentBody = z.infer<typeof createPaymentSchema>;
