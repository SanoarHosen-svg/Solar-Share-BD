import { subscriptionService, ESTIMATED_MONTHLY_KWH_PER_KW } from '../src/services/subscriptionService';
import { subscriptionRepository } from '../src/repositories/subscriptionRepository';
import { solarRepository } from '../src/repositories/solarRepository';
import { paymentRepository } from '../src/repositories/paymentRepository';
import { notificationRepository } from '../src/repositories/notificationRepository';
import { getPaymentProvider } from '../src/services/payment/factory';
import { Subscription } from '../src/models/Subscription';
import { SolarListing } from '../src/models/SolarListing';
import { Payment } from '../src/models/Payment';
import { NotFoundError, ForbiddenError, ValidationError, ConflictError } from '../src/utils/errors';

jest.mock('../src/repositories/subscriptionRepository');
jest.mock('../src/repositories/solarRepository');
jest.mock('../src/repositories/paymentRepository');
jest.mock('../src/repositories/notificationRepository');
jest.mock('../src/services/payment/factory');

const mockSubRepo = subscriptionRepository as jest.Mocked<typeof subscriptionRepository>;
const mockSolarRepo = solarRepository as jest.Mocked<typeof solarRepository>;
const mockPaymentRepo = paymentRepository as jest.Mocked<typeof paymentRepository>;
const mockNotifRepo = notificationRepository as jest.Mocked<typeof notificationRepository>;
const mockProvider = { createPaymentIntent: jest.fn(), processPayment: jest.fn(), refundPayment: jest.fn() };

