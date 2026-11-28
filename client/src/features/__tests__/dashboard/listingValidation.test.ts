import { describe, expect, it } from 'vitest';
import type { Property } from '@shared';
import {
  completion,
  createEmptyDraft,
  dedupeAmenities,
  draftToInput,
  firstInvalidStep,
  hasErrors,
  isDraftPristine,
  isListingDraft,
  moveItem,
  parseNumber,
  propertyToDraft,
  stepForField,
  validateDraft,
  validateStep,
  type ListingDraft,
} from '../../listings-editor/validation';

const NOW = new Date(2026, 10, 28);

function validDraft(overrides: Partial<ListingDraft> = {}): ListingDraft {
  return {
    ...createEmptyDraft(),
    title: 'Sunny craftsman near the park',
    description:
      'Bright three bedroom craftsman with an updated kitchen, original woodwork and a large fenced yard.',
    price: '450,000',
    bedrooms: '3',
    bathrooms: '2.5',
    areaSqft: '1850',
    lotSizeSqft: '6000',
    yearBuilt: '1925',
    parkingSpaces: '2',
    amenities: ['Garden', 'Fireplace'],
    address: {
      street: '100 Example Ave',
      city: 'Springfield',
      state: 'IL',
      zip: '62701',
      country: 'US',
      lat: '39.78',
      lng: '-89.65',
    },
    images: [{ key: 'a', url: '/uploads/a.jpg', caption: 'Front' }],
    ...overrides,
  };
}

describe('parseNumber', () => {
  it('parses plain and formatted numbers', () => {
    expect(parseNumber('1850')).toBe(1850);
    expect(parseNumber('$1,250,000')).toBe(1_250_000);
    expect(parseNumber(' 2.5 ')).toBe(2.5);
    expect(parseNumber(42)).toBe(42);
  });

  it('returns null for blank and NaN for garbage', () => {
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('   ')).toBeNull();
    expect(parseNumber(undefined)).toBeNull();
    expect(parseNumber('12abc')).toBeNaN();
    expect(parseNumber('1.2.3')).toBeNaN();
  });
});

