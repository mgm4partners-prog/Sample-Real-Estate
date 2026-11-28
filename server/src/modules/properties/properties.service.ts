import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import type { ListingStatus, Paginated, Property, PropertySearchParams, UserRole } from '@estatehub/shared';
import { prisma, logger, HttpError, paginate, buildPaginated, uniqueSlug } from '../../lib';
import { propertyInclude, propertyListInclude, toPropertyDto } from '../common/mappers';
import { compact, findAgentProfileId } from '../common/access';
import { createNotifications } from '../notifications/notifications.service';
import { dispatchSavedSearchAlerts } from '../savedSearches/savedSearches.service';
import { buildPropertyOrderBy, buildPropertyWhere, DEFAULT_PAGE_SIZE } from './properties.query';
import { allowedTransitions, canTransition, isPubliclyVisible } from './properties.status';
import { candidatePriceWindow, rankSimilar } from './properties.similar';
import type { CreatePropertyBody, FeaturedQuery, MineQuery, UpdatePropertyBody } from './properties.schemas';

const log = logger.child({ module: 'properties' });

/** A repeat view by the same viewer inside this window is not counted again. */
const VIEW_DEDUP_WINDOW_MS = 30 * 60 * 1000;

export interface Actor {
  id: string;
  role: UserRole;
}

