import type { ListingType, PropertyType } from '@estatehub/shared';

/**
 * Pure similarity scoring for "similar listings". Each candidate gets a score
 * in [0, 100] built from weighted feature similarities. Candidates of a
 * different listing type (sale vs rent) are never considered similar.
 */

export interface SimilarityFeatures {
  id: string;
  propertyType: PropertyType;
  listingType: ListingType;
  price: number;
  bedrooms: number;
  bathrooms: number;
  areaSqft: number;
  city: string;
  lat: number;
  lng: number;
  amenities: string[];
}

export const SIMILARITY_WEIGHTS = {
  propertyType: 20,
  price: 25,
  location: 25,
  bedrooms: 10,
  bathrooms: 5,
  area: 10,
  amenities: 5,
} as const;

/** Types considered "close" to each other (partial credit). */
const RELATED_TYPES: Record<PropertyType, PropertyType[]> = {
  house: ['townhouse'],
  townhouse: ['house', 'condo'],
  condo: ['apartment', 'townhouse'],
  apartment: ['condo'],
  land: [],
  commercial: [],
};

const EARTH_RADIUS_KM = 6371;

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** 1 when equal, decays linearly to 0 when relative difference reaches `tolerance`. */
export function relativeCloseness(a: number, b: number, tolerance: number): number {
  if (a === b) return 1;
  const base = Math.max(Math.abs(a), Math.abs(b));
  if (base === 0) return 1;
  const diff = Math.abs(a - b) / base;
  return Math.max(0, 1 - diff / tolerance);
}

function countCloseness(a: number, b: number, maxDiff: number): number {
  return Math.max(0, 1 - Math.abs(a - b) / maxDiff);
}

export function jaccard(a: readonly string[], b: readonly string[]): number {
  if (!a.length && !b.length) return 1;
  const setA = new Set(a.map((x) => x.toLowerCase()));
  const setB = new Set(b.map((x) => x.toLowerCase()));
  let inter = 0;
  for (const x of setA) if (setB.has(x)) inter++;
  const union = setA.size + setB.size - inter;
  return union === 0 ? 0 : inter / union;
}

export function locationScore(base: SimilarityFeatures, other: SimilarityFeatures): number {
  const km = haversineKm(base.lat, base.lng, other.lat, other.lng);
  // Full credit within 1km, zero beyond 50km. Same city gets a floor of 0.5.
  const distanceScore = km <= 1 ? 1 : Math.max(0, 1 - (km - 1) / 49);
  const sameCity = base.city.trim().toLowerCase() === other.city.trim().toLowerCase();
  return sameCity ? Math.max(0.5, distanceScore) : distanceScore;
}

export function similarityScore(base: SimilarityFeatures, other: SimilarityFeatures): number {
  if (base.id === other.id) return 0;
  if (base.listingType !== other.listingType) return 0;

  const w = SIMILARITY_WEIGHTS;
  const typeScore =
    base.propertyType === other.propertyType ? 1 : RELATED_TYPES[base.propertyType].includes(other.propertyType) ? 0.5 : 0;

  const score =
    w.propertyType * typeScore +
    w.price * relativeCloseness(base.price, other.price, 0.5) +
    w.location * locationScore(base, other) +
    w.bedrooms * countCloseness(base.bedrooms, other.bedrooms, 3) +
    w.bathrooms * countCloseness(base.bathrooms, other.bathrooms, 2) +
    w.area * relativeCloseness(base.areaSqft, other.areaSqft, 0.6) +
    w.amenities * jaccard(base.amenities, other.amenities);

  return Math.round(score * 100) / 100;
}

export interface RankOptions {
  limit?: number;
  minScore?: number;
}

/** Scores and sorts candidates, highest first; ties broken by price proximity. */
export function rankSimilar<T extends SimilarityFeatures>(
  base: SimilarityFeatures,
  candidates: readonly T[],
  { limit = 6, minScore = 30 }: RankOptions = {},
): Array<{ item: T; score: number }> {
  return candidates
    .map((item) => ({ item, score: similarityScore(base, item) }))
    .filter((r) => r.score >= minScore)
    .sort((a, b) => b.score - a.score || Math.abs(a.item.price - base.price) - Math.abs(b.item.price - base.price))
    .slice(0, limit);
}

/** Price window used to pre-filter candidates in the database before scoring. */
export function candidatePriceWindow(price: number): { gte: number; lte: number } {
  return { gte: Math.floor(price * 0.5), lte: Math.ceil(price * 1.5) };
}
