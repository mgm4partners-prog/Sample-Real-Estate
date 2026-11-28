import rateLimit, { type Options } from 'express-rate-limit';
import { env, isTest } from '../config';
import { HttpError } from '../lib/httpError';

function limiter(overrides: Partial<Options>) {
  return rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => isTest,
    handler: (_req, _res, next, options) => {
      next(new HttpError(options.statusCode, 'TOO_MANY_REQUESTS', String(options.message)));
    },
    ...overrides,
  });
}

/** Global API limiter. */
export const apiLimiter = limiter({
  limit: env.RATE_LIMIT_MAX,
  message: 'Too many requests, please slow down',
});

/** Login / register / refresh: per IP + email to slow credential stuffing. */
export const authLimiter = limiter({
  limit: env.AUTH_RATE_LIMIT_MAX,
  message: 'Too many authentication attempts, please try again later',
  keyGenerator: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.toLowerCase().trim() : '';
    return `${req.ip}|${email}`;
  },
});

/** Forgot-password and similar endpoints that send email. */
export const sensitiveLimiter = limiter({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  message: 'Too many requests for this action, please try again in an hour',
});

/** Public write endpoints (e.g. anonymous inquiries). */
export const publicWriteLimiter = limiter({
  windowMs: 10 * 60 * 1000,
  limit: 30,
  message: 'Too many submissions, please try again later',
});

export const uploadLimiter = limiter({
  windowMs: 10 * 60 * 1000,
  limit: 60,
  message: 'Too many uploads, please try again later',
});
