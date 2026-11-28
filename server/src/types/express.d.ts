import type { UserRole } from '@estatehub/shared';

declare global {
  namespace Express {
    interface AuthUser {
      id: string;
      role: UserRole;
    }

    interface Request {
      /** Set by `authenticate` / `optionalAuth`. */
      user?: AuthUser;
      /** Set by `requestId` middleware. */
      id: string;
    }
  }
}

export {};
