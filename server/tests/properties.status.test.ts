import { describe, expect, it } from 'vitest';
import { LISTING_STATUSES, type ListingStatus } from '@estatehub/shared';
import {
  PUBLIC_STATUSES,
  STATUS_TRANSITIONS,
  allowedTransitions,
  canTransition,
  isClosed,
  isPubliclyVisible,
} from '../src/modules/properties/properties.status';

describe('STATUS_TRANSITIONS', () => {
  it('defines every status', () => {
    expect(Object.keys(STATUS_TRANSITIONS).sort()).toEqual([...LISTING_STATUSES].sort());
  });

  it('never lists a self-transition', () => {
    for (const [from, targets] of Object.entries(STATUS_TRANSITIONS)) {
      expect(targets).not.toContain(from);
    }
  });

  it('only references known statuses', () => {
    for (const targets of Object.values(STATUS_TRANSITIONS)) {
      for (const t of targets) expect(LISTING_STATUSES).toContain(t);
    }
  });
});

describe('canTransition', () => {
  it.each<[ListingStatus, ListingStatus]>([
    ['draft', 'active'],
    ['draft', 'archived'],
    ['active', 'pending'],
    ['active', 'draft'],
    ['pending', 'active'],
    ['sold', 'archived'],
    ['archived', 'draft'],
    ['archived', 'active'],
  ])('allows %s -> %s', (from, to) => {
    expect(canTransition(from, to)).toEqual({ ok: true });
  });

  it.each<[ListingStatus, ListingStatus]>([
    ['draft', 'sold'],
    ['draft', 'pending'],
    ['sold', 'active'],
    ['sold', 'pending'],
    ['archived', 'sold'],
  ])('rejects %s -> %s', (from, to) => {
    const result = canTransition(from, to);
    expect(result.ok).toBe(false);
    expect(result.reason).toContain(`from ${from} to ${to}`);
  });

  it('rejects no-op transitions', () => {
    expect(canTransition('active', 'active')).toEqual({ ok: false, reason: 'Listing is already active' });
  });

  it('enforces sold/rented by listing type', () => {
    expect(canTransition('active', 'sold', 'sale').ok).toBe(true);
    expect(canTransition('active', 'rented', 'rent').ok).toBe(true);
    expect(canTransition('active', 'sold', 'rent')).toEqual({ ok: false, reason: 'Rental listings cannot be marked as sold' });
    expect(canTransition('pending', 'rented', 'sale')).toEqual({ ok: false, reason: 'Sale listings cannot be marked as rented' });
  });

  it('lets rentals cycle back to active after being rented', () => {
    expect(canTransition('rented', 'active', 'rent').ok).toBe(true);
  });
});

describe('allowedTransitions', () => {
  it('filters closing statuses by listing type', () => {
    expect(allowedTransitions('active', 'sale')).toEqual(['pending', 'sold', 'archived', 'draft']);
    expect(allowedTransitions('active', 'rent')).toEqual(['pending', 'rented', 'archived', 'draft']);
    expect(allowedTransitions('pending', 'sale')).toEqual(['active', 'sold', 'archived']);
  });

  it('returns the raw table when the listing type is unknown', () => {
    expect(allowedTransitions('active')).toEqual([...STATUS_TRANSITIONS.active]);
  });

  it('is consistent with canTransition', () => {
    for (const from of LISTING_STATUSES) {
      for (const type of ['sale', 'rent'] as const) {
        const allowed = allowedTransitions(from, type);
        for (const to of LISTING_STATUSES) {
          expect(canTransition(from, to, type).ok).toBe(allowed.includes(to));
        }
      }
    }
  });
});

describe('visibility helpers', () => {
  it('hides drafts and archived listings from the public', () => {
    expect(isPubliclyVisible('draft')).toBe(false);
    expect(isPubliclyVisible('archived')).toBe(false);
    for (const s of PUBLIC_STATUSES) expect(isPubliclyVisible(s)).toBe(true);
  });

  it('identifies closed deals', () => {
    expect(isClosed('sold')).toBe(true);
    expect(isClosed('rented')).toBe(true);
    expect(isClosed('pending')).toBe(false);
    expect(isClosed('active')).toBe(false);
  });
});
