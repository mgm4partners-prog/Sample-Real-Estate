import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  buildPropertyOrderBy,
  buildPropertyWhere,
  parseSearchParams,
  tokenize,
} from '../src/modules/properties/properties.query';

describe('tokenize', () => {
  it('lowercases, strips punctuation, drops short tokens and duplicates', () => {
    expect(tokenize('A big, BIG house!')).toEqual(['big', 'house']);
  });

  it('keeps hyphens, apostrophes and unicode letters', () => {
    expect(tokenize("O'Hare mid-century Café")).toEqual(["o'hare", 'mid-century', 'café']);
  });

  it('caps the number of tokens at 6', () => {
    expect(tokenize('one two three four five six seven eight')).toHaveLength(6);
  });
});

describe('parseSearchParams', () => {
  it('applies paging defaults to an empty query', () => {
    expect(parseSearchParams({})).toEqual({ page: 1, pageSize: DEFAULT_PAGE_SIZE });
  });

  it('normalizes a full query string', () => {
    const params = parseSearchParams({
      q: '  downtown loft  ',
      city: 'Austin',
      state: 'TX',
      propertyType: 'house,condo,boat',
      listingType: 'rent',
      minPrice: '500000',
      maxPrice: '100000',
      minBeds: '2',
      minBaths: '1.5',
      amenities: ['pool', 'Gym', 'unicorn', 'POOL'],
      sort: 'price_asc',
      page: '3',
      pageSize: '500',
    });
    expect(params).toEqual({
      q: 'downtown loft',
      city: 'Austin',
      state: 'TX',
      propertyType: ['house', 'condo'],
      listingType: 'rent',
      minPrice: 100000,
      maxPrice: 500000,
      minBeds: 2,
      minBaths: 1.5,
      amenities: ['Pool', 'Gym'],
      sort: 'price_asc',
      page: 3,
      pageSize: MAX_PAGE_SIZE,
    });
  });

  it('drops invalid values instead of failing', () => {
    const params = parseSearchParams({
      listingType: 'lease',
      sort: 'cheapest',
      minBeds: '-1',
      maxPrice: 'abc',
      propertyType: 'castle',
      page: '0',
      pageSize: 'x',
    });
    expect(params).toEqual({ page: 1, pageSize: DEFAULT_PAGE_SIZE });
  });

  it('accepts repeated and comma-separated list params', () => {
    expect(parseSearchParams({ propertyType: ['house,townhouse', 'condo', 'house'] }).propertyType).toEqual([
      'house',
      'townhouse',
      'condo',
    ]);
  });

  it('swaps an inverted area range', () => {
    const params = parseSearchParams({ minArea: '3000', maxArea: '1000' });
    expect(params.minArea).toBe(1000);
    expect(params.maxArea).toBe(3000);
  });

  it('truncates very long free text', () => {
    expect(parseSearchParams({ q: 'x'.repeat(500) }).q).toHaveLength(200);
  });

  describe('bounds', () => {
    const expected = { north: 31, south: 30, east: -97, west: -98 };

    it('parses "north,south,east,west" and fixes inverted latitudes', () => {
      expect(parseSearchParams({ bounds: '30,31,-97,-98' }).bounds).toEqual(expected);
    });

    it('parses the qs object syntax', () => {
      expect(parseSearchParams({ bounds: { north: '31', south: '30', east: '-97', west: '-98' } }).bounds).toEqual(expected);
    });

    it('parses JSON', () => {
      expect(parseSearchParams({ bounds: JSON.stringify(expected) }).bounds).toEqual(expected);
    });

    it('parses flat north/south/east/west params', () => {
      expect(parseSearchParams({ north: '31', south: '30', east: '-97', west: '-98' }).bounds).toEqual(expected);
    });

    it('clamps out-of-range coordinates', () => {
      expect(parseSearchParams({ bounds: '95,-95,200,-200' }).bounds).toEqual({ north: 90, south: -90, east: 180, west: -180 });
    });

    it('ignores incomplete or malformed bounds', () => {
      expect(parseSearchParams({ bounds: '30,31,-97' }).bounds).toBeUndefined();
      expect(parseSearchParams({ bounds: '{not json' }).bounds).toBeUndefined();
    });
  });
});

