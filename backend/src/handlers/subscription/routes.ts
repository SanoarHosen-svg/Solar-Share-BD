import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { requireRole } from '../../middleware/role';
import { validate } from '../../middleware/validation';
import {
  createSubscriptionSchema,
  cancelSubscriptionSchema,
  processBillingSchema,
} from '../../validators/subscriptionValidator';
import {
  createSubscriptionHandler,
  listSubscriptionsHandler,
  getSubscriptionHandler,
  cancelSubscriptionHandler,
  processBillingHandler,
} from './handlers';

export const subscriptionRouter = Router();

// POST /subscriptions/process-billing — Monthly billing run (ADMIN only)
subscriptionRouter.post(
  '/process-billing',
  requireAuth,
  requireRole('ADMIN'),
  validate(processBillingSchema, 'body'),
  processBillingHandler
);

// POST /subscriptions — Create subscription (CUSTOMER, ADMIN)
subscriptionRouter.post(
  '/',
  requireAuth,
  requireRole('CUSTOMER', 'ADMIN'),
  validate(createSubscriptionSchema, 'body'),
  createSubscriptionHandler
);

// GET /subscriptions — List user's subscriptions
subscriptionRouter.get('/', requireAuth, listSubscriptionsHandler);

// GET /subscriptions/:id — Get subscription details
subscriptionRouter.get('/:id', requireAuth, getSubscriptionHandler);

// POST /subscriptions/:id/cancel — Cancel subscription
subscriptionRouter.post(
  '/:id/cancel',
  requireAuth,
  validate(cancelSubscriptionSchema, 'body'),
  cancelSubscriptionHandler
);
