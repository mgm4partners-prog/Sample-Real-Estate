import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { ListingType, PropertySearchParams, PropertyType } from '@shared';
import { AMENITIES, PROPERTY_TYPES } from '@shared';
import { Button, Checkbox, Input, RangeSlider } from '@/components/ui';
import { useDebounce } from '@/hooks';
import { PROPERTY_TYPE_LABELS } from '@/utils/labels';
import { cn } from '@/utils/classNames';
import { compactMoney, countActiveFilters, toggleInList } from './filterUtils';

export interface FilterPanelProps {
  value: PropertySearchParams;
  onChange: (patch: Partial<PropertySearchParams>) => void;
  onReset?: () => void;
  className?: string;
}

const PRICE_LIMITS: Record<ListingType | 'any', { max: number; step: number }> = {
  any: { max: 5_000_000, step: 25_000 },
  sale: { max: 5_000_000, step: 25_000 },
  rent: { max: 20_000, step: 250 },
};

const ROOM_OPTIONS = [0, 1, 2, 3, 4, 5];
const AMENITIES_COLLAPSED = 8;

function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <fieldset className="filter-panel__section">
      <legend className="filter-panel__legend">
        {title}
        {aside}
      </legend>
      {children}
    </fieldset>
  );
}

function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="filter-panel__segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={cn('filter-panel__segment', { 'filter-panel__segment--active': o.value === value })}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function parseNumberInput(raw: string): number | undefined {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  if (!cleaned) return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : undefined;
}

/** Numeric min/max pair that commits on blur or Enter (not every keystroke). */
function MinMaxInputs({
  min,
  max,
  onCommit,
  prefix,
  unit,
  labels,
}: {
  min?: number;
  max?: number;
  onCommit: (min: number | undefined, max: number | undefined) => void;
  prefix?: string;
  unit?: string;
  labels: [string, string];
}) {
  const [lo, setLo] = useState(min?.toString() ?? '');
  const [hi, setHi] = useState(max?.toString() ?? '');
  useEffect(() => setLo(min?.toString() ?? ''), [min]);
  useEffect(() => setHi(max?.toString() ?? ''), [max]);

  const commit = () => {
    let a = parseNumberInput(lo);
    let b = parseNumberInput(hi);
    if (a !== undefined && b !== undefined && a > b) [a, b] = [b, a];
    if (a !== min || b !== max) onCommit(a, b);
  };

  const common = {
    inputMode: 'numeric' as const,
    onBlur: commit,
    onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commit();
      }
    },
  };

  return (
    <div className="filter-panel__minmax">
      <Input
        label={labels[0]}
        placeholder={prefix ? `${prefix} No min` : 'No min'}
        value={lo}
        onChange={(e) => setLo(e.target.value)}
        rightElement={unit ? <span className="filter-panel__unit">{unit}</span> : undefined}
        {...common}
      />
      <span className="filter-panel__dash" aria-hidden="true">–</span>
      <Input
        label={labels[1]}
        placeholder={prefix ? `${prefix} No max` : 'No max'}
        value={hi}
        onChange={(e) => setHi(e.target.value)}
        rightElement={unit ? <span className="filter-panel__unit">{unit}</span> : undefined}
        {...common}
      />
    </div>
  );
}

