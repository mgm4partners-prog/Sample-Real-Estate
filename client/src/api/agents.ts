import type { AgentDashboardStats, AgentProfile, Paginated, Property, Review } from '@shared/types';
import { http, seg } from './http';

export interface AgentListQuery {
  city?: string;
  q?: string;
  page?: number;
  pageSize?: number;
}

export type AgentProfileInput = Pick<
  AgentProfile,
  'agencyName' | 'licenseNumber' | 'yearsExperience' | 'specialties' | 'serviceAreas'
>;

export const agents = {
  list: (query: AgentListQuery = {}, signal?: AbortSignal) =>
    http.get<Paginated<AgentProfile>>('/agents', { query: { ...query }, signal }),
  get: (id: string, signal?: AbortSignal) => http.get<AgentProfile>(`/agents/${seg(id)}`, { signal }),
  listings: (id: string, query: { page?: number; pageSize?: number } = {}, signal?: AbortSignal) =>
    http.get<Paginated<Property>>(`/agents/${seg(id)}/listings`, { query: { ...query }, signal }),
  reviews: (id: string, signal?: AbortSignal) => http.get<Review[]>(`/agents/${seg(id)}/reviews`, { signal }),
  addReview: (id: string, input: { rating: number; comment: string }) =>
    http.post<Review>(`/agents/${seg(id)}/reviews`, input),
  upsertProfile: (input: AgentProfileInput) => http.put<AgentProfile>('/agents/me', input),
  dashboard: (signal?: AbortSignal) => http.get<AgentDashboardStats>('/agents/me/dashboard', { signal }),
};
