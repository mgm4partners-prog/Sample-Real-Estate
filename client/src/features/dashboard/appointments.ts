import type { Appointment, AppointmentStatus, UserRole } from '@shared/types';

export type AppointmentAction = 'confirm' | 'cancel' | 'complete';

export const ACTION_TARGET: Record<AppointmentAction, AppointmentStatus> = {
  confirm: 'confirmed',
  cancel: 'cancelled',
  complete: 'completed',
};

export const ACTION_LABEL: Record<AppointmentAction, string> = {
  confirm: 'Confirm',
  cancel: 'Cancel',
  complete: 'Mark completed',
};

/**
 * Which status transitions the current user may perform.
 * Agents confirm requests and complete past visits; anyone can cancel an open appointment.
 */
export function availableActions(appt: Appointment, role: UserRole, now: number = Date.now()): AppointmentAction[] {
  const actions: AppointmentAction[] = [];
  const start = new Date(appt.scheduledAt).getTime();
  const isSeller = role === 'agent' || role === 'admin';
  if (appt.status === 'requested' && isSeller && start > now) actions.push('confirm');
  if (appt.status === 'confirmed' && isSeller && start <= now) actions.push('complete');
  if ((appt.status === 'requested' || appt.status === 'confirmed') && start > now) actions.push('cancel');
  return actions;
}

export function appointmentEnd(appt: Appointment): number {
  return new Date(appt.scheduledAt).getTime() + (appt.durationMinutes || 30) * 60_000;
}

export function isUpcoming(appt: Appointment, now: number = Date.now()): boolean {
  return (appt.status === 'requested' || appt.status === 'confirmed') && appointmentEnd(appt) > now;
}

/** Upcoming open appointments, soonest first. */
export function upcomingAppointments(list: Appointment[], now: number = Date.now(), limit = Infinity): Appointment[] {
  return list
    .filter((a) => isUpcoming(a, now))
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())
    .slice(0, limit);
}

/** Name of "the other party" to show on an appointment card. */
export function counterpartLabel(appt: Appointment, role: UserRole): string {
  if (role === 'buyer') return 'Your agent';
  return appt.buyer?.name ?? 'Buyer';
}
