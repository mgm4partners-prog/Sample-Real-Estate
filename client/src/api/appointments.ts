import type { Appointment, AppointmentStatus } from '@shared/types';
import { http, seg } from './http';

export interface AppointmentInput {
  propertyId: string;
  scheduledAt: string; // ISO date-time
  notes?: string;
}

export interface AppointmentPatch {
  status?: AppointmentStatus;
  scheduledAt?: string;
}

export const appointments = {
  list: (signal?: AbortSignal) => http.get<Appointment[]>('/appointments', { signal }),
  create: (input: AppointmentInput) => http.post<Appointment>('/appointments', input),
  update: (id: string, patch: AppointmentPatch) => http.patch<Appointment>(`/appointments/${seg(id)}`, patch),
  /** date: "YYYY-MM-DD"; resolves to ISO slot start times. */
  availability: (agentId: string, date: string, signal?: AbortSignal) =>
    http.get<string[]>(`/appointments/availability/${seg(agentId)}`, { query: { date }, signal }),
};
