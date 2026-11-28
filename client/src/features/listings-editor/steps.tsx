import { useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { AMENITIES } from '@shared/api';
import type { ListingStatus, ListingType, PropertyType } from '@shared/types';
import { Button, Checkbox, Input, RadioGroup, Select, TextArea } from '@/components/ui';
import { LISTING_STATUS_LABELS, LISTING_TYPE_OPTIONS, PROPERTY_TYPE_OPTIONS } from '@/utils/labels';
import { cn } from '@/utils/classNames';
import { LIMITS, requiresRooms, type ListingDraft, type ListingErrors } from './validation';

export interface StepProps {
  draft: ListingDraft;
  errors: ListingErrors;
  /** Shallow patch of top-level draft fields. */
  onChange: (patch: Partial<ListingDraft>) => void;
  /** Whether the current user may toggle "featured" (admins only). */
  canFeature?: boolean;
}

const statusOptionsFor = (listingType: ListingType) =>
  (Object.keys(LISTING_STATUS_LABELS) as ListingStatus[])
    .filter((s) => (listingType === 'rent' ? s !== 'sold' : s !== 'rented'))
    .map((value) => ({ value, label: LISTING_STATUS_LABELS[value] }));

export function BasicsStep({ draft, errors, onChange, canFeature }: StepProps) {
  const text = (field: 'title' | 'description' | 'price') => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    onChange({ [field]: e.target.value } as Partial<ListingDraft>);

  return (
    <div className="listing-editor__fields">
      <Input
        label="Listing title"
        value={draft.title}
        onChange={text('title')}
        error={errors.title}
        maxLength={LIMITS.titleMax}
        hint="Lead with what makes the home stand out, e.g. “Renovated bungalow with garden studio”."
        required
      />
      <div className="listing-editor__row">
        <RadioGroup
          name="listingType"
          label="Listing type"
          direction="row"
          options={LISTING_TYPE_OPTIONS}
          value={draft.listingType}
          onChange={(value: string) => {
            const listingType = value as ListingType;
            const status =
              (listingType === 'rent' && draft.status === 'sold') || (listingType === 'sale' && draft.status === 'rented')
                ? 'active'
                : draft.status;
            onChange({ listingType, status });
          }}
        />
        <Select
          label="Property type"
          value={draft.propertyType}
          options={PROPERTY_TYPE_OPTIONS}
          onChange={(e: ChangeEvent<HTMLSelectElement>) => onChange({ propertyType: e.target.value as PropertyType })}
        />
      </div>
      <div className="listing-editor__row">
        <Input
          label={draft.listingType === 'rent' ? 'Monthly rent (USD)' : 'Asking price (USD)'}
          inputMode="decimal"
          value={draft.price}
          onChange={text('price')}
          error={errors.price}
          placeholder={draft.listingType === 'rent' ? '2,400' : '475,000'}
          required
        />
        <Select
          label="Status"
          value={draft.status}
          options={statusOptionsFor(draft.listingType)}
          error={errors.status}
          hint="Drafts are only visible to you."
          onChange={(e: ChangeEvent<HTMLSelectElement>) => onChange({ status: e.target.value as ListingStatus })}
        />
      </div>
      <TextArea
        label="Description"
        value={draft.description}
        onChange={text('description')}
        error={errors.description}
        rows={8}
        maxLength={LIMITS.descriptionMax}
        showCount
        hint={`At least ${LIMITS.descriptionMin} characters. Mention layout, updates, and the neighborhood.`}
        required
      />
      {canFeature && (
        <Checkbox
          label="Feature on the home page"
          description="Featured listings appear in the home page carousel."
          checked={draft.featured}
          onChange={(e: ChangeEvent<HTMLInputElement>) => onChange({ featured: e.target.checked })}
        />
      )}
    </div>
  );
}

export function LocationStep({ draft, errors, onChange }: StepProps) {
  const set = (field: keyof ListingDraft['address']) => (e: ChangeEvent<HTMLInputElement>) =>
    onChange({ address: { ...draft.address, [field]: e.target.value } });
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const useMyLocation = () => {
    if (!('geolocation' in navigator)) {
      setGeoError('Location is not available in this browser.');
      return;
    }
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onChange({
          address: {
            ...draft.address,
            lat: pos.coords.latitude.toFixed(6),
            lng: pos.coords.longitude.toFixed(6),
          },
        });
      },
      () => {
        setLocating(false);
        setGeoError('Could not read your location. Enter coordinates manually.');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  return (
    <div className="listing-editor__fields">
      <Input
        label="Street address"
        value={draft.address.street}
        onChange={set('street')}
        error={errors['address.street']}
        autoComplete="address-line1"
        leftIcon="map-pin"
        required
      />
      <div className="listing-editor__row listing-editor__row--3">
        <Input label="City" value={draft.address.city} onChange={set('city')} error={errors['address.city']} autoComplete="address-level2" required />
        <Input
          label="State"
          value={draft.address.state}
          onChange={set('state')}
          error={errors['address.state']}
          autoComplete="address-level1"
          maxLength={draft.address.country.toUpperCase() === 'US' ? 2 : 64}
          required
        />
        <Input label="ZIP / postal code" value={draft.address.zip} onChange={set('zip')} error={errors['address.zip']} autoComplete="postal-code" required />
      </div>
      <Input
        label="Country code"
        value={draft.address.country}
        onChange={set('country')}
        error={errors['address.country']}
        hint="Two-letter ISO code, e.g. US."
        maxLength={2}
        className="listing-editor__narrow"
      />
      <fieldset className="listing-editor__fieldset">
        <legend>Map position (optional)</legend>
        <p className="text-sm text-muted">
          Exact coordinates place the pin on the search map. Leave blank to show the listing without a pin.
        </p>
        <div className="listing-editor__row">
          <Input label="Latitude" inputMode="decimal" value={draft.address.lat} onChange={set('lat')} error={errors['address.lat']} placeholder="39.7817" />
          <Input label="Longitude" inputMode="decimal" value={draft.address.lng} onChange={set('lng')} error={errors['address.lng']} placeholder="-89.6501" />
        </div>
        <div className="cluster">
          <Button type="button" variant="outline" size="sm" leftIcon="map-pin" loading={locating} onClick={useMyLocation}>
            Use my current location
          </Button>
          {geoError && <span className="text-sm text-danger">{geoError}</span>}
        </div>
      </fieldset>
    </div>
  );
}

export function DetailsStep({ draft, errors, onChange }: StepProps) {
  const set = (field: keyof ListingDraft) => (e: ChangeEvent<HTMLInputElement>) =>
    onChange({ [field]: e.target.value } as Partial<ListingDraft>);
  const rooms = requiresRooms(draft.propertyType);
  return (
    <div className="listing-editor__fields">
      <div className="listing-editor__row listing-editor__row--3">
        <Input
          label={rooms ? 'Bedrooms' : 'Bedrooms (optional)'}
          type="number"
          min={0}
          step={1}
          value={draft.bedrooms}
          onChange={set('bedrooms')}
          error={errors.bedrooms}
          leftIcon="bed"
        />
        <Input
          label={rooms ? 'Bathrooms' : 'Bathrooms (optional)'}
          type="number"
          min={0}
          step={0.5}
          value={draft.bathrooms}
          onChange={set('bathrooms')}
          error={errors.bathrooms}
          leftIcon="bath"
          hint="Use .5 for half baths."
        />
        <Input
          label="Parking spaces"
          type="number"
          min={0}
          step={1}
          value={draft.parkingSpaces}
          onChange={set('parkingSpaces')}
          error={errors.parkingSpaces}
          leftIcon="car"
        />
      </div>
      <div className="listing-editor__row listing-editor__row--3">
        <Input
          label="Living area (sqft)"
          inputMode="numeric"
          value={draft.areaSqft}
          onChange={set('areaSqft')}
          error={errors.areaSqft}
          leftIcon="area"
          required
        />
        <Input
          label="Lot size (sqft)"
          inputMode="numeric"
          value={draft.lotSizeSqft}
          onChange={set('lotSizeSqft')}
          error={errors.lotSizeSqft}
          hint="Optional"
        />
        <Input
          label="Year built"
          inputMode="numeric"
          value={draft.yearBuilt}
          onChange={set('yearBuilt')}
          error={errors.yearBuilt}
          hint="Optional"
          maxLength={4}
        />
      </div>
    </div>
  );
}

export function AmenitiesStep({ draft, errors, onChange }: StepProps) {
  const [custom, setCustom] = useState('');
  const selected = new Set(draft.amenities.map((a) => a.toLowerCase()));
  const customAmenities = draft.amenities.filter(
    (a) => !(AMENITIES as readonly string[]).some((known) => known.toLowerCase() === a.toLowerCase()),
  );

  const toggle = (amenity: string) => {
    const key = amenity.toLowerCase();
    onChange({
      amenities: selected.has(key)
        ? draft.amenities.filter((a) => a.toLowerCase() !== key)
        : [...draft.amenities, amenity],
    });
  };

  const addCustom = () => {
    const value = custom.trim();
    if (!value) return;
    if (!selected.has(value.toLowerCase())) onChange({ amenities: [...draft.amenities, value] });
    setCustom('');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addCustom();
    }
  };

  return (
    <div className="listing-editor__fields">
      <p className="text-sm text-muted">
        {draft.amenities.length} selected · buyers can filter search results by these.
      </p>
      <div className="listing-editor__amenities" role="group" aria-label="Amenities">
        {AMENITIES.map((amenity) => {
          const on = selected.has(amenity.toLowerCase());
          return (
            <button
              key={amenity}
              type="button"
              className={cn('chip', on && 'chip--active')}
              aria-pressed={on}
              onClick={() => toggle(amenity)}
            >
              {amenity}
            </button>
          );
        })}
      </div>
      {customAmenities.length > 0 && (
        <div className="listing-editor__amenities" aria-label="Custom amenities">
          {customAmenities.map((amenity) => (
            <button
              key={amenity}
              type="button"
              className="chip chip--active"
              aria-pressed
              onClick={() => toggle(amenity)}
              title="Remove"
            >
              {amenity} ×
            </button>
          ))}
        </div>
      )}
      <div className="listing-editor__custom-amenity">
        <Input
          label="Add a custom amenity"
          value={custom}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setCustom(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="e.g. Wine cellar"
          maxLength={40}
          error={errors.amenities}
        />
        <Button type="button" variant="secondary" leftIcon="plus" onClick={addCustom} disabled={!custom.trim()}>
          Add
        </Button>
      </div>
    </div>
  );
}
