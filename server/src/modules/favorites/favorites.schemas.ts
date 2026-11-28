import { z } from 'zod';

export const addFavoriteSchema = z.object({
  propertyId: z.string().trim().min(1).max(64),
});

export const favoritePropertyParams = z.object({
  propertyId: z.string().trim().min(1).max(64),
});

export const listFavoritesQuery = z.object({
  /** When false, only the favorite rows are returned (no embedded property). */
  includeProperty: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((v) => v === undefined || v === true || v === 'true' || v === '1'),
});

export type AddFavoriteBody = z.infer<typeof addFavoriteSchema>;
export type ListFavoritesQuery = z.infer<typeof listFavoritesQuery>;
