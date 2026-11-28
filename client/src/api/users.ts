import type { Paginated, User, UserRole } from '@shared/types';
import { http, seg } from './http';

export interface UserListQuery {
  page?: number;
  pageSize?: number;
  role?: UserRole;
  q?: string;
}

export type UserPatch = Partial<Pick<User, 'name' | 'email' | 'phone' | 'avatarUrl' | 'bio' | 'role'>>;

export const users = {
  updateMe: (patch: UserPatch) => http.patch<User>('/users/me', patch),
  changePassword: (input: { currentPassword: string; newPassword: string }) =>
    http.post<void>('/users/me/password', input),
  list: (query: UserListQuery = {}, signal?: AbortSignal) =>
    http.get<Paginated<User>>('/users', { query: { ...query }, signal }),
  update: (id: string, patch: UserPatch) => http.patch<User>(`/users/${seg(id)}`, patch),
  remove: (id: string) => http.delete(`/users/${seg(id)}`),
};
