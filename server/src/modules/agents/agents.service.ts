import { Prisma } from '@prisma/client';
import type { AgentDashboardStats, AgentProfile, Paginated, Property, Review, UserRole } from '@estatehub/shared';
import { prisma, logger, HttpError, paginate, buildPaginated } from '../../lib';
import {
  agentProfileInclude,
  propertyListInclude,
  publicUserSelect,
  toAgentProfileDto,
  toPropertyDto,
  toReviewDto,
} from '../common/mappers';
import { requireAgentProfile, resolveAgentProfileId } from '../common/access';
import { createNotification } from '../notifications/notifications.service';
import { averageRating, fillDailySeries, startOfUtcDay, startOfUtcYear } from './agents.stats';
import type {
  AddReviewBody,
  AgentListingsQuery,
  DashboardQuery,
  ListAgentsQuery,
  UpsertProfileBody,
} from './agents.schemas';

const log = logger.child({ module: 'agents' });

const MAX_REVIEWS_RETURNED = 100;
const TOP_LISTINGS = 5;

export interface Actor {
  id: string;
  role: UserRole;
}

// ---------------------------------------------------------------------------
// Directory
// ---------------------------------------------------------------------------

const AGENT_ORDER: Record<ListAgentsQuery['sort'], Prisma.AgentProfileOrderByWithRelationInput[]> = {
  rating: [{ rating: 'desc' }, { reviewCount: 'desc' }, { createdAt: 'asc' }],
  reviews: [{ reviewCount: 'desc' }, { rating: 'desc' }],
  experience: [{ yearsExperience: 'desc' }, { rating: 'desc' }],
  listings: [{ properties: { _count: 'desc' } }, { rating: 'desc' }],
  name: [{ user: { name: 'asc' } }],
};

export function buildAgentWhere(query: Pick<ListAgentsQuery, 'city' | 'q' | 'specialty' | 'verified' | 'minRating'>): Prisma.AgentProfileWhereInput {
  const and: Prisma.AgentProfileWhereInput[] = [{ user: { role: 'agent' } }];
  if (query.verified !== undefined) and.push({ verified: query.verified });
  if (query.minRating !== undefined) and.push({ rating: { gte: query.minRating } });
  if (query.specialty) and.push({ specialties: { has: query.specialty } });
  if (query.city) {
    and.push({
      OR: [
        { serviceAreas: { has: query.city } },
        { properties: { some: { status: 'active', city: { equals: query.city, mode: 'insensitive' } } } },
      ],
    });
  }
  if (query.q) {
    and.push({
      OR: [
        { user: { name: { contains: query.q, mode: 'insensitive' } } },
        { agencyName: { contains: query.q, mode: 'insensitive' } },
        { specialties: { has: query.q } },
        { serviceAreas: { has: query.q } },
      ],
    });
  }
  return { AND: and };
}

export async function listAgents(query: ListAgentsQuery): Promise<Paginated<AgentProfile>> {
  const where = buildAgentWhere(query);
  const { skip, take } = paginate(query.page, query.pageSize);
  const [rows, total] = await prisma.$transaction([
    prisma.agentProfile.findMany({
      where,
      include: agentProfileInclude,
      orderBy: [...AGENT_ORDER[query.sort], { id: 'asc' }],
      skip,
      take,
    }),
    prisma.agentProfile.count({ where }),
  ]);
  return buildPaginated(rows.map(toAgentProfileDto), total, query.page, take);
}

export async function getAgent(idOrUserId: string): Promise<AgentProfile> {
  const id = await resolveAgentProfileId(idOrUserId);
  const row = await prisma.agentProfile.findUniqueOrThrow({ where: { id }, include: agentProfileInclude });
  return toAgentProfileDto(row);
}

