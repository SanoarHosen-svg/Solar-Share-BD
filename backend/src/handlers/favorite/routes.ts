import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import {
  addFavoriteHandler,
  removeFavoriteHandler,
  listFavoritesHandler,
  checkFavoriteHandler,
} from './handlers';

export const favoriteRouter = Router();

// GET /favorites
favoriteRouter.get('/', requireAuth, listFavoritesHandler);

// GET /favorites/:listingId/check
favoriteRouter.get('/:listingId/check', requireAuth, checkFavoriteHandler);

// POST /favorites/:listingId
favoriteRouter.post('/:listingId', requireAuth, addFavoriteHandler);

// DELETE /favorites/:listingId
favoriteRouter.delete('/:listingId', requireAuth, removeFavoriteHandler);
