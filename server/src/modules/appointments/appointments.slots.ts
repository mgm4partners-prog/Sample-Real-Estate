import type { AppointmentStatus } from '@estatehub/shared';

/**
 * Pure scheduling helpers. Times are handled in UTC; the business day is
 * expressed as hours in a fixed UTC offset (`tzOffsetMinutes`, e.g. -300 for
 * UTC-5) so behaviour is deterministic regardless of the server's local zone.
 */

export const SLOT_MINUTES = 30;
export const DAY_START_HOUR = 9;
export const DAY_END_HOUR = 18;
export const DEFAULT_DURATION_MINUTES = 30;

/** Statuses that occupy the agent's calendar. */
export const BLOCKING_STATUSES: readonly AppointmentStatus[] = ['requested', 'confirmed'];

export interface BookedInterval {
  scheduledAt: Date;
  durationMinutes: number;
}

export interface SlotOptions {
  slotMinutes?: number;
  startHour?: number;
  endHour?: number;
  /** Offset of the agent's local time from UTC in minutes (UTC-5 => -300). */
  tzOffsetMinutes?: number;
  /** Slots starting before this instant are omitted. */
  now?: Date;
  /** Minimum lead time before a slot can be booked. */
  minLeadMinutes?: number;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseDateOnly(date: string): { y: number; m: number; d: number } | null {
  const match = DATE_RE.exec(date);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return null;
  return { y, m, d };
}

/** UTC instant for local wall-clock `hour:minute` on `date` at the given offset. */
export function localTimeToUtc(date: string, hour: number, minute: number, tzOffsetMinutes = 0): Date {
  const parts = parseDateOnly(date);
  if (!parts) throw new RangeError(`Invalid date: ${date}`);
  return new Date(Date.UTC(parts.y, parts.m - 1, parts.d, hour, minute) - tzOffsetMinutes * 60_000);
}

export function overlaps(aStart: Date, aMinutes: number, bStart: Date, bMinutes: number): boolean {
  const aS = aStart.getTime();
  const aE = aS + aMinutes * 60_000;
  const bS = bStart.getTime();
  const bE = bS + bMinutes * 60_000;
  return aS < bE && bS < aE;
}

export function hasConflict(start: Date, durationMinutes: number, booked: readonly BookedInterval[]): boolean {
  return booked.some((b) => overlaps(start, durationMinutes, b.scheduledAt, b.durationMinutes));
}

/** Day window [start, end) in UTC for the given local date. */
export function dayWindow(date: string, opts: SlotOptions = {}): { start: Date; end: Date } {
  const tz = opts.tzOffsetMinutes ?? 0;
  return {
    start: localTimeToUtc(date, opts.startHour ?? DAY_START_HOUR, 0, tz),
    end: localTimeToUtc(date, opts.endHour ?? DAY_END_HOUR, 0, tz),
  };
}

/** All slot start instants for a day, before removing bookings. */
export function allSlots(date: string, opts: SlotOptions = {}): Date[] {
  const step = opts.slotMinutes ?? SLOT_MINUTES;
  const { start, end } = dayWindow(date, opts);
  const slots: Date[] = [];
  for (let t = start.getTime(); t + step * 60_000 <= end.getTime(); t += step * 60_000) {
    slots.push(new Date(t));
  }
  return slots;
}

/**
 * Generates bookable slot start times (ISO strings) for `date` between
 * 09:00 and 18:00 local, in 30-minute steps, minus any slot overlapping an
 * existing booking and any slot in the past (relative to `now` + lead time).
 */
export function generateAvailableSlots(date: string, booked: readonly BookedInterval[], opts: SlotOptions = {}): string[] {
  const step = opts.slotMinutes ?? SLOT_MINUTES;
  const cutoff = opts.now ? opts.now.getTime() + (opts.minLeadMinutes ?? 0) * 60_000 : -Infinity;
  return allSlots(date, opts)
    .filter((slot) => slot.getTime() >= cutoff)
    .filter((slot) => !hasConflict(slot, step, booked))
    .map((slot) => slot.toISOString());
}

/** True if [start, start+duration) fits fully within business hours on its local day. */
export function withinBusinessHours(start: Date, durationMinutes: number, opts: SlotOptions = {}): boolean {
  const tz = opts.tzOffsetMinutes ?? 0;
  const local = new Date(start.getTime() + tz * 60_000);
  const minutesOfDay = local.getUTCHours() * 60 + local.getUTCMinutes();
  const startMin = (opts.startHour ?? DAY_START_HOUR) * 60;
  const endMin = (opts.endHour ?? DAY_END_HOUR) * 60;
  return (
    local.getUTCSeconds() === 0 &&
    local.getUTCMilliseconds() === 0 &&
    minutesOfDay >= startMin &&
    minutesOfDay + durationMinutes <= endMin &&
    minutesOfDay % (opts.slotMinutes ?? SLOT_MINUTES) === 0
  );
}

// ---- Appointment status state machine ----

export const APPOINTMENT_TRANSITIONS: Readonly<Record<AppointmentStatus, readonly AppointmentStatus[]>> = {
  requested: ['confirmed', 'cancelled'],
  confirmed: ['completed', 'cancelled'],
  cancelled: [],
  completed: [],
};

export type AppointmentActor = 'buyer' | 'agent';

/**
 * Who may perform which transition: only the agent confirms or completes;
 * either party may cancel an open appointment.
 */
export function canTransitionAppointment(
  from: AppointmentStatus,
  to: AppointmentStatus,
  actor: AppointmentActor,
): { ok: boolean; reason?: string } {
  if (from === to) return { ok: false, reason: `Appointment is already ${to}` };
  if (!APPOINTMENT_TRANSITIONS[from].includes(to)) {
    return { ok: false, reason: `Cannot change appointment from ${from} to ${to}` };
  }
  if ((to === 'confirmed' || to === 'completed') && actor !== 'agent') {
    return { ok: false, reason: `Only the agent can mark an appointment ${to}` };
  }
  return { ok: true };
}
