/**
 * Subscription model — corresponds to solarshare-subscriptions table.
 * A customer's monthly solar energy share subscription with recurring billing.
 */

export type SubscriptionStatus =
  | 'PENDING'
  | 'ACTIVE'
  | 'PAST_DUE'
  | 'CANCELLED'
  | 'DISPUTED';
export type PaymentStatus = 'PENDING' | 'PROCESSING' | 'PAID' | 'FAILED' | 'REFUNDED';

export interface Subscription {
  subscriptionId: string;
  listingId: string;
  providerId: string;
  customerId: string;
  listingTitle?: string;
  listingAddress?: string;
  monthlyKwh: number;
  baseAmount: number;
  platformFee: number;
  tax: number;
  totalAmount: number;
  providerEarnings: number;
  currentPeriod: string; // YYYY-MM of the current billing period
  startDate: string; // ISO date the subscription begins
  nextBillingDate: string; // ISO date of the next monthly charge
  subscriptionStatus: SubscriptionStatus;
  paymentStatus: PaymentStatus;
  cancellationReason?: string;
  cancelledBy?: string;
  cancelledAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSubscriptionInput {
  listingId: string;
  monthlyKwh: number;
  startDate?: string; // YYYY-MM-DD, defaults to today
}

export interface CancelSubscriptionInput {
  reason?: string;
}

/**
 * Valid subscription status transitions.
 */
export const VALID_SUBSCRIPTION_TRANSITIONS: Record<SubscriptionStatus, SubscriptionStatus[]> = {
  PENDING: ['ACTIVE', 'CANCELLED'],
  ACTIVE: ['PAST_DUE', 'CANCELLED', 'DISPUTED'],
  PAST_DUE: ['ACTIVE', 'CANCELLED', 'DISPUTED'],
  CANCELLED: [],
  DISPUTED: ['ACTIVE', 'CANCELLED'],
};
