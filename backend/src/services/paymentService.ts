import { randomUUID as uuidv4 } from 'node:crypto';
import { paymentRepository } from '../repositories/paymentRepository';
import { subscriptionRepository } from '../repositories/subscriptionRepository';
import { notificationRepository } from '../repositories/notificationRepository';
import { Payment, PaymentProviderStatus } from '../models/Payment';
import { getPaymentProvider } from './payment/factory';
import { VALID_PAYMENT_TRANSITIONS } from './payment/types';
import { NotFoundError, ForbiddenError, ValidationError } from '../utils/errors';
import { subscriptionService } from './subscriptionService';

export class PaymentService {
  /**
   * Create a payment record for a subscription's current billing period.
   * Server calculates authoritative amount from the subscription record. Client amounts are ignored.
   * Idempotency guarantee: Returns existing active payment if already created for this period.
   */
  async createPayment(
    userId: string,
    userRole: string,
    subscriptionId: string,
    period?: string
  ): Promise<Payment> {
    const subscription = await subscriptionRepository.findById(subscriptionId);
    if (!subscription) {
      throw new NotFoundError('Subscription', subscriptionId);
    }

    if (subscription.customerId !== userId && userRole !== 'ADMIN') {
      throw new ForbiddenError('You do not have permission to create a payment for this subscription');
    }

    const billingPeriod = period || subscription.currentPeriod;

    // Idempotency check: prevent duplicate payments for the same period
    const existingPayment = await paymentRepository.findBySubscriptionAndPeriod(
      subscriptionId,
      billingPeriod
    );
    if (existingPayment) {
      if (existingPayment.status === 'PAID' || existingPayment.status === 'PENDING') {
        return existingPayment;
      }
    }

    const provider = getPaymentProvider();
    const intent = await provider.createPaymentIntent({
      subscriptionId,
      userId,
      amount: subscription.totalAmount,
      currency: 'BDT',
      metadata: { period: billingPeriod },
    });

    const paymentId = `pay_${uuidv4().replace(/-/g, '').substring(0, 12)}`;
    const timestamp = new Date().toISOString();

    const payment: Payment = {
      paymentId,
      subscriptionId,
      userId,
      amount: subscription.totalAmount, // Server-authoritative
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

  /**
   * List all payments for a subscription, newest first.
   * Allowed for the subscription's customer, its provider, or an admin.
   */
  async listPaymentsBySubscription(
    subscriptionId: string,
    userId: string,
    userRole: string
  ): Promise<Payment[]> {
    const subscription = await subscriptionRepository.findById(subscriptionId);
    if (!subscription) {
      throw new NotFoundError('Subscription', subscriptionId);
    }

    if (
      subscription.customerId !== userId &&
      subscription.providerId !== userId &&
      userRole !== 'ADMIN'
    ) {
      throw new ForbiddenError('You do not have permission to view payments for this subscription');
    }

    const payments = await paymentRepository.findBySubscriptionId(subscriptionId);
    return payments.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  /**
   * Retrieve payment details with strict customer/provider/admin authorization.
   */
  async getPaymentById(paymentId: string, userId: string, userRole: string): Promise<Payment> {
    const payment = await paymentRepository.findById(paymentId);
    if (!payment) {
      throw new NotFoundError('Payment', paymentId);
    }

    if (payment.userId !== userId && userRole !== 'ADMIN') {
      const subscription = await subscriptionRepository.findById(payment.subscriptionId);
      if (!subscription || (subscription.providerId !== userId && userRole !== 'ADMIN')) {
        throw new ForbiddenError('You do not have permission to view this payment');
      }
    }

    return payment;
  }

  /**
   * Process and finalize payment through configured provider.
   * Enforces payment state machine transitions.
   * On success: activates PENDING subscriptions and marks PAST_DUE ones current.
   */
  async processPayment(
    paymentId: string,
    userId: string,
    userRole: string,
    metadata?: Record<string, string>
  ): Promise<Payment> {
    const payment = await this.getPaymentById(paymentId, userId, userRole);

    // Idempotent success: already paid
    if (payment.status === 'PAID') {
      return payment;
    }

    // State machine check
    this.assertValidTransition(payment.status, 'PAID');

    const provider = getPaymentProvider();
    const result = await provider.processPayment(
      payment.paymentId,
      payment.providerRef || '',
      payment.amount,
      metadata
    );

    const targetStatus: PaymentProviderStatus = result.success ? 'PAID' : 'FAILED';
    const updated = await paymentRepository.updateStatus(paymentId, targetStatus, result.providerRef);
    if (!updated) {
      throw new NotFoundError('Payment', paymentId);
    }

    // Synchronize subscription payment status and lifecycle
    if (result.success) {
      await subscriptionRepository.updatePaymentStatus(payment.subscriptionId, 'PAID');
      const subscription = await subscriptionRepository.findById(payment.subscriptionId);
      if (subscription) {
        if (subscription.subscriptionStatus === 'PENDING') {
          await subscriptionService.activateSubscription(payment.subscriptionId);
        } else if (subscription.subscriptionStatus === 'PAST_DUE') {
          await subscriptionRepository.updateStatus(payment.subscriptionId, 'ACTIVE');
        }
      }
      try {
        await notificationRepository.create({
          userId: payment.userId,
          type: 'SUBSCRIPTION_RENEWED',
          title: 'Payment Successful',
          message: `Your monthly solar share payment of ৳${payment.amount} for ${payment.period} was successful.`,
          data: { paymentId, subscriptionId: payment.subscriptionId, period: payment.period },
        });
      } catch { /* non-critical */ }
    } else {
      await subscriptionRepository.updatePaymentStatus(payment.subscriptionId, 'FAILED');
      await subscriptionService.markPastDue(payment.subscriptionId);
      try {
        await notificationRepository.create({
          userId: payment.userId,
          type: 'PAYMENT_UPDATE',
          title: 'Payment Failed',
          message: `Your monthly solar share payment of ৳${payment.amount} for ${payment.period} failed. Please try again.`,
          data: { paymentId, subscriptionId: payment.subscriptionId, period: payment.period, status: targetStatus },
        });
      } catch { /* non-critical */ }
    }

    return updated;
  }

  /**
   * Refund a paid payment.
   */
  async refundPayment(
    paymentId: string,
    userId: string,
    userRole: string,
    metadata?: Record<string, string>
  ): Promise<Payment> {
    const payment = await this.getPaymentById(paymentId, userId, userRole);

    this.assertValidTransition(payment.status, 'REFUNDED');

    const provider = getPaymentProvider();
    const result = await provider.refundPayment(payment.providerRef || '', payment.amount, metadata);

    const updated = await paymentRepository.updateStatus(paymentId, 'REFUNDED', result.providerRef);
    if (!updated) {
      throw new NotFoundError('Payment', paymentId);
    }

    await subscriptionRepository.updatePaymentStatus(payment.subscriptionId, 'REFUNDED');
    return updated;
  }

  /**
   * Enforce valid payment state transitions.
   */
  private assertValidTransition(
    currentStatus: PaymentProviderStatus,
    targetStatus: PaymentProviderStatus
  ): void {
    const allowedTransitions = VALID_PAYMENT_TRANSITIONS[currentStatus] || [];
    if (!allowedTransitions.includes(targetStatus)) {
      throw new ValidationError(
        `Invalid payment transition from ${currentStatus} to ${targetStatus}`
      );
    }
  }
}

export const paymentService = new PaymentService();
