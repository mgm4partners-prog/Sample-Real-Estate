import { Prisma } from '@prisma/client';
import type { Appointment, AppointmentStatus, UserRole } from '@estatehub/shared';
import { prisma, logger, HttpError } from '../../lib';
import { appointmentInclude, toAppointmentDto } from '../common/mappers';
import { findAgentProfileId, resolveAgentProfileId } from '../common/access';
import { createNotification } from '../notifications/notifications.service';
import {
  BLOCKING_STATUSES,
  canTransitionAppointment,
  dayWindow,
  generateAvailableSlots,
  hasConflict,
  withinBusinessHours,
  type AppointmentActor,
  type BookedInterval,
} from './appointments.slots';
import type {
  AvailabilityQuery,
  CreateAppointmentBody,
  ListAppointmentsQuery,
  UpdateAppointmentBody,
} from './appointments.schemas';

const log = logger.child({ module: 'appointments' });

/** Viewings must be booked at least this far ahead. */
export const MIN_LEAD_MINUTES = 60;
/** ...and no further ahead than this. */
export const MAX_ADVANCE_DAYS = 90;
/** Longest bookable duration; used to widen overlap queries. */
const MAX_DURATION_MINUTES = 120;

export interface Actor {
  id: string;
  role: UserRole;
}

const fmtWhen = (d: Date) =>
  d.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function assertBookableTime(start: Date, durationMinutes: number, tzOffsetMinutes: number): void {
  const now = Date.now();
  if (start.getTime() < now + MIN_LEAD_MINUTES * 60_000) {
    throw HttpError.badRequest(`Viewings must be booked at least ${MIN_LEAD_MINUTES} minutes in advance`);
  }
  if (start.getTime() > now + MAX_ADVANCE_DAYS * 86_400_000) {
    throw HttpError.badRequest(`Viewings can be booked at most ${MAX_ADVANCE_DAYS} days ahead`);
  }
  if (!withinBusinessHours(start, durationMinutes, { tzOffsetMinutes })) {
    throw HttpError.badRequest('Viewings must start on a 30-minute boundary within business hours (09:00–18:00)');
  }
}

/** Blocking bookings for an agent and/or buyer that could overlap [start, start + duration). */
async function loadOverlapping(
  tx: Prisma.TransactionClient,
  filter: Prisma.AppointmentWhereInput,
  start: Date,
  durationMinutes: number,
  excludeId?: string,
): Promise<BookedInterval[]> {
  return tx.appointment.findMany({
    where: {
      ...filter,
      status: { in: [...BLOCKING_STATUSES] },
      scheduledAt: {
        gt: new Date(start.getTime() - MAX_DURATION_MINUTES * 60_000),
        lt: new Date(start.getTime() + durationMinutes * 60_000),
      },
      ...(excludeId ? { NOT: { id: excludeId } } : {}),
    },
    select: { scheduledAt: true, durationMinutes: true },
  });
}

/**
 * Checks both calendars inside the caller's transaction. Throws 409 if the
 * agent is busy or the buyer already has an overlapping viewing.
 */
async function assertNoConflicts(
  tx: Prisma.TransactionClient,
  agentId: string,
  buyerId: string,
  start: Date,
  durationMinutes: number,
  excludeId?: string,
): Promise<void> {
  const [agentBusy, buyerBusy] = await Promise.all([
    loadOverlapping(tx, { agentId }, start, durationMinutes, excludeId),
    loadOverlapping(tx, { buyerId }, start, durationMinutes, excludeId),
  ]);
  if (hasConflict(start, durationMinutes, agentBusy)) {
    throw HttpError.conflict('The agent is not available at that time', { field: 'scheduledAt' });
  }
  if (hasConflict(start, durationMinutes, buyerBusy)) {
    throw HttpError.conflict('You already have a viewing scheduled at that time', { field: 'scheduledAt' });
  }
}

