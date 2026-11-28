import type { AdminStats, AgentProfile } from '@shared/types';
import { http, seg } from './http';

export const admin = {
  stats: (signal?: AbortSignal) => http.get<AdminStats>('/admin/stats', { signal }),
  verifyAgent: (id: string) => http.post<AgentProfile>(`/admin/agents/${seg(id)}/verify`),
};
