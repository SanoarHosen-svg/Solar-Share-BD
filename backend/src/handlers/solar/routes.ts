import { Request, Response, NextFunction } from 'express';
import { Router } from 'express';
import { requireAuth, optionalAuth } from '../../middleware/auth';
import { requireRole } from '../../middleware/role';
import { validate } from '../../middleware/validation';
import { createSolarListingSchema,
  updateSolarListingSchema,
  updateStatusSchema,
} from '../../validators/solarValidator';
import { searchSolarSchema } from '../../validators/searchValidator';
import {
  createListingHandler,
  getListingHandler,
  updateListingHandler,
  deleteListingHandler,
  updateStatusHandler,
  searchListingsHandler,
} from './handlers';

export const solarRouter = Router();

// Create listing (PROVIDER, ADMIN only)
solarRouter.post(
  '/',
  requireAuth,
  requireRole('PROVIDER', 'ADMIN'),
  validate(createSolarListingSchema, 'body'),
  createListingHandler
);

// List / search listings (Public/Optional auth with query validation)
solarRouter.get(
  '/',
  optionalAuth,
  validate(searchSolarSchema, 'query'),
  searchListingsHandler
);

// Get single listing
solarRouter.get('/:id', optionalAuth, getListingHandler);

// Update listing (Owner PROVIDER or ADMIN)
solarRouter.put(
  '/:id',
  requireAuth,
  requireRole('PROVIDER', 'ADMIN'),
  validate(updateSolarListingSchema, 'body'),
  updateListingHandler
);

// Delete listing (Owner PROVIDER or ADMIN)
solarRouter.delete(
  '/:id',
  requireAuth,
  requireRole('PROVIDER', 'ADMIN'),
  deleteListingHandler
);

// Update listing status (Owner PROVIDER or ADMIN)
solarRouter.patch(
  '/:id/status',
  requireAuth,
  requireRole('PROVIDER', 'ADMIN'),
  validate(updateStatusSchema, 'body'),
  updateStatusHandler
);