/** Runs a booking transaction at SERIALIZABLE so two concurrent bookings cannot both pass the overlap check. */
async function serializable<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  try {
    return await prisma.$transaction(fn, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2034') {
      throw HttpError.conflict('That time was just booked by someone else, please pick another slot');
    }
    throw err;
  }
}

async function loadForActor(id: string, actor: Actor) {
  const row = await prisma.appointment.findUnique({
    where: { id },
    include: { ...appointmentInclude, agent: { select: { userId: true } } },
  });
  if (!row) throw HttpError.notFound('Appointment not found');
  const isBuyer = row.buyerId === actor.id;
  const isAgent = row.agent.userId === actor.id;
  if (!isBuyer && !isAgent && actor.role !== 'admin') throw HttpError.notFound('Appointment not found');
  // Admins act with agent powers; an agent booking their own listing cannot happen (rejected on create).
  const as: AppointmentActor = isAgent || (!isBuyer && actor.role === 'admin') ? 'agent' : 'buyer';
  return { row, as, agentUserId: row.agent.userId };
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export async function listAppointments(actor: Actor, query: ListAppointmentsQuery): Promise<Appointment[]> {
  const where: Prisma.AppointmentWhereInput = {};
  const view = query.as ?? (actor.role === 'buyer' ? 'buyer' : 'agent');

  if (view === 'buyer') {
    where.buyerId = actor.id;
  } else {
    const agentId = await findAgentProfileId(actor.id);
    if (agentId) where.agentId = agentId;
    // Admins without an agent profile see every appointment.
    else if (actor.role !== 'admin') throw HttpError.forbidden('An agent profile is required to view agent appointments');
  }

  if (query.status?.length) where.status = { in: query.status };
  if (query.propertyId) where.propertyId = query.propertyId;
  if (query.from || query.to) {
    where.scheduledAt = {
      ...(query.from ? { gte: query.from } : {}),
      ...(query.to ? { lte: query.to } : {}),
    };
  }

  const rows = await prisma.appointment.findMany({
    where,
    include: appointmentInclude,
    orderBy: [{ scheduledAt: 'asc' }, { createdAt: 'asc' }],
    take: query.limit,
  });
  return rows.map(toAppointmentDto);
}

/** Bookable slot start times (ISO) for an agent on a local date. */
export async function availability(agentIdOrUserId: string, query: AvailabilityQuery): Promise<string[]> {
  const agentId = await resolveAgentProfileId(agentIdOrUserId);
  const opts = { tzOffsetMinutes: query.tzOffsetMinutes };
  const { start, end } = dayWindow(query.date, opts);

  const booked = await prisma.appointment.findMany({
    where: {
      agentId,
      status: { in: [...BLOCKING_STATUSES] },
      scheduledAt: { gt: new Date(start.getTime() - MAX_DURATION_MINUTES * 60_000), lt: end },
    },
    select: { scheduledAt: true, durationMinutes: true },
  });

  const slots = generateAvailableSlots(query.date, booked, {
    ...opts,
    now: new Date(),
    minLeadMinutes: MIN_LEAD_MINUTES,
  });
  if (query.durationMinutes <= 30) return slots;

  // Longer viewings need the whole span free and must end before close of business.
  return slots.filter((iso) => {
    const s = new Date(iso);
    return withinBusinessHours(s, query.durationMinutes, opts) && !hasConflict(s, query.durationMinutes, booked);
  });
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

export async function createAppointment(actor: Actor, input: CreateAppointmentBody): Promise<Appointment> {
  const property = await prisma.property.findUnique({
    where: { id: input.propertyId },
    select: { id: true, title: true, slug: true, status: true, agentId: true, agent: { select: { userId: true } } },
  });
  if (!property) throw HttpError.notFound('Property not found');
  if (property.status !== 'active') throw HttpError.badRequest('Viewings can only be booked for active listings');
  if (property.agent.userId === actor.id) throw HttpError.badRequest('You cannot book a viewing of your own listing');

  assertBookableTime(input.scheduledAt, input.durationMinutes, input.tzOffsetMinutes);

  const row = await serializable(async (tx) => {
    await assertNoConflicts(tx, property.agentId, actor.id, input.scheduledAt, input.durationMinutes);
    return tx.appointment.create({
      data: {
        propertyId: property.id,
        buyerId: actor.id,
        agentId: property.agentId,
        scheduledAt: input.scheduledAt,
        durationMinutes: input.durationMinutes,
        notes: input.notes,
      },
      include: appointmentInclude,
    });
  });

  log.info({ appointmentId: row.id, propertyId: property.id, agentId: property.agentId }, 'Viewing requested');
  void createNotification({
    userId: property.agent.userId,
    type: 'appointment',
    title: `Viewing request: ${property.title}`,
    body: `${row.buyer.name} requested a viewing on ${fmtWhen(row.scheduledAt)}.`,
    link: `/dashboard/appointments?highlight=${row.id}`,
  });
  return toAppointmentDto(row);
}

export async function updateAppointment(actor: Actor, id: string, input: UpdateAppointmentBody): Promise<Appointment> {
  const { row: existing, as, agentUserId } = await loadForActor(id, actor);
  const data: Prisma.AppointmentUpdateInput = {};
  let event: 'status' | 'rescheduled' | 'notes' = 'notes';

  if (input.status) {
    const check = canTransitionAppointment(existing.status, input.status, as);
    if (!check.ok) {
      throw HttpError.badRequest(check.reason ?? 'Invalid status transition', { from: existing.status, to: input.status });
    }
    if (input.status === 'completed' && existing.scheduledAt.getTime() > Date.now()) {
      throw HttpError.badRequest('A viewing cannot be completed before it starts');
    }
    data.status = input.status;
    event = 'status';
  }

  const reschedule = input.scheduledAt !== undefined || input.durationMinutes !== undefined;
  if (reschedule) {
    if (!(BLOCKING_STATUSES as readonly AppointmentStatus[]).includes(existing.status)) {
      throw HttpError.badRequest(`A ${existing.status} appointment cannot be rescheduled`);
    }
    const start = input.scheduledAt ?? existing.scheduledAt;
    const duration = input.durationMinutes ?? existing.durationMinutes;
    assertBookableTime(start, duration, input.tzOffsetMinutes);
    data.scheduledAt = start;
    data.durationMinutes = duration;
    // A buyer-initiated change needs the agent's confirmation again; an agent
    // proposing a new time implicitly confirms it.
    data.status = as === 'agent' ? 'confirmed' : 'requested';
    event = 'rescheduled';
  }

  if (input.notes !== undefined) {
    if (as === 'agent' && actor.role !== 'admin') {
      // Notes belong to the buyer's request; agents may read but not rewrite them.
      throw HttpError.forbidden('Only the buyer can edit the appointment notes');
    }
    data.notes = input.notes || null;
  }

  const updated = await serializable(async (tx) => {
    if (reschedule) {
      await assertNoConflicts(
        tx,
        existing.agentId,
        existing.buyerId,
        data.scheduledAt as Date,
        data.durationMinutes as number,
        existing.id,
      );
    }
    return tx.appointment.update({ where: { id }, data, include: appointmentInclude });
  });

  if (event !== 'notes') {
    const recipient = as === 'agent' ? existing.buyerId : agentUserId;
    const title =
      event === 'rescheduled'
        ? `Viewing rescheduled: ${existing.property.title}`
        : `Viewing ${updated.status}: ${existing.property.title}`;
    const body =
      event === 'rescheduled'
        ? `New time: ${fmtWhen(updated.scheduledAt)}${updated.status === 'requested' ? ' (awaiting confirmation)' : ''}.`
        : `The viewing on ${fmtWhen(updated.scheduledAt)} is now ${updated.status}.`;
    void createNotification({ userId: recipient, type: 'appointment', title, body, link: `/appointments?highlight=${id}` });
  }

  log.info({ appointmentId: id, by: actor.id, as, event, status: updated.status }, 'Appointment updated');
  return toAppointmentDto(updated);
}
