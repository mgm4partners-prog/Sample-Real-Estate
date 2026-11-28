import { describe, expect, it } from 'vitest';
import { HttpError } from '../src/lib/httpError';
import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  buildPaginated,
  normalizePage,
  normalizePageSize,
  paginate,
} from '../src/lib/pagination';

describe('HttpError', () => {
  it('carries status, code, message and details', () => {
    const err = new HttpError(422, 'UNPROCESSABLE', 'Nope', { field: 'x' });
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(HttpError);
    expect(err.name).toBe('HttpError');
    expect(err.status).toBe(422);
    expect(err.code).toBe('UNPROCESSABLE');
    expect(err.message).toBe('Nope');
    expect(err.details).toEqual({ field: 'x' });
  });

  it('exposes client errors but not server errors', () => {
    expect(HttpError.badRequest().expose).toBe(true);
    expect(HttpError.internal().expose).toBe(false);
  });

  it.each([
    [HttpError.badRequest('bad'), 400, 'BAD_REQUEST', 'bad'],
    [HttpError.validation([{ path: 'body.x', message: 'Required' }]), 400, 'VALIDATION_ERROR', 'Request validation failed'],
    [HttpError.unauthorized(), 401, 'UNAUTHORIZED', 'Authentication required'],
    [HttpError.forbidden(), 403, 'FORBIDDEN', 'You do not have permission to perform this action'],
    [HttpError.notFound('Property not found'), 404, 'NOT_FOUND', 'Property not found'],
    [HttpError.conflict('Taken'), 409, 'CONFLICT', 'Taken'],
    [HttpError.tooMany(), 429, 'TOO_MANY_REQUESTS', 'Too many requests, please try again later'],
    [HttpError.internal(), 500, 'INTERNAL_ERROR', 'Internal server error'],
  ])('static helper -> %#', (err, status, code, message) => {
    expect(err.status).toBe(status);
    expect(err.code).toBe(code);
    expect(err.message).toBe(message);
  });

  it('serializes to the ApiError shape', () => {
    expect(HttpError.notFound('Gone').toJSON()).toEqual({ error: { code: 'NOT_FOUND', message: 'Gone' } });
    expect(HttpError.conflict('Taken', { fields: ['email'] }).toJSON()).toEqual({
      error: { code: 'CONFLICT', message: 'Taken', details: { fields: ['email'] } },
    });
  });

  it('identifies HttpErrors', () => {
    expect(HttpError.isHttpError(HttpError.badRequest())).toBe(true);
    expect(HttpError.isHttpError(new Error('plain'))).toBe(false);
    expect(HttpError.isHttpError({ status: 400 })).toBe(false);
  });
});

describe('normalizePage / normalizePageSize', () => {
  it.each([
    [undefined, 1],
    [1, 1],
    ['4', 4],
    [2.9, 2],
    [0, 1],
    [-3, 1],
    ['abc', 1],
    [Number.NaN, 1],
  ])('normalizePage(%o) = %i', (input, expected) => {
    expect(normalizePage(input)).toBe(expected);
  });

  it('clamps page size', () => {
    expect(normalizePageSize(undefined)).toBe(DEFAULT_PAGE_SIZE);
    expect(normalizePageSize('50')).toBe(50);
    expect(normalizePageSize(10_000)).toBe(MAX_PAGE_SIZE);
    expect(normalizePageSize(0)).toBe(DEFAULT_PAGE_SIZE);
    expect(normalizePageSize(30, 25)).toBe(25);
  });
});

describe('paginate', () => {
  it('defaults to the first page', () => {
    expect(paginate()).toEqual({ skip: 0, take: DEFAULT_PAGE_SIZE });
  });

  it('computes skip from 1-based pages', () => {
    expect(paginate(3, 10)).toEqual({ skip: 20, take: 10 });
    expect(paginate('2', '5')).toEqual({ skip: 5, take: 5 });
  });

  it('falls back on invalid input and clamps large sizes', () => {
    expect(paginate(0, -1)).toEqual({ skip: 0, take: DEFAULT_PAGE_SIZE });
    expect(paginate(2, 1_000)).toEqual({ skip: MAX_PAGE_SIZE, take: MAX_PAGE_SIZE });
  });
});

describe('buildPaginated', () => {
  it('reports zero pages for an empty result', () => {
    expect(buildPaginated([], 0)).toEqual({ items: [], page: 1, pageSize: DEFAULT_PAGE_SIZE, total: 0, totalPages: 0 });
  });

  it('rounds total pages up', () => {
    expect(buildPaginated(['a', 'b'], 45, 2, 20)).toEqual({
      items: ['a', 'b'],
      page: 2,
      pageSize: 20,
      total: 45,
      totalPages: 3,
    });
  });

  it('handles exact multiples', () => {
    expect(buildPaginated([], 40, 1, 20).totalPages).toBe(2);
  });

  it('normalizes page and page size like paginate does', () => {
    const page = buildPaginated([], 10, '0', '500');
    expect(page.page).toBe(1);
    expect(page.pageSize).toBe(MAX_PAGE_SIZE);
    expect(page.totalPages).toBe(1);
  });
});
