import { Prisma } from '@prisma/client';
import { PROPERTY_TYPES, type AdminStats, type AgentProfile, type Paginated, type PropertyType } from '@estatehub/shared';
import { prisma, logger, paginate, buildPaginated } from '../../lib';
import { agentProfileInclude, toAgentProfileDto } from '../common/mappers';
import { resolveAgentProfileId } from '../common/access';
import { createNotification } from '../notifications/notifications.service';
import type { PendingAgentsQuery, StatsQuery, VerifyAgentBody } from './admin.schemas';

const log = logger.child({ module: 'admin' });

/** `YYYY-MM` keys for the `months` calendar months ending with `now`'s month (UTC), oldest first. */
export function monthKeys(months: number, now: Date = new Date()): string[] {
  const keys: string[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    keys.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return keys;
}

export function fillMonthlySeries(
  rows: ReadonlyArray<{ month: string; count: number | bigint }>,
  months: number,
  now: Date = new Date(),
): Array<{ month: string; count: number }> {
  const byMonth = new Map(rows.map((r) => [r.month, Number(r.count)]));
  return monthKeys(months, now).map((month) => ({ month, count: byMonth.get(month) ?? 0 }));
}

export function emptyTypeCounts(): Record<PropertyType, number> {
  return Object.fromEntries(PROPERTY_TYPES.map((t) => [t, 0])) as Record<PropertyType, number>;
}

export async function stats(query: StatsQuery): Promise<AdminStats> {
  const now = new Date();
  const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (query.months - 1), 1));

  const [users, agents, listings, activeListings, inquiries, byType, signups] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { role: 'agent' } }),
    prisma.property.count(),
    prisma.property.count({ where: { status: 'active' } }),
    prisma.inquiry.count(),
    prisma.property.groupBy({ by: ['propertyType'], _count: { _all: true } }),
    prisma.$queryRaw<Array<{ month: string; count: bigint | number }>>(Prisma.sql`
      SELECT to_char(date_trunc('month', "createdAt"), 'YYYY-MM') AS month,
             COUNT(*)::int AS count
      FROM "User"
      WHERE "createdAt" >= ${since}
      GROUP BY 1
      ORDER BY 1
    `),
  ]);

  const listingsByType = emptyTypeCounts();
  for (const row of byType) listingsByType[row.propertyType] = row._count._all;

  return {
    users,
    agents,
    listings,
    activeListings,
    inquiries,
    listingsByType,
    signupsByMonth: fillMonthlySeries(signups, query.months, now),
  };
}

/** Agents awaiting verification: profiles with a license number that are not yet verified. */
export async function pendingAgents(query: PendingAgentsQuery): Promise<Paginated<AgentProfile>> {
  const where: Prisma.AgentProfileWhereInput = {
    verified: false,
    licenseNumber: { not: '' },
    user: { role: 'agent' },
  };
  const { skip, take } = paginate(query.page, query.pageSize);
  const [rows, total] = await prisma.$transaction([
    prisma.agentProfile.findMany({ where, include: agentProfileInclude, orderBy: { updatedAt: 'asc' }, skip, take }),
    prisma.agentProfile.count({ where }),
  ]);
  return buildPaginated(rows.map(toAgentProfileDto), total, query.page, take);
}

export async function setAgentVerified(adminId: string, idOrUserId: string, input: VerifyAgentBody): Promise<AgentProfile> {
  const id = await resolveAgentProfileId(idOrUserId);
  const existing = await prisma.agentProfile.findUniqueOrThrow({ where: { id }, select: { verified: true, userId: true } });

  const row = await prisma.agentProfile.update({
    where: { id },
    data: { verified: input.verified },
    include: agentProfileInclude,
  });

  if (existing.verified !== input.verified) {
    log.info({ agentId: id, adminId, verified: input.verified }, 'Agent verification changed');
    void createNotification({
      userId: existing.userId,
      type: 'system',
      title: input.verified ? 'Your agent profile is verified' : 'Your agent verification was removed',
      body: input.verified
        ? 'Your profile now shows a verified badge to buyers.'
        : input.note ?? 'Please review your license details and contact support if you think this is a mistake.',
      link: '/dashboard/profile',
    });
  }
  return toAgentProfileDto(row);
}
