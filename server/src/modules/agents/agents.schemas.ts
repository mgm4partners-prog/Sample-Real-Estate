import { z } from 'zod';

const tagList = (maxItems: number, maxLen: number) =>
  z
    .array(z.string().trim().min(1).max(maxLen))
    .max(maxItems)
    .transform((list) => {
      // De-duplicate case-insensitively while keeping the first spelling.
      const seen = new Set<string>();
      return list.filter((item) => {
        const key = item.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    });

export const AGENT_SORTS = ['rating', 'reviews', 'experience', 'listings', 'name'] as const;

export const listAgentsQuery = z.object({
  city: z.string().trim().min(1).max(100).optional(),
  q: z.string().trim().min(1).max(100).optional(),
  specialty: z.string().trim().min(1).max(60).optional(),
  verified: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === true || v === 'true' || v === '1')),
  minRating: z.coerce.number().min(0).max(5).optional(),
  sort: z.enum(AGENT_SORTS).default('rating'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(12),
});

export const agentIdParams = z.object({ id: z.string().trim().min(1).max(64) });

export const agentListingsQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(12),
  /** Public profile pages show live listings by default and "recently sold" on request. */
  status: z.enum(['active', 'pending', 'sold', 'rented']).optional(),
  listingType: z.enum(['sale', 'rent']).optional(),
});

export const addReviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().min(10, 'Please write at least 10 characters').max(2_000),
});

export const upsertProfileSchema = z.object({
  agencyName: z.string().trim().min(1).max(120),
  licenseNumber: z
    .string()
    .trim()
    .min(3)
    .max(40)
    .regex(/^[A-Za-z0-9-]+$/, 'License number may only contain letters, digits and dashes'),
  yearsExperience: z.coerce.number().int().min(0).max(70),
  specialties: tagList(15, 60).default([]),
  serviceAreas: tagList(30, 100).default([]),
});

export const dashboardQuery = z.object({
  days: z.coerce.number().int().min(7).max(90).default(30),
});

export type ListAgentsQuery = z.infer<typeof listAgentsQuery>;
export type AgentListingsQuery = z.infer<typeof agentListingsQuery>;
export type AddReviewBody = z.infer<typeof addReviewSchema>;
export type UpsertProfileBody = z.infer<typeof upsertProfileSchema>;
export type DashboardQuery = z.infer<typeof dashboardQuery>;
