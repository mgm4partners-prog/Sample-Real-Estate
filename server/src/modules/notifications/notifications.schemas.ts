import { z } from 'zod';

const NOTIFICATION_TYPES = ['inquiry', 'appointment', 'message', 'price_drop', 'saved_search', 'system'] as const;

export const listNotificationsQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  unreadOnly: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((v) => v === true || v === 'true' || v === '1'),
  type: z.enum(NOTIFICATION_TYPES).optional(),
});

export const notificationIdParams = z.object({ id: z.string().min(1) });

export type ListNotificationsQuery = z.infer<typeof listNotificationsQuery>;