describe('buildPropertyWhere', () => {
  it('defaults to active listings only', () => {
    expect(buildPropertyWhere({})).toEqual({ AND: [{ status: 'active' }] });
  });

  it('returns an empty filter when no statuses and no params apply', () => {
    expect(buildPropertyWhere({}, { statuses: [] })).toEqual({});
  });

  it('uses IN for several statuses and scopes by agent', () => {
    expect(buildPropertyWhere({}, { statuses: ['active', 'pending'], agentId: 'agt_1' })).toEqual({
      AND: [{ status: { in: ['active', 'pending'] } }, { agentId: 'agt_1' }],
    });
  });

  it('requires every search token to match one of the text fields', () => {
    const where = buildPropertyWhere({ q: 'sunny loft' }, { statuses: [] });
    const and = where.AND as Array<{ OR: unknown[] }>;
    expect(and).toHaveLength(2);
    expect(and[0].OR).toHaveLength(6);
    expect(and[0].OR[0]).toEqual({ title: { contains: 'sunny', mode: 'insensitive' } });
    expect(and[1].OR[5]).toEqual({ zip: { contains: 'loft', mode: 'insensitive' } });
  });

  it('builds numeric ranges and filters', () => {
    const where = buildPropertyWhere(
      {
        city: 'Denver',
        propertyType: ['house'],
        listingType: 'sale',
        minPrice: 100,
        maxPrice: 200,
        minBeds: 3,
        minBaths: 2,
        maxArea: 2500,
        amenities: ['Pool'],
      },
      { statuses: [] },
    );
    expect(where).toEqual({
      AND: [
        { city: { equals: 'Denver', mode: 'insensitive' } },
        { propertyType: 'house' },
        { listingType: 'sale' },
        { price: { gte: 100, lte: 200 } },
        { bedrooms: { gte: 3 } },
        { bathrooms: { gte: 2 } },
        { areaSqft: { lte: 2500 } },
        { amenities: { hasEvery: ['Pool'] } },
      ],
    });
  });

  it('uses IN for several property types', () => {
    const where = buildPropertyWhere({ propertyType: ['house', 'condo'] }, { statuses: [] });
    expect(where).toEqual({ AND: [{ propertyType: { in: ['house', 'condo'] } }] });
  });

  it('filters by a normal bounding box', () => {
    const where = buildPropertyWhere({ bounds: { north: 31, south: 30, east: -97, west: -98 } }, { statuses: [] });
    expect(where).toEqual({ AND: [{ lat: { gte: 30, lte: 31 } }, { lng: { gte: -98, lte: -97 } }] });
  });

  it('handles a viewport crossing the antimeridian', () => {
    const where = buildPropertyWhere({ bounds: { north: 10, south: -10, east: -170, west: 170 } }, { statuses: [] });
    expect(where).toEqual({
      AND: [{ lat: { gte: -10, lte: 10 } }, { OR: [{ lng: { gte: 170 } }, { lng: { lte: -170 } }] }],
    });
  });
});

describe('buildPropertyOrderBy', () => {
  it('defaults to newest with a stable tiebreaker', () => {
    expect(buildPropertyOrderBy()).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
  });

  it.each([
    ['price_asc', [{ price: 'asc' }, { createdAt: 'desc' }]],
    ['price_desc', [{ price: 'desc' }, { createdAt: 'desc' }]],
    ['area_desc', [{ areaSqft: 'desc' }, { createdAt: 'desc' }]],
    ['popular', [{ viewCount: 'desc' }, { favoriteCount: 'desc' }, { createdAt: 'desc' }]],
  ] as const)('maps %s', (sort, expected) => {
    expect(buildPropertyOrderBy(sort)).toEqual(expected);
  });
});
