import type { PropertySearchParams } from '@shared/types';
import { serializeSearchParams } from '@/utils/queryString';

const enc = (v: string | number) => encodeURIComponent(String(v));

/**
 * Path helpers for every route in App.tsx. Re-exported from '@/App' (the documented import);
 * layout components import from here to avoid a circular import with App.
 */
export const ROUTES = {
  home: '/',
  search: (params?: PropertySearchParams): string => {
    const qs = params ? serializeSearchParams(params) : '';
    return qs ? `/search?${qs}` : '/search';
  },
  property: (idOrSlug: string) => `/properties/${enc(idOrSlug)}`,
  compare: '/compare',
  favorites: '/favorites',
  mortgage: '/mortgage',
  agents: '/agents',
  agent: (id: string) => `/agents/${enc(id)}`,
  login: (redirectTo?: string): string =>
    redirectTo && redirectTo !== '/' && !redirectTo.startsWith('/login')
      ? `/login?redirect=${encodeURIComponent(redirectTo)}`
      : '/login',
  register: '/register',
  forgotPassword: '/forgot-password',
  resetPassword: '/reset-password',
  dashboard: '/dashboard',
  listings: '/dashboard/listings',
  newListing: '/dashboard/listings/new',
  editListing: (id: string) => `/dashboard/listings/${enc(id)}/edit`,
  inquiries: '/dashboard/inquiries',
  appointments: '/dashboard/appointments',
  messages: '/dashboard/messages',
  conversation: (id: string) => `/dashboard/messages/${enc(id)}`,
  savedSearches: '/dashboard/saved-searches',
  settings: '/dashboard/settings',
  notifications: '/dashboard/notifications',
  admin: '/admin',
} as const;

/**
 * Validates a post-login redirect target: only same-origin absolute paths are allowed
 * (prevents open redirects like "//evil.example" or "https://...").
 */
export function safeRedirect(target: string | null | undefined, fallback = '/'): string {
  if (!target) return fallback;
  let decoded = target;
  try {
    decoded = decodeURIComponent(target);
  } catch {
    return fallback;
  }
  if (!decoded.startsWith('/') || decoded.startsWith('//') || decoded.startsWith('/\\')) return fallback;
  if (/^\/(login|register|forgot-password|reset-password)(\/|\?|$)/.test(decoded)) return fallback;
  return decoded;
}
