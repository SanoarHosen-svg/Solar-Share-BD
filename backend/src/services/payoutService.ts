import { randomUUID as uuidv4 } from 'node:crypto';
import { payoutRepository } from '../repositories/payoutRepository';
import { subscriptionRepository } from '../repositories/subscriptionRepository';
import { paymentRepository } from '../repositories/paymentRepository';
import { notificationRepository } from '../repositories/notificationRepository';
import { Payout } from '../models/Payout';
import { ValidationError, ForbiddenError } from '../utils/errors';

export interface CreatePayoutParams {
  period?: string; // e.g. '2026-09'
  subscriptionIds?: string[];
}

export class PayoutService {
  /**
   * Request/generate a provider payout from authoritative paid monthly invoices.
   * A subscription period is eligible when its payment for that period is PAID
   * and it has not already been included in a non-failed payout.
   */
  async createPayout(
    providerId: string,
    userRole: string,
    params?: CreatePayoutParams
  ): Promise<Payout> {
    if (userRole !== 'PROVIDER' && userRole !== 'ADMIN') {
      throw new ForbiddenError('Only providers and administrators can request payouts');
    }

    const period = params?.period || new Date().toISOString().substring(0, 7);

    const providerSubscriptions = await subscriptionRepository.findByProviderId(providerId);
    const existingPayouts = await payoutRepository.findByProviderId(providerId);

    const alreadyProcessedSubscriptionIds = new Set(
      existingPayouts
        .filter((p) => p.status !== 'FAILED')
        .flatMap((p) => p.subscriptionIds || [])
    );

    // Filter eligible subscriptions: must have a PAID payment for the requested period
    const eligible: { subscriptionId: string; earnings: number }[] = [];
    for (const subscription of providerSubscriptions) {
      if (subscription.subscriptionStatus === 'CANCELLED') continue;
      if (alreadyProcessedSubscriptionIds.has(subscription.subscriptionId)) continue;
      if (params?.subscriptionIds && params.subscriptionIds.length > 0) {
        if (!params.subscriptionIds.includes(subscription.subscriptionId)) continue;
      }

      const periodPayment = await paymentRepository.findBySubscriptionAndPeriod(
        subscription.subscriptionId,
        period
      );
      if (!periodPayment || periodPayment.status !== 'PAID') continue;

      eligible.push({
        subscriptionId: subscription.subscriptionId,
        earnings: subscription.providerEarnings,
      });
    }

    if (eligible.length === 0) {
      throw new ValidationError(`No eligible paid subscription earnings found for period ${period}`);
    }

    // Authoritatively calculate payout amount from server subscription records
    const totalPayoutAmount = eligible.reduce((acc, e) => acc + e.earnings, 0);
    const roundedAmount = Math.round(totalPayoutAmount * 100) / 100;

    const payoutId = `payout_${uuidv4().replace(/-/g, '').substring(0, 12)}`;
    const timestamp = new Date().toISOString();

    const payout: Payout = {
      payoutId,
      providerId,
      amount: roundedAmount,
      currency: 'BDT',
      status: 'COMPLETED',
      period,
      subscriptionIds: eligible.map((e) => e.subscriptionId),
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    const created = await payoutRepository.create(payout);

    try {
      await notificationRepository.create({
        userId: providerId,
        type: 'PAYOUT_UPDATE',
        title: 'Payout Processed',
        message: `Your payout of ৳${roundedAmount} for period ${period} has been processed.`,
        data: { payoutId, amount: String(roundedAmount) },
      });
    } catch {
      // Non-critical
    }

    return created;
  }

  /**
   * List payouts for a provider.
   */
  async listProviderPayouts(
    providerId: string,
    limit = 50
  ): Promise<{ items: Payout[]; pagination: { count: number; limit: number; nextToken: null } }> {
    const payouts = await payoutRepository.findByProviderId(providerId);
    payouts.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const paginated = payouts.slice(0, limit);
    return {
      items: paginated,
      pagination: {
        count: paginated.length,
        limit,
        nextToken: null,
      },
    };
  }
}

export const payoutService = new PayoutService();