export async function agentListings(idOrUserId: string, query: AgentListingsQuery): Promise<Paginated<Property>> {
  const agentId = await resolveAgentProfileId(idOrUserId);
  const where: Prisma.PropertyWhereInput = {
    agentId,
    status: query.status ?? 'active',
    ...(query.listingType ? { listingType: query.listingType } : {}),
  };
  const { skip, take } = paginate(query.page, query.pageSize);
  const [rows, total] = await prisma.$transaction([
    prisma.property.findMany({
      where,
      include: propertyListInclude,
      orderBy: [{ featured: 'desc' }, { createdAt: 'desc' }],
      skip,
      take,
    }),
    prisma.property.count({ where }),
  ]);
  return buildPaginated(rows.map(toPropertyDto), total, query.page, take);
}

// ---------------------------------------------------------------------------
// Reviews
// ---------------------------------------------------------------------------

export async function listReviews(idOrUserId: string): Promise<Review[]> {
  const agentId = await resolveAgentProfileId(idOrUserId);
  const rows = await prisma.review.findMany({
    where: { agentId },
    include: { author: { select: publicUserSelect } },
    orderBy: { createdAt: 'desc' },
    take: MAX_REVIEWS_RETURNED,
  });
  return rows.map(toReviewDto);
}

/** Recomputes the denormalized rating/reviewCount from the review table. */
async function recalculateRating(tx: Prisma.TransactionClient, agentId: string): Promise<void> {
  const agg = await tx.review.aggregate({ where: { agentId }, _sum: { rating: true }, _count: { _all: true } });
  const count = agg._count._all;
  await tx.agentProfile.update({
    where: { id: agentId },
    data: { rating: averageRating(agg._sum.rating ?? 0, count), reviewCount: count },
  });
}

/**
 * Adds (or replaces) the caller's review of an agent. One review per author
 * per agent; posting again edits the existing review.
 */
export async function addReview(actor: Actor, idOrUserId: string, input: AddReviewBody): Promise<{ review: Review; created: boolean }> {
  const agentId = await resolveAgentProfileId(idOrUserId);
  const agent = await prisma.agentProfile.findUniqueOrThrow({ where: { id: agentId }, select: { userId: true } });
  if (agent.userId === actor.id) throw HttpError.badRequest('You cannot review yourself');

  // Only people who actually dealt with the agent may review them.
  const [appointments, inquiries, conversations] = await Promise.all([
    prisma.appointment.count({ where: { agentId, buyerId: actor.id, status: { in: ['confirmed', 'completed'] } } }),
    prisma.inquiry.count({ where: { userId: actor.id, property: { agentId } } }),
    prisma.conversation.count({
      where: {
        AND: [{ participants: { some: { userId: actor.id } } }, { participants: { some: { userId: agent.userId } } }],
      },
    }),
  ]);
  if (actor.role !== 'admin' && appointments + inquiries + conversations === 0) {
    throw HttpError.forbidden('You can review an agent after contacting them or attending a viewing');
  }

  const { row, created } = await prisma.$transaction(async (tx) => {
    const existing = await tx.review.findUnique({
      where: { agentId_authorId: { agentId, authorId: actor.id } },
      select: { id: true },
    });
    const row = await tx.review.upsert({
      where: { agentId_authorId: { agentId, authorId: actor.id } },
      create: { agentId, authorId: actor.id, rating: input.rating, comment: input.comment },
      update: { rating: input.rating, comment: input.comment },
      include: { author: { select: publicUserSelect } },
    });
    await recalculateRating(tx, agentId);
    return { row, created: !existing };
  });

  if (created) {
    void createNotification({
      userId: agent.userId,
      type: 'system',
      title: `New ${input.rating}-star review`,
      body: `${row.author.name} reviewed you: "${input.comment.slice(0, 120)}"`,
      link: `/agents/${agentId}#reviews`,
    });
  }
  log.info({ agentId, authorId: actor.id, rating: input.rating, created }, 'Agent review saved');
  return { review: toReviewDto(row), created };
}

export async function deleteOwnReview(actor: Actor, idOrUserId: string): Promise<void> {
  const agentId = await resolveAgentProfileId(idOrUserId);
  await prisma.$transaction(async (tx) => {
    const result = await tx.review.deleteMany({ where: { agentId, authorId: actor.id } });
    if (result.count === 0) throw HttpError.notFound('Review not found');
    await recalculateRating(tx, agentId);
  });
}

