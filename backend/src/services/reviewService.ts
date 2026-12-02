import { randomUUID as uuidv4 } from 'node:crypto';
import { reviewRepository } from '../repositories/reviewRepository';
import { subscriptionRepository } from '../repositories/subscriptionRepository';
import { solarRepository } from '../repositories/solarRepository';
import { notificationRepository } from '../repositories/notificationRepository';
import { Review, CreateReviewInput } from '../models/Review';
import { NotFoundError, ForbiddenError, ConflictError, ValidationError } from '../utils/errors';

export class ReviewService {
  /**
   * Create a review for an active or past subscription.
   * Enforces:
   *   - Subscription must exist and not be PENDING
   *   - Reviewer must be the customer who subscribed
   *   - Listing must match the subscription's listing
   *   - No duplicate reviews per subscription
   */
  async createReview(
    userId: string,
    input: CreateReviewInput
  ): Promise<Review> {
    // Verify subscription exists
    const subscription = await subscriptionRepository.findById(input.subscriptionId);
    if (!subscription) {
      throw new NotFoundError('Subscription', input.subscriptionId);
    }

    // Verify subscription has been active at least once
    if (subscription.subscriptionStatus === 'PENDING') {
      throw new ValidationError('Reviews can only be submitted for active subscriptions');
    }

    // Verify reviewer is the customer who subscribed
    if (subscription.customerId !== userId) {
      throw new ForbiddenError('You can only review subscriptions you made');
    }

    // Verify the listing matches the subscription
    if (subscription.listingId !== input.listingId) {
      throw new ValidationError('Listing ID does not match the subscription');
    }

    // Prevent duplicate reviews for the same subscription
    const existingReview = await reviewRepository.findBySubscriptionId(input.subscriptionId);
    if (existingReview) {
      throw new ConflictError('You have already reviewed this subscription');
    }

    const reviewId = `review_${uuidv4().replace(/-/g, '').substring(0, 12)}`;
    const timestamp = new Date().toISOString();

    const review: Review = {
      reviewId,
      listingId: input.listingId,
      subscriptionId: input.subscriptionId,
      userId,
      rating: input.rating,
      comment: input.comment,
      createdAt: timestamp,
    };

    const created = await reviewRepository.create(review);

    // Update listing rating asynchronously (best-effort)
    try {
      await this.updateListingRating(input.listingId);
    } catch {
      // Non-critical: listing rating update can fail without blocking review creation
    }

    // Notify listing provider
    try {
      const listing = await solarRepository.findById(input.listingId);
      if (listing?.providerId) {
        await notificationRepository.create({
          userId: listing.providerId,
          type: 'REVIEW_RECEIVED',
          title: 'New Review Received',
          message: `A customer left a ${input.rating}-star review on "${listing.title}".`,
          data: { reviewId, listingId: input.listingId, rating: String(input.rating) },
        });
      }
    } catch {
      // Non-critical
    }

    return created;
  }

  /**
   * Get all reviews for a listing.
   */
  async getListingReviews(
    listingId: string,
    limit = 50
  ): Promise<{ items: Review[]; pagination: { count: number; limit: number; nextToken: null } }> {
    const reviews = await reviewRepository.findByListingId(listingId);
    reviews.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const paginated = reviews.slice(0, limit);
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
   * Get all reviews by a specific user.
   */
  async getUserReviews(userId: string): Promise<Review[]> {
    return reviewRepository.findByUserId(userId);
  }

  /**
   * Get a single review by ID.
   */
  async getReviewById(reviewId: string): Promise<Review> {
    const review = await reviewRepository.findById(reviewId);
    if (!review) {
      throw new NotFoundError('Review', reviewId);
    }
    return review;
  }

  /**
   * Recalculate and update the listing's average rating.
   */
  private async updateListingRating(listingId: string): Promise<void> {
    const reviews = await reviewRepository.findByListingId(listingId);
    if (reviews.length === 0) return;

    const avgRating = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
    const rounded = Math.round(avgRating * 10) / 10;

    await solarRepository.updateRating(listingId, rounded, reviews.length);
  }
}

export const reviewService = new ReviewService();
