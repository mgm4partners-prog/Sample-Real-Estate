import { z } from 'zod';
import { parseDateOnly } from './appointments.slots';

export const APPOINTMENT_STATUSES = ['requested', 'confirmed', 'cancelled', 'completed'] as const;
export const ALLOWED_DURATIONS = [30, 60, 90] as const;

/** Offset of the agent's local business day from UTC, in minutes (UTC-5 => -300). */
const tzOffsetSchema = z.coerce.number().int().min(-14 * 60).max(14 * 60).default(0);

const isoDateTime = z
  .string()
  .trim()
  .datetime({ offset: true, message: 'Must be an ISO 8601 date-time' })
  .transform((v) => new Date(v));

const durationSchema = z.coerce
  .number()
  .int()
  .refine((v) => (ALLOWED_DURATIONS as readonly number[]).includes(v), {
    message: `Duration must be one of ${ALLOWED_DURATIONS.join(', ')} minutes`,
  });

export const createAppointmentSchema = z.object({
  propertyId: z.string().trim().min(1).max(64),
  scheduledAt: isoDateTime,
  durationMinutes: durationSchema.default(30),
  notes: z
    .string()
    .trim()
    .max(1_000)
    .nullish()
    .transform((v) => (v ? v : null)),
  tzOffsetMinutes: tzOffsetSchema,
});

export const updateAppointmentSchema = z
  .object({
    status: z.enum(APPOINTMENT_STATUSES).optional(),
    scheduledAt: isoDateTime.optional(),
    durationMinutes: durationSchema.optional(),
    notes: z.string().trim().max(1_000).nullable().optional(),
    tzOffsetMinutes: tzOffsetSchema,
  })
  .refine((v) => v.status !== undefined || v.scheduledAt !== undefined || v.durationMinutes !== undefined || v.notes !== undefined, {
    message: 'At least one of status, scheduledAt, durationMinutes or notes must be provided',
  })
  .refine((v) => !(v.status && v.scheduledAt), {
    message: 'Change the status and the time in separate requests',
    path: ['status'],
  });

export const listAppointmentsQuery = z.object({
  /** For agents who also book viewings as buyers. Defaults by role. */
  as: z.enum(['buyer', 'agent']).optional(),
  status: z
    .union([z.enum(APPOINTMENT_STATUSES), z.array(z.enum(APPOINTMENT_STATUSES))])
    .optional()
    .transform((v) => (v === undefined ? undefined : Array.isArray(v) ? v : [v])),
  from: isoDateTime.optional(),
  to: isoDateTime.optional(),
  propertyId: z.string().trim().min(1).max(64).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
});

export const availabilityParams = z.object({ agentId: z.string().trim().min(1).max(64) });

export const availabilityQuery = z.object({
  date: z
    .string()
    .trim()
    .refine((v) => parseDateOnly(v) !== null, { message: 'date must be a valid YYYY-MM-DD date' }),
  tzOffsetMinutes: tzOffsetSchema,
  durationMinutes: durationSchema.default(30),
});

export const appointmentIdParams = z.object({ id: z.string().min(1).max(64) });

export type CreateAppointmentBody = z.infer<typeof createAppointmentSchema>;
export type UpdateAppointmentBody = z.infer<typeof updateAppointmentSchema>;
export type ListAppointmentsQuery = z.infer<typeof listAppointmentsQuery>;
export type AvailabilityQuery = z.infer<typeof availabilityQuery>;
