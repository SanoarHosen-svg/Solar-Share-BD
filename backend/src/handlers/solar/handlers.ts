import { Request, Response, NextFunction } from 'express';
import { solarService } from '../../services/solarService';
import { searchService } from '../../services/searchService';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';

/**
 * POST /solar
 * Create a new solar energy share listing.
 */
export async function createListingHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const providerId = req.user!.userId;
    const listing = await solarService.createListing(providerId, req.body);
    sendCreated(res, listing);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /solar/:id
 * Retrieve a single listing by ID.
 */
export async function getListingHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const listing = await solarService.getListingById(req.params.id);
    sendSuccess(res, listing);
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /solar/:id
 * Update an existing listing.
 */
export async function updateListingHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;
    const userRole = req.user!.role;
    const listing = await solarService.updateListing(req.params.id, userId, userRole, req.body);
    sendSuccess(res, listing);
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /solar/:id
 * Soft-delete a listing.
 */
export async function deleteListingHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;
    const userRole = req.user!.role;
    await solarService.deleteListing(req.params.id, userId, userRole);
    sendSuccess(res, { message: 'Listing deleted successfully' });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /solar/:id/status
 * Update listing status (ACTIVE / INACTIVE / SUSPENDED).
 */
export async function updateStatusHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;
    const userRole = req.user!.role;
    const listing = await solarService.updateStatus(req.params.id, userId, userRole, req.body.status);
    sendSuccess(res, listing);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /solar
 * Search & filter solar listings (location, price, capacity, features, rating, distance).
 */
export async function searchListingsHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await searchService.search(req.query as any);
    sendPaginated(res, result.items, {
      limit: result.pagination.limit,
      nextToken: result.pagination.nextToken || undefined,
    });
  } catch (err) {
    next(err);
  }
}
