import { z } from 'zod';
import type { PropertySearchParams } from '@estatehub/shared';
import { parseSearchParams } from '../properties/properties.query';

/**
 * Saved-search params are normalized with the same lenient parser used by the
 * public search endpoint, so a search saved from the UI behaves identically
 * when re-run. Paging and sort are view concerns and are not persisted.
 */
export const searchParamsSchema = z
  .record(z.unknown())
  .transform((raw): PropertySearchParams => {
    const { page: _page, pageSize: _pageSize, ...rest } = parseSearchParams(raw);
    return rest;
  })
  .refine((p) => JSON.stringify(p).length <= 4_000, { message: 'Search parameters are too large' });

export const createSavedSearchSchema = z.object({
  name: z.string().trim().min(1).max(100),
  params: searchParamsSchema,
  alertsEnabled: z.boolean().default(true),
});

export const updateSavedSearchSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    params: searchParamsSchema,
    alertsEnabled: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'At least one field must be provided' });

export const savedSearchIdParams = z.object({ id: z.string().min(1).max(64) });

export type CreateSavedSearchBody = z.infer<typeof createSavedSearchSchema>;
export type UpdateSavedSearchBody = z.infer<typeof updateSavedSearchSchema>;
