import { describe, expect, it } from 'vitest';
import type { PropertySearchParams } from '@shared/types';
import {
  DEFAULT_PAGE_SIZE,
  parseSearchParams,
  sameSearchParams,
  serializeSearchParams,
  toQueryString,
} from '@/utils/queryString';

const decode = (qs: string) => Object.fromEntries(new URLSearchParams(qs));

describe('toQueryString', () => {
  it('returns an empty string for nullish input', () => {
    expect(toQueryString(null)).toBe('');
    expect(toQueryString(undefined)).toBe('');
    expect(toQueryString({})).toBe('');
  });

  it('drops empty values and comma-joins arrays', () => {
    const qs = toQueryString({ a: 1, b: '', c: null, d: undefined, e: ['x', 'y'], f: [], g: false });
    expect(decode(qs)).toEqual({ a: '1', e: 'x,y', g: 'false' });
    expect(qs.startsWith('?')).toBe(false);
  });

  it('filters empty array members', () => {
    expect(decode(toQueryString({ tags: ['a', '', null, 'b'] }))).toEqual({ tags: 'a,b' });
    expect(toQueryString({ tags: ['', null] })).toBe('');
  });

  it('serializes dates as ISO strings and objects as joined values', () => {
    const date = new Date(Date.UTC(2024, 0, 2, 3, 4, 5));
    expect(decode(toQueryString({ at: date }))).toEqual({ at: '2024-01-02T03:04:05.000Z' });
    expect(decode(toQueryString({ box: { n: 1, s: 2 } }))).toEqual({ box: '1,2' });
  });

  it('skips non-finite numbers', () => {
    expect(toQueryString({ a: Number.NaN, b: Infinity, c: 0 })).toBe('c=0');
  });

  it('encodes special characters', () => {
    expect(toQueryString({ q: 'a&b=c d' })).toBe('q=a%26b%3Dc+d');
  });
});

describe('serializeSearchParams', () => {
  it('returns empty for empty params', () => {
    expect(serializeSearchParams({})).toBe('');
  });

  it('uses a canonical key order regardless of input order', () => {
    const a = serializeSearchParams({ sort: 'newest', q: 'loft', city: 'Austin' });
    const b = serializeSearchParams({ city: 'Austin', q: 'loft', sort: 'newest' });
    expect(a).toBe(b);
    expect(a.split('&').map((p) => p.split('=')[0])).toEqual(['q', 'city', 'sort']);
  });

  it('comma-joins property types and amenities', () => {
    const qs = serializeSearchParams({ propertyType: ['house', 'condo'], amenities: ['Pool', 'Gym'] });
    expect(decode(qs)).toEqual({ propertyType: 'house,condo', amenities: 'Pool,Gym' });
  });

  it('encodes bounds as north,south,east,west', () => {
    const qs = serializeSearchParams({ bounds: { north: 40.1, south: 39.9, east: -104.8, west: -105.1 } });
    expect(decode(qs)).toEqual({ bounds: '40.1,39.9,-104.8,-105.1' });
  });

  it('omits page 1 but keeps other pages', () => {
    expect(serializeSearchParams({ page: 1 })).toBe('');
    expect(serializeSearchParams({ page: 3 })).toBe('page=3');
  });

  it('omits empty arrays and blank strings', () => {
    expect(serializeSearchParams({ propertyType: [], q: '', amenities: [] })).toBe('');
  });
});

describe('parseSearchParams', () => {
  it('accepts a leading "?" and URLSearchParams instances', () => {
    expect(parseSearchParams('?q=loft')).toEqual({ q: 'loft' });
    expect(parseSearchParams(new URLSearchParams('city=Austin'))).toEqual({ city: 'Austin' });
    expect(parseSearchParams('')).toEqual({});
  });

  it('trims text values and drops blanks', () => {
    expect(parseSearchParams('q=%20%20loft%20&city=%20&state=TX')).toEqual({ q: 'loft', state: 'TX' });
  });

  it('validates enum values', () => {
    expect(parseSearchParams('listingType=rent&sort=price_asc')).toEqual({ listingType: 'rent', sort: 'price_asc' });
    expect(parseSearchParams('listingType=lease&sort=cheapest')).toEqual({});
  });

  it('keeps only known property types, de-duplicated', () => {
    expect(parseSearchParams('propertyType=house,castle,condo,house')).toEqual({ propertyType: ['house', 'condo'] });
  });

  it('merges repeated keys and comma lists', () => {
    expect(parseSearchParams('amenities=Pool&amenities=Gym,Pool')).toEqual({ amenities: ['Pool', 'Gym'] });
  });

  it('parses and validates numbers', () => {
    expect(parseSearchParams('minPrice=100000&maxPrice=abc&minBeds=2.7&minBaths=1.5&page=0&pageSize=24')).toEqual({
      minPrice: 100000,
      minBeds: 2,
      minBaths: 1.5,
      pageSize: 24,
    });
    expect(parseSearchParams('minPrice=-5&minArea=&page=2')).toEqual({ page: 2 });
  });

  it('parses bounds only when all four values are numeric', () => {
    expect(parseSearchParams('bounds=40,39,-104,-105')).toEqual({
      bounds: { north: 40, south: 39, east: -104, west: -105 },
    });
    expect(parseSearchParams('bounds=40,39,-104')).toEqual({});
    expect(parseSearchParams('bounds=40,39,x,-105')).toEqual({});
  });

  it('round-trips through serializeSearchParams', () => {
    const params: PropertySearchParams = {
      q: 'modern loft',
      city: 'Denver',
      state: 'CO',
      listingType: 'sale',
      propertyType: ['condo', 'apartment'],
      minPrice: 250000,
      maxPrice: 750000,
      minBeds: 2,
      minBaths: 1.5,
      minArea: 800,
      maxArea: 2400,
      amenities: ['Gym', 'Parking'],
      bounds: { north: 39.8, south: 39.6, east: -104.8, west: -105.1 },
      sort: 'price_desc',
      page: 4,
      pageSize: DEFAULT_PAGE_SIZE,
    };
    expect(parseSearchParams(serializeSearchParams(params))).toEqual(params);
  });
});

describe('sameSearchParams', () => {
  it('compares by serialized form', () => {
    expect(sameSearchParams({ q: 'a', page: 1 }, { q: 'a' })).toBe(true);
    expect(sameSearchParams({ propertyType: ['house'] }, { propertyType: ['condo'] })).toBe(false);
    expect(sameSearchParams({ city: 'Austin', q: 'x' }, { q: 'x', city: 'Austin' })).toBe(true);
  });
});
