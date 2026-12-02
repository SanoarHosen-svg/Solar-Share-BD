import { Request, Response, NextFunction } from 'express';
import { UnauthorizedError } from '../utils/errors';
import { verifyToken } from '../utils/jwt';
import { userRepository } from '../repositories/userRepository';

/**
 * Authenticated user attached to the request.
 */
export interface AuthenticatedUser {
  userId: string;
  email: string;
  name: string;
  role: 'CUSTOMER' | 'PROVIDER' | 'ADMIN';
}

// Extend Express Request to include user
declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

/**
 * Extract authenticated user from the request.
 * Verifies the Bearer JWT and loads the live user record from the database.
 */
export async function getAuthenticatedUser(req: Request): Promise<AuthenticatedUser | null> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return null;
  }

  const payload = verifyToken(header.slice('Bearer '.length).trim());
  if (!payload?.sub) {
    return null;
  }

  const user = await userRepository.findById(payload.sub);
  if (!user || user.status !== 'ACTIVE') {
    return null;
  }

  return {
    userId: user.userId,
    email: user.email,
    name: user.name,
    role: user.role,
  };
}

/**
 * Express middleware: requires authentication.
 * Attaches user to req.user or returns 401.
 */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  getAuthenticatedUser(req)
    .then((user) => {
      if (!user) {
        throw new UnauthorizedError('Authentication required');
      }
      req.user = user;
      next();
    })
    .catch(next);
}

/**
 * Express middleware: optional authentication.
 * Attaches user to req.user if present, otherwise continues without user.
 */
export function optionalAuth(req: Request, res: Response, next: NextFunction): void {
  getAuthenticatedUser(req)
    .then((user) => {
      if (user) {
        req.user = user;
      }
      next();
    })
    .catch(next);
}
