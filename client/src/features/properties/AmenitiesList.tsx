import { useMemo, useState } from 'react';
import { Button, Icon } from '@/components/ui';

export interface AmenitiesListProps {
  amenities: string[];
  /** Number shown before "Show all". */
  initialCount?: number;
  grouped?: boolean;
}

export const AMENITY_GROUPS: Record<string, string[]> = {
  Interior: [
    'Fireplace', 'Hardwood Floors', 'Walk-in Closet', 'Furnished', 'Basement', 'Storage',
    'Washer/Dryer', 'Dishwasher',
  ],
  'Climate & energy': ['Air Conditioning', 'Central Heating', 'Solar Panels', 'EV Charging'],
  Outdoor: ['Pool', 'Garden', 'Balcony', 'Patio', 'Waterfront', 'Mountain View', 'Garage'],
  Building: ['Gym', 'Doorman', 'Elevator', 'Security System', 'Pet Friendly'],
};

/** Group amenities by category; unknown amenities go to "Other". Empty groups omitted. */
export function groupAmenities(amenities: string[]): Array<{ group: string; items: string[] }> {
  const lookup = new Map<string, string>();
  Object.entries(AMENITY_GROUPS).forEach(([group, items]) => items.forEach((a) => lookup.set(a, group)));
  const buckets = new Map<string, string[]>();
  for (const a of amenities) {
    const group = lookup.get(a) ?? 'Other';
    if (!buckets.has(group)) buckets.set(group, []);
    buckets.get(group)!.push(a);
  }
  const order = [...Object.keys(AMENITY_GROUPS), 'Other'];
  return order.filter((g) => buckets.has(g)).map((group) => ({ group, items: buckets.get(group)! }));
}

export function AmenitiesList({ amenities, initialCount = 12, grouped = true }: AmenitiesListProps) {
  const [expanded, setExpanded] = useState(false);
  const groups = useMemo(() => groupAmenities(amenities), [amenities]);

  if (amenities.length === 0) {
    return <p className="text-muted">No amenities listed for this property.</p>;
  }

  const overflow = amenities.length > initialCount;

  if (!grouped) {
    const visible = expanded ? amenities : amenities.slice(0, initialCount);
    return (
      <div className="amenities">
        <ul className="amenities__list">
          {visible.map((a) => (
            <li key={a} className="amenities__item">
              <Icon name="check" size={16} /> {a}
            </li>
          ))}
        </ul>
        {overflow && (
          <Button variant="link" size="sm" onClick={() => setExpanded((v) => !v)}>
            {expanded ? 'Show fewer' : `Show all ${amenities.length} amenities`}
          </Button>
        )}
      </div>
    );
  }

  let remaining = expanded ? Infinity : initialCount;
  return (
    <div className="amenities">
      {groups.map(({ group, items }) => {
        if (remaining <= 0) return null;
        const shown = items.slice(0, remaining);
        remaining -= shown.length;
        return (
          <div key={group} className="amenities__group">
            <h4 className="amenities__group-title">{group}</h4>
            <ul className="amenities__list">
              {shown.map((a) => (
                <li key={a} className="amenities__item">
                  <Icon name="check" size={16} /> {a}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {overflow && (
        <Button variant="link" size="sm" onClick={() => setExpanded((v) => !v)}>
          {expanded ? 'Show fewer' : `Show all ${amenities.length} amenities`}
        </Button>
      )}
    </div>
  );
}
