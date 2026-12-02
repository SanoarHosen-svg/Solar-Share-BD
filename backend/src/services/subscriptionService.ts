import { randomUUID as uuidv4 } from 'node:crypto';
import { subscriptionRepository } from '../repositories/subscriptionRepository';
import { solarRepository } from '../repositories/solarRepository';
import { paymentRepository } from '../repositories/paymentRepository';
import { notificationRepository } from '../repositories/notificationRepository';
import { Subscription, SubscriptionStatus } from '../models/Subscription';
import { Payment } from '../models/Payment';
import { CreateSubscriptionParams, CancelSubscriptionParams } from '../validators/subscriptionValidator';
import { NotFoundError, ForbiddenError, ValidationError, ConflictError } from '../utils/errors';
import { calculateMonthlyPrice } from '../utils/pricing';
import { getPaymentProvider } from './payment/factory';

/**
 * Estimated monthly energy yield per kW of installed solar capacity.
 * Used to cap the total shared capacity of a listing.
 */
export const ESTIMATED_MONTHLY_KWH_PER_KW = 120;

function currentPeriodOf(dateIso: string): string {
  return dateIso.substring(0, 7);
}

function addOneMonth(dateIso: string): string {
  const d = new Date(dateIso);
  d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString();
}

export class SubscriptionService {
  /**
   * Create a new monthly solar energy share subscription.
   * Generates the first monthly invoice (payment) for the current period.
   */
  async createSubscription(customerId: string, input: CreateSubscriptionParams): Promise<Subscription> {
    const listing = await solarRepository.findById(input.listingId);
    if (!listing || listing.status === 'DELETED') {
      throw new NotFoundError('Solar listing', input.listingId);
    }
    if (listing.status !== 'ACTIVE') {
      throw new ValidationError('Solar listing is currently inactive');
    }

    const monthlyKwh = Number(input.monthlyKwh);
    if (!Number.isFinite(monthlyKwh) || monthlyKwh <= 0) {
      throw new ValidationError('Monthly energy share must be greater than 0 kWh');
    }

    // Capacity guard: total shared kWh cannot exceed estimated monthly yield of the system
    const existing = await subscriptionRepository.findByListingId(input.listingId);
    const subscribedKwh = existing
      .filter((s) => s.subscriptionStatus !== 'CANCELLED')
      .reduce((sum, s) => sum + (s.monthlyKwh || 0), 0);
    const maxShareableKwh = (listing.capacityKw || 0) * ESTIMATED_MONTHLY_KWH_PER_KW;
    if (subscribedKwh + monthlyKwh > maxShareableKwh) {
      throw new ConflictError(
        `Not enough shared capacity remaining on this listing (max ~${Math.round(maxShareableKwh)} kWh/month)`
      );
    }

    // Prevent duplicate active subscriptions by the same customer on the same listing
    const duplicate = existing.find(
      (s) => s.customerId === customerId && s.subscriptionStatus !== 'CANCELLED'
    );
    if (duplicate) {
      throw new ConflictError('You already have an active subscription to this listing');
    }

    const pricing = calculateMonthlyPrice(
      monthlyKwh,
      listing.pricePerKwh || 0,
      listing.monthlyPrice
    );

    const startDate = input.startDate || new Date().toISOString().substring(0, 10);
    const startIso = `${startDate}T00:00:00.000Z`;
    const timestamp = new Date().toISOString();
    const subscriptionId = `sub_${uuidv4().replace(/-/g, '').substring(0, 12)}`;

    const subscription: Subscription = {
      subscriptionId,
      listingId: input.listingId,
      providerId: listing.providerId,
      customerId,
      listingTitle: listing.title,
      listingAddress: listing.address,
      monthlyKwh,
      baseAmount: pricing.baseAmount,
      platformFee: pricing.platformFee,
      tax: pricing.tax,
      totalAmount: pricing.totalAmount,
      providerEarnings: pricing.providerEarnings,
      currentPeriod: currentPeriodOf(startIso),
      startDate: startIso,
      nextBillingDate: addOneMonth(startIso),
      subscriptionStatus: 'PENDING',
      paymentStatus: 'PENDING',
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    await subscriptionRepository.create(subscription);

    // Create the first monthly invoice
    await this.createPeriodPayment(subscription);

    await Promise.all([
      notificationRepository.create({
        userId: customerId,
        type: 'SUBSCRIPTION_CREATED',
        title: 'Subscription Created',
        message: `Your solar energy share subscription to "${listing.title}" (${monthlyKwh} kWh/month) is created. Complete your first payment to activate.`,
        data: { subscriptionId, listingId: input.listingId },
      }),
      notificationRepository.create({
        userId: listing.providerId,
        type: 'NEW_PROVIDER_SUBSCRIPTION',
        title: 'New Subscriber',
        message: `A customer subscribed to ${monthlyKwh} kWh/month on "${listing.title}".`,
        data: { subscriptionId, listingId: input.listingId },
      }),
    ]);

    return subscription;
  }

  /**
   * Get a subscription by ID with ownership/access control.
   */
  async getSubscriptionById(subscriptionId: string, userId: string, userRole: string): Promise<Subscription> {
    const subscription = await subscriptionRepository.findById(subscriptionId);
    if (!subscription) {
      throw new NotFoundError('Subscription', subscriptionId);
    }

    if (
      subscription.customerId !== userId &&
      subscription.providerId !== userId &&
      userRole !== 'ADMIN'
    ) {
      throw new ForbiddenError('You do not have permission to view this subscription');
    }

    return subscription;
  }

  /**
   * List subscriptions for the authenticated user (customer or provider).
   */
  async listUserSubscriptions(
    userId: string,
    userRole: string,
    status?: SubscriptionStatus,
    limit = 20
  ): Promise<{ items: Subscription[]; pagination: { count: number; limit: number; nextToken: null } }> {
    let subscriptions: Subscription[] = [];

    if (userRole === 'PROVIDER') {
      subscriptions = await subscriptionRepository.findByProviderId(userId);
    } else {
      subscriptions = await subscriptionRepository.findByCustomerId(userId);
    }

    if (status) {
      subscriptions = subscriptions.filter((s) => s.subscriptionStatus === status);
    }

    subscriptions.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const paginated = subscriptions.slice(0, limit);

    return {
      items: paginated,
      pagination: {
        count: paginated.length,
        limit,
        nextToken: null,
      },
    };
  }

  /**
   * Cancel a subscription. The current billing period is refunded if already paid.
   */
  async cancelSubscription(
    subscriptionId: string,
    userId: string,
    userRole: string,
    input?: CancelSubscriptionParams
  ): Promise<{
    subscriptionId: string;
    subscriptionStatus: string;
    paymentStatus: string;
    cancellationReason?: string;
    cancelledBy: string;
    cancelledAt: string;
    refundAmount: number;
  }> {
    const subscription = await subscriptionRepository.findById(subscriptionId);
    if (!subscription) {
      throw new NotFoundError('Subscription', subscriptionId);
    }

    if (
      subscription.customerId !== userId &&
      subscription.providerId !== userId &&
      userRole !== 'ADMIN'
    ) {
      throw new ForbiddenError('You do not have permission to cancel this subscription');
    }

    if (subscription.subscriptionStatus === 'CANCELLED') {
      throw new ValidationError('Cannot cancel a subscription that is already cancelled');
    }

    const timestamp = new Date().toISOString();
    const reason = input?.reason || 'Cancelled by user';

    // Refund the current period payment if it was paid
    let refundAmount = 0;
    const periodPayments = await paymentRepository.findBySubscriptionAndPeriod(
      subscriptionId,
      subscription.currentPeriod
    );
    if (periodPayments && periodPayments.status === 'PAID') {
      refundAmount = periodPayments.amount;
      try {
        const provider = getPaymentProvider();
        await provider.refundPayment(periodPayments.providerRef || '', periodPayments.amount);
        await paymentRepository.updateStatus(periodPayments.paymentId, 'REFUNDED');
        await subscriptionRepository.updatePaymentStatus(subscriptionId, 'REFUNDED');
      } catch {
        // Refund failure is non-blocking for cancellation
      }
    }

    await subscriptionRepository.updateStatus(subscriptionId, 'CANCELLED', {
      reason,
      cancelledBy: userId,
      cancelledAt: timestamp,
    });

    const otherUserId =
      userId === subscription.customerId ? subscription.providerId : subscription.customerId;
    await notificationRepository.create({
      userId: otherUserId,
      type: 'SUBSCRIPTION_CANCELLED',
      title: 'Subscription Cancelled',
      message: `Subscription ${subscriptionId} was cancelled. Reason: ${reason}`,
      data: { subscriptionId },
    });

    return {
      subscriptionId,
      subscriptionStatus: 'CANCELLED',
      paymentStatus: refundAmount > 0 ? 'REFUNDED' : subscription.paymentStatus,
      cancellationReason: reason,
      cancelledBy: userId,
      cancelledAt: timestamp,
      refundAmount,
    };
  }

  /**
   * Monthly billing run: generate invoices for all subscriptions whose
   * nextBillingDate has arrived. Admin/system triggered.
   */
  async processDueBilling(asOf?: string): Promise<{
    processed: number;
    subscriptionIds: string[];
  }> {
    const nowIso = asOf ? `${asOf}T00:00:00.000Z` : new Date().toISOString();
    const due = await subscriptionRepository.findDueForBilling(nowIso);
    const subscriptionIds: string[] = [];

    for (const subscription of due) {
      try {
        const period = currentPeriodOf(subscription.nextBillingDate);

        // Idempotent: skip if an invoice for this period already exists
        const existingPayment = await paymentRepository.findBySubscriptionAndPeriod(
          subscription.subscriptionId,
          period
        );
        if (existingPayment) {
          await subscriptionRepository.updateBilling(subscription.subscriptionId, {
            currentPeriod: period,
            nextBillingDate: addOneMonth(subscription.nextBillingDate),
          });
          continue;
        }

        const periodPayment: Payment = await this.createPeriodPayment(subscription, period);

        await subscriptionRepository.updateBilling(subscription.subscriptionId, {
          currentPeriod: period,
          nextBillingDate: addOneMonth(subscription.nextBillingDate),
          paymentStatus: 'PENDING',
          subscriptionStatus: 'PAST_DUE',
        });

        await Promise.all([
          notificationRepository.create({
            userId: subscription.customerId,
            type: 'PAYMENT_UPDATE',
            title: 'Monthly Solar Bill Generated',
            message: `Your monthly solar share bill of ৳${periodPayment.amount} for ${period} is ready. Pay to keep your subscription active.`,
            data: { subscriptionId: subscription.subscriptionId, paymentId: periodPayment.paymentId, period },
          }),
          notificationRepository.create({
            userId: subscription.providerId,
            type: 'SUBSCRIPTION_RENEWED',
            title: 'Subscription Renewed',
            message: `A subscriber's monthly billing cycle for ${period} has started.`,
            data: { subscriptionId: subscription.subscriptionId, period },
          }),
        ]);

        subscriptionIds.push(subscription.subscriptionId);
      } catch {
        // Continue with remaining subscriptions
      }
    }

    return { processed: subscriptionIds.length, subscriptionIds };
  }

  /**
   * Activate a subscription once its first payment succeeds.
   */
  async activateSubscription(subscriptionId: string): Promise<Subscription | null> {
    const subscription = await subscriptionRepository.findById(subscriptionId);
    if (!subscription) return null;
    if (subscription.subscriptionStatus !== 'PENDING') return subscription;
    return subscriptionRepository.updateStatus(subscriptionId, 'ACTIVE');
  }

  /**
   * Mark a subscription as PAST_DUE when its period payment fails.
   */
  async markPastDue(subscriptionId: string): Promise<Subscription | null> {
    const subscription = await subscriptionRepository.findById(subscriptionId);
    if (!subscription) return null;
    if (subscription.subscriptionStatus === 'ACTIVE' || subscription.subscriptionStatus === 'PENDING') {
      return subscriptionRepository.updateStatus(subscriptionId, 'PAST_DUE');
    }
    return subscription;
  }

  /**
   * Create (or return existing) payment invoice for a billing period.
   */
  private async createPeriodPayment(
    subscription: Subscription,
    period?: string
  ): Promise<Payment> {
    const billingPeriod = period || subscription.currentPeriod;

    const existing = await paymentRepository.findBySubscriptionAndPeriod(
      subscription.subscriptionId,
      billingPeriod
    );
    if (existing && (existing.status === 'PAID' || existing.status === 'PENDING')) {
      return existing;
    }

    const provider = getPaymentProvider();
    const intent = await provider.createPaymentIntent({
      subscriptionId: subscription.subscriptionId,
      userId: subscription.customerId,
      amount: subscription.totalAmount,
      currency: 'BDT',
      metadata: { period: billingPeriod },
    });

    const paymentId = `pay_${uuidv4().replace(/-/g, '').substring(0, 12)}`;
    const timestamp = new Date().toISOString();

    const payment: Payment = {
      paymentId,
      subscriptionId: subscription.subscriptionId,
      userId: subscription.customerId,
      amount: subscription.totalAmount,
      currency: 'BDT',
      period: billingPeriod,
      status: intent.status || 'PENDING',
      provider: 'MOCK',
      providerRef: intent.providerRef,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    return paymentRepository.create(payment);
  }
}

export const subscriptionService = new SubscriptionService();
