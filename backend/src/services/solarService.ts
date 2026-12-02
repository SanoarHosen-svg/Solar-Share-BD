import { randomUUID as uuidv4 } from 'node:crypto';
import { solarRepository } from '../repositories/solarRepository';
import {
  SolarListing,
  CreateListingInput,
  UpdateListingInput,
  ListingStatus,
} from '../models/SolarListing';
import { NotFoundError, ForbiddenError, ValidationError } from '../utils/errors';

export class SolarService {
  /**
   * Create a new solar energy share listing.
   * Provider ID is ALWAYS taken from the authenticated user token/session, never from client body.
   */
  async createListing(providerId: string, input: CreateListingInput): Promise<SolarListing> {
    const timestamp = new Date().toISOString();
    const listingId = `listing_${uuidv4().replace(/-/g, '').substring(0, 12)}`;

    const newListing: SolarListing = {
      listingId,
      providerId,
      title: input.title,
      description: input.description,
      address: input.address,
      area: input.area,
      city: input.city,
      latitude: input.latitude,
      longitude: input.longitude,
      systemType: input.systemType,
      capacityKw: input.capacityKw,
      pricePerKwh: input.pricePerKwh,
      monthlyPrice: input.monthlyPrice,
      features: input.features || [],
      photos: input.photos || [],
      cancellationPolicy: input.cancellationPolicy || 'MODERATE',
      rating: 0,
      reviewCount: 0,
      status: 'ACTIVE',
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    return solarRepository.create(newListing);
  }

  /**
   * Retrieve a listing by ID.
   * Throws LISTING_NOT_FOUND (404) if not found or soft-deleted.
   */
  async getListingById(listingId: string): Promise<SolarListing> {
    const listing = await solarRepository.findById(listingId);

    if (!listing || listing.status === 'DELETED') {
      throw new NotFoundError('Solar listing', listingId);
    }

    return {
      ...listing,
      features: Array.isArray(listing.features)
        ? listing.features
        : (typeof listing.features === 'object' && listing.features
            ? (Object.keys(listing.features) as any)
            : []),
      photos: Array.isArray(listing.photos) ? listing.photos : [],
      rating: typeof listing.rating === 'number' ? listing.rating : 0,
      reviewCount: typeof listing.reviewCount === 'number' ? listing.reviewCount : 0,
      capacityKw: listing.capacityKw || 0,
      pricePerKwh: typeof listing.pricePerKwh === 'number' ? listing.pricePerKwh : 0,
    };
  }

  /**
   * Update an existing listing.
   * Enforces ownership: only the owner provider or an ADMIN can update.
   */
  async updateListing(
    listingId: string,
    userId: string,
    userRole: string,
    input: UpdateListingInput
  ): Promise<SolarListing> {
    const existing = await this.getListingById(listingId);

    if (existing.providerId !== userId && userRole !== 'ADMIN') {
      throw new ForbiddenError('You do not have permission to modify this listing');
    }

    const updated = await solarRepository.update(listingId, input);
    if (!updated) {
      throw new NotFoundError('Solar listing', listingId);
    }

    return updated;
  }

  /**
   * Soft-delete a listing (sets status to 'DELETED').
   * Enforces ownership: only the owner provider or an ADMIN can delete.
   */
  async deleteListing(listingId: string, userId: string, userRole: string): Promise<void> {
    const existing = await this.getListingById(listingId);

    if (existing.providerId !== userId && userRole !== 'ADMIN') {
      throw new ForbiddenError('You do not have permission to delete this listing');
    }

    await solarRepository.updateStatus(listingId, 'DELETED');
  }

  /**
   * Update listing status (ACTIVE, INACTIVE, SUSPENDED).
   * Provider can toggle between ACTIVE and INACTIVE for their own listings.
   * Only ADMIN can set SUSPENDED.
   */
  async updateStatus(
    listingId: string,
    userId: string,
    userRole: string,
    status: ListingStatus
  ): Promise<SolarListing> {
    const existing = await this.getListingById(listingId);

    if (existing.providerId !== userId && userRole !== 'ADMIN') {
      throw new ForbiddenError('You do not have permission to update this listing status');
    }

    if (status === 'SUSPENDED' && userRole !== 'ADMIN') {
      throw new ForbiddenError('Only administrators can suspend a solar listing');
    }

    if (status === 'DELETED') {
      throw new ValidationError("Use DELETE endpoint to delete a listing");
    }

    const updated = await solarRepository.updateStatus(listingId, status);
    if (!updated) {
      throw new NotFoundError('Solar listing', listingId);
    }

    return updated;
  }

  /**
   * List all listings owned by a specific provider.
   */
  async getProviderListings(providerId: string): Promise<SolarListing[]> {
    const listings = await solarRepository.findByProviderId(providerId);
    return listings.filter((item) => item.status !== 'DELETED');
  }

  /**
   * List active listings with pagination limit.
   */
  async listActiveListings(limit = 20): Promise<{ items: SolarListing[]; pagination: { count: number; limit: number; nextToken: null } }> {
    const items = await solarRepository.listActive(limit);
    return {
      items,
      pagination: {
        count: items.length,
        limit,
        nextToken: null,
      },
    };
  }
}

export const solarService = new SolarService();
