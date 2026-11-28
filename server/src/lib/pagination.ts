import type { Paginated } from '@estatehub/shared';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

function toPositiveInt(value: unknown, fallback: number): number {
  const n = typeof value === 'string' ? Number.parseInt(value, 10) : Number(value);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : fallback;
}

export function normalizePage(page: unknown): number {
  return toPositiveInt(page, 1);
}

export function normalizePageSize(pageSize: unknown, max = MAX_PAGE_SIZE): number {
  return Math.min(toPositiveInt(pageSize, DEFAULT_PAGE_SIZE), max);
}

/** Converts 1-based page/pageSize into Prisma `skip`/`take`. Invalid input falls back to defaults. */
export function paginate(page?: unknown, pageSize?: unknown): { skip: number; take: number } {
  const p = normalizePage(page);
  const size = normalizePageSize(pageSize);
  return { skip: (p - 1) * size, take: size };
}

export function buildPaginated<T>(items: T[], total: number, page?: unknown, pageSize?: unknown): Paginated<T> {
  const p = normalizePage(page);
  const size = normalizePageSize(pageSize);
  return {
    items,
    page: p,
    pageSize: size,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / size),
  };
}
