import { Request, Response, NextFunction } from 'express';
import { subscriptionService } from '../../services/subscriptionService';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response';

/**
 * POST /subscriptions
 * Create a new monthly solar energy share subscription (CUSTOMER only).
 */
export async function createSubscriptionHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const customerId = req.user!.userId;
    const subscription = await subscriptionService.createSubscription(customerId, req.body);
    sendCreated(res, subscription);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /subscriptions
 * List authenticated user's subscriptions.
 */
export async function listSubscriptionsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.userId;
    const userRole = req.user!.role;
    const status = req.query.status as any;
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;

    const result = await subscriptionService.listUserSubscriptions(userId, userRole, status, limit);
    sendPaginated(res, result.items, {
      limit: result.pagination.limit,
      nextToken: result.pagination.nextToken || undefined,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /subscriptions/:id
 * Get subscription by ID.
 */
export async function getSubscriptionHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.userId;
    const userRole = req.user!.role;
    const subscription = await subscriptionService.getSubscriptionById(req.params.id, userId, userRole);
    sendSuccess(res, subscription);
  } catch (err) {
    next(err);
  }
}

/**
 * POST /subscriptions/:id/cancel
 * Cancel a subscription.
 */
export async function cancelSubscriptionHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.userId;
    const userRole = req.user!.role;
    const result = await subscriptionService.cancelSubscription(req.params.id, userId, userRole, req.body);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

/**
 * POST /subscriptions/process-billing
 * Run the monthly billing cycle (ADMIN only).
 */
export async function processBillingHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await subscriptionService.processDueBilling(req.body?.asOf);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}
