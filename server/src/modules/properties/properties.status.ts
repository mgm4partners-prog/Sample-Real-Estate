import type { ListingStatus, ListingType } from '@estatehub/shared';

/**
 * Listing status state machine.
 *
 *   draft ──► active ◄──► pending ──► sold | rented
 *     │          │            │
 *     └──────────┴────────────┴──► archived ──► draft (re-list)
 *
 * sold/rented are terminal except that they can be archived. Rentals can be
 * re-activated after being rented (new tenant cycle). `sold` only applies to
 * sale listings and `rented` only to rent listings.
 */
export const STATUS_TRANSITIONS: Readonly<Record<ListingStatus, readonly ListingStatus[]>> = {
  draft: ['active', 'archived'],
  active: ['pending', 'sold', 'rented', 'archived', 'draft'],
  pending: ['active', 'sold', 'rented', 'archived'],
  sold: ['archived'],
  rented: ['active', 'archived'],
  archived: ['draft', 'active'],
};

export interface TransitionCheck {
  ok: boolean;
  reason?: string;
}

export function allowedTransitions(from: ListingStatus, listingType?: ListingType): ListingStatus[] {
  return STATUS_TRANSITIONS[from].filter((to) => {
    if (!listingType) return true;
    if (to === 'sold' && listingType !== 'sale') return false;
    if (to === 'rented' && listingType !== 'rent') return false;
    return true;
  });
}

export function canTransition(from: ListingStatus, to: ListingStatus, listingType?: ListingType): TransitionCheck {
  if (from === to) return { ok: false, reason: `Listing is already ${to}` };
  if (!STATUS_TRANSITIONS[from]?.includes(to)) {
    return { ok: false, reason: `Cannot change status from ${from} to ${to}` };
  }
  if (listingType === 'rent' && to === 'sold') {
    return { ok: false, reason: 'Rental listings cannot be marked as sold' };
  }
  if (listingType === 'sale' && to === 'rented') {
    return { ok: false, reason: 'Sale listings cannot be marked as rented' };
  }
  return { ok: true };
}

/** Statuses visible to the public in search / detail pages. */
export const PUBLIC_STATUSES: readonly ListingStatus[] = ['active', 'pending', 'sold', 'rented'];

export function isPubliclyVisible(status: ListingStatus): boolean {
  return PUBLIC_STATUSES.includes(status);
}

/** Statuses that represent a closed deal. */
export function isClosed(status: ListingStatus): boolean {
  return status === 'sold' || status === 'rented';
}
