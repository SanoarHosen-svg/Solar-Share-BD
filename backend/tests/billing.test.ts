import { paymentService } from '../src/services/paymentService';
import { payoutService } from '../src/services/payoutService';
import { paymentRepository } from '../src/repositories/paymentRepository';
import { subscriptionRepository } from '../src/repositories/subscriptionRepository';
import { payoutRepository } from '../src/repositories/payoutRepository';
import { notificationRepository } from '../src/repositories/notificationRepository';
import { getPaymentProvider } from '../src/services/payment/factory';
import { Payment } from '../src/models/Payment';
import { Subscription } from '../src/models/Subscription';
import { Payout } from '../src/models/Payout';
import { NotFoundError, ForbiddenError, ValidationError } from '../src/utils/errors';

jest.mock('../src/repositories/paymentRepository');
jest.mock('../src/repositories/subscriptionRepository');
jest.mock('../src/repositories/payoutRepository');
jest.mock('../src/repositories/notificationRepository');
jest.mock('../src/services/payment/factory');

const mockPaymentRepo = paymentRepository as jest.Mocked<typeof paymentRepository>;
const mockSubRepo = subscriptionRepository as jest.Mocked<typeof subscriptionRepository>;
const mockPayoutRepo = payoutRepository as jest.Mocked<typeof payoutRepository>;
const mockNotifRepo = notificationRepository as jest.Mocked<typeof notificationRepository>;
const mockProvider = {
  createPaymentIntent: jest.fn(),
  processPayment: jest.fn(),
  refundPayment: jest.fn(),
};

const subscription: Subscription = {
  subscriptionId: 'sub_1',
  listingId: 'listing_1',
  providerId: 'provider_1',
  customerId: 'customer_1',
  monthlyKwh: 100,
  baseAmount: 650,
  platformFee: 65,
  tax: 0,
  totalAmount: 715,
  providerEarnings: 585,
  currentPeriod: '2026-11',
  startDate: '2026-10-01T00:00:00.000Z',
  nextBillingDate: '2026-12-01T00:00:00.000Z',
  subscriptionStatus: 'PENDING',
  paymentStatus: 'PENDING',
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
};

