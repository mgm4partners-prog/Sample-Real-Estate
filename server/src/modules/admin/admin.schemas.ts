import { z } from 'zod';

export const statsQuery = z.object({
  months: z.coerce.number().int().min(1).max(36).default(12),
});

export const agentIdParams = z.object({ id: z.string().trim().min(1).max(64) });

/** Body is optional: an empty POST verifies; `{ verified: false }` revokes verification. */
export const verifyAgentSchema = z
  .object({
    verified: z.boolean().default(true),
    note: z.string().trim().max(500).optional(),
  })
  .default({ verified: true });

export const pendingAgentsQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type StatsQuery = z.infer<typeof statsQuery>;
export type VerifyAgentBody = z.infer<typeof verifyAgentSchema>;
export type PendingAgentsQuery = z.infer<typeof pendingAgentsQuery>;
