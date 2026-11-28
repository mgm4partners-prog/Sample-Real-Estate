import type { Property } from '@shared';

/**
 * Side-by-side comparison logic. Each row knows how to extract a numeric value
 * from a property and whether higher or lower is better, so the table can
 * highlight the winning cell(s).
 */

export type BestDirection = 'higher' | 'lower' | 'none';

export interface CompareRow {
  key: string;
  label: string;
  /** Numeric value used for best-value comparison; null when not applicable. */
  value: (p: Property) => number | null;
  /** Display string for the cell. */
  display: (p: Property) => string;
  better: BestDirection;
}

export function pricePerSqft(p: Property): number | null {
  if (!p.areaSqft || p.areaSqft <= 0 || p.listingType === 'rent') return null;
  return p.price / p.areaSqft;
}

/**
 * Indices of the "best" values in a row. Returns [] when the direction is
 * 'none', fewer than two comparable values exist, or all values tie.
 */
export function bestIndices(values: Array<number | null | undefined>, better: BestDirection): number[] {
  if (better === 'none') return [];
  const comparable = values
    .map((v, i) => ({ v, i }))
    .filter((x): x is { v: number; i: number } => typeof x.v === 'number' && Number.isFinite(x.v));
  if (comparable.length < 2) return [];
  const target =
    better === 'higher'
      ? Math.max(...comparable.map((x) => x.v))
      : Math.min(...comparable.map((x) => x.v));
  const winners = comparable.filter((x) => x.v === target).map((x) => x.i);
  // Everyone tied: nothing stands out.
  if (winners.length === comparable.length) return [];
  return winners;
}

/** Whether properties of mixed listing types (sale vs rent) are being compared. */
export function hasMixedListingTypes(properties: Property[]): boolean {
  return new Set(properties.map((p) => p.listingType)).size > 1;
}

/**
 * Build the compare rows given formatters. Price is only compared when all
 * listings share a listing type (rent vs sale prices are not comparable).
 */
export function buildCompareRows(
  properties: Property[],
  fmt: { currency: (n: number) => string; area: (n: number) => string },
): CompareRow[] {
  const mixed = hasMixedListingTypes(properties);
  const currentYear = new Date().getFullYear();
  return [
    {
      key: 'price',
      label: 'Price',
      value: (p) => p.price,
      display: (p) => `${fmt.currency(p.price)}${p.listingType === 'rent' ? '/mo' : ''}`,
      better: mixed ? 'none' : 'lower',
    },
    {
      key: 'pricePerSqft',
      label: 'Price / sqft',
      value: pricePerSqft,
      display: (p) => {
        const v = pricePerSqft(p);
        return v == null ? '—' : fmt.currency(Math.round(v));
      },
      better: 'lower',
    },
    {
      key: 'bedrooms',
      label: 'Bedrooms',
      value: (p) => p.bedrooms,
      display: (p) => String(p.bedrooms),
      better: 'higher',
    },
    {
      key: 'bathrooms',
      label: 'Bathrooms',
      value: (p) => p.bathrooms,
      display: (p) => String(p.bathrooms),
      better: 'higher',
    },
    {
      key: 'area',
      label: 'Living area',
      value: (p) => p.areaSqft,
      display: (p) => fmt.area(p.areaSqft),
      better: 'higher',
    },
    {
      key: 'lot',
      label: 'Lot size',
      value: (p) => p.lotSizeSqft ?? null,
      display: (p) => (p.lotSizeSqft ? fmt.area(p.lotSizeSqft) : '—'),
      better: 'higher',
    },
    {
      key: 'yearBuilt',
      label: 'Year built',
      value: (p) => p.yearBuilt ?? null,
      display: (p) => (p.yearBuilt ? `${p.yearBuilt} (${currentYear - p.yearBuilt} yrs)` : '—'),
      better: 'higher',
    },
    {
      key: 'parking',
      label: 'Parking',
      value: (p) => p.parkingSpaces,
      display: (p) => `${p.parkingSpaces} space${p.parkingSpaces === 1 ? '' : 's'}`,
      better: 'higher',
    },
    {
      key: 'amenities',
      label: 'Amenities',
      value: (p) => p.amenities.length,
      display: (p) => `${p.amenities.length} listed`,
      better: 'higher',
    },
    {
      key: 'type',
      label: 'Property type',
      value: () => null,
      display: (p) => p.propertyType.charAt(0).toUpperCase() + p.propertyType.slice(1),
      better: 'none',
    },
    {
      key: 'location',
      label: 'Location',
      value: () => null,
      display: (p) => `${p.address.city}, ${p.address.state}`,
      better: 'none',
    },
  ];
}

/** Union of all amenities across properties, sorted, for the amenity matrix. */
export function amenityUnion(properties: Property[]): string[] {
  const set = new Set<string>();
  properties.forEach((p) => p.amenities.forEach((a) => set.add(a)));
  return [...set].sort((a, b) => a.localeCompare(b));
}

/** Count of rows each property wins; used to show an "overall pick" badge. */
export function winCounts(properties: Property[], rows: CompareRow[]): number[] {
  const counts = properties.map(() => 0);
  for (const row of rows) {
    const winners = bestIndices(properties.map(row.value), row.better);
    winners.forEach((i) => {
      counts[i] += 1;
    });
  }
  return counts;
}