describe('validateStep', () => {
  it('accepts a complete draft', () => {
    expect(validateDraft(validDraft(), NOW)).toEqual({});
  });

  it('requires title and description with length bounds', () => {
    const errors = validateStep('basics', validDraft({ title: 'Short', description: 'Too short' }), NOW);
    expect(errors.title).toMatch(/at least 10/);
    expect(errors.description).toMatch(/at least 50/);
    expect(validateStep('basics', validDraft({ title: '   ' }), NOW).title).toBe('Title is required');
    expect(validateStep('basics', validDraft({ title: 'x'.repeat(121) }), NOW).title).toMatch(/at most 120/);
  });

  it('validates price and uses the rent label for rentals', () => {
    expect(validateStep('basics', validDraft({ price: '' }), NOW).price).toBe('Price is required');
    expect(validateStep('basics', validDraft({ price: '0' }), NOW).price).toMatch(/at least 1/);
    expect(validateStep('basics', validDraft({ price: 'abc' }), NOW).price).toMatch(/must be a number/);
    const rent = validateStep('basics', validDraft({ listingType: 'rent', price: '' }), NOW);
    expect(rent.price).toBe('Monthly rent is required');
    expect(validateStep('basics', validDraft({ listingType: 'rent', price: '2000000' }), NOW).price).toMatch(
      /at most/,
    );
  });

  it('rejects statuses that do not match the listing type', () => {
    expect(validateStep('basics', validDraft({ listingType: 'rent', status: 'sold' }), NOW).status).toBeDefined();
    expect(validateStep('basics', validDraft({ listingType: 'sale', status: 'rented' }), NOW).status).toBeDefined();
    expect(validateStep('basics', validDraft({ listingType: 'rent', status: 'rented' }), NOW).status).toBeUndefined();
  });

  it('validates US addresses and coordinates', () => {
    const base = validDraft();
    const errors = validateStep(
      'location',
      { ...base, address: { ...base.address, street: '', state: 'Illinois', zip: '627', lat: '95', lng: '-89' } },
      NOW,
    );
    expect(errors['address.street']).toBe('Street address is required');
    expect(errors['address.state']).toMatch(/2-letter/);
    expect(errors['address.zip']).toMatch(/valid ZIP/);
    expect(errors['address.lat']).toMatch(/at most 90/);
    expect(errors['address.lng']).toBeUndefined();
  });

  it('accepts ZIP+4, allows blank coordinates but not just one of them', () => {
    const base = validDraft();
    expect(
      validateStep('location', { ...base, address: { ...base.address, zip: '62701-1234', lat: '', lng: '' } }, NOW),
    ).toEqual({});
    const half = validateStep('location', { ...base, address: { ...base.address, lat: '', lng: '-89.6' } }, NOW);
    expect(half['address.lat']).toMatch(/both latitude and longitude/);
  });

  it('relaxes state/ZIP formats outside the US', () => {
    const base = validDraft();
    const errors = validateStep(
      'location',
      { ...base, address: { ...base.address, country: 'CA', state: 'Ontario', zip: 'M5V 2T6' } },
      NOW,
    );
    expect(errors).toEqual({});
  });

  it('checks room counts, steps and year built', () => {
    const errors = validateStep(
      'details',
      validDraft({ bedrooms: '2.5', bathrooms: '1.25', areaSqft: '', yearBuilt: '2035', parkingSpaces: '-1' }),
      NOW,
    );
    expect(errors.bedrooms).toMatch(/whole number/);
    expect(errors.bathrooms).toMatch(/steps of 0.5/);
    expect(errors.areaSqft).toBe('Living area is required');
    expect(errors.yearBuilt).toMatch(/at most 2029/);
    expect(errors.parkingSpaces).toMatch(/at least 0/);
  });

  it('does not require rooms for land', () => {
    const errors = validateStep('details', validDraft({ propertyType: 'land', bedrooms: '', bathrooms: '' }), NOW);
    expect(errors.bedrooms).toBeUndefined();
    expect(errors.bathrooms).toBeUndefined();
  });

  it('flags an implausibly small lot for a house', () => {
    expect(validateStep('details', validDraft({ lotSizeSqft: '100' }), NOW).lotSizeSqft).toMatch(/too small/);
    expect(validateStep('details', validDraft({ propertyType: 'condo', lotSizeSqft: '100' }), NOW).lotSizeSqft).toBeUndefined();
  });

  it('rejects duplicate or too many amenities', () => {
    expect(validateStep('amenities', validDraft({ amenities: ['Pool', 'pool '] }), NOW).amenities).toMatch(/unique/);
    const many = Array.from({ length: 31 }, (_, i) => `Feature ${i}`);
    expect(validateStep('amenities', validDraft({ amenities: many }), NOW).amenities).toMatch(/at most 30/);
  });

  it('requires photos only when publishing', () => {
    expect(validateStep('photos', validDraft({ images: [], status: 'draft' }), NOW).images).toBeUndefined();
    expect(validateStep('photos', validDraft({ images: [], status: 'active' }), NOW).images).toMatch(/at least one/);
    const longCaption = validDraft({ images: [{ key: 'a', url: '/a.jpg', caption: 'x'.repeat(141) }] });
    expect(validateStep('photos', longCaption, NOW)['images.0.caption']).toBeDefined();
  });

  it('review validates everything', () => {
    const errors = validateStep('review', validDraft({ title: '', address: { ...validDraft().address, city: '' } }), NOW);
    expect(errors.title).toBeDefined();
    expect(errors['address.city']).toBeDefined();
  });
});

describe('step helpers', () => {
  it('maps fields to steps', () => {
    expect(stepForField('address.zip')).toBe('location');
    expect(stepForField('images.2.caption')).toBe('photos');
    expect(stepForField('bathrooms')).toBe('details');
    expect(stepForField('amenities')).toBe('amenities');
    expect(stepForField('price')).toBe('basics');
  });

  it('finds the first invalid step in wizard order', () => {
    expect(firstInvalidStep({ images: 'x', 'address.city': 'y' })).toBe('location');
    expect(firstInvalidStep({})).toBeNull();
    expect(firstInvalidStep({ title: undefined })).toBeNull();
    expect(hasErrors({ title: undefined })).toBe(false);
    expect(hasErrors({ title: 'bad' })).toBe(true);
  });

  it('computes completion across the input steps', () => {
    expect(completion(validDraft(), NOW)).toBe(100);
    expect(completion(createEmptyDraft(), NOW)).toBe(20); // amenities alone are valid when empty
  });
});

