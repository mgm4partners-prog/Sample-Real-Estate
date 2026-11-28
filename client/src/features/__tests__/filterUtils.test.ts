import { describe, expect, it } from 'vitest';
import {
  applyFilterPatch,
  chipRemovalPatch,
  clearFilters,
  compactMoney,
  countActiveFilters,
  deriveFilterChips,
  removeFilterChip,
  suggestSearchName,
  toggleInList,
} from '../search/filterUtils';

describe('deriveFilterChips', () => {
  it('returns no chips for empty params or sort/page only', () => {
    expect(deriveFilterChips({})).toEqual([]);
    expect(deriveFilterChips({ sort: 'price_desc', page: 4, pageSize: 24 })).toEqual([]);
  });

  it('creates one chip per array member and combined range chips', () => {
    const chips = deriveFilterChips({
      propertyType: ['house', 'condo'],
      minPrice: 250_000,
      maxPrice: 1_500_000,
      minArea: 1000,
      amenities: ['Pool'],
      listingType: 'rent',
    });
    expect(chips.map((c) => c.id)).toEqual([
      'listingType',
      'propertyType:house',
      'propertyType:condo',
      'price',
      'area',
      'amenities:Pool',
    ]);
    expect(chips.find((c) => c.id === 'price')!.label).toBe('$250K – $1.5M');
    expect(chips.find((c) => c.id === 'area')!.label).toBe('1,000 sqft+');
    expect(chips.find((c) => c.id === 'listingType')!.label).toBe('For rent');
  });

  it('labels max-only ranges', () => {
    const [chip] = deriveFilterChips({ maxPrice: 400_000 });
    expect(chip.label).toBe('Up to $400K');
  });

  it('covers text, location, rooms and bounds', () => {
    const chips = deriveFilterChips({
      q: 'loft',
      city: 'Austin',
      state: 'TX',
      minBeds: 2,
      minBaths: 1,
      bounds: { north: 1, south: 0, east: 1, west: 0 },
    });
    expect(chips.map((c) => c.label)).toEqual([
      '“loft”',
      'City: Austin',
      'State: TX',
      '2+ beds',
      '1+ baths',
      'Map area',
    ]);
  });

  it('skips zero bed/bath minimums', () => {
    expect(deriveFilterChips({ minBeds: 0, minBaths: 0 })).toEqual([]);
  });
});

describe('removeFilterChip / chipRemovalPatch', () => {
  it('removes a single array member and resets page', () => {
    const params = { propertyType: ['house' as const, 'condo' as const], page: 3 };
    const chip = deriveFilterChips(params).find((c) => c.value === 'house')!;
    expect(removeFilterChip(params, chip)).toEqual({ propertyType: ['condo'] });
  });

  it('drops the key when the last member is removed', () => {
    const params = { amenities: ['Pool'] };
    const [chip] = deriveFilterChips(params);
    expect(removeFilterChip(params, chip)).toEqual({});
  });

  it('removes both ends of a range', () => {
    const params = { minPrice: 1, maxPrice: 2, sort: 'popular' as const };
    const [chip] = deriveFilterChips(params);
    expect(removeFilterChip(params, chip)).toEqual({ sort: 'popular' });
    expect(chipRemovalPatch(params, chip)).toEqual({ minPrice: undefined, maxPrice: undefined });
  });

  it('produces an undefined patch for scalar keys', () => {
    const params = { city: 'Austin' };
    const [chip] = deriveFilterChips(params);
    expect(chipRemovalPatch(params, chip)).toEqual({ city: undefined });
  });
});

describe('applyFilterPatch / clearFilters / helpers', () => {
  it('resets page when a filter changes', () => {
    expect(applyFilterPatch({ page: 5, city: 'Austin' }, { minBeds: 2 })).toEqual({ city: 'Austin', minBeds: 2 });
  });

  it('keeps page when only page changes', () => {
    expect(applyFilterPatch({ city: 'Austin' }, { page: 2 })).toEqual({ city: 'Austin', page: 2 });
  });

  it('strips empty values', () => {
    expect(applyFilterPatch({ amenities: ['Pool'] }, { amenities: [], q: '' })).toEqual({});
  });

  it('clearFilters keeps sort only', () => {
    expect(clearFilters({ city: 'X', sort: 'price_asc', page: 2 })).toEqual({ sort: 'price_asc' });
  });

  it('counts active filters', () => {
    expect(countActiveFilters({ city: 'X', minPrice: 1, maxPrice: 3, amenities: ['A', 'B'] })).toBe(4);
  });

  it('toggleInList adds and removes', () => {
    expect(toggleInList(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleInList(['a', 'b'], 'a')).toEqual(['b']);
    expect(toggleInList(undefined, 'a')).toEqual(['a']);
  });

  it('compactMoney formats', () => {
    expect(compactMoney(950)).toBe('$950');
    expect(compactMoney(1_250_000)).toBe('$1.25M');
  });

  it('suggests a readable saved-search name', () => {
    expect(suggestSearchName({ propertyType: ['condo'], city: 'Miami', minBeds: 2 })).toBe(
      'Condos for sale in Miami · 2+ bd',
    );
  });
});
