import { z } from 'zod';

const messageBody = z
  .string()
  .trim()
  .min(1, 'Message cannot be empty')
  .max(5_000, 'Message is too long');

export const startConversationSchema = z.object({
  recipientId: z.string().trim().min(1).max(64),
  propertyId: z.string().trim().min(1).max(64).nullish(),
  body: messageBody,
});

export const sendMessageSchema = z.object({ body: messageBody });

export const conversationIdParams = z.object({ id: z.string().min(1).max(64) });

export const listConversationsQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  unreadOnly: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((v) => v === true || v === 'true' || v === '1'),
});

export const listMessagesQuery = z.object({
  /** Cursor for older messages: an ISO timestamp or a message id. */
  before: z.string().trim().min(1).max(64).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type StartConversationBody = z.infer<typeof startConversationSchema>;
export type SendMessageBody = z.infer<typeof sendMessageSchema>;
export type ListConversationsQuery = z.infer<typeof listConversationsQuery>;
export type ListMessagesQuery = z.infer<typeof listMessagesQuery>;
