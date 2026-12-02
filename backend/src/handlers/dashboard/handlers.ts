import { Request, Response, NextFunction } from 'express';
import { dashboardService } from '../../services/dashboardService';
import { sendSuccess } from '../../utils/response';
import { ForbiddenError } from '../../utils/errors';

export async function getProviderDashboardHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { userId, role } = req.user!;
    if (role !== 'PROVIDER' && role !== 'ADMIN') {
      throw new ForbiddenError('Only providers and administrators can access the provider dashboard');
    }

    const data = await dashboardService.getProviderDashboard(userId);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function getProviderListingsSummaryHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { userId, role } = req.user!;
    if (role !== 'PROVIDER' && role !== 'ADMIN') {
      throw new ForbiddenError('Only providers and administrators can access provider listings summary');
    }

    const items = await dashboardService.getProviderListingsSummary(userId);
    sendSuccess(res, { items });
  } catch (err) {
    next(err);
  }
}

export async function getProviderEarningsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { userId, role } = req.user!;
    if (role !== 'PROVIDER' && role !== 'ADMIN') {
      throw new ForbiddenError('Only providers and administrators can access provider earnings');
    }

    const period = (req.query.period as string) || '30d';
    const data = await dashboardService.getProviderEarningsAnalytics(userId, period);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function getCustomerDashboardHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { userId, role } = req.user!;
    if (role !== 'CUSTOMER' && role !== 'ADMIN') {
      throw new ForbiddenError('Only customers and administrators can access the customer dashboard');
    }

    const data = await dashboardService.getCustomerDashboard(userId);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}
