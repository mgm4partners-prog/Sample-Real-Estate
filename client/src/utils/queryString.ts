import type { ListingType, PropertySearchParams, PropertyType, SortOption } from '@shared/types';
import { PROPERTY_TYPES } from '@shared/api';

export const DEFAULT_PAGE_SIZE = 12;

const SORTS: SortOption[] = ['newest', 'price_asc', 'price_desc', 'area_desc', 'popular'];
const LISTING_TYPES: ListingType[] = ['sale', 'rent'];

/**
 * Generic serializer (no leading "?"): drops null / undefined / '' / empty arrays,
 * comma-joins arrays, joins plain-object values with commas, ISO-encodes dates.
 */
export function toQueryString(obj: Record<string, unknown> | null | undefined): string {
  if (!obj) return '';
  const sp = new URLSearchParams();
  for (const [key, raw] of Object.entries(obj)) {
    if (raw == null || raw === '') continue;
    if (Array.isArray(raw)) {
      const items = raw.filter((v) => v != null && v !== '');
      if (items.length) sp.set(key, items.join(','));
    } else if (raw instanceof Date) {
      sp.set(key, raw.toISOString());
    } else if (typeof raw === 'object') {
      const values = Object.values(raw as Record<string, unknown>);
      if (values.length) sp.set(key, values.join(','));
    } else if (typeof raw === 'number' && !Number.isFinite(raw)) {
      continue;
    } else {
      sp.set(key, String(raw));
    }
  }
  return sp.toString();
}

/** Canonical key order so equal params always produce identical URLs. */
const KEY_ORDER: Array<keyof PropertySearchParams> = [
  'q', 'city', 'state', 'listingType', 'propertyType', 'minPrice', 'maxPrice', 'minBeds', 'minBaths',
  'minArea', 'maxArea', 'amenities', 'bounds', 'sort', 'page', 'pageSize',
];

/** Serializes search params for URLs and the API. Page 1 is omitted (it is the default). */
export function serializeSearchParams(params: PropertySearchParams): string {
  const ordered: Record<string, unknown> = {};
  for (const key of KEY_ORDER) {
    const value = params[key];
    if (key === 'bounds') {
      if (value) {
        const b = value as NonNullable<PropertySearchParams['bounds']>;
        ordered.bounds = [b.north, b.south, b.east, b.west];
      }
    } else if (key === 'page' && value === 1) {
      continue;
    } else {
      ordered[key] = value;
    }
  }
  return toQueryString(ordered);
}

function num(value: string | null, { min = -Infinity, int = false } = {}): number | undefined {
  if (value == null || value.trim() === '') return undefined;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min) return undefined;
  return int ? Math.floor(n) : n;
}

function list(value: string | null): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

const NUMERIC_KEYS: Array<[keyof PropertySearchParams, { min?: number; int?: boolean }]> = [
  ['minPrice', { min: 0 }],
  ['maxPrice', { min: 0 }],
  ['minBeds', { min: 0, int: true }],
  ['minBaths', { min: 0 }],
  ['minArea', { min: 0 }],
  ['maxArea', { min: 0 }],
  ['page', { min: 1, int: true }],
  ['pageSize', { min: 1, int: true }],
];

/** Parses a query string (with or without "?") into validated PropertySearchParams. */
export function parseSearchParams(input: string | URLSearchParams): PropertySearchParams {
  const sp = typeof input === 'string' ? new URLSearchParams(input.replace(/^\?/, '')) : input;
  // Accept both repeated keys and comma-joined values.
  const all = (key: string) => sp.getAll(key).flatMap((v) => list(v));
  const out: PropertySearchParams = {};

  const q = sp.get('q')?.trim();
  if (q) out.q = q;
  const city = sp.get('city')?.trim();
  if (city) out.city = city;
  const state = sp.get('state')?.trim();
  if (state) out.state = state;

  const lt = sp.get('listingType');
  if (lt && (LISTING_TYPES as string[]).includes(lt)) out.listingType = lt as ListingType;

  const types = all('propertyType').filter((t): t is PropertyType =>
    (PROPERTY_TYPES as readonly string[]).includes(t),
  );
  if (types.length) out.propertyType = Array.from(new Set(types));

  const amenities = all('amenities');
  if (amenities.length) out.amenities = Array.from(new Set(amenities));

  for (const [key, opts] of NUMERIC_KEYS) {
    const n = num(sp.get(key), opts);
    if (n !== undefined) (out as Record<string, unknown>)[key] = n;
  }

  const sort = sp.get('sort');
  if (sort && (SORTS as string[]).includes(sort)) out.sort = sort as SortOption;

  const b = list(sp.get('bounds')).map(Number);
  if (b.length === 4 && b.every(Number.isFinite)) {
    out.bounds = { north: b[0], south: b[1], east: b[2], west: b[3] };
  }
  return out;
}

/** True when two param objects serialize to the same URL. */
export const sameSearchParams = (a: PropertySearchParams, b: PropertySearchParams): boolean =>
  serializeSearchParams(a) === serializeSearchParams(b);