// ---------------------------------------------------------------------------
// Own profile (/agents/me)
// ---------------------------------------------------------------------------

export async function getMyProfile(actor: Actor): Promise<AgentProfile> {
  const profile = await requireAgentProfile(actor.id);
  const row = await prisma.agentProfile.findUniqueOrThrow({ where: { id: profile.id }, include: agentProfileInclude });
  return toAgentProfileDto(row);
}

export async function upsertMyProfile(actor: Actor, input: UpsertProfileBody): Promise<AgentProfile> {
  if (actor.role !== 'agent') throw HttpError.forbidden('Only agents have a public agent profile');
  const existing = await prisma.agentProfile.findUnique({ where: { userId: actor.id } });

  if (input.licenseNumber) {
    const clash = await prisma.agentProfile.findFirst({
      where: {
        licenseNumber: { equals: input.licenseNumber, mode: 'insensitive' },
        NOT: { userId: actor.id },
      },
      select: { id: true },
    });
    if (clash) throw HttpError.conflict('This license number is already registered', { fields: ['licenseNumber'] });
  }

  // Verification applies to a specific license; changing it requires re-verification.
  const licenseChanged = existing ? existing.licenseNumber.toLowerCase() !== input.licenseNumber.toLowerCase() : false;
  const row = await prisma.agentProfile.upsert({
    where: { userId: actor.id },
    create: { userId: actor.id, ...input },
    update: { ...input, ...(licenseChanged ? { verified: false } : {}) },
    include: agentProfileInclude,
  });
  if (licenseChanged && existing?.verified) {
    log.info({ agentId: row.id }, 'License changed; verification reset');
  }
  return toAgentProfileDto(row);
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

async function viewsByDay(agentId: string, days: number, now: Date): Promise<Array<{ date: string; views: number }>> {
  const since = startOfUtcDay(now, days - 1);
  const rows = await prisma.$queryRaw<Array<{ day: string; views: bigint | number }>>(Prisma.sql`
    SELECT to_char(date_trunc('day', v."viewedAt"), 'YYYY-MM-DD') AS day,
           COUNT(*)::int AS views
    FROM "PropertyView" v
    JOIN "Property" p ON p."id" = v."propertyId"
    WHERE p."agentId" = ${agentId}
      AND v."viewedAt" >= ${since}
    GROUP BY 1
    ORDER BY 1
  `);
  return fillDailySeries(rows, days, now);
}

export async function dashboard(actor: Actor, query: DashboardQuery): Promise<AgentDashboardStats> {
  const profile = await requireAgentProfile(actor.id);
  const agentId = profile.id;
  const now = new Date();

  const [activeListings, pendingListings, soldThisYear, views, newInquiries, upcomingAppointments, top, series] =
    await Promise.all([
      prisma.property.count({ where: { agentId, status: 'active' } }),
      prisma.property.count({ where: { agentId, status: 'pending' } }),
      // There is no dedicated closing date; the status change is the last update of a closed listing.
      prisma.property.count({
        where: { agentId, status: { in: ['sold', 'rented'] }, updatedAt: { gte: startOfUtcYear(now) } },
      }),
      prisma.property.aggregate({ where: { agentId }, _sum: { viewCount: true } }),
      prisma.inquiry.count({ where: { status: 'new', property: { agentId } } }),
      prisma.appointment.count({
        where: { agentId, status: { in: ['requested', 'confirmed'] }, scheduledAt: { gte: now } },
      }),
      prisma.property.findMany({
        where: { agentId, status: { in: ['active', 'pending'] } },
        select: { id: true, title: true, slug: true, viewCount: true, favoriteCount: true },
        orderBy: [{ viewCount: 'desc' }, { favoriteCount: 'desc' }],
        take: TOP_LISTINGS,
      }),
      viewsByDay(agentId, query.days, now),
    ]);

  return {
    activeListings,
    pendingListings,
    soldThisYear,
    totalViews: views._sum.viewCount ?? 0,
    newInquiries,
    upcomingAppointments,
    viewsByDay: series,
    topListings: top,
  };
}
