import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { validate } from '../../middleware/validation';
import { earningsQuerySchema } from '../../validators/commit10Validators';
import {
  getProviderDashboardHandler,
  getProviderListingsSummaryHandler,
  getProviderEarningsHandler,
  getCustomerDashboardHandler,
} from './handlers';

export const dashboardRouter = Router();

// GET /provider/dashboard
// GET /provider/earnings?period=30d
// GET /provider/listings-summary
// GET /customer/dashboard

// GET /provider/dashboard
dashboardRouter.get('/provider/dashboard', requireAuth, getProviderDashboardHandler);

// GET /provider/listings-summary
dashboardRouter.get('/provider/listings-summary', requireAuth, getProviderListingsSummaryHandler);

// GET /provider/earnings
dashboardRouter.get(
  '/provider/earnings',
  requireAuth,
  validate(earningsQuerySchema, 'query'),
  getProviderEarningsHandler
);

// GET /customer/dashboard
dashboardRouter.get('/customer/dashboard', requireAuth, getCustomerDashboardHandler);
