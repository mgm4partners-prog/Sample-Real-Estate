import type { Prisma } from '@prisma/client';
import {
  AMENITIES,
  PROPERTY_TYPES,
  type ListingStatus,
  type ListingType,
  type PropertySearchParams,
  type PropertyType,
  type SortOption,
} from '@estatehub/shared';
import { PUBLIC_STATUSES } from './properties.status';

/**
 * Pure translation of PropertySearchParams into Prisma query fragments.
 * Nothing here touches the database, so it is fully unit-testable.
 */

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;
const SORT_OPTIONS: readonly SortOption[] = ['newest', 'price_asc', 'price_desc', 'area_desc', 'popular'];

type RawQuery = Record<string, unknown>;

function first(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : value;
}

function toNumber(value: unknown): number | undefined {
  const v = first(value);
  if (v === undefined || v === null || v === '') return undefined;
  const n = typeof v === 'number' ? v : Number(String(v).trim());
  return Number.isFinite(n) ? n : undefined;
}

function toStr(value: unknown): string | undefined {
  const v = first(value);
  if (typeof v !== 'string') return typeof v === 'number' ? String(v) : undefined;
  const trimmed = v.trim();
  return trimmed.length ? trimmed : undefined;
}

/** Accepts `a,b`, `['a','b']`, `['a,b','c']` and returns a de-duplicated list. */
function toList(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  const parts = (Array.isArray(value) ? value : [value])
    .flatMap((v) => String(v).split(','))
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from(new Set(parts));
}

function parseBounds(query: RawQuery): PropertySearchParams['bounds'] {
  let north: number | undefined;
  let south: number | undefined;
  let east: number | undefined;
  let west: number | undefined;
  const raw = query.bounds;

  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    // qs "extended" syntax: bounds[north]=..
    const b = raw as Record<string, unknown>;
    north = toNumber(b.north);
    south = toNumber(b.south);
    east = toNumber(b.east);
    west = toNumber(b.west);
  } else if (typeof raw === 'string' && raw.trim()) {
    const s = raw.trim();
    if (s.startsWith('{')) {
      try {
        const b = JSON.parse(s) as Record<string, unknown>;
        north = toNumber(b.north);
        south = toNumber(b.south);
        east = toNumber(b.east);
        west = toNumber(b.west);
      } catch {
        /* ignore malformed JSON */
      }
    } else {
      // "north,south,east,west"
      [north, south, east, west] = s.split(',').map((p) => toNumber(p));
    }
  } else {
    north = toNumber(query.north);
    south = toNumber(query.south);
    east = toNumber(query.east);
    west = toNumber(query.west);
  }

  if ([north, south, east, west].some((v) => v === undefined)) return undefined;
  const clampLat = (v: number) => Math.max(-90, Math.min(90, v));
  const clampLng = (v: number) => Math.max(-180, Math.min(180, v));
  let n = clampLat(north!);
  let s = clampLat(south!);
  if (s > n) [n, s] = [s, n];
  return { north: n, south: s, east: clampLng(east!), west: clampLng(west!) };
}

/**
 * Normalizes a raw (string-typed) query object into PropertySearchParams.
 * Unknown property types / amenities / sorts are dropped rather than rejected
 * so that stale bookmarked URLs keep working.
 */
export function parseSearchParams(query: RawQuery): PropertySearchParams {
  const params: PropertySearchParams = {};

  const q = toStr(query.q);
  if (q) params.q = q.slice(0, 200);
  const city = toStr(query.city);
  if (city) params.city = city;
  const state = toStr(query.state);
  if (state) params.state = state;

  const types = toList(query.propertyType).filter((t): t is PropertyType =>
    (PROPERTY_TYPES as readonly string[]).includes(t),
  );
  if (types.length) params.propertyType = types;

  const listingType = toStr(query.listingType);
  if (listingType === 'sale' || listingType === 'rent') params.listingType = listingType as ListingType;

  const numeric: Array<[keyof PropertySearchParams, unknown]> = [
    ['minPrice', query.minPrice],
    ['maxPrice', query.maxPrice],
    ['minBeds', query.minBeds],
    ['minBaths', query.minBaths],
    ['minArea', query.minArea],
    ['maxArea', query.maxArea],
  ];
  for (const [key, raw] of numeric) {
    const n = toNumber(raw);
    if (n !== undefined && n >= 0) (params as Record<string, unknown>)[key] = n;
  }
  if (params.minPrice !== undefined && params.maxPrice !== undefined && params.minPrice > params.maxPrice) {
    [params.minPrice, params.maxPrice] = [params.maxPrice, params.minPrice];
  }
  if (params.minArea !== undefined && params.maxArea !== undefined && params.minArea > params.maxArea) {
    [params.minArea, params.maxArea] = [params.maxArea, params.minArea];
  }

  const amenityLookup = new Map((AMENITIES as readonly string[]).map((a) => [a.toLowerCase(), a]));
  const amenities = toList(query.amenities)
    .map((a) => amenityLookup.get(a.toLowerCase()))
    .filter((a): a is string => Boolean(a));
  if (amenities.length) params.amenities = Array.from(new Set(amenities));

  const bounds = parseBounds(query);
  if (bounds) params.bounds = bounds;

  const sort = toStr(query.sort);
  if (sort && (SORT_OPTIONS as readonly string[]).includes(sort)) params.sort = sort as SortOption;

  const page = toNumber(query.page);
  params.page = page && page >= 1 ? Math.floor(page) : 1;
  const pageSize = toNumber(query.pageSize);
  params.pageSize = pageSize && pageSize >= 1 ? Math.min(MAX_PAGE_SIZE, Math.floor(pageSize)) : DEFAULT_PAGE_SIZE;

  return params;
}

