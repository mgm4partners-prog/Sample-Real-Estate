import type { RequestHandler } from 'express';
import { HttpError } from '../lib/httpError';
import { extractBearerToken, TokenError, verifyAccessToken } from '../lib/jwt';

/** Requires a valid `Authorization: Bearer <accessToken>` header and sets `req.user`. */
export const authenticate: RequestHandler = (req, _res, next) => {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) return next(HttpError.unauthorized());
  try {
    const claims = verifyAccessToken(token);
    req.user = { id: claims.sub, role: claims.role };
    return next();
  } catch (err) {
    if (err instanceof TokenError) {
      const error = new HttpError(401, err.reason === 'expired' ? 'TOKEN_EXPIRED' : 'UNAUTHORIZED', err.message);
      return next(error);
    }
    return next(err);
  }
};

/** Sets `req.user` when a valid token is present; anonymous requests (or bad tokens) pass through. */
export const optionalAuth: RequestHandler = (req, _res, next) => {
  const token = extractBearerToken(req.headers.authorization);
  if (token) {
    try {
      const claims = verifyAccessToken(token);
      req.user = { id: claims.sub, role: claims.role };
    } catch {
      req.user = undefined;
    }
  }
  next();
};
