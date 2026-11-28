import type { Favorite } from '@estatehub/shared';
import { prisma, logger, HttpError } from '../../lib';
import { propertyListInclude, toFavoriteDto } from '../common/mappers';
import { isPubliclyVisible } from '../properties/properties.status';

const log = logger.child({ module: 'favorites' });

/** Upper bound on favorites per user, to keep the list endpoint unpaginated and fast. */
export const MAX_FAVORITES_PER_USER = 500;

export async function listFavorites(userId: string, includeProperty = true): Promise<Favorite[]> {
  const rows = await prisma.favorite.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    include: { property: { include: propertyListInclude } },
    take: MAX_FAVORITES_PER_USER,
  });
  // Hide listings that were taken down (draft/archived) after being saved; the
  // favorite row is kept so it reappears if the listing is re-published.
  return rows
    .filter((row) => isPubliclyVisible(row.property.status))
    .map(({ property, ...fav }) => toFavoriteDto(includeProperty ? { ...fav, property } : fav));
}

/** Property ids the user has saved — lets the client render heart icons cheaply. */
export async function favoritePropertyIds(userId: string): Promise<string[]> {
  const rows = await prisma.favorite.findMany({
    where: { userId },
    select: { propertyId: true },
    orderBy: { createdAt: 'desc' },
    take: MAX_FAVORITES_PER_USER,
  });
  return rows.map((r) => r.propertyId);
}

/**
 * Saves a listing for the user. Idempotent: favoriting an already-saved
 * listing returns the existing row with `created: false`.
 */
export async function addFavorite(userId: string, propertyId: string): Promise<{ favorite: Favorite; created: boolean }> {
  const property = await prisma.property.findUnique({
    where: { id: propertyId },
    select: { id: true, status: true },
  });
  if (!property || !isPubliclyVisible(property.status)) throw HttpError.notFound('Property not found');

  const existing = await prisma.favorite.findUnique({
    where: { userId_propertyId: { userId, propertyId } },
    include: { property: { include: propertyListInclude } },
  });
  if (existing) return { favorite: toFavoriteDto(existing), created: false };

  const count = await prisma.favorite.count({ where: { userId } });
  if (count >= MAX_FAVORITES_PER_USER) {
    throw HttpError.badRequest(`You can save at most ${MAX_FAVORITES_PER_USER} listings`);
  }

  try {
    const [row] = await prisma.$transaction([
      prisma.favorite.create({
        data: { userId, propertyId },
        include: { property: { include: propertyListInclude } },
      }),
      prisma.property.update({ where: { id: propertyId }, data: { favoriteCount: { increment: 1 } } }),
    ]);
    // The property include was read inside the same transaction before the
    // counter bump; reflect the increment in the response.
    row.property.favoriteCount += 1;
    return { favorite: toFavoriteDto(row), created: true };
  } catch (err) {
    // Lost a race with a concurrent request for the same pair: return the winner.
    if ((err as { code?: string }).code === 'P2002') {
      const row = await prisma.favorite.findUniqueOrThrow({
        where: { userId_propertyId: { userId, propertyId } },
        include: { property: { include: propertyListInclude } },
      });
      return { favorite: toFavoriteDto(row), created: false };
    }
    throw err;
  }
}

/** Removes a saved listing. Idempotent: removing a non-favorite is a no-op. */
export async function removeFavorite(userId: string, propertyId: string): Promise<boolean> {
  const removed = await prisma.$transaction(async (tx) => {
    const result = await tx.favorite.deleteMany({ where: { userId, propertyId } });
    if (result.count === 0) return false;
    // Guard against negative counters if data was ever edited by hand.
    await tx.property.updateMany({
      where: { id: propertyId, favoriteCount: { gt: 0 } },
      data: { favoriteCount: { decrement: 1 } },
    });
    return true;
  });
  if (removed) log.debug({ userId, propertyId }, 'Favorite removed');
  return removed;
}