const listing: SolarListing = {
  listingId: 'listing_1',
  providerId: 'provider_1',
  title: 'Rooftop Solar',
  description: 'Test solar listing',
  address: '12 Main St',
  area: 'Indiranagar',
  city: 'Bengaluru',
  latitude: 12.97,
  longitude: 77.64,
  systemType: 'ROOFTOP',
  capacityKw: 5,
  pricePerKwh: 6.5,
  features: [],
  photos: [],
  cancellationPolicy: 'MODERATE',
  rating: 0,
  reviewCount: 0,
  status: 'ACTIVE',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const makeSubscription = (overrides: Partial<Subscription> = {}): Subscription => ({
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
  subscriptionStatus: 'ACTIVE',
  paymentStatus: 'PAID',
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
  ...overrides,
});

const paidPayment: Payment = {
  paymentId: 'pay_1',
  subscriptionId: 'sub_1',
  userId: 'customer_1',
  amount: 715,
  currency: 'INR',
  period: '2026-11',
  status: 'PAID',
  provider: 'MOCK',
  providerRef: 'ref_1',
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

beforeEach(() => {
  jest.clearAllMocks();
  (getPaymentProvider as jest.Mock).mockReturnValue(mockProvider);
  mockProvider.createPaymentIntent.mockResolvedValue({ providerRef: 'ref_new', status: 'PENDING' });
  mockProvider.refundPayment.mockResolvedValue({ status: 'REFUNDED', providerRef: 'ref_refund' });
  mockNotifRepo.create.mockResolvedValue({} as any);
});

describe('SubscriptionService.createSubscription', () => {
  it('creates a subscription with monthly pricing and first invoice', async () => {
    mockSolarRepo.findById.mockResolvedValue(listing);
    mockSubRepo.findByListingId.mockResolvedValue([]);
    mockSubRepo.create.mockImplementation(async (s) => s);
    mockPaymentRepo.findBySubscriptionAndPeriod.mockResolvedValue(null);
    mockPaymentRepo.create.mockImplementation(async (p) => p);

    const sub = await subscriptionService.createSubscription('customer_1', {
      listingId: 'listing_1',
      monthlyKwh: 100,
    });

    expect(sub.subscriptionId).toMatch(/^sub_/);
    expect(sub.monthlyKwh).toBe(100);
    // 100 kWh * ₹6.5 = ₹650 base; 10% fee = ₹65; total ₹715
    expect(sub.baseAmount).toBe(650);
    expect(sub.platformFee).toBe(65);
    expect(sub.totalAmount).toBe(715);
    expect(sub.providerEarnings).toBe(585);
    expect(sub.subscriptionStatus).toBe('PENDING');
    expect(sub.paymentStatus).toBe('PENDING');
    expect(sub.currentPeriod).toMatch(/^\d{4}-\d{2}$/);
    expect(sub.nextBillingDate > sub.startDate).toBe(true);

    // First monthly invoice created
    expect(mockPaymentRepo.create).toHaveBeenCalledTimes(1);
    const payment = mockPaymentRepo.create.mock.calls[0][0];
    expect(payment.subscriptionId).toBe(sub.subscriptionId);
    expect(payment.amount).toBe(715);
    expect(payment.period).toBe(sub.currentPeriod);
    expect(payment.status).toBe('PENDING');

    // Both parties notified
    expect(mockNotifRepo.create).toHaveBeenCalledTimes(2);
  });

  it('uses flat monthlyPrice when the listing defines one', async () => {
    mockSolarRepo.findById.mockResolvedValue({ ...listing, monthlyPrice: 1200 });
    mockSubRepo.findByListingId.mockResolvedValue([]);
    mockSubRepo.create.mockImplementation(async (s) => s);
    mockPaymentRepo.findBySubscriptionAndPeriod.mockResolvedValue(null);
    mockPaymentRepo.create.mockImplementation(async (p) => p);

    const sub = await subscriptionService.createSubscription('customer_1', {
      listingId: 'listing_1',
      monthlyKwh: 100,
    });

    expect(sub.baseAmount).toBe(1200);
    expect(sub.totalAmount).toBe(1320);
  });

  it('rejects when listing does not exist', async () => {
    mockSolarRepo.findById.mockResolvedValue(null);
    await expect(
      subscriptionService.createSubscription('customer_1', { listingId: 'nope', monthlyKwh: 10 })
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('rejects when listing is inactive', async () => {
    mockSolarRepo.findById.mockResolvedValue({ ...listing, status: 'INACTIVE' });
    await expect(
      subscriptionService.createSubscription('customer_1', { listingId: 'listing_1', monthlyKwh: 10 })
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('rejects non-positive monthlyKwh', async () => {
    mockSolarRepo.findById.mockResolvedValue(listing);
    mockSubRepo.findByListingId.mockResolvedValue([]);
    await expect(
      subscriptionService.createSubscription('customer_1', { listingId: 'listing_1', monthlyKwh: 0 })
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('rejects when shared capacity is exhausted', async () => {
    mockSolarRepo.findById.mockResolvedValue(listing); // 5 kW * 120 = 600 kWh max
    const existing = [
      makeSubscription({ subscriptionId: 'sub_a', customerId: 'customer_9', monthlyKwh: 550, subscriptionStatus: 'ACTIVE' }),
    ];
    mockSubRepo.findByListingId.mockResolvedValue(existing);

    await expect(
      subscriptionService.createSubscription('customer_1', { listingId: 'listing_1', monthlyKwh: 100 })
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('allows subscription up to estimated capacity', async () => {
    mockSolarRepo.findById.mockResolvedValue(listing);
    mockSubRepo.findByListingId.mockResolvedValue([
      makeSubscription({ subscriptionId: 'sub_a', customerId: 'customer_9', monthlyKwh: 500, subscriptionStatus: 'ACTIVE' }),
    ]);
    mockSubRepo.create.mockImplementation(async (s) => s);
    mockPaymentRepo.findBySubscriptionAndPeriod.mockResolvedValue(null);
    mockPaymentRepo.create.mockImplementation(async (p) => p);

    const sub = await subscriptionService.createSubscription('customer_1', {
      listingId: 'listing_1',
      monthlyKwh: 100,
    });
    expect(sub.monthlyKwh).toBe(100);
    expect(ESTIMATED_MONTHLY_KWH_PER_KW).toBe(120);
  });

  it('rejects duplicate active subscription for same customer+listing', async () => {
    mockSolarRepo.findById.mockResolvedValue(listing);
    mockSubRepo.findByListingId.mockResolvedValue([
      makeSubscription({ subscriptionId: 'sub_dup', customerId: 'customer_1', subscriptionStatus: 'ACTIVE' }),
    ]);

    await expect(
      subscriptionService.createSubscription('customer_1', { listingId: 'listing_1', monthlyKwh: 50 })
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('allows re-subscribe after cancellation', async () => {
    mockSolarRepo.findById.mockResolvedValue(listing);
    mockSubRepo.findByListingId.mockResolvedValue([
      makeSubscription({ subscriptionId: 'sub_old', customerId: 'customer_1', subscriptionStatus: 'CANCELLED' }),
    ]);
    mockSubRepo.create.mockImplementation(async (s) => s);
    mockPaymentRepo.findBySubscriptionAndPeriod.mockResolvedValue(null);
    mockPaymentRepo.create.mockImplementation(async (p) => p);

    const sub = await subscriptionService.createSubscription('customer_1', {
      listingId: 'listing_1',
      monthlyKwh: 50,
    });
    expect(sub.subscriptionStatus).toBe('PENDING');
  });
});

describe('SubscriptionService.getSubscriptionById', () => {
  it('returns subscription for customer, provider, or admin', async () => {
    const sub = makeSubscription();
    mockSubRepo.findById.mockResolvedValue(sub);

    await expect(subscriptionService.getSubscriptionById('sub_1', 'customer_1', 'CUSTOMER')).resolves.toBe(sub);
    await expect(subscriptionService.getSubscriptionById('sub_1', 'provider_1', 'PROVIDER')).resolves.toBe(sub);
    await expect(subscriptionService.getSubscriptionById('sub_1', 'admin_1', 'ADMIN')).resolves.toBe(sub);
  });

  it('throws NotFoundError for missing subscription', async () => {
    mockSubRepo.findById.mockResolvedValue(null);
    await expect(subscriptionService.getSubscriptionById('nope', 'u', 'ADMIN')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('throws ForbiddenError for unrelated user', async () => {
    mockSubRepo.findById.mockResolvedValue(makeSubscription());
    await expect(subscriptionService.getSubscriptionById('sub_1', 'stranger', 'CUSTOMER')).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('SubscriptionService.listUserSubscriptions', () => {
  it('lists by customerId for CUSTOMER role', async () => {
    const subs = [makeSubscription(), makeSubscription({ subscriptionId: 'sub_2' })];
    mockSubRepo.findByCustomerId.mockResolvedValue(subs);
    const result = await subscriptionService.listUserSubscriptions('customer_1', 'CUSTOMER');
    expect(mockSubRepo.findByCustomerId).toHaveBeenCalledWith('customer_1');
    expect(result.items).toHaveLength(2);
  });

  it('lists by providerId for PROVIDER role', async () => {
    mockSubRepo.findByProviderId.mockResolvedValue([makeSubscription()]);
    const result = await subscriptionService.listUserSubscriptions('provider_1', 'PROVIDER');
    expect(mockSubRepo.findByProviderId).toHaveBeenCalledWith('provider_1');
    expect(result.items).toHaveLength(1);
  });

  it('filters by status', async () => {
    mockSubRepo.findByCustomerId.mockResolvedValue([
      makeSubscription({ subscriptionStatus: 'ACTIVE' }),
      makeSubscription({ subscriptionId: 'sub_2', subscriptionStatus: 'CANCELLED' }),
    ]);
    const result = await subscriptionService.listUserSubscriptions('customer_1', 'CUSTOMER', 'ACTIVE');
    expect(result.items).toHaveLength(1);
    expect(result.items[0].subscriptionStatus).toBe('ACTIVE');
  });
});

describe('SubscriptionService.cancelSubscription', () => {
  it('cancels and refunds paid current-period payment', async () => {
    const sub = makeSubscription();
    mockSubRepo.findById.mockResolvedValue(sub);
    mockPaymentRepo.findBySubscriptionAndPeriod.mockResolvedValue(paidPayment);
    mockSubRepo.updateStatus.mockImplementation(async (id, status) => makeSubscription({ subscriptionStatus: status }));

    const result = await subscriptionService.cancelSubscription('sub_1', 'customer_1', 'CUSTOMER', { reason: 'Moving' });

    expect(result.subscriptionStatus).toBe('CANCELLED');
    expect(result.refundAmount).toBe(715);
    expect(mockProvider.refundPayment).toHaveBeenCalledWith('ref_1', 715);
    expect(mockPaymentRepo.updateStatus).toHaveBeenCalledWith('pay_1', 'REFUNDED');
    expect(mockSubRepo.updateStatus).toHaveBeenCalledWith('sub_1', 'CANCELLED', expect.objectContaining({ reason: 'Moving' }));
    expect(mockNotifRepo.create).toHaveBeenCalled();
  });

  it('cancels without refund when period unpaid', async () => {
    const sub = makeSubscription({ paymentStatus: 'PENDING' });
    mockSubRepo.findById.mockResolvedValue(sub);
    mockPaymentRepo.findBySubscriptionAndPeriod.mockResolvedValue({ ...paidPayment, status: 'PENDING' });
    mockSubRepo.updateStatus.mockImplementation(async (id, status) => makeSubscription({ subscriptionStatus: status }));

    const result = await subscriptionService.cancelSubscription('sub_1', 'provider_1', 'PROVIDER');
    expect(result.refundAmount).toBe(0);
    expect(mockProvider.refundPayment).not.toHaveBeenCalled();
  });

  it('rejects cancellation by unrelated user', async () => {
    mockSubRepo.findById.mockResolvedValue(makeSubscription());
    await expect(
      subscriptionService.cancelSubscription('sub_1', 'stranger', 'CUSTOMER')
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('rejects cancelling an already-cancelled subscription', async () => {
    mockSubRepo.findById.mockResolvedValue(makeSubscription({ subscriptionStatus: 'CANCELLED' }));
    await expect(
      subscriptionService.cancelSubscription('sub_1', 'customer_1', 'CUSTOMER')
    ).rejects.toBeInstanceOf(ValidationError);
  });
});

describe('SubscriptionService.processDueBilling', () => {
  it('generates invoices for due subscriptions and marks them PAST_DUE', async () => {
    const due = makeSubscription({
      subscriptionId: 'sub_due',
      subscriptionStatus: 'ACTIVE',
      nextBillingDate: '2026-11-15T00:00:00.000Z',
      currentPeriod: '2026-10',
    });
    mockSubRepo.findDueForBilling.mockResolvedValue([due]);
    mockPaymentRepo.findBySubscriptionAndPeriod.mockResolvedValue(null);
    mockPaymentRepo.create.mockImplementation(async (p) => p);
    mockSubRepo.updateBilling.mockResolvedValue(due);

    const result = await subscriptionService.processDueBilling('2026-11-20');

    expect(result.processed).toBe(1);
    expect(result.subscriptionIds).toEqual(['sub_due']);
    // Payment created for period 2026-11 (month of nextBillingDate)
    expect(mockPaymentRepo.create).toHaveBeenCalledTimes(1);
    const payment = mockPaymentRepo.create.mock.calls[0][0];
    expect(payment.period).toBe('2026-11');
    // Subscription advanced to next period, marked PAST_DUE awaiting payment
    expect(mockSubRepo.updateBilling).toHaveBeenCalledWith(
      'sub_due',
      expect.objectContaining({
        currentPeriod: '2026-11',
        paymentStatus: 'PENDING',
        subscriptionStatus: 'PAST_DUE',
      })
    );
    const billing = mockSubRepo.updateBilling.mock.calls[0][1];
    expect(billing.nextBillingDate! > due.nextBillingDate).toBe(true);
  });

  it('is idempotent — skips periods that already have an invoice', async () => {
    const due = makeSubscription({
      subscriptionId: 'sub_due',
      subscriptionStatus: 'ACTIVE',
      nextBillingDate: '2026-11-15T00:00:00.000Z',
      currentPeriod: '2026-10',
    });
    mockSubRepo.findDueForBilling.mockResolvedValue([due]);
    mockPaymentRepo.findBySubscriptionAndPeriod.mockResolvedValue(paidPayment);
    mockSubRepo.updateBilling.mockResolvedValue(due);

    const result = await subscriptionService.processDueBilling('2026-11-20');

    expect(result.processed).toBe(0);
    expect(mockPaymentRepo.create).not.toHaveBeenCalled();
    // Still advances the billing date
    expect(mockSubRepo.updateBilling).toHaveBeenCalled();
  });

  it('returns zero when nothing is due', async () => {
    mockSubRepo.findDueForBilling.mockResolvedValue([]);
    const result = await subscriptionService.processDueBilling('2026-11-20');
    expect(result).toEqual({ processed: 0, subscriptionIds: [] });
  });
});

describe('SubscriptionService.activateSubscription / markPastDue', () => {
  it('activates PENDING subscriptions only', async () => {
    mockSubRepo.findById.mockResolvedValue(makeSubscription({ subscriptionStatus: 'PENDING' }));
    mockSubRepo.updateStatus.mockResolvedValue(makeSubscription({ subscriptionStatus: 'ACTIVE' }));

    const result = await subscriptionService.activateSubscription('sub_1');
    expect(mockSubRepo.updateStatus).toHaveBeenCalledWith('sub_1', 'ACTIVE');
    expect(result?.subscriptionStatus).toBe('ACTIVE');
  });

  it('does not re-activate already active subscription', async () => {
    mockSubRepo.findById.mockResolvedValue(makeSubscription({ subscriptionStatus: 'ACTIVE' }));
    await subscriptionService.activateSubscription('sub_1');
    expect(mockSubRepo.updateStatus).not.toHaveBeenCalled();
  });

  it('marks ACTIVE subscription PAST_DUE on payment failure', async () => {
    mockSubRepo.findById.mockResolvedValue(makeSubscription({ subscriptionStatus: 'ACTIVE' }));
    mockSubRepo.updateStatus.mockResolvedValue(makeSubscription({ subscriptionStatus: 'PAST_DUE' }));

    const result = await subscriptionService.markPastDue('sub_1');
    expect(mockSubRepo.updateStatus).toHaveBeenCalledWith('sub_1', 'PAST_DUE');
    expect(result?.subscriptionStatus).toBe('PAST_DUE');
  });
});
