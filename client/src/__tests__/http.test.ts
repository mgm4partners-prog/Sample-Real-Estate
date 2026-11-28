import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  API_BASE_URL,
  ApiError,
  getErrorMessage,
  getFieldErrors,
  http,
  isApiError,
  onSessionExpired,
  refreshAccessToken,
  tokenStorage,
} from '@/api/http';

/* -------------------------------------------------------------------------- */
/* Minimal fetch Response stand-in (only what http.ts reads)                  */
/* -------------------------------------------------------------------------- */

interface FakeResponse {
  ok: boolean;
  status: number;
  statusText: string;
  headers: { get(name: string): string | null };
  text(): Promise<string>;
}

function respond(status: number, body?: unknown, statusText = ''): FakeResponse {
  const text = body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText,
    headers: { get: (name) => (name.toLowerCase() === 'content-type' && typeof body === 'object' ? 'application/json' : null) },
    text: async () => text,
  };
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

type FetchArgs = [string, RequestInit | undefined];
const fetchMock = vi.fn<FetchArgs, Promise<FakeResponse>>();

const authHeader = (init?: RequestInit) => (init?.headers as Record<string, string> | undefined)?.Authorization;
const isRefresh = (url: string) => url === `${API_BASE_URL}/auth/refresh`;
const refreshCalls = () => fetchMock.mock.calls.filter(([url]) => isRefresh(url));

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  tokenStorage.set({ accessToken: 'old-access', refreshToken: 'refresh-1', expiresIn: 900 });
});

afterEach(() => {
  vi.unstubAllGlobals();
  tokenStorage.clear();
});

describe('request basics', () => {
  it('prefixes the API base, serializes the query and attaches the bearer token', async () => {
    fetchMock.mockResolvedValueOnce(respond(200, { ok: true }));
    const data = await http.get<{ ok: boolean }>('/properties', {
      query: { propertyType: ['house', 'condo'], q: '', page: 2 },
    });
    expect(data).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url.startsWith(`${API_BASE_URL}/properties?`)).toBe(true);
    const qs = new URLSearchParams(url.split('?')[1]);
    expect(qs.get('propertyType')).toBe('house,condo');
    expect(qs.get('page')).toBe('2');
    expect(qs.has('q')).toBe(false);
    expect(authHeader(init)).toBe('Bearer old-access');
    expect(init?.method).toBe('GET');
  });

  it('JSON-encodes bodies and sets Content-Type', async () => {
    fetchMock.mockResolvedValueOnce(respond(201, { id: 'f1' }));
    await http.post('/favorites', { propertyId: 'p1' });
    const [, init] = fetchMock.mock.calls[0];
    expect(init?.body).toBe(JSON.stringify({ propertyId: 'p1' }));
    expect((init?.headers as Record<string, string>)['Content-Type']).toBe('application/json');
  });

  it('does not set Content-Type for FormData uploads', async () => {
    fetchMock.mockResolvedValueOnce(respond(200, { url: '/uploads/a.jpg' }));
    const form = new FormData();
    form.append('file', new Blob(['x']), 'a.jpg');
    await http.upload('/uploads/images', form);
    const [, init] = fetchMock.mock.calls[0];
    expect(init?.body).toBe(form);
    expect((init?.headers as Record<string, string>)['Content-Type']).toBeUndefined();
  });

  it('omits the Authorization header when auth is false', async () => {
    fetchMock.mockResolvedValueOnce(respond(200, {}));
    await http.post('/auth/login', { email: 'a@b.co', password: 'x' }, { auth: false });
    expect(authHeader(fetchMock.mock.calls[0][1])).toBeUndefined();
  });

  it('resolves 204 responses to undefined', async () => {
    fetchMock.mockResolvedValueOnce(respond(204));
    await expect(http.delete('/favorites/p1')).resolves.toBeUndefined();
  });

  it('maps the server error envelope to ApiError', async () => {
    fetchMock.mockResolvedValueOnce(
      respond(422, {
        error: { code: 'VALIDATION_ERROR', message: 'Invalid input', details: { email: 'Email is taken' } },
      }),
    );
    const error = await http.post('/auth/register', {}).catch((e: unknown) => e);
    expect(isApiError(error)).toBe(true);
    const apiError = error as ApiError;
    expect(apiError.status).toBe(422);
    expect(apiError.code).toBe('VALIDATION_ERROR');
    expect(apiError.message).toBe('Invalid input');
    expect(getFieldErrors(apiError)).toEqual({ email: 'Email is taken' });
  });

  it('falls back to a generic error when the body is not the envelope', async () => {
    fetchMock.mockResolvedValueOnce(respond(500, '', 'Internal Server Error'));
    const error = (await http.get('/x').catch((e: unknown) => e)) as ApiError;
    expect(error.status).toBe(500);
    expect(error.code).toBe('HTTP_500');
    expect(error.message).toBe('Internal Server Error');
  });

  it('throws NETWORK_ERROR with status 0 when fetch rejects', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const error = (await http.get('/x').catch((e: unknown) => e)) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(0);
    expect(error.code).toBe('NETWORK_ERROR');
    expect(getErrorMessage(error)).toMatch(/unable to reach the server/i);
  });

  it('rethrows native AbortError untouched', async () => {
    const abort = new DOMException('The operation was aborted.', 'AbortError');
    fetchMock.mockRejectedValueOnce(abort);
    const error = await http.get('/x').catch((e: unknown) => e);
    expect(error).toBe(abort);
    expect((error as Error).name).toBe('AbortError');
  });
});