describe('conversions', () => {
  it('converts a draft to the API payload', () => {
    const input = draftToInput(
      validDraft({
        amenities: ['Pool', ' pool', 'Garden', ''],
        lotSizeSqft: '',
        address: { ...validDraft().address, state: 'il', lat: '', lng: '' },
        images: [
          { key: 'a', url: '/a.jpg', caption: '  ' },
          { key: 'b', url: '/b.jpg', caption: 'Kitchen' },
        ],
      }),
    );
    expect(input.price).toBe(450_000);
    expect(input.bathrooms).toBe(2.5);
    expect(input.lotSizeSqft).toBeNull();
    expect(input.yearBuilt).toBe(1925);
    expect(input.amenities).toEqual(['Pool', 'Garden']);
    expect(input.address.state).toBe('IL');
    expect(input.address.lat).toBe(0);
    expect(input.images).toEqual([
      { url: '/a.jpg', caption: null, order: 0 },
      { url: '/b.jpg', caption: 'Kitchen', order: 1 },
    ]);
  });

  it('round-trips a property through the draft', () => {
    const property: Property = {
      id: 'p1',
      slug: 'sample',
      title: 'Modern loft with skyline views',
      description: 'd'.repeat(60),
      propertyType: 'condo',
      listingType: 'rent',
      status: 'active',
      price: 3200,
      bedrooms: 1,
      bathrooms: 1,
      areaSqft: 900,
      lotSizeSqft: null,
      yearBuilt: 2015,
      parkingSpaces: 1,
      amenities: ['Gym', 'Elevator'],
      address: { street: '1 Sample St', city: 'Springfield', state: 'IL', zip: '62701', country: 'US', lat: 0, lng: 0 },
      images: [
        { id: 'i2', url: '/2.jpg', caption: null, order: 1 },
        { id: 'i1', url: '/1.jpg', caption: 'Living room', order: 0 },
      ],
      agentId: 'a1',
      featured: false,
      viewCount: 0,
      favoriteCount: 0,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const draft = propertyToDraft(property);
    expect(draft.images.map((i) => i.key)).toEqual(['i1', 'i2']);
    expect(draft.lotSizeSqft).toBe('');
    expect(draft.address.lat).toBe('');
    const back = draftToInput(draft);
    expect(back.price).toBe(3200);
    expect(back.images[0]).toEqual({ url: '/1.jpg', caption: 'Living room', order: 0 });
    expect(back.lotSizeSqft).toBeNull();
  });

  it('dedupes amenities case-insensitively keeping the first spelling', () => {
    expect(dedupeAmenities(['EV Charging', 'ev charging', ' Pool ', ''])).toEqual(['EV Charging', 'Pool']);
  });
});

describe('moveItem', () => {
  it('moves items forward and backward', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(['a', 'b', 'c', 'd'], 3, 0)).toEqual(['d', 'a', 'b', 'c']);
  });

  it('returns the same list for no-op or out-of-range moves', () => {
    const list = ['a', 'b'];
    expect(moveItem(list, 1, 1)).toBe(list);
    expect(moveItem(list, -1, 0)).toBe(list);
    expect(moveItem(list, 0, 5)).toBe(list);
  });
});

describe('draft persistence helpers', () => {
  it('detects pristine drafts', () => {
    expect(isDraftPristine(createEmptyDraft())).toBe(true);
    expect(isDraftPristine({ ...createEmptyDraft(), title: 'x' })).toBe(false);
  });

  it('type-checks stored values', () => {
    expect(isListingDraft(createEmptyDraft())).toBe(true);
    expect(isListingDraft(null)).toBe(false);
    expect(isListingDraft({ title: 'x' })).toBe(false);
  });
});
