import { describe, expect, it } from 'vitest';
import {
  SIMILARITY_WEIGHTS,
  candidatePriceWindow,
  haversineKm,
  jaccard,
  locationScore,
  rankSimilar,
  relativeCloseness,
  similarityScore,
  type SimilarityFeatures,
} from '../src/modules/properties/properties.similar';

const base: SimilarityFeatures = {
  id: 'base',
  propertyType: 'house',
  listingType: 'sale',
  price: 500_000,
  bedrooms: 3,
  bathrooms: 2,
  areaSqft: 2_000,
  city: 'Austin',
  lat: 30.2672,
  lng: -97.7431,
  amenities: ['Garage', 'Garden'],
};

const variant = (id: string, patch: Partial<SimilarityFeatures> = {}): SimilarityFeatures => ({ ...base, id, ...patch });

describe('haversineKm', () => {
  it('is zero for the same point', () => {
    expect(haversineKm(30, -97, 30, -97)).toBe(0);
  });

  it('matches a known city-to-city distance (Austin -> Dallas ~293 km)', () => {
    const km = haversineKm(30.2672, -97.7431, 32.7767, -96.797);
    expect(km).toBeGreaterThan(285);
    expect(km).toBeLessThan(300);
  });

  it('is symmetric', () => {
    expect(haversineKm(10, 20, 30, 40)).toBeCloseTo(haversineKm(30, 40, 10, 20), 9);
  });
});

describe('relativeCloseness', () => {
  it('is 1 for equal values (including zero)', () => {
    expect(relativeCloseness(100, 100, 0.5)).toBe(1);
    expect(relativeCloseness(0, 0, 0.5)).toBe(1);
  });

  it('decays linearly with relative difference', () => {
    expect(relativeCloseness(100, 75, 0.5)).toBeCloseTo(0.5);
    expect(relativeCloseness(75, 100, 0.5)).toBeCloseTo(0.5);
  });

  it('floors at 0', () => {
    expect(relativeCloseness(100, 50, 0.5)).toBe(0);
    expect(relativeCloseness(100, 1, 0.5)).toBe(0);
  });
});

describe('jaccard', () => {
  it('treats two empty sets as identical', () => {
    expect(jaccard([], [])).toBe(1);
  });

  it('is case-insensitive', () => {
    expect(jaccard(['Pool', 'Gym'], ['pool'])).toBe(0.5);
    expect(jaccard(['Pool'], ['POOL'])).toBe(1);
  });

  it('is 0 for disjoint sets', () => {
    expect(jaccard(['Pool'], ['Gym'])).toBe(0);
    expect(jaccard(['Pool'], [])).toBe(0);
  });
});

describe('locationScore', () => {
  it('gives full credit within 1 km', () => {
    expect(locationScore(base, variant('x', { lat: base.lat + 0.005 }))).toBe(1);
  });

  it('gives a same-city floor of 0.5 even when far apart', () => {
    expect(locationScore(base, variant('x', { lat: base.lat + 0.6 }))).toBe(0.5);
  });

  it('gives nothing beyond 50 km in another city', () => {
    expect(locationScore(base, variant('x', { city: 'Dallas', lat: 32.7767, lng: -96.797 }))).toBe(0);
  });
});

describe('similarityScore', () => {
  it('scores an identical listing at the maximum', () => {
    const max = Object.values(SIMILARITY_WEIGHTS).reduce((a, b) => a + b, 0);
    expect(max).toBe(100);
    expect(similarityScore(base, variant('twin'))).toBe(100);
  });

  it('scores the listing itself as 0', () => {
    expect(similarityScore(base, base)).toBe(0);
  });

  it('never matches across sale/rent', () => {
    expect(similarityScore(base, variant('rental', { listingType: 'rent' }))).toBe(0);
  });

  it('gives partial credit for related property types', () => {
    const townhouse = similarityScore(base, variant('t', { propertyType: 'townhouse' }));
    const land = similarityScore(base, variant('l', { propertyType: 'land' }));
    expect(townhouse).toBe(100 - SIMILARITY_WEIGHTS.propertyType / 2);
    expect(land).toBe(100 - SIMILARITY_WEIGHTS.propertyType);
  });

  it('decreases as the price diverges', () => {
    const close = similarityScore(base, variant('a', { price: 525_000 }));
    const far = similarityScore(base, variant('b', { price: 700_000 }));
    expect(close).toBeGreaterThan(far);
    expect(close).toBeLessThan(100);
  });

  it('stays within [0, 100]', () => {
    const s = similarityScore(
      base,
      variant('z', {
        propertyType: 'commercial',
        price: 10_000_000,
        bedrooms: 0,
        bathrooms: 10,
        areaSqft: 50_000,
        city: 'Boston',
        lat: 42.36,
        lng: -71.06,
        amenities: ['Doorman'],
      }),
    );
    expect(s).toBeGreaterThanOrEqual(0);
    expect(s).toBeLessThanOrEqual(100);
  });
});

describe('rankSimilar', () => {
  const candidates = [
    variant('far-price', { price: 740_000 }),
    variant('twin'),
    variant('other-city', { city: 'Boston', lat: 42.36, lng: -71.06, propertyType: 'condo', price: 900_000, bedrooms: 0 }),
    variant('rental', { listingType: 'rent' }),
    variant('slightly-bigger', { areaSqft: 2_200, bedrooms: 4 }),
  ];

  it('sorts by score and drops low scores and other listing types', () => {
    const ranked = rankSimilar(base, candidates);
    const ids = ranked.map((r) => r.item.id);
    expect(ids[0]).toBe('twin');
    expect(ids).not.toContain('rental');
    expect(ids).not.toContain('other-city');
    for (let i = 1; i < ranked.length; i++) expect(ranked[i - 1].score).toBeGreaterThanOrEqual(ranked[i].score);
  });

  it('respects the limit', () => {
    expect(rankSimilar(base, candidates, { limit: 1 })).toHaveLength(1);
  });

  it('respects a custom minimum score', () => {
    expect(rankSimilar(base, candidates, { minScore: 100 }).map((r) => r.item.id)).toEqual(['twin']);
  });

  it('ranks the closest price first among otherwise identical listings', () => {
    const list = [variant('cheaper', { price: 450_000 }), variant('pricier', { price: 550_000 }), variant('closest', { price: 510_000 })];
    expect(rankSimilar(base, list)[0].item.id).toBe('closest');
  });

  it('keeps input order for exact ties (stable sort)', () => {
    // One bedroom more or fewer scores identically and the prices are equal.
    const a = variant('a', { bedrooms: 4 });
    const b = variant('b', { bedrooms: 2 });
    const ranked = rankSimilar(base, [a, b]);
    expect(ranked[0].score).toBe(ranked[1].score);
    expect(ranked.map((r) => r.item.id)).toEqual(['a', 'b']);
  });
});

describe('candidatePriceWindow', () => {
  it('spans 50% either side, rounded outward', () => {
    expect(candidatePriceWindow(100_000)).toEqual({ gte: 50_000, lte: 150_000 });
    expect(candidatePriceWindow(100_001)).toEqual({ gte: 50_000, lte: 150_002 });
  });
});
