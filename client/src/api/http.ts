import type { ApiError as ApiErrorBody, AuthTokens } from '@shared/types';
import { API_PREFIX } from '@shared/api';
import { toQueryString } from '../utils/queryString';

const ENV_BASE = (import.meta.env?.VITE_API_URL ?? '').replace(/\/+$/, '');

/** Absolute (or origin-relative) base for every request, e.g. "/api/v1". */
export const API_BASE_URL = `${ENV_BASE}${API_PREFIX}`;

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError;
}

export function isAbortError(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { name?: string }).name === 'AbortError';
}

/** Human-readable message for toasts and inline errors. */
export function getErrorMessage(e: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (isApiError(e)) {
    if (e.status === 0) return 'Unable to reach the server. Check your connection and try again.';
    return e.message || fallback;
  }
  if (e instanceof Error && e.message) return e.message;
  if (typeof e === 'string' && e) return e;
  return fallback;
}

/**
 * Extracts a field -> message map from ApiError.details when the server sent one, accepting
 * either `{ field: message }` or `[{ path|field, message }]` (zod-style issues).
 */
export function getFieldErrors(e: unknown): Record<string, string> {
  if (!isApiError(e) || e.details == null) return {};
  const out: Record<string, string> = {};
  const details = e.details as unknown;
  if (Array.isArray(details)) {
    for (const item of details) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as { path?: unknown; field?: unknown; message?: unknown };
      const path = Array.isArray(rec.path) ? rec.path.join('.') : (rec.path ?? rec.field);
      if (typeof path === 'string' && typeof rec.message === 'string' && !out[path]) out[path] = rec.message;
    }
  } else if (typeof details === 'object') {
    for (const [key, value] of Object.entries(details as Record<string, unknown>)) {
      if (typeof value === 'string') out[key] = value;
      else if (Array.isArray(value) && typeof value[0] === 'string') out[key] = value[0];
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Token storage (localStorage with in-memory fallback)
// ---------------------------------------------------------------------------

const TOKEN_KEY = 'estatehub.auth';
let memoryTokens: AuthTokens | null = null;

export const tokenStorage = {
  get(): AuthTokens | null {
    try {
      const raw = window.localStorage.getItem(TOKEN_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AuthTokens;
        if (parsed && typeof parsed.accessToken === 'string') return parsed;
      }
      return memoryTokens;
    } catch {
      return memoryTokens;
    }
  },
  set(tokens: AuthTokens): void {
    memoryTokens = tokens;
    try {
      window.localStorage.setItem(TOKEN_KEY, JSON.stringify(tokens));
    } catch {
      /* storage unavailable: keep in memory only */
    }
  },
  clear(): void {
    memoryTokens = null;
    try {
      window.localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
  },
  getAccessToken(): string | null {
    return this.get()?.accessToken ?? null;
  },
  getRefreshToken(): string | null {
    return this.get()?.refreshToken ?? null;
  },
};

// ---------------------------------------------------------------------------
// Session-expired events
// ---------------------------------------------------------------------------

type Listener = () => void;
const sessionListeners = new Set<Listener>();

/** Subscribe to "refresh failed, user is signed out". Returns an unsubscribe function. */
export function onSessionExpired(listener: Listener): () => void {
  sessionListeners.add(listener);
  return () => {
    sessionListeners.delete(listener);
  };
}

function emitSessionExpired() {
  sessionListeners.forEach((l) => {
    try {
      l();
    } catch {
      /* a listener failing must not break others */
    }
  });
}

// ---------------------------------------------------------------------------
// Request core
// ---------------------------------------------------------------------------

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RequestOptions {
  query?: Record<string, unknown>;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Attach the bearer token and auto-refresh on 401. Default true. */
  auth?: boolean;
}

const REFRESH_PATH = '/auth/refresh';

export function buildUrl(path: string, query?: Record<string, unknown>): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const qs = toQueryString(query);
  return `${API_BASE_URL}${normalized}${qs ? `?${qs}` : ''}`;
}

async function parseBody(res: Response): Promise<unknown> {
  if (res.status === 204 || res.status === 205) return undefined;
  const text = await res.text();
  if (!text) return undefined;
  const type = res.headers.get('content-type') ?? '';
  if (type.includes('application/json') || /^[[{"]/.test(text.trim())) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  return text;
}

function toApiError(status: number, body: unknown, statusText: string): ApiError {
  const err = (body as ApiErrorBody | undefined)?.error;
  if (err && typeof err === 'object' && typeof err.message === 'string') {
    return new ApiError(status, err.code || `HTTP_${status}`, err.message, err.details);
  }
  const message =
    typeof body === 'string' && body.length > 0 && body.length < 300
      ? body
      : statusText || defaultMessageFor(status);
  return new ApiError(status, `HTTP_${status}`, message);
}

function defaultMessageFor(status: number): string {
  if (status === 401) return 'Please sign in to continue.';
  if (status === 403) return 'You do not have permission to do that.';
  if (status === 404) return 'The requested resource was not found.';
  if (status === 429) return 'Too many requests. Please slow down.';
  if (status >= 500) return 'The server encountered an error. Please try again later.';
  return 'Request failed.';
}

let refreshInFlight: Promise<boolean> | null = null;

/**
 * Refreshes the access token. Concurrent callers share one in-flight request.
 * Resolves true on success. On an auth rejection, clears tokens and emits session-expired.
 */
export function refreshAccessToken(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  const refreshToken = tokenStorage.getRefreshToken();
  if (!refreshToken) return Promise.resolve(false);

  const pending = (async (): Promise<boolean> => {
    try {
      const res = await fetch(buildUrl(REFRESH_PATH), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ refreshToken }),
        credentials: 'include',
      });
      if (!res.ok) {
        tokenStorage.clear();
        emitSessionExpired();
        return false;
      }
      const tokens = (await parseBody(res)) as AuthTokens | undefined;
      if (!tokens || typeof tokens.accessToken !== 'string') {
        tokenStorage.clear();
        emitSessionExpired();
        return false;
      }
      tokenStorage.set({ ...tokens, refreshToken: tokens.refreshToken || refreshToken });
      return true;
    } catch {
      // Network failure: keep tokens so the user is not signed out by a flaky connection.
      return false;
    }
  })();
  refreshInFlight = pending;
  void pending.then(() => {
    if (refreshInFlight === pending) refreshInFlight = null;
  });
  return pending;
}

export async function request<T>(method: HttpMethod, path: string, options: RequestOptions = {}): Promise<T> {
  const { query, body, headers = {}, signal, auth = true } = options;
  const url = buildUrl(path, query);
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;

  const send = async (): Promise<Response> => {
    const finalHeaders: Record<string, string> = { Accept: 'application/json', ...headers };
    if (body !== undefined && !isForm) finalHeaders['Content-Type'] = 'application/json';
    if (auth) {
      const token = tokenStorage.getAccessToken();
      if (token) finalHeaders.Authorization = `Bearer ${token}`;
    }
    try {
      return await fetch(url, {
        method,
        headers: finalHeaders,
        body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
        signal,
        credentials: 'include',
      });
    } catch (e) {
      if (isAbortError(e)) throw e;
      throw new ApiError(0, 'NETWORK_ERROR', 'Network request failed');
    }
  };

  let res = await send();

  if (
    res.status === 401 &&
    auth &&
    path !== REFRESH_PATH &&
    tokenStorage.getRefreshToken()
  ) {
    const refreshed = await refreshAccessToken();
    if (refreshed) res = await send();
  }

  const data = await parseBody(res);
  if (!res.ok) throw toApiError(res.status, data, res.statusText);
  return data as T;
}

export const http = {
  get: <T>(path: string, options?: Omit<RequestOptions, 'body'>) => request<T>('GET', path, options),
  post: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'body'>) =>
    request<T>('POST', path, { ...options, body }),
  put: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'body'>) =>
    request<T>('PUT', path, { ...options, body }),
  patch: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'body'>) =>
    request<T>('PATCH', path, { ...options, body }),
  delete: <T = void>(path: string, options?: Omit<RequestOptions, 'body'>) => request<T>('DELETE', path, options),
  upload: <T>(path: string, formData: FormData, options?: Omit<RequestOptions, 'body'>) =>
    request<T>('POST', path, { ...options, body: formData }),
};

/** Encodes a single path segment (ids, slugs). */
export const seg = (value: string | number): string => encodeURIComponent(String(value));
