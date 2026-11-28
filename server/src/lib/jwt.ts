import jwt, { type JwtPayload } from 'jsonwebtoken';
import type { UserRole } from '@estatehub/shared';
import { env } from '../config';

export interface AccessTokenClaims {
  sub: string;
  role: UserRole;
}

export interface VerifiedAccessToken extends AccessTokenClaims {
  iat: number;
  exp: number;
}

const ROLES: readonly UserRole[] = ['buyer', 'agent', 'admin'];
const ALGORITHM = 'HS256' as const;
const AUDIENCE = 'estatehub-api';

export interface JwtOptions {
  secret?: string;
  expiresInSeconds?: number;
  issuer?: string;
}

export function signAccessToken(claims: AccessTokenClaims, opts: JwtOptions = {}): string {
  return jwt.sign({ role: claims.role }, opts.secret ?? env.JWT_ACCESS_SECRET, {
    algorithm: ALGORITHM,
    subject: claims.sub,
    expiresIn: opts.expiresInSeconds ?? env.JWT_ACCESS_TTL_SECONDS,
    issuer: opts.issuer ?? env.JWT_ISSUER,
    audience: AUDIENCE,
  });
}

export class TokenError extends Error {
  constructor(
    message: string,
    readonly reason: 'expired' | 'invalid',
  ) {
    super(message);
    this.name = 'TokenError';
  }
}

/** Verifies signature, algorithm, issuer, audience, expiry and claim shape. Throws `TokenError`. */
export function verifyAccessToken(token: string, opts: JwtOptions = {}): VerifiedAccessToken {
  let decoded: string | JwtPayload;
  try {
    decoded = jwt.verify(token, opts.secret ?? env.JWT_ACCESS_SECRET, {
      algorithms: [ALGORITHM],
      issuer: opts.issuer ?? env.JWT_ISSUER,
      audience: AUDIENCE,
    });
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) throw new TokenError('Access token expired', 'expired');
    throw new TokenError('Invalid access token', 'invalid');
  }
  if (typeof decoded === 'string' || typeof decoded.sub !== 'string' || !decoded.sub) {
    throw new TokenError('Invalid access token payload', 'invalid');
  }
  const role = decoded.role as UserRole;
  if (!ROLES.includes(role)) throw new TokenError('Invalid access token role', 'invalid');
  return { sub: decoded.sub, role, iat: decoded.iat ?? 0, exp: decoded.exp ?? 0 };
}

/** Extracts the token from an `Authorization: Bearer <token>` header value. */
export function extractBearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const [scheme, token] = header.trim().split(/\s+/);
  if (!scheme || scheme.toLowerCase() !== 'bearer' || !token) return null;
  return token;
}