export function FilterPanel({ value, onChange, onReset, className }: FilterPanelProps) {
  const limits = PRICE_LIMITS[value.listingType ?? 'any'];
  const [price, setPrice] = useState<[number, number]>([value.minPrice ?? 0, value.maxPrice ?? limits.max]);
  const [priceDirty, setPriceDirty] = useState(false);
  const debouncedPrice = useDebounce(price, 400);
  const [showAllAmenities, setShowAllAmenities] = useState(false);
  const [city, setCity] = useState(value.city ?? '');

  // Sync slider when params change externally (chip removal, listing type switch).
  useEffect(() => {
    setPrice([value.minPrice ?? 0, Math.min(value.maxPrice ?? limits.max, limits.max)]);
    setPriceDirty(false);
  }, [value.minPrice, value.maxPrice, limits.max]);
  useEffect(() => setCity(value.city ?? ''), [value.city]);

  // Commit slider changes after the user pauses dragging.
  useEffect(() => {
    if (!priceDirty) return;
    const [lo, hi] = debouncedPrice;
    onChange({ minPrice: lo > 0 ? lo : undefined, maxPrice: hi < limits.max ? hi : undefined });
    setPriceDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedPrice]);

  const activeCount = countActiveFilters(value);
  const amenityList = showAllAmenities ? AMENITIES : AMENITIES.slice(0, AMENITIES_COLLAPSED);
  const selectedHidden = !showAllAmenities
    ? (value.amenities ?? []).filter((a) => !AMENITIES.slice(0, AMENITIES_COLLAPSED).includes(a as (typeof AMENITIES)[number])).length
    : 0;

  const commitCity = () => {
    const trimmed = city.trim();
    if (trimmed !== (value.city ?? '')) onChange({ city: trimmed || undefined });
  };

  return (
    <div className={cn('filter-panel', className)}>
      <div className="filter-panel__header">
        <h2 className="filter-panel__title">Filters{activeCount > 0 && <span className="filter-panel__count">{activeCount}</span>}</h2>
        {onReset && activeCount > 0 && (
          <Button variant="link" size="sm" onClick={onReset}>
            Reset all
          </Button>
        )}
      </div>

      <Section title="Looking to">
        <Segmented<'any' | ListingType>
          label="Listing type"
          value={value.listingType ?? 'any'}
          options={[
            { value: 'any', label: 'Any' },
            { value: 'sale', label: 'Buy' },
            { value: 'rent', label: 'Rent' },
          ]}
          onChange={(v) =>
            onChange({ listingType: v === 'any' ? undefined : v, minPrice: undefined, maxPrice: undefined })
          }
        />
      </Section>

      <Section title="Location">
        <Input
          label="City"
          placeholder="Any city"
          value={city}
          leftIcon="map-pin"
          onChange={(e) => setCity(e.target.value)}
          onBlur={commitCity}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitCity();
            }
          }}
        />
      </Section>

      <Section title="Property type">
        <div className="filter-panel__chips">
          {PROPERTY_TYPES.map((t) => {
            const active = value.propertyType?.includes(t) ?? false;
            return (
              <button
                key={t}
                type="button"
                className={cn('chip', { 'chip--active': active })}
                aria-pressed={active}
                onClick={() => onChange({ propertyType: toggleInList<PropertyType>(value.propertyType, t) })}
              >
                {PROPERTY_TYPE_LABELS[t]}
              </button>
            );
          })}
        </div>
      </Section>

      <Section
        title="Price"
        aside={
          <span className="filter-panel__range-label">
            {price[0] > 0 ? compactMoney(price[0]) : 'Any'} – {price[1] < limits.max ? compactMoney(price[1]) : 'Any'}
            {value.listingType === 'rent' ? '/mo' : ''}
          </span>
        }
      >
        <RangeSlider
          min={0}
          max={limits.max}
          step={limits.step}
          value={price}
          onChange={(v: [number, number]) => {
            setPrice(v);
            setPriceDirty(true);
          }}
          formatValue={(n: number) => (n >= limits.max ? `${compactMoney(n)}+` : compactMoney(n))}
        />
        <MinMaxInputs
          min={value.minPrice}
          max={value.maxPrice}
          prefix="$"
          labels={['Min price', 'Max price']}
          onCommit={(minPrice, maxPrice) => onChange({ minPrice, maxPrice })}
        />
      </Section>

      <Section title="Bedrooms">
        <Segmented<number>
          label="Minimum bedrooms"
          value={value.minBeds ?? 0}
          options={ROOM_OPTIONS.map((n) => ({ value: n, label: n === 0 ? 'Any' : `${n}+` }))}
          onChange={(n) => onChange({ minBeds: n || undefined })}
        />
      </Section>

      <Section title="Bathrooms">
        <Segmented<number>
          label="Minimum bathrooms"
          value={value.minBaths ?? 0}
          options={ROOM_OPTIONS.slice(0, 5).map((n) => ({ value: n, label: n === 0 ? 'Any' : `${n}+` }))}
          onChange={(n) => onChange({ minBaths: n || undefined })}
        />
      </Section>

      <Section title="Living area">
        <MinMaxInputs
          min={value.minArea}
          max={value.maxArea}
          unit="sqft"
          labels={['Min area', 'Max area']}
          onCommit={(minArea, maxArea) => onChange({ minArea, maxArea })}
        />
      </Section>

      <Section title="Amenities">
        <div className="filter-panel__amenities">
          {amenityList.map((a) => (
            <Checkbox
              key={a}
              label={a}
              checked={value.amenities?.includes(a) ?? false}
              onChange={() => onChange({ amenities: toggleInList(value.amenities, a) })}
            />
          ))}
        </div>
        <Button variant="link" size="sm" onClick={() => setShowAllAmenities((v) => !v)}>
          {showAllAmenities
            ? 'Show fewer'
            : `Show all ${AMENITIES.length} amenities${selectedHidden ? ` (${selectedHidden} selected)` : ''}`}
        </Button>
      </Section>
    </div>
  );
}