export interface ViewerContext {
  user?: Actor;
  ip?: string;
  userAgent?: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function loadOwned(id: string, actor: Actor) {
  const row = await prisma.property.findUnique({ where: { id }, include: propertyInclude });
  if (!row) throw HttpError.notFound('Property not found');
  if (actor.role !== 'admin' && row.agent.userId !== actor.id) {
    throw HttpError.forbidden('You can only manage your own listings');
  }
  return row;
}

function propertySlugBase(title: string, city: string): string {
  return `${title} ${city}`;
}

function slugExists(excludeId?: string) {
  return async (candidate: string) =>
    (await prisma.property.count({ where: { slug: candidate, ...(excludeId ? { NOT: { id: excludeId } } : {}) } })) > 0;
}

function normalizeImages(images: Array<{ url: string; caption?: string | null; order?: number }>) {
  return images
    .map((img, idx) => ({ url: img.url, caption: img.caption ?? null, order: img.order ?? idx }))
    .sort((a, b) => a.order - b.order)
    .map((img, idx) => ({ ...img, order: idx }));
}

function hashViewer(ip: string | undefined, userAgent: string | undefined): string | null {
  if (!ip) return null;
  return createHash('sha256')
    .update(`${ip}|${userAgent ?? ''}`)
    .digest('hex')
    .slice(0, 32);
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export async function searchProperties(params: PropertySearchParams): Promise<Paginated<Property>> {
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? DEFAULT_PAGE_SIZE;
  const where = buildPropertyWhere(params);
  const { skip, take } = paginate(page, pageSize);
  const [rows, total] = await prisma.$transaction([
    prisma.property.findMany({
      where,
      orderBy: buildPropertyOrderBy(params.sort),
      include: propertyListInclude,
      skip,
      take,
    }),
    prisma.property.count({ where }),
  ]);
  return buildPaginated(rows.map(toPropertyDto), total, page, take);
}

export async function featuredProperties(query: FeaturedQuery): Promise<Property[]> {
  const where: Prisma.PropertyWhereInput = {
    status: 'active',
    ...(query.listingType ? { listingType: query.listingType } : {}),
  };
  const featured = await prisma.property.findMany({
    where: { ...where, featured: true },
    orderBy: [{ updatedAt: 'desc' }],
    include: propertyInclude,
    take: query.limit,
  });
  if (featured.length >= query.limit) return featured.map(toPropertyDto);

  // Top up with the most popular active listings so the home page is never sparse.
  const filler = await prisma.property.findMany({
    where: { ...where, featured: false },
    orderBy: [{ viewCount: 'desc' }, { favoriteCount: 'desc' }, { createdAt: 'desc' }],
    include: propertyInclude,
    take: query.limit - featured.length,
  });
  return [...featured, ...filler].map(toPropertyDto);
}

export async function getProperty(idOrSlug: string, viewer: ViewerContext): Promise<Property> {
  const row = await prisma.property.findFirst({
    where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    include: propertyInclude,
  });
  if (!row) throw HttpError.notFound('Property not found');

  const isOwner = viewer.user?.id === row.agent.userId;
  const isAdmin = viewer.user?.role === 'admin';
  if (!isPubliclyVisible(row.status) && !isOwner && !isAdmin) throw HttpError.notFound('Property not found');

  const dto = toPropertyDto(row);
  if (!isOwner && row.status === 'active') {
    const counted = await trackView(row.id, viewer);
    if (counted) dto.viewCount += 1;
  }
  return dto;
}

/**
 * Records a view and bumps the denormalized counter, de-duplicating repeat
 * views from the same user / client within VIEW_DEDUP_WINDOW_MS. Failures are
 * logged and swallowed: view tracking must never break the detail page.
 */
export async function trackView(propertyId: string, viewer: ViewerContext): Promise<boolean> {
  try {
    const userId = viewer.user?.id ?? null;
    const ipHash = hashViewer(viewer.ip, viewer.userAgent);
    if (userId || ipHash) {
      const since = new Date(Date.now() - VIEW_DEDUP_WINDOW_MS);
      const recent = await prisma.propertyView.findFirst({
        where: { propertyId, viewedAt: { gte: since }, ...(userId ? { userId } : { ipHash }) },
        select: { id: true },
      });
      if (recent) return false;
    }
    await prisma.$transaction([
      prisma.propertyView.create({ data: { propertyId, userId, ipHash } }),
      prisma.property.update({ where: { id: propertyId }, data: { viewCount: { increment: 1 } } }),
    ]);
    return true;
  } catch (err) {
    log.warn({ err, propertyId }, 'Failed to record property view');
    return false;
  }
}

export async function similarProperties(id: string, limit: number): Promise<Property[]> {
  const base = await prisma.property.findFirst({ where: { OR: [{ id }, { slug: id }] } });
  if (!base) throw HttpError.notFound('Property not found');

  // Coarse DB pre-filter, then fine-grained scoring in memory.
  const candidates = await prisma.property.findMany({
    where: {
      id: { not: base.id },
      status: 'active',
      listingType: base.listingType,
      price: candidatePriceWindow(base.price),
      OR: [
        { city: { equals: base.city, mode: 'insensitive' } },
        { lat: { gte: base.lat - 0.5, lte: base.lat + 0.5 }, lng: { gte: base.lng - 0.5, lte: base.lng + 0.5 } },
      ],
    },
    include: propertyListInclude,
    orderBy: { createdAt: 'desc' },
    take: 200,
  });

  return rankSimilar(base, candidates, { limit }).map(({ item }) => toPropertyDto(item));
}

export async function myProperties(actor: Actor, query: MineQuery): Promise<Paginated<Property>> {
  const agentId = await findAgentProfileId(actor.id);
  if (!agentId) return buildPaginated([], 0, query.page, query.pageSize);
  const where = buildPropertyWhere(
    { q: query.q },
    { agentId, statuses: query.status ? [query.status] : [] },
  );
  const { skip, take } = paginate(query.page, query.pageSize);
  const [rows, total] = await prisma.$transaction([
    prisma.property.findMany({
      where,
      orderBy: [{ updatedAt: 'desc' }, ...buildPropertyOrderBy(query.sort)],
      include: propertyListInclude,
      skip,
      take,
    }),
    prisma.property.count({ where }),
  ]);
  return buildPaginated(rows.map(toPropertyDto), total, query.page, take);
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

async function resolveOwnerAgentId(actor: Actor, requestedAgentId?: string): Promise<string> {
  if (actor.role === 'admin' && requestedAgentId) {
    const exists = await prisma.agentProfile.count({ where: { id: requestedAgentId } });
    if (!exists) throw HttpError.badRequest('agentId does not reference an existing agent');
    return requestedAgentId;
  }
  const own = await findAgentProfileId(actor.id);
  if (!own) throw HttpError.forbidden('Only agents can create listings');
  return own;
}

export async function createProperty(actor: Actor, input: CreatePropertyBody): Promise<Property> {
  const agentId = await resolveOwnerAgentId(actor, input.agentId);
  const slug = await uniqueSlug(propertySlugBase(input.title, input.address.city), slugExists());
  const { address, images, agentId: _ignored, featured, ...fields } = input;

  const row = await prisma.property.create({
    data: {
      ...fields,
      ...address,
      slug,
      agentId,
      // Only admins can feature listings.
      featured: actor.role === 'admin' ? featured : false,
      publishedAt: input.status === 'active' ? new Date() : null,
      images: { create: normalizeImages(images) },
    },
    include: propertyInclude,
  });
  log.info({ propertyId: row.id, agentId }, 'Property created');

  if (row.status === 'active') void dispatchSavedSearchAlerts(row);
  return toPropertyDto(row);
}

export async function updateProperty(actor: Actor, id: string, input: UpdatePropertyBody): Promise<Property> {
  const existing = await loadOwned(id, actor);
  const { address, images, featured, ...fields } = input;

  const data: Prisma.PropertyUpdateInput = {
    ...compact(fields),
    ...(address ? compact(address) : {}),
  };
  if (featured !== undefined) {
    if (actor.role !== 'admin') throw HttpError.forbidden('Only admins can feature listings');
    data.featured = featured;
  }
  const newTitle = input.title ?? existing.title;
  const newCity = address?.city ?? existing.city;
  if ((input.title && input.title !== existing.title) || (address?.city && address.city !== existing.city)) {
    data.slug = await uniqueSlug(propertySlugBase(newTitle, newCity), slugExists(id));
  }

  const row = await prisma.$transaction(async (tx) => {
    if (images) {
      await tx.propertyImage.deleteMany({ where: { propertyId: id } });
      if (images.length) {
        await tx.propertyImage.createMany({ data: normalizeImages(images).map((img) => ({ ...img, propertyId: id })) });
      }
    }
    return tx.property.update({ where: { id }, data, include: propertyInclude });
  });

  if (input.price !== undefined && input.price < existing.price && row.status === 'active') {
    void notifyPriceDrop(row.id, row.slug, row.title, existing.price, input.price);
  }
  return toPropertyDto(row);
}

async function notifyPriceDrop(propertyId: string, slug: string, title: string, oldPrice: number, newPrice: number) {
  try {
    const favorites = await prisma.favorite.findMany({ where: { propertyId }, select: { userId: true } });
    const pct = Math.round(((oldPrice - newPrice) / oldPrice) * 100);
    const fmt = (n: number) => `$${n.toLocaleString('en-US')}`;
    await createNotifications(
      favorites.map((f) => ({
        userId: f.userId,
        type: 'price_drop' as const,
        title: `Price drop: ${title}`,
        body: `Now ${fmt(newPrice)} (was ${fmt(oldPrice)}, ${pct}% off).`,
        link: `/properties/${slug}`,
      })),
    );
  } catch (err) {
    log.error({ err, propertyId }, 'Failed to send price drop notifications');
  }
}

export async function deleteProperty(actor: Actor, id: string): Promise<void> {
  const existing = await loadOwned(id, actor);
  const openAppointments = await prisma.appointment.count({
    where: { propertyId: id, status: { in: ['requested', 'confirmed'] }, scheduledAt: { gte: new Date() } },
  });
  if (openAppointments > 0 && actor.role !== 'admin') {
    throw HttpError.conflict('Listing has upcoming appointments; cancel them or archive the listing instead', {
      openAppointments,
    });
  }
  await prisma.property.delete({ where: { id: existing.id } });
  log.info({ propertyId: id, by: actor.id }, 'Property deleted');
}

export async function setPropertyStatus(actor: Actor, id: string, status: ListingStatus): Promise<Property> {
  const existing = await loadOwned(id, actor);
  const check = canTransition(existing.status, status, existing.listingType);
  if (!check.ok) throw HttpError.badRequest(check.reason ?? 'Invalid status transition', { from: existing.status, to: status });

  if (status === 'active' && existing.images.length === 0) {
    throw HttpError.badRequest('Add at least one photo before publishing the listing');
  }

  const firstPublish = status === 'active' && !existing.publishedAt;
  const row = await prisma.property.update({
    where: { id },
    data: {
      status,
      ...(firstPublish ? { publishedAt: new Date() } : {}),
      // Featured placement only makes sense while the listing is live.
      ...(status === 'archived' || status === 'draft' ? { featured: false } : {}),
    },
    include: propertyInclude,
  });

  if (firstPublish) void dispatchSavedSearchAlerts(row);
  log.info({ propertyId: id, from: existing.status, to: status }, 'Property status changed');
  return toPropertyDto(row);
}


/** Current status plus the statuses the owner may move the listing to. */
export async function statusOptions(actor: Actor, id: string): Promise<{ status: ListingStatus; allowed: ListingStatus[] }> {
  const existing = await loadOwned(id, actor);
  return { status: existing.status, allowed: allowedTransitions(existing.status, existing.listingType) };
}
