/**
 * Payout model — corresponds to solarshare-payouts table.
 * Monthly earnings payout from the platform to a provider.
 */

export type PayoutStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export interface Payout {
  payoutId: string;
  providerId: string;
  amount: number;
  currency: string;
  status: PayoutStatus;
  period: string; // e.g., '2026-09'
  subscriptionIds: string[];
  createdAt: string;
  updatedAt: string;
}
