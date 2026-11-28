import type { NotificationType, PropertySearchParams } from '@estatehub/shared';
import { tokenize } from '../properties/properties.query';

/**
 * Matches newly published listings against users' saved searches and emits
 * notifications. The matching itself is pure; persistence is injected so the
 * logic can be tested without a database.
 */

export interface MatchableProperty {
  id: string;
  slug: string;
  title: string;
  description: string;
  propertyType: string;
  listingType: string;
  status: string;
  price: number;
  bedrooms: number;
  bathrooms: number;
  areaSqft: number;
  amenities: string[];
  street: string;
  city: string;
  state: string;
  zip: string;
  lat: number;
  lng: number;
  agentId: string;
  /** User id of the listing agent (Property.agentId is an AgentProfile id). */
  agentUserId?: string | null;
}

export interface SavedSearchCandidate {
  id: string;
  userId: string;
  name: string;
  params: PropertySearchParams;
  alertsEnabled: boolean;
}

const eqi = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function inBounds(lat: number, lng: number, bounds: NonNullable<PropertySearchParams['bounds']>): boolean {
  if (lat < bounds.south || lat > bounds.north) return false;
  return bounds.west <= bounds.east ? lng >= bounds.west && lng <= bounds.east : lng >= bounds.west || lng <= bounds.east;
}

/** Mirrors buildPropertyWhere semantics in memory. */
export function propertyMatchesSearch(property: MatchableProperty, params: PropertySearchParams): boolean {
  if (params.q) {
    const haystack = [property.title, property.description, property.street, property.city, property.state, property.zip]
      .join(' ')
      .toLowerCase();
    if (!tokenize(params.q).every((t) => haystack.includes(t))) return false;
  }
  if (params.city && !eqi(params.city, property.city)) return false;
  if (params.state && !eqi(params.state, property.state)) return false;
  if (params.propertyType?.length && !params.propertyType.includes(property.propertyType as never)) return false;
  if (params.listingType && params.listingType !== property.listingType) return false;
  if (params.minPrice !== undefined && property.price < params.minPrice) return false;
  if (params.maxPrice !== undefined && property.price > params.maxPrice) return false;
  if (params.minBeds !== undefined && property.bedrooms < params.minBeds) return false;
  if (params.minBaths !== undefined && property.bathrooms < params.minBaths) return false;
  if (params.minArea !== undefined && property.areaSqft < params.minArea) return false;
  if (params.maxArea !== undefined && property.areaSqft > params.maxArea) return false;
  if (params.amenities?.length) {
    const have = new Set(property.amenities.map((a) => a.toLowerCase()));
    if (!params.amenities.every((a) => have.has(a.toLowerCase()))) return false;
  }
  if (params.bounds && !inBounds(property.lat, property.lng, params.bounds)) return false;
  return true;
}

export interface MatchNotification {
  searchId: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  link: string;
}

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

export function buildMatchNotification(search: SavedSearchCandidate, property: MatchableProperty): MatchNotification {
  const priceLabel = property.listingType === 'rent' ? `${money(property.price)}/mo` : money(property.price);
  return {
    searchId: search.id,
    userId: search.userId,
    type: 'saved_search',
    title: `New match for "${search.name}"`,
    body: `${property.title} in ${property.city}, ${property.state} — ${priceLabel}, ${property.bedrooms} bd / ${property.bathrooms} ba`,
    link: `/properties/${property.slug}`,
  };
}

/**
 * Returns one notification per matching saved search. Skips searches with
 * alerts disabled, the listing agent's own searches, non-active listings, and
 * de-duplicates per user (a user with several matching searches gets one alert).
 */
export function findMatches(property: MatchableProperty, searches: readonly SavedSearchCandidate[]): MatchNotification[] {
  if (property.status !== 'active') return [];
  const notifiedUsers = new Set<string>();
  const out: MatchNotification[] = [];
  for (const search of searches) {
    if (!search.alertsEnabled) continue;
    if (property.agentUserId && search.userId === property.agentUserId) continue;
    if (notifiedUsers.has(search.userId)) continue;
    if (!propertyMatchesSearch(property, search.params ?? {})) continue;
    notifiedUsers.add(search.userId);
    out.push(buildMatchNotification(search, property));
  }
  return out;
}

export interface MatcherDeps {
  loadSearches(): Promise<SavedSearchCandidate[]>;
  notify(n: MatchNotification): Promise<unknown>;
  onError?(err: unknown, n: MatchNotification): void;
}

/** Runs matching and dispatches notifications; returns the number sent. */
export async function notifySavedSearchMatches(property: MatchableProperty, deps: MatcherDeps): Promise<number> {
  if (property.status !== 'active') return 0;
  const searches = await deps.loadSearches();
  const matches = findMatches(property, searches);
  let sent = 0;
  for (const n of matches) {
    try {
      await deps.notify(n);
      sent++;
    } catch (err) {
      deps.onError?.(err, n);
    }
  }
  return sent;
}
