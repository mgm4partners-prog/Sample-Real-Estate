import type { PropertySearchParams } from '@shared';
import { PROPERTY_TYPE_LABELS } from '@/utils/labels';

/**
 * Pure helpers for search filters: active-filter chip derivation and removal,
 * draft patching for the filter panel. URL serialization lives in
 * `@/utils/queryString` / `useQueryParams`.
 */

/** Keys that, when changed, should reset pagination to page 1. */
export const FILTER_KEYS: Array<keyof PropertySearchParams> = [
  'q', 'city', 'state', 'propertyType', 'listingType', 'minPrice', 'maxPrice',
  'minBeds', 'minBaths', 'minArea', 'maxArea', 'amenities', 'bounds',
];

/** Strip undefined / empty-string / empty-array values. */
export function compactParams(params: PropertySearchParams): PropertySearchParams {
  const next: PropertySearchParams = { ...params };
  (Object.keys(next) as Array<keyof PropertySearchParams>).forEach((k) => {
    const v = next[k];
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)) delete next[k];
  });
  return next;
}

/**
 * Merge a filter patch into params. Any change to a filter key resets the
 * page to 1 so users don't land on an empty page.
 */
export function applyFilterPatch(
  params: PropertySearchParams,
  patch: Partial<PropertySearchParams>,
): PropertySearchParams {
  const next: PropertySearchParams = { ...params, ...patch };
  const touchesFilter = Object.keys(patch).some((k) => FILTER_KEYS.includes(k as keyof PropertySearchParams));
  if (touchesFilter && !('page' in patch)) delete next.page;
  return compactParams(next);
}

/** Toggle a member of an array-valued filter. */
export function toggleInList<T extends string>(list: T[] | undefined, value: T): T[] {
  const current = list ?? [];
  return current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
}

export interface FilterChip {
  /** Unique id, used as React key and to remove the chip. */
  id: string;
  label: string;
  /** Param key the chip represents. */
  key: keyof PropertySearchParams;
  /** For array params: the specific array member. */
  value?: string;
}

export function compactMoney(n: number): string {
  if (n >= 1_000_000) return `$${+(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${+(n / 1_000).toFixed(1)}K`;
  return `$${n}`;
}

function rangeLabel(min: number | undefined, max: number | undefined, fmt: (n: number) => string): string {
  if (min !== undefined && max !== undefined) return `${fmt(min)} – ${fmt(max)}`;
  if (min !== undefined) return `${fmt(min)}+`;
  return `Up to ${fmt(max as number)}`;
}

/** Derive human-readable chips from the active filters. Sort/page are not chips. */
export function deriveFilterChips(params: PropertySearchParams): FilterChip[] {
  const chips: FilterChip[] = [];
  if (params.q) chips.push({ id: 'q', key: 'q', label: `“${params.q}”` });
  if (params.city) chips.push({ id: 'city', key: 'city', label: `City: ${params.city}` });
  if (params.state) chips.push({ id: 'state', key: 'state', label: `State: ${params.state}` });
  if (params.listingType) {
    chips.push({
      id: 'listingType',
      key: 'listingType',
      label: params.listingType === 'sale' ? 'For sale' : 'For rent',
    });
  }
  params.propertyType?.forEach((t) =>
    chips.push({ id: `propertyType:${t}`, key: 'propertyType', value: t, label: PROPERTY_TYPE_LABELS[t] ?? t }),
  );
  if (params.minPrice !== undefined || params.maxPrice !== undefined) {
    chips.push({ id: 'price', key: 'minPrice', label: rangeLabel(params.minPrice, params.maxPrice, compactMoney) });
  }
  if (params.minBeds) chips.push({ id: 'minBeds', key: 'minBeds', label: `${params.minBeds}+ beds` });
  if (params.minBaths) chips.push({ id: 'minBaths', key: 'minBaths', label: `${params.minBaths}+ baths` });
  if (params.minArea !== undefined || params.maxArea !== undefined) {
    chips.push({
      id: 'area',
      key: 'minArea',
      label: rangeLabel(params.minArea, params.maxArea, (n) => `${n.toLocaleString('en-US')} sqft`),
    });
  }
  params.amenities?.forEach((a) => chips.push({ id: `amenities:${a}`, key: 'amenities', value: a, label: a }));
  if (params.bounds) chips.push({ id: 'bounds', key: 'bounds', label: 'Map area' });
  return chips;
}

/**
 * The patch that removes a chip's filter. Values are `undefined` so the patch
 * works with `useQueryParams().setParams` (which drops undefined keys).
 */
export function chipRemovalPatch(params: PropertySearchParams, chip: FilterChip): Partial<PropertySearchParams> {
  switch (chip.id) {
    case 'price':
      return { minPrice: undefined, maxPrice: undefined };
    case 'area':
      return { minArea: undefined, maxArea: undefined };
    default:
      if (chip.key === 'propertyType') {
        return { propertyType: (params.propertyType ?? []).filter((t) => t !== chip.value) };
      }
      if (chip.key === 'amenities') {
        return { amenities: (params.amenities ?? []).filter((a) => a !== chip.value) };
      }
      return { [chip.key]: undefined };
  }
}

/** Return params with the given chip's filter removed (page reset). */
export function removeFilterChip(params: PropertySearchParams, chip: FilterChip): PropertySearchParams {
  const next = compactParams({ ...params, ...chipRemovalPatch(params, chip) });
  delete next.page;
  return next;
}

/** Clear all filters but keep sort and page size. */
export function clearFilters(params: PropertySearchParams): PropertySearchParams {
  const next: PropertySearchParams = {};
  if (params.sort) next.sort = params.sort;
  if (params.pageSize) next.pageSize = params.pageSize;
  return next;
}

/** Number of active filter chips, shown on the mobile "Filters" button. */
export function countActiveFilters(params: PropertySearchParams): number {
  return deriveFilterChips(params).length;
}

/** Suggest a default name for a saved search from its filters. */
export function suggestSearchName(params: PropertySearchParams): string {
  const parts: string[] = [];
  if (params.propertyType?.length === 1) parts.push(`${PROPERTY_TYPE_LABELS[params.propertyType[0]]}s`);
  else parts.push('Homes');
  parts.push(params.listingType === 'rent' ? 'for rent' : 'for sale');
  if (params.city) parts.push(`in ${params.city}`);
  else if (params.q) parts.push(`matching “${params.q}”`);
  if (params.minBeds) parts.push(`· ${params.minBeds}+ bd`);
  if (params.maxPrice) parts.push(`· under ${compactMoney(params.maxPrice)}`);
  return parts.join(' ');
}
