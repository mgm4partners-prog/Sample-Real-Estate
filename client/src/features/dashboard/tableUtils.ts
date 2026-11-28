// Pure client-side filtering / sorting / selection helpers for dashboard tables.
import type { Property } from '@shared/types';

export type SortDirection = 'asc' | 'desc';

export interface SortState<K extends string> {
  key: K;
  direction: SortDirection;
}

export type ListingSortKey = 'title' | 'price' | 'status' | 'viewCount' | 'favoriteCount' | 'updatedAt';

/** Next sort state when a column header is clicked: same column flips, new column starts desc for numbers. */
export function toggleSort<K extends string>(current: SortState<K>, key: K, defaultDirection: SortDirection = 'desc'): SortState<K> {
  if (current.key === key) return { key, direction: current.direction === 'asc' ? 'desc' : 'asc' };
  return { key, direction: defaultDirection };
}

function compare(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a ?? '').localeCompare(String(b ?? ''), undefined, { sensitivity: 'base', numeric: true });
}

export function sortBy<T, K extends string>(items: T[], sort: SortState<K>, get: (item: T, key: K) => unknown): T[] {
  const dir = sort.direction === 'asc' ? 1 : -1;
  return [...items].sort((a, b) => compare(get(a, sort.key), get(b, sort.key)) * dir);
}

export function listingSortValue(p: Property, key: ListingSortKey): unknown {
  switch (key) {
    case 'updatedAt':
      return new Date(p.updatedAt).getTime();
    default:
      return p[key];
  }
}

/** Case-insensitive match against title, city, street and zip. */
export function matchesListingQuery(p: Property, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [p.title, p.address.city, p.address.street, p.address.zip, p.address.state]
    .filter(Boolean)
    .some((v) => v.toLowerCase().includes(q));
}

/** Toggle one id in a selection set (returns a new Set). */
export function toggleSelection(selected: Set<string>, id: string): Set<string> {
  const next = new Set(selected);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/** Select-all checkbox: if every visible id is selected, clear them; otherwise add them all. */
export function toggleAll(selected: Set<string>, visibleIds: string[]): Set<string> {
  const allOn = visibleIds.length > 0 && visibleIds.every((id) => selected.has(id));
  const next = new Set(selected);
  for (const id of visibleIds) {
    if (allOn) next.delete(id);
    else next.add(id);
  }
  return next;
}

export function selectionState(selected: Set<string>, visibleIds: string[]): 'none' | 'some' | 'all' {
  const count = visibleIds.filter((id) => selected.has(id)).length;
  if (count === 0) return 'none';
  return count === visibleIds.length ? 'all' : 'some';
}
