/**
 * Payment model — corresponds to solarshare-payments table.
 * Each payment covers one monthly billing period of a subscription.
 */

export type PaymentProviderStatus = 'PENDING' | 'PROCESSING' | 'PAID' | 'FAILED' | 'REFUNDED';
export type PaymentProvider = 'MOCK' | 'RAZORPAY' | 'STRIPE';

export interface Payment {
  paymentId: string;
  subscriptionId: string;
  userId: string;
  amount: number;
  currency: string;
  period: string; // YYYY-MM billing period this payment covers
  status: PaymentProviderStatus;
  provider: PaymentProvider;
  providerRef?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePaymentInput {
  subscriptionId: string;
  amount: number;
  currency?: string;
  period?: string;
}

/**
 * Payment provider interface — integration team can swap implementations.
 */
export interface IPaymentProvider {
  createPayment(amount: number, currency: string, metadata: Record<string, string>): Promise<{ providerRef: string; status: PaymentProviderStatus }>;
  confirmPayment(providerRef: string): Promise<{ status: PaymentProviderStatus }>;
  refundPayment(providerRef: string, amount: number): Promise<{ status: PaymentProviderStatus }>;
}
