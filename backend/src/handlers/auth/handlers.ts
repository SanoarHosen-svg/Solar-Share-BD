import { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'node:crypto';
import { userRepository } from '../../repositories/userRepository';
import { hashPassword, verifyPassword } from '../../utils/password';
import { signToken } from '../../utils/jwt';
import { sendSuccess, sendCreated, sendError } from '../../utils/response';
import { ConflictError, UnauthorizedError, NotFoundError, ForbiddenError } from '../../utils/errors';
import { User } from '../../models/User';
import { env } from '../../config/env';

/** Strip credentials before sending a user record to clients. */
function publicUser(user: User) {
  const { passwordHash, ...rest } = user;
  return rest;
}

function issueToken(user: User): string {
  return signToken({ sub: user.userId, role: user.role });
}

export async function signupHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { name, email, password, role, phone } = req.body;
    if (role === 'ADMIN' && (!env.adminBootstrapKey || req.get('x-admin-bootstrap-key') !== env.adminBootstrapKey)) {
      throw new ForbiddenError('Admin accounts require the configured bootstrap key');
    }
    const normalizedEmail = email.trim().toLowerCase();

    const existing = await userRepository.findByEmail(normalizedEmail);
    if (existing) {
      throw new ConflictError('An account with this email already exists', 'EMAIL_TAKEN');
    }

    const now = new Date().toISOString();
    const user: User = {
      userId: `user_${randomUUID()}`,
      email: normalizedEmail,
      name: name.trim(),
      phone,
      role,
      status: 'ACTIVE',
      passwordHash: hashPassword(password),
      createdAt: now,
      updatedAt: now,
    };

    await userRepository.create(user);
    sendCreated(res, { user: publicUser(user), token: issueToken(user) });
  } catch (err) {
    next(err);
  }
}

export async function loginHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { email, password } = req.body;
    const user = await userRepository.findByEmail(email.trim().toLowerCase());

    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      throw new UnauthorizedError('Invalid email or password');
    }
    if (user.status !== 'ACTIVE') {
      throw new UnauthorizedError('This account is not active');
    }

    sendSuccess(res, { user: publicUser(user), token: issueToken(user) });
  } catch (err) {
    next(err);
  }
}

export async function meHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await userRepository.findById(req.user!.userId);
    if (!user) throw new NotFoundError('User');
    sendSuccess(res, publicUser(user));
  } catch (err) {
    next(err);
  }
}

export async function updateMeHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { name, phone, profileImage } = req.body;
    const updated = await userRepository.update(req.user!.userId, {
      ...(name !== undefined ? { name } : {}),
      ...(phone !== undefined ? { phone } : {}),
      ...(profileImage !== undefined ? { profileImage } : {}),
    });
    if (!updated) throw new NotFoundError('User');
    sendSuccess(res, publicUser(updated));
  } catch (err) {
    next(err);
  }
}

export async function changePasswordHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await userRepository.findById(req.user!.userId);
    if (!user || !user.passwordHash || !verifyPassword(currentPassword, user.passwordHash)) {
      throw new UnauthorizedError('Current password is incorrect');
    }
    await userRepository.updatePassword(user.userId, hashPassword(newPassword));
    sendSuccess(res, { message: 'Password updated' });
  } catch (err) {
    next(err);
  }
}

export function logoutHandler(_req: Request, res: Response): void {
  sendSuccess(res, { message: 'Logged out' });
}