describe('401 refresh flow', () => {
  /** Server: old token -> 401, new token -> 200, refresh -> new tokens after a short delay. */
  function installServer(options: { refreshStatus?: number; refreshDelay?: number } = {}) {
    const { refreshStatus = 200, refreshDelay = 15 } = options;
    fetchMock.mockImplementation(async (url, init) => {
      if (isRefresh(url)) {
        await delay(refreshDelay);
        return refreshStatus === 200
          ? respond(200, { accessToken: 'new-access', refreshToken: 'refresh-2', expiresIn: 900 })
          : respond(refreshStatus, { error: { code: 'INVALID_REFRESH', message: 'Refresh token expired' } });
      }
      if (authHeader(init) === 'Bearer new-access') return respond(200, { url });
      return respond(401, { error: { code: 'UNAUTHORIZED', message: 'Token expired' } });
    });
  }

  it('refreshes once and retries the original request', async () => {
    installServer();
    const data = await http.get<{ url: string }>('/auth/me');
    expect(data.url).toBe(`${API_BASE_URL}/auth/me`);
    expect(refreshCalls()).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(3); // original, refresh, retry
    expect(tokenStorage.get()).toEqual({ accessToken: 'new-access', refreshToken: 'refresh-2', expiresIn: 900 });
    const refreshBody = JSON.parse(String(refreshCalls()[0][1]?.body));
    expect(refreshBody).toEqual({ refreshToken: 'refresh-1' });
  });

  it('shares a single in-flight refresh between concurrent 401s', async () => {
    installServer({ refreshDelay: 30 });
    const results = await Promise.all([http.get('/a'), http.get('/b'), http.get('/c')]);
    expect(results).toHaveLength(3);
    expect(refreshCalls()).toHaveLength(1);
    // 3 originals + 1 refresh + 3 retries
    expect(fetchMock).toHaveBeenCalledTimes(7);
    const retried = fetchMock.mock.calls.filter(([, init]) => authHeader(init) === 'Bearer new-access');
    expect(retried.map(([url]) => url).sort()).toEqual([`${API_BASE_URL}/a`, `${API_BASE_URL}/b`, `${API_BASE_URL}/c`]);
  });

  it('retries only once: a second 401 is surfaced to the caller', async () => {
    fetchMock.mockImplementation(async (url) =>
      isRefresh(url)
        ? respond(200, { accessToken: 'new-access', refreshToken: 'refresh-2', expiresIn: 900 })
        : respond(401, { error: { code: 'UNAUTHORIZED', message: 'Nope' } }),
    );
    const error = (await http.get('/admin/stats').catch((e: unknown) => e)) as ApiError;
    expect(error.status).toBe(401);
    expect(refreshCalls()).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('clears tokens and notifies listeners when the refresh is rejected', async () => {
    installServer({ refreshStatus: 401 });
    const listener = vi.fn();
    const unsubscribe = onSessionExpired(listener);
    const error = (await http.get('/favorites').catch((e: unknown) => e)) as ApiError;
    unsubscribe();

    expect(error.status).toBe(401);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(tokenStorage.get()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2); // original + refresh, no retry
  });

  it('notifies once even when several requests fail together', async () => {
    installServer({ refreshStatus: 401, refreshDelay: 20 });
    const listener = vi.fn();
    const unsubscribe = onSessionExpired(listener);
    await Promise.allSettled([http.get('/a'), http.get('/b')]);
    unsubscribe();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(refreshCalls()).toHaveLength(1);
  });

  it('keeps tokens when the refresh fails due to a network error', async () => {
    fetchMock.mockImplementation(async (url) => {
      if (isRefresh(url)) throw new TypeError('Failed to fetch');
      return respond(401, { error: { code: 'UNAUTHORIZED', message: 'Token expired' } });
    });
    const listener = vi.fn();
    const unsubscribe = onSessionExpired(listener);
    const error = (await http.get('/x').catch((e: unknown) => e)) as ApiError;
    unsubscribe();
    expect(error.status).toBe(401);
    expect(listener).not.toHaveBeenCalled();
    expect(tokenStorage.getRefreshToken()).toBe('refresh-1');
  });

  it('does not refresh for unauthenticated requests or without a refresh token', async () => {
    fetchMock.mockResolvedValue(respond(401, { error: { code: 'BAD_CREDENTIALS', message: 'Wrong password' } }));
    await http.post('/auth/login', {}, { auth: false }).catch(() => undefined);
    expect(refreshCalls()).toHaveLength(0);

    tokenStorage.clear();
    await http.get('/auth/me').catch(() => undefined);
    expect(refreshCalls()).toHaveLength(0);
  });

  it('refreshAccessToken resolves false with no refresh token and makes no request', async () => {
    tokenStorage.clear();
    await expect(refreshAccessToken()).resolves.toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the previous refresh token when the server omits a new one', async () => {
    fetchMock.mockImplementation(async (url, init) => {
      if (isRefresh(url)) return respond(200, { accessToken: 'new-access', expiresIn: 900 });
      return authHeader(init) === 'Bearer new-access' ? respond(200, {}) : respond(401);
    });
    await http.get('/auth/me');
    expect(tokenStorage.getAccessToken()).toBe('new-access');
    expect(tokenStorage.getRefreshToken()).toBe('refresh-1');
  });
});

describe('tokenStorage', () => {
  it('persists tokens under estatehub.auth', () => {
    tokenStorage.set({ accessToken: 'a', refreshToken: 'r', expiresIn: 60 });
    expect(JSON.parse(window.localStorage.getItem('estatehub.auth') ?? 'null')).toEqual({
      accessToken: 'a',
      refreshToken: 'r',
      expiresIn: 60,
    });
    expect(tokenStorage.getAccessToken()).toBe('a');
    tokenStorage.clear();
    expect(window.localStorage.getItem('estatehub.auth')).toBeNull();
    expect(tokenStorage.get()).toBeNull();
  });

  it('ignores malformed stored values', () => {
    tokenStorage.clear();
    window.localStorage.setItem('estatehub.auth', '{not json');
    expect(tokenStorage.get()).toBeNull();
  });
});
