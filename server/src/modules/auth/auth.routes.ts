import { Router } from 'express';
import { asyncHandler } from '../../lib/asyncHandler';
import { authenticate } from '../../middleware/authenticate';
import { authLimiter, sensitiveLimiter } from '../../middleware/rateLimiters';
import { validate } from '../../middleware/validate';
import * as controller from './auth.controller';
import {
  forgotPasswordSchema,
  loginSchema,
  logoutSchema,
  refreshSchema,
  registerSchema,
  resetPasswordSchema,
} from './auth.schemas';

const router = Router();

router.post('/register', authLimiter, validate({ body: registerSchema }), asyncHandler(controller.register));
router.post('/login', authLimiter, validate({ body: loginSchema }), asyncHandler(controller.login));
router.post('/refresh', authLimiter, validate({ body: refreshSchema }), asyncHandler(controller.refresh));
router.post('/logout', validate({ body: logoutSchema }), asyncHandler(controller.logout));
router.get('/me', authenticate, asyncHandler(controller.me));
router.post(
  '/forgot-password',
  sensitiveLimiter,
  validate({ body: forgotPasswordSchema }),
  asyncHandler(controller.forgotPassword),
);
router.post(
  '/reset-password',
  sensitiveLimiter,
  validate({ body: resetPasswordSchema }),
  asyncHandler(controller.resetPassword),
);

export default router;
