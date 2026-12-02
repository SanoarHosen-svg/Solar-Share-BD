import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { validate } from '../../middleware/validation';
import { signupSchema, loginSchema, updateProfileSchema, changePasswordSchema } from '../../validators/authValidator';
import {
  signupHandler,
  loginHandler,
  meHandler,
  updateMeHandler,
  changePasswordHandler,
  logoutHandler,
} from './handlers';

export const authRouter = Router();

authRouter.post('/signup', validate(signupSchema, 'body'), signupHandler);
authRouter.post('/login', validate(loginSchema, 'body'), loginHandler);
authRouter.post('/logout', logoutHandler);
authRouter.get('/me', requireAuth, meHandler);
authRouter.patch('/me', requireAuth, validate(updateProfileSchema, 'body'), updateMeHandler);
authRouter.post('/change-password', requireAuth, validate(changePasswordSchema, 'body'), changePasswordHandler);