export interface WhereOptions {
  /** Restrict to these statuses. Defaults to `['active']` for public search. */
  statuses?: readonly ListingStatus[];
  /** Restrict to listings owned by this agent. */
  agentId?: string;
}

/** Splits free text into search tokens (max 6, min length 2). */
export function tokenize(q: string): string[] {
  return Array.from(
    new Set(
      q
        .toLowerCase()
        .split(/[\s,]+/)
        .map((t) => t.replace(/[^\p{L}\p{N}\-']/gu, ''))
        .filter((t) => t.length >= 2),
    ),
  ).slice(0, 6);
}

const TEXT_FIELDS = ['title', 'description', 'street', 'city', 'state', 'zip'] as const;

export function buildPropertyWhere(params: PropertySearchParams, options: WhereOptions = {}): Prisma.PropertyWhereInput {
  const and: Prisma.PropertyWhereInput[] = [];
  const statuses = options.statuses ?? ['active'];
  if (statuses.length === 1) and.push({ status: statuses[0] });
  else if (statuses.length > 1) and.push({ status: { in: [...statuses] } });

  if (options.agentId) and.push({ agentId: options.agentId });

  if (params.q) {
    for (const token of tokenize(params.q)) {
      and.push({
        OR: TEXT_FIELDS.map((field) => ({ [field]: { contains: token, mode: 'insensitive' } }) as Prisma.PropertyWhereInput),
      });
    }
  }
  if (params.city) and.push({ city: { equals: params.city, mode: 'insensitive' } });
  if (params.state) and.push({ state: { equals: params.state, mode: 'insensitive' } });
  if (params.propertyType?.length) {
    and.push(
      params.propertyType.length === 1
        ? { propertyType: params.propertyType[0] }
        : { propertyType: { in: params.propertyType } },
    );
  }
  if (params.listingType) and.push({ listingType: params.listingType });

  if (params.minPrice !== undefined || params.maxPrice !== undefined) {
    and.push({
      price: {
        ...(params.minPrice !== undefined ? { gte: params.minPrice } : {}),
        ...(params.maxPrice !== undefined ? { lte: params.maxPrice } : {}),
      },
    });
  }
  if (params.minBeds !== undefined) and.push({ bedrooms: { gte: params.minBeds } });
  if (params.minBaths !== undefined) and.push({ bathrooms: { gte: params.minBaths } });
  if (params.minArea !== undefined || params.maxArea !== undefined) {
    and.push({
      areaSqft: {
        ...(params.minArea !== undefined ? { gte: params.minArea } : {}),
        ...(params.maxArea !== undefined ? { lte: params.maxArea } : {}),
      },
    });
  }
  if (params.amenities?.length) and.push({ amenities: { hasEvery: params.amenities } });

  if (params.bounds) {
    const { north, south, east, west } = params.bounds;
    and.push({ lat: { gte: south, lte: north } });
    if (west <= east) {
      and.push({ lng: { gte: west, lte: east } });
    } else {
      // Viewport crosses the antimeridian.
      and.push({ OR: [{ lng: { gte: west } }, { lng: { lte: east } }] });
    }
  }

  return and.length ? { AND: and } : {};
}

export function buildPropertyOrderBy(sort: SortOption = 'newest'): Prisma.PropertyOrderByWithRelationInput[] {
  switch (sort) {
    case 'price_asc':
      return [{ price: 'asc' }, { createdAt: 'desc' }];
    case 'price_desc':
      return [{ price: 'desc' }, { createdAt: 'desc' }];
    case 'area_desc':
      return [{ areaSqft: 'desc' }, { createdAt: 'desc' }];
    case 'popular':
      return [{ viewCount: 'desc' }, { favoriteCount: 'desc' }, { createdAt: 'desc' }];
    case 'newest':
    default:
      return [{ createdAt: 'desc' }, { id: 'desc' }];
  }
}

/** Statuses exposed by public search unless the caller widens it. */
export const SEARCHABLE_STATUSES = PUBLIC_STATUSES;
