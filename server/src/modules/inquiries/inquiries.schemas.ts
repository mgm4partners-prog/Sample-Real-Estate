import { z } from 'zod';

export const INQUIRY_STATUSES = ['new', 'contacted', 'closed'] as const;

const phoneSchema = z
  .string()
  .trim()
  .max(30)
  .regex(/^[+()\d\s.-]{7,30}$/, 'Invalid phone number');

export const createInquirySchema = z.object({
  propertyId: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().email().max(254),
  phone: z
    .union([phoneSchema, z.literal('')])
    .nullish()
    .transform((v) => (v ? v : null)),
  message: z.string().trim().min(10, 'Message must be at least 10 characters').max(5_000),
});

export const listInquiriesQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(INQUIRY_STATUSES).optional(),
  propertyId: z.string().trim().min(1).max(64).optional(),
  q: z.string().trim().min(1).max(200).optional(),
  /** Admin only: restrict to one agent (AgentProfile id or user id). */
  agentId: z.string().trim().min(1).max(64).optional(),
});

export const sentInquiriesQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const updateInquirySchema = z.object({
  status: z.enum(INQUIRY_STATUSES),
});

export const inquiryIdParams = z.object({ id: z.string().min(1).max(64) });

export type CreateInquiryBody = z.infer<typeof createInquirySchema>;
export type ListInquiriesQuery = z.infer<typeof listInquiriesQuery>;
export type SentInquiriesQuery = z.infer<typeof sentInquiriesQuery>;
export type UpdateInquiryBody = z.infer<typeof updateInquirySchema>;
