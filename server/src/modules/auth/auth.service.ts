import crypto from 'node:crypto';
import type { AuthResponse, AuthTokens, User } from '@estatehub/shared';
import { env } from '../../config';
import { HttpError } from '../../lib/httpError';
import { signAccessToken } from '../../lib/jwt';
import { logger } from '../../lib/logger';
import { mailer, passwordResetEmail, welcomeEmail } from '../../lib/mailer';
import { fakePasswordCheck, hashPassword, verifyPassword } from '../../lib/password';
import { prisma } from '../../lib/prisma';
import { toUserDto } from '../../lib/serializers';
import { addDays, addSeconds, generateOpaqueToken, hashToken } from '../../lib/tokens';
import type { ForgotPasswordInput, LoginInput, RegisterInput, ResetPasswordInput } from './auth.schemas';

const log = logger.child({ module: 'auth' });

export interface SessionMeta {
  userAgent?: string;
  ip?: string;
}

type TokenSubject = { id: string; role: User['role'] };

function trimMeta(meta: SessionMeta): SessionMeta {
  return { userAgent: meta.userAgent?.slice(0, 255), ip: meta.ip?.slice(0, 64) };
}

/** Issues an access token and a new opaque refresh token (stored hashed) in the given family. */
export async function issueTokens(
  user: TokenSubject,
  meta: SessionMeta = {},
  familyId: string = crypto.randomUUID(),
): Promise<AuthTokens & { refreshTokenId: string }> {
  const refreshToken = generateOpaqueToken();
  const record = await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      familyId,
      expiresAt: addDays(new Date(), env.REFRESH_TOKEN_TTL_DAYS),
      ...trimMeta(meta),
    },
    select: { id: true },
  });
  return {
    accessToken: signAccessToken({ sub: user.id, role: user.role }),
    refreshToken,
    expiresIn: env.JWT_ACCESS_TTL_SECONDS,
    refreshTokenId: record.id,
  };
}

function publicTokens({ accessToken, refreshToken, expiresIn }: AuthTokens): AuthTokens {
  return { accessToken, refreshToken, expiresIn };
}

export async function register(input: RegisterInput, meta: SessionMeta = {}): Promise<AuthResponse> {
  const existing = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (existing) throw HttpError.conflict('An account with this email already exists', { fields: ['email'] });

  const passwordHash = await hashPassword(input.password);
  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash,
      role: input.role,
      ...(input.role === 'agent' ? { agentProfile: { create: {} } } : {}),
    },
  });

  const tokens = await issueTokens(user, meta);
  mailer.send({ to: user.email, ...welcomeEmail(user.name) }).catch((err) => log.warn({ err }, 'welcome email failed'));
  log.info({ userId: user.id, role: user.role }, 'user registered');
  return { user: toUserDto(user), tokens: publicTokens(tokens) };
}

export async function login(input: LoginInput, meta: SessionMeta = {}): Promise<AuthResponse> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user) {
    await fakePasswordCheck(input.password);
    throw HttpError.unauthorized('Invalid email or password');
  }
  const ok = await verifyPassword(input.password, user.passwordHash);
  if (!ok) throw HttpError.unauthorized('Invalid email or password');

  const [tokens, updated] = await Promise.all([
    issueTokens(user, meta),
    prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }),
  ]);
  return { user: toUserDto(updated), tokens: publicTokens(tokens) };
}

/**
 * Rotates a refresh token. Each token is single-use: presenting an already-rotated token is treated as
 * theft and revokes every token in its family, forcing the legitimate user to sign in again.
 */
export async function refresh(refreshToken: string, meta: SessionMeta = {}): Promise<AuthTokens> {
  const tokenHash = hashToken(refreshToken);
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: { select: { id: true, role: true } } },
  });
  if (!stored) throw HttpError.unauthorized('Invalid refresh token');

  if (stored.revokedAt) {
    await revokeFamily(stored.familyId);
    log.warn({ userId: stored.userId, familyId: stored.familyId }, 'refresh token reuse detected; family revoked');
    throw HttpError.unauthorized('Refresh token has been revoked');
  }
  if (stored.expiresAt.getTime() <= Date.now()) {
    throw HttpError.unauthorized('Refresh token has expired');
  }

  // Claim the token atomically so two concurrent refreshes cannot both succeed.
  const claimed = await prisma.refreshToken.updateMany({
    where: { id: stored.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (claimed.count === 0) {
    await revokeFamily(stored.familyId);
    throw HttpError.unauthorized('Refresh token has been revoked');
  }

  const next = await issueTokens(stored.user, meta, stored.familyId);
  await prisma.refreshToken.update({ where: { id: stored.id }, data: { replacedById: next.refreshTokenId } });
  return publicTokens(next);
}

/** Revokes a single refresh token. Idempotent: unknown or already-revoked tokens are ignored. */
export async function logout(refreshToken: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(refreshToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeFamily(familyId: string): Promise<number> {
  const res = await prisma.refreshToken.updateMany({
    where: { familyId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return res.count;
}

/** Signs the user out everywhere. */
export async function revokeAllSessions(userId: string): Promise<number> {
  const res = await prisma.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return res.count;
}

export async function getMe(userId: string): Promise<User> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw HttpError.unauthorized('Account no longer exists');
  return toUserDto(user);
}

/** Always resolves (no account enumeration). Sends a single-use reset link when the account exists. */
export async function forgotPassword({ email }: ForgotPasswordInput): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, email: true } });
  if (!user) {
    log.debug('password reset requested for unknown email');
    return;
  }

  const token = generateOpaqueToken(32);
  await prisma.$transaction([
    prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
    prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: addSeconds(new Date(), env.PASSWORD_RESET_TTL_MINUTES * 60),
      },
    }),
  ]);

  const resetUrl = `${env.CLIENT_URL.replace(/\/$/, '')}/reset-password?token=${encodeURIComponent(token)}`;
  try {
    await mailer.send({ to: user.email, ...passwordResetEmail(user.name, resetUrl, env.PASSWORD_RESET_TTL_MINUTES) });
  } catch (err) {
    log.error({ err, userId: user.id }, 'failed to send password reset email');
  }
}

export async function resetPassword({ token, password }: ResetPasswordInput): Promise<void> {
  const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) {
    throw HttpError.badRequest('This reset link is invalid or has expired');
  }

  const passwordHash = await hashPassword(password);
  const now = new Date();
  await prisma.$transaction([
    prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
    prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: now } }),
    prisma.refreshToken.updateMany({ where: { userId: record.userId, revokedAt: null }, data: { revokedAt: now } }),
  ]);
  log.info({ userId: record.userId }, 'password reset completed');
}

/** Removes expired/revoked refresh tokens and stale reset tokens. Safe to run periodically. */
export async function purgeExpiredTokens(olderThanDays = 7): Promise<{ refresh: number; reset: number }> {
  const cutoff = addDays(new Date(), -olderThanDays);
  const [refreshRes, resetRes] = await prisma.$transaction([
    prisma.refreshToken.deleteMany({
      where: { OR: [{ expiresAt: { lt: new Date() } }, { revokedAt: { lt: cutoff } }] },
    }),
    prisma.passwordResetToken.deleteMany({
      where: { OR: [{ expiresAt: { lt: new Date() } }, { usedAt: { not: null } }] },
    }),
  ]);
  return { refresh: refreshRes.count, reset: resetRes.count };
}
