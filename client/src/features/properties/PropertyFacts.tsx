import type { Property } from '@shared';
import { Icon } from '@/components/ui';
import type { IconName } from '@/components/ui';
import { formatCurrency, formatDate, formatNumber } from '@/utils/format';
import { LISTING_TYPE_LABELS, PROPERTY_TYPE_LABELS } from '@/utils/labels';
import { pricePerSqft } from './compareUtils';

export interface PropertyFactsProps {
  property: Property;
  /** 'highlights' shows the big icon row; 'details' shows the full fact table. */
  variant?: 'highlights' | 'details';
}

interface Fact {
  label: string;
  value: string;
  icon?: IconName;
}

export function buildHighlights(p: Property): Fact[] {
  const facts: Fact[] = [];
  if (p.propertyType !== 'land') {
    facts.push({ icon: 'bed', label: p.bedrooms === 1 ? 'Bedroom' : 'Bedrooms', value: String(p.bedrooms) });
    facts.push({ icon: 'bath', label: p.bathrooms === 1 ? 'Bathroom' : 'Bathrooms', value: String(p.bathrooms) });
  }
  facts.push({ icon: 'area', label: 'Sq ft', value: formatNumber(p.areaSqft) });
  if (p.parkingSpaces > 0) facts.push({ icon: 'car', label: 'Parking', value: String(p.parkingSpaces) });
  if (p.yearBuilt) facts.push({ icon: 'calendar', label: 'Built', value: String(p.yearBuilt) });
  return facts;
}

export function buildDetails(p: Property): Fact[] {
  const perSqft = pricePerSqft(p);
  const facts: Fact[] = [
    { label: 'Property type', value: PROPERTY_TYPE_LABELS[p.propertyType] },
    { label: 'Listing type', value: LISTING_TYPE_LABELS[p.listingType] },
    { label: 'Living area', value: `${formatNumber(p.areaSqft)} sqft` },
  ];
  if (p.lotSizeSqft) {
    const acres = p.lotSizeSqft / 43_560;
    facts.push({
      label: 'Lot size',
      value: `${formatNumber(p.lotSizeSqft)} sqft${acres >= 0.25 ? ` (${acres.toFixed(2)} ac)` : ''}`,
    });
  }
  if (perSqft !== null) facts.push({ label: 'Price per sqft', value: formatCurrency(Math.round(perSqft)) });
  if (p.yearBuilt) facts.push({ label: 'Year built', value: String(p.yearBuilt) });
  facts.push({ label: 'Parking', value: p.parkingSpaces ? `${p.parkingSpaces} spaces` : 'None' });
  facts.push({ label: 'Listed', value: formatDate(p.createdAt) });
  facts.push({ label: 'Views', value: formatNumber(p.viewCount) });
  facts.push({ label: 'Saved by', value: `${formatNumber(p.favoriteCount)} people` });
  return facts;
}

export function PropertyFacts({ property, variant = 'highlights' }: PropertyFactsProps) {
  if (variant === 'highlights') {
    return (
      <ul className="property-facts property-facts--highlights">
        {buildHighlights(property).map((f) => (
          <li key={f.label} className="property-facts__highlight">
            {f.icon && <Icon name={f.icon} size={22} />}
            <span className="property-facts__value">{f.value}</span>
            <span className="property-facts__label">{f.label}</span>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <dl className="property-facts property-facts--details">
      {buildDetails(property).map((f) => (
        <div key={f.label} className="property-facts__row">
          <dt>{f.label}</dt>
          <dd>{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}
