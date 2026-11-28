import { describe, expect, it, vi } from 'vitest';
import {
  buildMatchNotification,
  findMatches,
  inBounds,
  notifySavedSearchMatches,
  propertyMatchesSearch,
  type MatchableProperty,
  type SavedSearchCandidate,
} from '../src/modules/savedSearches/savedSearches.matcher';

const property: MatchableProperty = {
  id: 'prop_1',
  slug: 'sunny-3br-craftsman-austin',
  title: 'Sunny 3BR Craftsman',
  description: 'Renovated home with a large backyard near Zilker Park.',
  propertyType: 'house',
  listingType: 'sale',
  status: 'active',
  price: 650_000,
  bedrooms: 3,
  bathrooms: 2,
  areaSqft: 1_900,
  amenities: ['Garage', 'Garden', 'Fireplace'],
  street: '1200 Maple St',
  city: 'Austin',
  state: 'TX',
  zip: '78704',
  lat: 30.25,
  lng: -97.76,
  agentId: 'agt_1',
  agentUserId: 'usr_agent_1',
};

const search = (overrides: Partial<SavedSearchCandidate> = {}): SavedSearchCandidate => ({
  id: 'ss_1',
  userId: 'usr_buyer_1',
  name: 'Austin homes',
  params: { city: 'Austin' },
  alertsEnabled: true,
  ...overrides,
});

describe('inBounds', () => {
  it('checks a regular box', () => {
    const box = { north: 31, south: 30, east: -97, west: -98 };
    expect(inBounds(30.5, -97.5, box)).toBe(true);
    expect(inBounds(31.5, -97.5, box)).toBe(false);
    expect(inBounds(30.5, -96.5, box)).toBe(false);
  });

  it('handles boxes crossing the antimeridian', () => {
    const box = { north: 10, south: -10, east: -170, west: 170 };
    expect(inBounds(0, 175, box)).toBe(true);
    expect(inBounds(0, -175, box)).toBe(true);
    expect(inBounds(0, 0, box)).toBe(false);
  });
});

describe('propertyMatchesSearch', () => {
  it('matches empty params', () => {
    expect(propertyMatchesSearch(property, {})).toBe(true);
  });

  it('matches location case-insensitively', () => {
    expect(propertyMatchesSearch(property, { city: ' austin ', state: 'tx' })).toBe(true);
    expect(propertyMatchesSearch(property, { city: 'Dallas' })).toBe(false);
  });

  it('requires every free-text token to appear somewhere', () => {
    expect(propertyMatchesSearch(property, { q: 'zilker backyard' })).toBe(true);
    expect(propertyMatchesSearch(property, { q: '78704' })).toBe(true);
    expect(propertyMatchesSearch(property, { q: 'zilker pool' })).toBe(false);
  });

  it.each([
    [{ propertyType: ['house' as const, 'condo' as const] }, true],
    [{ propertyType: ['condo' as const] }, false],
    [{ listingType: 'rent' as const }, false],
    [{ minPrice: 600_000, maxPrice: 700_000 }, true],
    [{ maxPrice: 600_000 }, false],
    [{ minPrice: 700_000 }, false],
    [{ minBeds: 3, minBaths: 2 }, true],
    [{ minBeds: 4 }, false],
    [{ minBaths: 2.5 }, false],
    [{ minArea: 1_500, maxArea: 2_000 }, true],
    [{ maxArea: 1_500 }, false],
    [{ amenities: ['garage', 'GARDEN'] }, true],
    [{ amenities: ['Pool'] }, false],
    [{ bounds: { north: 30.3, south: 30.2, east: -97.7, west: -97.8 } }, true],
    [{ bounds: { north: 40, south: 39, east: -104, west: -105 } }, false],
  ])('params %o -> %s', (params, expected) => {
    expect(propertyMatchesSearch(property, params)).toBe(expected);
  });
});

describe('buildMatchNotification', () => {
  it('formats sale prices', () => {
    const n = buildMatchNotification(search(), property);
    expect(n).toMatchObject({
      searchId: 'ss_1',
      userId: 'usr_buyer_1',
      type: 'saved_search',
      title: 'New match for "Austin homes"',
      link: '/properties/sunny-3br-craftsman-austin',
    });
    expect(n.body).toContain('$650,000');
    expect(n.body).toContain('Austin, TX');
    expect(n.body).toContain('3 bd / 2 ba');
  });

  it('marks rents as monthly', () => {
    const n = buildMatchNotification(search(), { ...property, listingType: 'rent', price: 2_500 });
    expect(n.body).toContain('$2,500/mo');
  });
});

describe('findMatches', () => {
  it('returns nothing for non-active listings', () => {
    expect(findMatches({ ...property, status: 'draft' }, [search()])).toEqual([]);
  });

  it('skips searches with alerts disabled', () => {
    expect(findMatches(property, [search({ alertsEnabled: false })])).toEqual([]);
  });

  it("skips the listing agent's own searches", () => {
    expect(findMatches(property, [search({ userId: 'usr_agent_1' })])).toEqual([]);
  });

  it('sends at most one alert per user', () => {
    const matches = findMatches(property, [
      search({ id: 'ss_1', name: 'First' }),
      search({ id: 'ss_2', name: 'Second' }),
      search({ id: 'ss_3', userId: 'usr_buyer_2' }),
      search({ id: 'ss_4', userId: 'usr_buyer_3', params: { city: 'Denver' } }),
    ]);
    expect(matches.map((m) => [m.searchId, m.userId])).toEqual([
      ['ss_1', 'usr_buyer_1'],
      ['ss_3', 'usr_buyer_2'],
    ]);
  });

  it('lets a later search match when an earlier one for the same user does not', () => {
    const matches = findMatches(property, [
      search({ id: 'ss_1', params: { city: 'Denver' } }),
      search({ id: 'ss_2', params: { minBeds: 2 } }),
    ]);
    expect(matches.map((m) => m.searchId)).toEqual(['ss_2']);
  });
});

describe('notifySavedSearchMatches', () => {
  it('loads searches, notifies matches and counts successes', async () => {
    const notify = vi.fn().mockResolvedValue(undefined);
    const loadSearches = vi.fn().mockResolvedValue([search(), search({ id: 'ss_2', userId: 'usr_buyer_2' })]);
    const sent = await notifySavedSearchMatches(property, { loadSearches, notify });
    expect(sent).toBe(2);
    expect(loadSearches).toHaveBeenCalledOnce();
    expect(notify).toHaveBeenCalledTimes(2);
  });

  it('does not load searches for inactive listings', async () => {
    const loadSearches = vi.fn();
    const sent = await notifySavedSearchMatches({ ...property, status: 'pending' }, { loadSearches, notify: vi.fn() });
    expect(sent).toBe(0);
    expect(loadSearches).not.toHaveBeenCalled();
  });

  it('continues after a failed notification and reports it', async () => {
    const failure = new Error('db down');
    const notify = vi.fn().mockRejectedValueOnce(failure).mockResolvedValue(undefined);
    const onError = vi.fn();
    const sent = await notifySavedSearchMatches(property, {
      loadSearches: async () => [search(), search({ id: 'ss_2', userId: 'usr_buyer_2' })],
      notify,
      onError,
    });
    expect(sent).toBe(1);
    expect(onError).toHaveBeenCalledWith(failure, expect.objectContaining({ searchId: 'ss_1' }));
  });
});
