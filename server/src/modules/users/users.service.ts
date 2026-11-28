import type { Prisma } from '@prisma/client';
import type { Paginated, User } from '@estatehub/shared';
import { HttpError } from '../../lib/httpError';
import { logger } from '../../lib/logger';
import { buildPaginated, paginate } from '../../lib/pagination';
import { hashPassword, verifyPassword } from '../../lib/password';
import { prisma } from '../../lib/prisma';
import { toUserDto } from '../../lib/serializers';
import { revokeAllSessions } from '../auth/auth.service';
import type { AdminUpdateUserInput, ChangePasswordInput, ListUsersQuery, UpdateMeInput } from './users.schemas';

const log = logger.child({ module: 'users' });

async function assertEmailAvailable(email: string, exceptUserId: string): Promise<void> {
  const owner = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (owner && owner.id !== exceptUserId) {
    throw HttpError.conflict('An account with this email already exists', { fields: ['email'] });
  }
}

async function findUserOrThrow(id: string) {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw HttpError.notFound('User not found');
  return user;
}

export async function updateMe(userId: string, input: UpdateMeInput): Promise<User> {
  await findUserOrThrow(userId);
  if (input.email) await assertEmailAvailable(input.email, userId);
  const user = await prisma.user.update({ where: { id: userId }, data: input });
  return toUserDto(user);
}

export async function changePassword(userId: string, input: ChangePasswordInput): Promise<void> {
  const user = await findUserOrThrow(userId);
  const ok = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!ok) throw HttpError.badRequest('Current password is incorrect', [{ path: 'body.currentPassword', message: 'Incorrect password' }]);

  await prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(input.newPassword) } });
  const revoked = await revokeAllSessions(userId);
  log.info({ userId, revoked }, 'password changed; sessions revoked');
}

const SORTS: Record<ListUsersQuery['sort'], Prisma.UserOrderByWithRelationInput> = {
  newest: { createdAt: 'desc' },
  oldest: { createdAt: 'asc' },
  name: { name: 'asc' },
};

export async function listUsers(query: ListUsersQuery): Promise<Paginated<User>> {
  const where: Prisma.UserWhereInput = {};
  if (query.role) where.role = query.role;
  if (query.q) {
    where.OR = [
      { name: { contains: query.q, mode: 'insensitive' } },
      { email: { contains: query.q, mode: 'insensitive' } },
    ];
  }
  const { skip, take } = paginate(query.page, query.pageSize);
  const [items, total] = await prisma.$transaction([
    prisma.user.findMany({ where, skip, take, orderBy: [SORTS[query.sort], { id: 'asc' }] }),
    prisma.user.count({ where }),
  ]);
  return buildPaginated(items.map(toUserDto), total, query.page, query.pageSize);
}

export async function adminUpdateUser(actorId: string, targetId: string, input: AdminUpdateUserInput): Promise<User> {
  const target = await findUserOrThrow(targetId);
  if (actorId === targetId && input.role && input.role !== 'admin') {
    throw HttpError.badRequest('You cannot remove your own admin role');
  }
  if (input.email) await assertEmailAvailable(input.email, targetId);

  const user = await prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({ where: { id: targetId }, data: input });
    if (input.role === 'agent' && target.role !== 'agent') {
      await tx.agentProfile.upsert({ where: { userId: targetId }, create: { userId: targetId }, update: {} });
    }
    if (input.role && input.role !== target.role) {
      // Role is embedded in access tokens; force re-authentication so new permissions apply.
      await tx.refreshToken.updateMany({ where: { userId: targetId, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    return updated;
  });

  log.info({ actorId, targetId, fields: Object.keys(input) }, 'user updated by admin');
  return toUserDto(user);
}

export async function removeUser(actorId: string, targetId: string): Promise<void> {
  if (actorId === targetId) throw HttpError.badRequest('You cannot delete your own account here');
  const target = await findUserOrThrow(targetId);
  if (target.role === 'admin') {
    const admins = await prisma.user.count({ where: { role: 'admin' } });
    if (admins <= 1) throw HttpError.badRequest('Cannot delete the last admin account');
  }
  await prisma.user.delete({ where: { id: targetId } });
  log.info({ actorId, targetId }, 'user deleted by admin');
}
