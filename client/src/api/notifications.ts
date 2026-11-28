import type { Notification } from '@shared/types';
import { http, seg } from './http';

export const notifications = {
  list: (signal?: AbortSignal) => http.get<Notification[]>('/notifications', { signal }),
  markRead: (id: string) => http.post<void>(`/notifications/${seg(id)}/read`),
  markAllRead: () => http.post<void>('/notifications/read-all'),
};
