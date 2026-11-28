import type { RequestHandler } from 'express';
import type { UserRole } from '@estatehub/shared';
import { HttpError } from '../lib/httpError';

/** Use after `authenticate`. Rejects with 403 unless the user has one of `roles`. */
export function requireRole(...roles: UserRole[]): RequestHandler {
  if (roles.length === 0) throw new Error('requireRole() needs at least one role');
  const allowed = new Set<UserRole>(roles);
  return (req, _res, next) => {
    if (!req.user) return next(HttpError.unauthorized());
    if (!allowed.has(req.user.role)) {
      return next(HttpError.forbidden(`This action requires role: ${roles.join(' or ')}`));
    }
    return next();
  };
}