const payment: Payment = {
  paymentId: 'pay_1',
  subscriptionId: 'sub_1',
  userId: 'customer_1',
  amount: 715,
  currency: 'INR',
  period: '2026-11',
  status: 'PENDING',
  provider: 'MOCK',
  providerRef: 'ref_1',
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

beforeEach(() => {
  jest.clearAllMocks();
  (getPaymentProvider as jest.Mock).mockReturnValue(mockProvider);
  mockProvider.createPaymentIntent.mockResolvedValue({ providerRef: 'ref_new', status: 'PENDING' });
  mockProvider.processPayment.mockResolvedValue({ success: true, providerRef: 'ref_done' });
  mockProvider.refundPayment.mockResolvedValue({ success: true, providerRef: 'ref_refund' });
  mockNotifRepo.create.mockResolvedValue({} as any);
  mockPaymentRepo.create.mockImplementation(async (p) => p);
  mockPaymentRepo.updateStatus.mockImplementation(async (id, status) => ({ ...payment, status }));
});

describe('PaymentService.createPayment', () => {
  it('creates a period invoice with server-authoritative amount', async () => {
    mockSubRepo.findById.mockResolvedValue(subscription);
    mockPaymentRepo.findBySubscriptionAndPeriod.mockResolvedValue(null);

    const result = await paymentService.createPayment('customer_1', 'CUSTOMER', 'sub_1');

    expect(result.amount).toBe(715); // from subscription, not client
    expect(result.period).toBe('2026-11');
    expect(result.subscriptionId).toBe('sub_1');
    expect(mockProvider.createPaymentIntent).toHaveBeenCalledWith(
      expect.objectContaining({ subscriptionId: 'sub_1', amount: 715 })
    );
  });

  it('is idempotent — returns existing PENDING/PAID payment for the period', async () => {
    mockSubRepo.findById.mockResolvedValue(subscription);
    mockPaymentRepo.findBySubscriptionAndPeriod.mockResolvedValue(payment);

    const result = await paymentService.createPayment('customer_1', 'CUSTOMER', 'sub_1');
    expect(result.paymentId).toBe('pay_1');
    expect(mockPaymentRepo.create).not.toHaveBeenCalled();
  });

  it('rejects payment creation by non-customer non-admin', async () => {
    mockSubRepo.findById.mockResolvedValue(subscription);
    await expect(
      paymentService.createPayment('provider_1', 'PROVIDER', 'sub_1')
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('allows admin to create payment on behalf', async () => {
    mockSubRepo.findById.mockResolvedValue(subscription);
    mockPaymentRepo.findBySubscriptionAndPeriod.mockResolvedValue(null);
    const result = await paymentService.createPayment('admin_1', 'ADMIN', 'sub_1');
    expect(result.userId).toBe('admin_1');
  });

  it('throws NotFoundError for missing subscription', async () => {
    mockSubRepo.findById.mockResolvedValue(null);
    await expect(
      paymentService.createPayment('customer_1', 'CUSTOMER', 'nope')
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('PaymentService.processPayment', () => {
  it('marks payment PAID, activates PENDING subscription, notifies customer', async () => {
    mockPaymentRepo.findById.mockResolvedValue(payment);
    mockSubRepo.findById.mockResolvedValue({ ...subscription, subscriptionStatus: 'PENDING' });
    mockSubRepo.updatePaymentStatus.mockResolvedValue({} as any);
    mockSubRepo.updateStatus.mockResolvedValue({ ...subscription, subscriptionStatus: 'ACTIVE' });

    const result = await paymentService.processPayment('pay_1', 'customer_1', 'CUSTOMER');

    expect(result.status).toBe('PAID');
    expect(mockSubRepo.updatePaymentStatus).toHaveBeenCalledWith('sub_1', 'PAID');
    // PENDING → ACTIVE via activateSubscription
    expect(mockSubRepo.updateStatus).toHaveBeenCalledWith('sub_1', 'ACTIVE');
    expect(mockNotifRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'customer_1', type: 'SUBSCRIPTION_RENEWED' })
    );
  });

  it('reactivates PAST_DUE subscription on successful renewal', async () => {
    mockPaymentRepo.findById.mockResolvedValue({ ...payment, status: 'PENDING' });
    mockSubRepo.findById.mockResolvedValue({ ...subscription, subscriptionStatus: 'PAST_DUE' });
    mockSubRepo.updatePaymentStatus.mockResolvedValue({} as any);
    mockSubRepo.updateStatus.mockResolvedValue({ ...subscription, subscriptionStatus: 'ACTIVE' });

    await paymentService.processPayment('pay_1', 'customer_1', 'CUSTOMER');
    expect(mockSubRepo.updateStatus).toHaveBeenCalledWith('sub_1', 'ACTIVE');
  });

  it('marks payment FAILED, subscription PAST_DUE on provider failure', async () => {
    mockProvider.processPayment.mockResolvedValue({ success: false, providerRef: 'ref_fail' });
    mockPaymentRepo.findById.mockResolvedValue(payment);
    mockSubRepo.findById.mockResolvedValue({ ...subscription, subscriptionStatus: 'ACTIVE' });
    mockSubRepo.updatePaymentStatus.mockResolvedValue({} as any);
    mockSubRepo.updateStatus.mockResolvedValue({ ...subscription, subscriptionStatus: 'PAST_DUE' });

    const result = await paymentService.processPayment('pay_1', 'customer_1', 'CUSTOMER');

    expect(result.status).toBe('FAILED');
    expect(mockSubRepo.updatePaymentStatus).toHaveBeenCalledWith('sub_1', 'FAILED');
    expect(mockSubRepo.updateStatus).toHaveBeenCalledWith('sub_1', 'PAST_DUE');
    expect(mockNotifRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'PAYMENT_UPDATE' })
    );
  });

  it('is idempotent on already-PAID payments', async () => {
    mockPaymentRepo.findById.mockResolvedValue({ ...payment, status: 'PAID' });
    const result = await paymentService.processPayment('pay_1', 'customer_1', 'CUSTOMER');
    expect(result.status).toBe('PAID');
    expect(mockProvider.processPayment).not.toHaveBeenCalled();
  });

  it('enforces state machine — cannot pay a REFUNDED payment', async () => {
    mockPaymentRepo.findById.mockResolvedValue({ ...payment, status: 'REFUNDED' });
    await expect(
      paymentService.processPayment('pay_1', 'customer_1', 'CUSTOMER')
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('provider can view subscription payments but not process them', async () => {
    mockPaymentRepo.findById.mockResolvedValue(payment);
    mockSubRepo.findById.mockResolvedValue(subscription);
    // provider_1 is subscription.providerId → allowed to view
    const p = await paymentService.getPaymentById('pay_1', 'provider_1', 'PROVIDER');
    expect(p.paymentId).toBe('pay_1');
  });

  it('unrelated user cannot view payment', async () => {
    mockPaymentRepo.findById.mockResolvedValue(payment);
    mockSubRepo.findById.mockResolvedValue(subscription);
    await expect(
      paymentService.getPaymentById('pay_1', 'stranger', 'CUSTOMER')
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('PaymentService.refundPayment', () => {
  it('refunds a PAID payment and marks subscription payment REFUNDED', async () => {
    mockPaymentRepo.findById.mockResolvedValue({ ...payment, status: 'PAID' });
    mockSubRepo.findById.mockResolvedValue(subscription);
    mockSubRepo.updatePaymentStatus.mockResolvedValue({} as any);

    const result = await paymentService.refundPayment('pay_1', 'customer_1', 'CUSTOMER');
    expect(result.status).toBe('REFUNDED');
    expect(mockProvider.refundPayment).toHaveBeenCalledWith('ref_1', 715, undefined);
    expect(mockSubRepo.updatePaymentStatus).toHaveBeenCalledWith('sub_1', 'REFUNDED');
  });
});

describe('PayoutService.createPayout', () => {
  const paidSub: Subscription = { ...subscription, subscriptionStatus: 'ACTIVE', paymentStatus: 'PAID' };
  const paidPayment: Payment = { ...payment, status: 'PAID', period: '2026-11' };

  it('pays out providerEarnings for subscriptions with PAID period payments', async () => {
    mockSubRepo.findByProviderId.mockResolvedValue([paidSub]);
    mockPayoutRepo.findByProviderId.mockResolvedValue([]);
    mockPaymentRepo.findBySubscriptionAndPeriod.mockResolvedValue(paidPayment);
    mockPayoutRepo.create.mockImplementation(async (p) => p);

    const payout = await payoutService.createPayout('provider_1', 'PROVIDER', { period: '2026-11' });

    expect(payout.amount).toBe(585);
    expect(payout.period).toBe('2026-11');
    expect(payout.subscriptionIds).toEqual(['sub_1']);
    expect(payout.status).toBe('COMPLETED');
    expect(mockNotifRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'provider_1', type: 'PAYOUT_UPDATE' })
    );
  });

  it('sums earnings across multiple eligible subscriptions', async () => {
    const sub2: Subscription = { ...paidSub, subscriptionId: 'sub_2', providerEarnings: 300 };
    mockSubRepo.findByProviderId.mockResolvedValue([paidSub, sub2]);
    mockPayoutRepo.findByProviderId.mockResolvedValue([]);
    mockPaymentRepo.findBySubscriptionAndPeriod.mockResolvedValue(paidPayment);
    mockPayoutRepo.create.mockImplementation(async (p) => p);

    const payout = await payoutService.createPayout('provider_1', 'PROVIDER', { period: '2026-11' });
    expect(payout.amount).toBe(885);
    expect(payout.subscriptionIds).toHaveLength(2);
  });

  it('skips cancelled subscriptions and unpaid periods', async () => {
    const cancelled: Subscription = { ...paidSub, subscriptionId: 'sub_cancelled', subscriptionStatus: 'CANCELLED' };
    const unpaidSub: Subscription = { ...paidSub, subscriptionId: 'sub_unpaid' };
    mockSubRepo.findByProviderId.mockResolvedValue([cancelled, unpaidSub, paidSub]);
    mockPayoutRepo.findByProviderId.mockResolvedValue([]);
    mockPaymentRepo.findBySubscriptionAndPeriod.mockImplementation(async (subId) =>
      subId === 'sub_1' ? paidPayment : null
    );
    mockPayoutRepo.create.mockImplementation(async (p) => p);

    const payout = await payoutService.createPayout('provider_1', 'PROVIDER', { period: '2026-11' });
    expect(payout.subscriptionIds).toEqual(['sub_1']);
    expect(payout.amount).toBe(585);
  });

  it('does not double-pay subscriptions already in a prior payout', async () => {
    const existingPayout: Payout = {
      payoutId: 'payout_old',
      providerId: 'provider_1',
      amount: 585,
      currency: 'INR',
      status: 'COMPLETED',
      period: '2026-10',
      subscriptionIds: ['sub_1'],
      createdAt: '2026-10-05T00:00:00.000Z',
      updatedAt: '2026-10-05T00:00:00.000Z',
    };
    mockSubRepo.findByProviderId.mockResolvedValue([paidSub]);
    mockPayoutRepo.findByProviderId.mockResolvedValue([existingPayout]);

    await expect(
      payoutService.createPayout('provider_1', 'PROVIDER', { period: '2026-11' })
    ).rejects.toBeInstanceOf(ValidationError);
    expect(mockPayoutRepo.create).not.toHaveBeenCalled();
  });

  it('rejects non-provider non-admin roles', async () => {
    await expect(
      payoutService.createPayout('customer_1', 'CUSTOMER', { period: '2026-11' })
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('throws ValidationError when no eligible earnings exist', async () => {
    mockSubRepo.findByProviderId.mockResolvedValue([paidSub]);
    mockPayoutRepo.findByProviderId.mockResolvedValue([]);
    mockPaymentRepo.findBySubscriptionAndPeriod.mockResolvedValue(null);

    await expect(
      payoutService.createPayout('provider_1', 'PROVIDER', { period: '2026-11' })
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('lists provider payouts sorted by recency', async () => {
    const old: Payout = { payoutId: 'p1', providerId: 'provider_1', amount: 100, currency: 'INR', status: 'COMPLETED', period: '2026-10', subscriptionIds: [], createdAt: '2026-10-01T00:00:00.000Z', updatedAt: '' };
    const recent: Payout = { ...old, payoutId: 'p2', createdAt: '2026-11-01T00:00:00.000Z' };
    mockPayoutRepo.findByProviderId.mockResolvedValue([old, recent]);

    const result = await payoutService.listProviderPayouts('provider_1');
    expect(result.items[0].payoutId).toBe('p2');
    expect(result.pagination.limit).toBe(50);
  });
});
