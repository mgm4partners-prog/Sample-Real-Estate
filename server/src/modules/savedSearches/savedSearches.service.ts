import type { Prisma } from '@prisma/client';
import type { PropertySearchParams, SavedSearch } from '@estatehub/shared';
import { prisma, logger, HttpError } from '../../lib';
import { jsonToSearchParams, toSavedSearchDto } from '../common/mappers';
import { compact } from '../common/access';
import { createNotification } from '../notifications/notifications.service';
import { buildPropertyWhere } from '../properties/properties.query';
import {
  notifySavedSearchMatches,
  type MatchableProperty,
  type SavedSearchCandidate,
} from './savedSearches.matcher';
import type { CreateSavedSearchBody, UpdateSavedSearchBody } from './savedSearches.schemas';

const log = logger.child({ module: 'savedSearches' });

export const MAX_SAVED_SEARCHES_PER_USER = 25;
/** Searches loaded per page when fanning out alerts for a new listing. */
const ALERT_BATCH_SIZE = 1_000;

const toJson = (params: PropertySearchParams) => params as unknown as Prisma.InputJsonValue;

async function loadOwned(userId: string, id: string) {
  const row = await prisma.savedSearch.findUnique({ where: { id } });
  if (!row || row.userId !== userId) throw HttpError.notFound('Saved search not found');
  return row;
}

async function assertNameAvailable(userId: string, name: string, excludeId?: string): Promise<void> {
  const clash = await prisma.savedSearch.findFirst({
    where: {
      userId,
      name: { equals: name, mode: 'insensitive' },
      ...(excludeId ? { NOT: { id: excludeId } } : {}),
    },
    select: { id: true },
  });
  if (clash) throw HttpError.conflict('You already have a saved search with this name', { fields: ['name'] });
}

// ---------------------------------------------------------------------------
// CRUD
// ---------------------------------------------------------------------------

export async function listSavedSearches(userId: string): Promise<SavedSearch[]> {
  const rows = await prisma.savedSearch.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: MAX_SAVED_SEARCHES_PER_USER,
  });
  return rows.map(toSavedSearchDto);
}

export async function createSavedSearch(userId: string, input: CreateSavedSearchBody): Promise<SavedSearch> {
  const count = await prisma.savedSearch.count({ where: { userId } });
  if (count >= MAX_SAVED_SEARCHES_PER_USER) {
    throw HttpError.badRequest(`You can keep at most ${MAX_SAVED_SEARCHES_PER_USER} saved searches`);
  }
  await assertNameAvailable(userId, input.name);
  const row = await prisma.savedSearch.create({
    data: {
      userId,
      name: input.name,
      params: toJson(input.params),
      alertsEnabled: input.alertsEnabled,
    },
  });
  log.debug({ userId, savedSearchId: row.id }, 'Saved search created');
  return toSavedSearchDto(row);
}

export async function updateSavedSearch(userId: string, id: string, input: UpdateSavedSearchBody): Promise<SavedSearch> {
  await loadOwned(userId, id);
  if (input.name) await assertNameAvailable(userId, input.name, id);
  const { params, ...rest } = input;
  const row = await prisma.savedSearch.update({
    where: { id },
    data: {
      ...compact(rest),
      ...(params ? { params: toJson(params) } : {}),
    },
  });
  return toSavedSearchDto(row);
}

export async function deleteSavedSearch(userId: string, id: string): Promise<void> {
  const result = await prisma.savedSearch.deleteMany({ where: { id, userId } });
  if (result.count === 0) throw HttpError.notFound('Saved search not found');
}

/** How many active listings currently match a saved search (shown as a badge in the UI). */
export async function countMatches(userId: string, id: string): Promise<{ count: number }> {
  const row = await loadOwned(userId, id);
  const count = await prisma.property.count({ where: buildPropertyWhere(jsonToSearchParams(row.params)) });
  return { count };
}

// ---------------------------------------------------------------------------
// Alerts
// ---------------------------------------------------------------------------

/** Property row shape accepted by the alert dispatcher (a superset of MatchableProperty). */
export type AlertableProperty = Omit<MatchableProperty, 'agentUserId'> & {
  agent?: { userId: string } | null;
};

async function loadAlertCandidates(excludeUserId: string | null): Promise<SavedSearchCandidate[]> {
  const out: SavedSearchCandidate[] = [];
  let cursor: string | undefined;
  for (;;) {
    const rows = await prisma.savedSearch.findMany({
      where: { alertsEnabled: true, ...(excludeUserId ? { NOT: { userId: excludeUserId } } : {}) },
      select: { id: true, userId: true, name: true, params: true, alertsEnabled: true },
      orderBy: { id: 'asc' },
      take: ALERT_BATCH_SIZE,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });
    for (const r of rows) out.push({ ...r, params: jsonToSearchParams(r.params) });
    if (rows.length < ALERT_BATCH_SIZE) break;
    cursor = rows[rows.length - 1].id;
  }
  return out;
}

/**
 * Notifies users whose saved searches match a newly published listing.
 * Fire-and-forget from the properties service: it never throws and resolves
 * to the number of notifications sent.
 */
export async function dispatchSavedSearchAlerts(property: AlertableProperty): Promise<number> {
  try {
    const agentUserId = property.agent?.userId ?? null;
    const matchable: MatchableProperty = { ...property, agentUserId };
    const sent = await notifySavedSearchMatches(matchable, {
      loadSearches: () => loadAlertCandidates(agentUserId),
      notify: async (n) => {
        await createNotification(
          { userId: n.userId, type: n.type, title: n.title, body: n.body, link: n.link },
          { strict: true },
        );
        await prisma.savedSearch.update({ where: { id: n.searchId }, data: { lastAlertedAt: new Date() } });
      },
      onError: (err, n) => log.warn({ err, savedSearchId: n.searchId }, 'Saved search alert failed'),
    });
    if (sent > 0) log.info({ propertyId: property.id, sent }, 'Saved search alerts dispatched');
    return sent;
  } catch (err) {
    log.error({ err, propertyId: property.id }, 'Saved search alert dispatch failed');
    return 0;
  }
}
