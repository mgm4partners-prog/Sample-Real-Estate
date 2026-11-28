import { describe, expect, it } from 'vitest';
import type { Property } from '@shared';
import {
  amenityUnion,
  bestIndices,
  buildCompareRows,
  hasMixedListingTypes,
  pricePerSqft,
  winCounts,
} from '../properties/compareUtils';

function makeProperty(overrides: Partial<Property> = {}): Property {
  return {
    id: 'p1',
    slug: 'sample-home',
    title: 'Sample Home',
    description: 'A sample listing.',
    propertyType: 'house',
    listingType: 'sale',
    status: 'active',
    price: 500_000,
    bedrooms: 3,
    bathrooms: 2,
    areaSqft: 2000,
    lotSizeSqft: 5000,
    yearBuilt: 2000,
    parkingSpaces: 2,
    amenities: ['Pool'],
    address: { street: '1 Example St', city: 'Springfield', state: 'IL', zip: '00000', country: 'US', lat: 0, lng: 0 },
    images: [],
    agentId: 'a1',
    featured: false,
    viewCount: 0,
    favoriteCount: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

const fmt = { currency: (n: number) => `$${n}`, area: (n: number) => `${n} sqft` };

describe('bestIndices', () => {
  it('picks the max when higher is better', () => {
    expect(bestIndices([3, 5, 4], 'higher')).toEqual([1]);
  });

  it('picks the min when lower is better', () => {
    expect(bestIndices([300, 200, 250], 'lower')).toEqual([1]);
  });

  it('returns every tied winner', () => {
    expect(bestIndices([5, 2, 5], 'higher')).toEqual([0, 2]);
  });

  it('returns nothing when all values tie', () => {
    expect(bestIndices([2, 2, 2], 'higher')).toEqual([]);
  });

  it('ignores null values and needs two comparable values', () => {
    expect(bestIndices([null, 4, 7], 'higher')).toEqual([2]);
    expect(bestIndices([null, 4, null], 'higher')).toEqual([]);
  });

  it('returns nothing for direction none', () => {
    expect(bestIndices([1, 2], 'none')).toEqual([]);
  });
});

describe('pricePerSqft', () => {
  it('computes price per sqft for sale listings', () => {
    expect(pricePerSqft(makeProperty({ price: 400_000, areaSqft: 2000 }))).toBe(200);
  });

  it('is null for rentals and zero area', () => {
    expect(pricePerSqft(makeProperty({ listingType: 'rent' }))).toBeNull();
    expect(pricePerSqft(makeProperty({ areaSqft: 0 }))).toBeNull();
  });
});

describe('buildCompareRows', () => {
  it('disables price comparison for mixed sale/rent', () => {
    const props = [makeProperty(), makeProperty({ id: 'p2', listingType: 'rent', price: 2500 })];
    expect(hasMixedListingTypes(props)).toBe(true);
    const price = buildCompareRows(props, fmt).find((r) => r.key === 'price')!;
    expect(price.better).toBe('none');
    expect(price.display(props[1])).toBe('$2500/mo');
  });

  it('highlights the cheapest price when listing types match', () => {
    const props = [makeProperty({ price: 600_000 }), makeProperty({ id: 'p2', price: 450_000 })];
    const price = buildCompareRows(props, fmt).find((r) => r.key === 'price')!;
    expect(bestIndices(props.map(price.value), price.better)).toEqual([1]);
  });

  it('shows dashes for missing optional values', () => {
    const p = makeProperty({ lotSizeSqft: null, yearBuilt: null });
    const rows = buildCompareRows([p], fmt);
    expect(rows.find((r) => r.key === 'lot')!.display(p)).toBe('—');
    expect(rows.find((r) => r.key === 'yearBuilt')!.display(p)).toBe('—');
  });
});

describe('winCounts and amenityUnion', () => {
  it('counts wins per property', () => {
    const a = makeProperty({ id: 'a', price: 400_000, bedrooms: 4, bathrooms: 3, areaSqft: 2500, amenities: ['Pool', 'Gym'] });
    const b = makeProperty({ id: 'b', price: 500_000, bedrooms: 3, bathrooms: 2, areaSqft: 2000 });
    const counts = winCounts([a, b], buildCompareRows([a, b], fmt));
    expect(counts[0]).toBeGreaterThan(counts[1]);
  });

  it('builds a sorted amenity union', () => {
    const a = makeProperty({ amenities: ['Pool', 'Gym'] });
    const b = makeProperty({ amenities: ['Balcony', 'Pool'] });
    expect(amenityUnion([a, b])).toEqual(['Balcony', 'Gym', 'Pool']);
  });
});
