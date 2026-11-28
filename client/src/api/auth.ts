import type { AuthResponse, AuthTokens, User, UserRole } from '@shared/types';
import { http } from './http';

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  role?: Exclude<UserRole, 'admin'>;
}

export interface LoginInput {
  email: string;
  password: string;
}

export const auth = {
  register: (input: RegisterInput) => http.post<AuthResponse>('/auth/register', input, { auth: false }),
  login: (input: LoginInput) => http.post<AuthResponse>('/auth/login', input, { auth: false }),
  refresh: (refreshToken: string) => http.post<AuthTokens>('/auth/refresh', { refreshToken }, { auth: false }),
  logout: (refreshToken: string) => http.post<void>('/auth/logout', { refreshToken }),
  me: (signal?: AbortSignal) => http.get<User>('/auth/me', { signal }),
  forgotPassword: (email: string) => http.post<void>('/auth/forgot-password', { email }, { auth: false }),
  resetPassword: (token: string, password: string) =>
    http.post<void>('/auth/reset-password', { token, password }, { auth: false }),
};
