import { randomUUID as uuidv4 } from 'node:crypto';
import { disputeRepository } from '../repositories/disputeRepository';
import { subscriptionRepository } from '../repositories/subscriptionRepository';
import { notificationRepository } from '../repositories/notificationRepository';
import { Dispute, DisputeStatus, CreateDisputeInput } from '../models/Dispute';
import { NotFoundError, ForbiddenError, ValidationError } from '../utils/errors';

// Admin-only status transitions
const ADMIN_ONLY_STATUSES: DisputeStatus[] = ['RESOLVED', 'DISMISSED'];

// Valid state transitions
const VALID_DISPUTE_TRANSITIONS: Record<DisputeStatus, DisputeStatus[]> = {
  OPEN: ['UNDER_REVIEW', 'RESOLVED', 'DISMISSED'],
  UNDER_REVIEW: ['RESOLVED', 'DISMISSED'],
  RESOLVED: [],
  DISMISSED: [],
};

export class DisputeService {
  /**
   * Create a dispute for an eligible subscription.
   * - Caller must be customer or provider of the subscription.
   * - Subscription must not already be disputed.
   */
  async createDispute(userId: string, input: CreateDisputeInput): Promise<Dispute> {
    const subscription = await subscriptionRepository.findById(input.subscriptionId);
    if (!subscription) {
      throw new NotFoundError('Subscription', input.subscriptionId);
    }

    if (subscription.customerId !== userId && subscription.providerId !== userId) {
      throw new ForbiddenError('You can only raise disputes for your own subscriptions');
    }

    if (subscription.subscriptionStatus === 'CANCELLED') {
      throw new ValidationError('Cannot raise a dispute on a cancelled subscription');
    }

    // Prevent duplicate open dispute for the same subscription
    const existing = await disputeRepository.findBySubscriptionId(input.subscriptionId);
    const openDispute = existing.find((d) => d.status === 'OPEN' || d.status === 'UNDER_REVIEW');
    if (openDispute) {
      throw new ValidationError('An active dispute already exists for this subscription');
    }

    const disputeId = `dispute_${uuidv4().replace(/-/g, '').substring(0, 12)}`;
    const timestamp = new Date().toISOString();

    const dispute: Dispute = {
      disputeId,
      subscriptionId: input.subscriptionId,
      reportedBy: userId,
      reason: input.reason,
      description: input.description,
      evidence: input.evidence || [],
      status: 'OPEN',
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    const created = await disputeRepository.create(dispute);

    // Notify other subscription party
    try {
      const otherUserId = subscription.customerId === userId ? subscription.providerId : subscription.customerId;
      await notificationRepository.create({
        userId: otherUserId,
        type: 'DISPUTE_UPDATE',
        title: 'Dispute Opened',
        message: `A dispute has been raised for subscription ${input.subscriptionId}: ${input.reason}`,
        data: { disputeId, subscriptionId: input.subscriptionId },
      });
    } catch {
      // Non-critical
    }

    return created;
  }

  /**
   * Get a dispute by ID. Caller must be the reporter, subscription party, or ADMIN.
   */
  async getDisputeById(disputeId: string, userId: string, userRole: string): Promise<Dispute> {
    const dispute = await disputeRepository.findById(disputeId);
    if (!dispute) {
      throw new NotFoundError('Dispute', disputeId);
    }

    if (userRole !== 'ADMIN') {
      const subscription = await subscriptionRepository.findById(dispute.subscriptionId);
      const isParty =
        dispute.reportedBy === userId ||
        (subscription && (subscription.customerId === userId || subscription.providerId === userId));
      if (!isParty) {
        throw new ForbiddenError('You do not have permission to view this dispute');
      }
    }

    return dispute;
  }

  /**
   * List disputes filed by the current user.
   */
  async listUserDisputes(userId: string): Promise<Dispute[]> {
    return disputeRepository.findByReportedBy(userId);
  }

  /**
   * Update dispute status. Only ADMINs can resolve/dismiss.
   */
  async updateDispute(
    disputeId: string,
    userId: string,
    userRole: string,
    status: DisputeStatus,
    resolution?: string
  ): Promise<Dispute> {
    const dispute = await this.getDisputeById(disputeId, userId, userRole);

    // Validate transition
    const allowed = VALID_DISPUTE_TRANSITIONS[dispute.status] || [];
    if (!allowed.includes(status)) {
      throw new ValidationError(
        `Invalid dispute transition from ${dispute.status} to ${status}`
      );
    }

    // Admin-only statuses
    if (ADMIN_ONLY_STATUSES.includes(status) && userRole !== 'ADMIN') {
      throw new ForbiddenError('Only administrators can resolve or dismiss disputes');
    }

    const updated = await disputeRepository.resolve(
      disputeId,
      resolution || '',
      userId,
      status
    );
    if (!updated) {
      throw new NotFoundError('Dispute', disputeId);
    }

    // Notify the reporter about status update
    try {
      await notificationRepository.create({
        userId: dispute.reportedBy,
        type: 'DISPUTE_UPDATE',
        title: `Dispute ${status}`,
        message: `Your dispute for subscription ${dispute.subscriptionId} has been ${status.toLowerCase()}.${resolution ? ` Resolution: ${resolution}` : ''}`,
        data: { disputeId, status, subscriptionId: dispute.subscriptionId },
      });
    } catch {
      // Non-critical
    }

    return updated;
  }
}

export const disputeService = new DisputeService();
