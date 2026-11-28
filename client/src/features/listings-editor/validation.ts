// Pure model + validation for the multi-step listing editor. No React, no I/O.
import type {
  ListingStatus,
  ListingType,
  Property,
  PropertyInput,
  PropertyType,
} from '@shared/types';

export type EditorStepId = 'basics' | 'location' | 'details' | 'amenities' | 'photos' | 'review';

export interface EditorStep {
  id: EditorStepId;
  label: string;
  description: string;
}

export const EDITOR_STEPS: EditorStep[] = [
  { id: 'basics', label: 'Basics', description: 'Title, type, price and description' },
  { id: 'location', label: 'Location', description: 'Street address and map position' },
  { id: 'details', label: 'Details', description: 'Rooms, size and year built' },
  { id: 'amenities', label: 'Amenities', description: 'Features buyers can filter by' },
  { id: 'photos', label: 'Photos', description: 'Upload and order your photos' },
  { id: 'review', label: 'Review', description: 'Check everything and publish' },
];

export interface DraftImage {
  /** Stable client-side key (server id when editing, generated otherwise). */
  key: string;
  url: string;
  caption: string;
}

/** Form state. Numeric fields are kept as strings so inputs can be empty while typing. */
export interface ListingDraft {
  title: string;
  description: string;
  propertyType: PropertyType;
  listingType: ListingType;
  status: ListingStatus;
  price: string;
  bedrooms: string;
  bathrooms: string;
  areaSqft: string;
  lotSizeSqft: string;
  yearBuilt: string;
  parkingSpaces: string;
  amenities: string[];
  featured: boolean;
  address: {
    street: string;
    city: string;
    state: string;
    zip: string;
    country: string;
    lat: string;
    lng: string;
  };
  images: DraftImage[];
}

/** Errors keyed by field path, e.g. "title", "address.zip", "images". */
export type ListingErrors = Partial<Record<string, string>>;

export const LIMITS = {
  titleMin: 10,
  titleMax: 120,
  descriptionMin: 50,
  descriptionMax: 5000,
  maxSalePrice: 1_000_000_000,
  maxRentPrice: 1_000_000,
  maxRooms: 50,
  maxArea: 10_000_000,
  minYear: 1700,
  maxParking: 100,
  maxAmenities: 30,
  maxImages: 30,
  captionMax: 140,
} as const;

/** Statuses that make a listing publicly visible and therefore require photos. */
export const PUBLISHED_STATUSES: ListingStatus[] = ['active', 'pending'];

export function createEmptyDraft(): ListingDraft {
  return {
    title: '',
    description: '',
    propertyType: 'house',
    listingType: 'sale',
    status: 'draft',
    price: '',
    bedrooms: '',
    bathrooms: '',
    areaSqft: '',
    lotSizeSqft: '',
    yearBuilt: '',
    parkingSpaces: '0',
    amenities: [],
    featured: false,
    address: { street: '', city: '', state: '', zip: '', country: 'US', lat: '', lng: '' },
    images: [],
  };
}

/** Parse a user-entered number; tolerates thousands separators and "$". Blank -> null. */
export function parseNumber(raw: string | number | null | undefined): number | null {
  if (raw == null) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  const cleaned = raw.replace(/[$,\s_]/g, '');
  if (cleaned === '') return null;
  if (!/^-?\d*\.?\d+$/.test(cleaned)) return NaN;
  return Number(cleaned);
}

const US_ZIP = /^\d{5}(-\d{4})?$/;
const US_STATE = /^[A-Za-z]{2}$/;

/** Land has no rooms; commercial may have none. */
export function requiresRooms(type: PropertyType): boolean {
  return type !== 'land' && type !== 'commercial';
}

function checkNumber(
  errors: ListingErrors,
  field: string,
  raw: string,
  opts: { label: string; required?: boolean; min?: number; max?: number; integer?: boolean; step?: number },
): void {
  const value = parseNumber(raw);
  if (value === null) {
    if (opts.required) errors[field] = `${opts.label} is required`;
    return;
  }
  if (Number.isNaN(value)) {
    errors[field] = `${opts.label} must be a number`;
    return;
  }
  if (opts.integer && !Number.isInteger(value)) {
    errors[field] = `${opts.label} must be a whole number`;
    return;
  }
  if (opts.step && Math.abs(value / opts.step - Math.round(value / opts.step)) > 1e-9) {
    errors[field] = `${opts.label} must be in steps of ${opts.step}`;
    return;
  }
  if (opts.min !== undefined && value < opts.min) {
    errors[field] = `${opts.label} must be at least ${opts.min.toLocaleString('en-US')}`;
    return;
  }
  if (opts.max !== undefined && value > opts.max) {
    errors[field] = `${opts.label} must be at most ${opts.max.toLocaleString('en-US')}`;
  }
}

function validateBasics(d: ListingDraft, errors: ListingErrors): void {
  const title = d.title.trim();
  if (!title) errors.title = 'Title is required';
  else if (title.length < LIMITS.titleMin) errors.title = `Title must be at least ${LIMITS.titleMin} characters`;
  else if (title.length > LIMITS.titleMax) errors.title = `Title must be at most ${LIMITS.titleMax} characters`;

  const description = d.description.trim();
  if (!description) errors.description = 'Description is required';
  else if (description.length < LIMITS.descriptionMin)
    errors.description = `Description must be at least ${LIMITS.descriptionMin} characters`;
  else if (description.length > LIMITS.descriptionMax)
    errors.description = `Description must be at most ${LIMITS.descriptionMax} characters`;

  checkNumber(errors, 'price', d.price, {
    label: d.listingType === 'rent' ? 'Monthly rent' : 'Price',
    required: true,
    min: 1,
    max: d.listingType === 'rent' ? LIMITS.maxRentPrice : LIMITS.maxSalePrice,
  });

  if (d.listingType === 'rent' && d.status === 'sold') errors.status = 'Rental listings cannot be marked sold';
  if (d.listingType === 'sale' && d.status === 'rented') errors.status = 'Sale listings cannot be marked rented';
}

function validateLocation(d: ListingDraft, errors: ListingErrors): void {
  const a = d.address;
  if (!a.street.trim()) errors['address.street'] = 'Street address is required';
  if (!a.city.trim()) errors['address.city'] = 'City is required';
  const country = a.country.trim().toUpperCase() || 'US';
  if (!a.state.trim()) errors['address.state'] = 'State is required';
  else if (country === 'US' && !US_STATE.test(a.state.trim())) errors['address.state'] = 'Use the 2-letter state code';
  if (!a.zip.trim()) errors['address.zip'] = 'ZIP code is required';
  else if (country === 'US' && !US_ZIP.test(a.zip.trim())) errors['address.zip'] = 'Enter a valid ZIP code';
  if (!a.country.trim()) errors['address.country'] = 'Country is required';

  const latBlank = a.lat.trim() === '';
  const lngBlank = a.lng.trim() === '';
  if (latBlank !== lngBlank) {
    errors[latBlank ? 'address.lat' : 'address.lng'] = 'Provide both latitude and longitude, or neither';
  }
  checkNumber(errors, 'address.lat', a.lat, { label: 'Latitude', min: -90, max: 90 });
  checkNumber(errors, 'address.lng', a.lng, { label: 'Longitude', min: -180, max: 180 });
}

function validateDetails(d: ListingDraft, errors: ListingErrors, now: Date): void {
  const rooms = requiresRooms(d.propertyType);
  checkNumber(errors, 'bedrooms', d.bedrooms, {
    label: 'Bedrooms',
    required: rooms,
    min: 0,
    max: LIMITS.maxRooms,
    integer: true,
  });
  checkNumber(errors, 'bathrooms', d.bathrooms, {
    label: 'Bathrooms',
    required: rooms,
    min: 0,
    max: LIMITS.maxRooms,
    step: 0.5,
  });
  checkNumber(errors, 'areaSqft', d.areaSqft, { label: 'Living area', required: true, min: 1, max: LIMITS.maxArea });
  checkNumber(errors, 'lotSizeSqft', d.lotSizeSqft, { label: 'Lot size', min: 0, max: LIMITS.maxArea * 100 });
  checkNumber(errors, 'yearBuilt', d.yearBuilt, {
    label: 'Year built',
    min: LIMITS.minYear,
    max: now.getFullYear() + 3,
    integer: true,
  });
  checkNumber(errors, 'parkingSpaces', d.parkingSpaces, {
    label: 'Parking spaces',
    min: 0,
    max: LIMITS.maxParking,
    integer: true,
  });

  const lot = parseNumber(d.lotSizeSqft);
  const area = parseNumber(d.areaSqft);
  if (
    !errors.lotSizeSqft &&
    lot !== null &&
    area !== null &&
    !Number.isNaN(lot) &&
    !Number.isNaN(area) &&
    lot > 0 &&
    d.propertyType === 'house' &&
    lot < area / 4
  ) {
    errors.lotSizeSqft = 'Lot size looks too small for the living area';
  }
}

function validateAmenities(d: ListingDraft, errors: ListingErrors): void {
  if (d.amenities.length > LIMITS.maxAmenities) {
    errors.amenities = `Choose at most ${LIMITS.maxAmenities} amenities`;
  }
  const lower = d.amenities.map((a) => a.trim().toLowerCase());
  if (lower.some((a) => a === '')) errors.amenities = 'Amenities cannot be blank';
  else if (new Set(lower).size !== lower.length) errors.amenities = 'Amenities must be unique';
}

function validatePhotos(d: ListingDraft, errors: ListingErrors): void {
  if (d.images.length > LIMITS.maxImages) errors.images = `Upload at most ${LIMITS.maxImages} photos`;
  else if (PUBLISHED_STATUSES.includes(d.status) && d.images.length === 0)
    errors.images = 'Add at least one photo before publishing';
  d.images.forEach((img, i) => {
    if (img.caption.length > LIMITS.captionMax) {
      errors[`images.${i}.caption`] = `Caption must be at most ${LIMITS.captionMax} characters`;
    }
  });
}

/** Validate one wizard step. The review step validates everything. */
export function validateStep(step: EditorStepId, draft: ListingDraft, now: Date = new Date()): ListingErrors {
  const errors: ListingErrors = {};
  switch (step) {
    case 'basics':
      validateBasics(draft, errors);
      break;
    case 'location':
      validateLocation(draft, errors);
      break;
    case 'details':
      validateDetails(draft, errors, now);
      break;
    case 'amenities':
      validateAmenities(draft, errors);
      break;
    case 'photos':
      validatePhotos(draft, errors);
      break;
    case 'review':
      return validateDraft(draft, now);
  }
  return errors;
}

/** Validate every step and merge the errors. */
export function validateDraft(draft: ListingDraft, now: Date = new Date()): ListingErrors {
  const errors: ListingErrors = {};
  validateBasics(draft, errors);
  validateLocation(draft, errors);
  validateDetails(draft, errors, now);
  validateAmenities(draft, errors);
  validatePhotos(draft, errors);
  return errors;
}

/** Which step owns a field path (used to jump to the first error). */
export function stepForField(field: string): EditorStepId {
  if (field.startsWith('address.')) return 'location';
  if (field.startsWith('images')) return 'photos';
  if (field === 'amenities') return 'amenities';
  if (['bedrooms', 'bathrooms', 'areaSqft', 'lotSizeSqft', 'yearBuilt', 'parkingSpaces'].includes(field)) {
    return 'details';
  }
  return 'basics';
}

/** First step (in wizard order) that has an error, or null if the draft is valid. */
export function firstInvalidStep(errors: ListingErrors): EditorStepId | null {
  const keys = Object.keys(errors).filter((k) => errors[k]);
  if (keys.length === 0) return null;
  const steps = new Set(keys.map(stepForField));
  return EDITOR_STEPS.find((s) => steps.has(s.id))?.id ?? null;
}

export function hasErrors(errors: ListingErrors): boolean {
  return Object.values(errors).some(Boolean);
}

const num = (raw: string, fallback = 0): number => {
  const v = parseNumber(raw);
  return v === null || Number.isNaN(v) ? fallback : v;
};
const optionalNum = (raw: string): number | null => {
  const v = parseNumber(raw);
  return v === null || Number.isNaN(v) ? null : v;
};

/** Convert a (validated) draft to the API payload. */
export function draftToInput(draft: ListingDraft): PropertyInput {
  return {
    title: draft.title.trim(),
    description: draft.description.trim(),
    propertyType: draft.propertyType,
    listingType: draft.listingType,
    status: draft.status,
    price: num(draft.price),
    bedrooms: Math.round(num(draft.bedrooms)),
    bathrooms: num(draft.bathrooms),
    areaSqft: num(draft.areaSqft),
    lotSizeSqft: optionalNum(draft.lotSizeSqft),
    yearBuilt: optionalNum(draft.yearBuilt),
    parkingSpaces: Math.round(num(draft.parkingSpaces)),
    amenities: dedupeAmenities(draft.amenities),
    featured: draft.featured,
    address: {
      street: draft.address.street.trim(),
      city: draft.address.city.trim(),
      state: draft.address.state.trim().toUpperCase(),
      zip: draft.address.zip.trim(),
      country: (draft.address.country.trim() || 'US').toUpperCase(),
      lat: num(draft.address.lat),
      lng: num(draft.address.lng),
    },
    images: draft.images.map((img, order) => ({
      url: img.url,
      caption: img.caption.trim() || null,
      order,
    })),
  };
}

/** Load an existing property into editable form state. */
export function propertyToDraft(p: Property): ListingDraft {
  const str = (v: number | null | undefined) => (v == null ? '' : String(v));
  return {
    title: p.title,
    description: p.description,
    propertyType: p.propertyType,
    listingType: p.listingType,
    status: p.status,
    price: str(p.price),
    bedrooms: str(p.bedrooms),
    bathrooms: str(p.bathrooms),
    areaSqft: str(p.areaSqft),
    lotSizeSqft: str(p.lotSizeSqft),
    yearBuilt: str(p.yearBuilt),
    parkingSpaces: str(p.parkingSpaces),
    amenities: [...p.amenities],
    featured: p.featured,
    address: {
      street: p.address.street,
      city: p.address.city,
      state: p.address.state,
      zip: p.address.zip,
      country: p.address.country,
      lat: p.address.lat === 0 && p.address.lng === 0 ? '' : str(p.address.lat),
      lng: p.address.lat === 0 && p.address.lng === 0 ? '' : str(p.address.lng),
    },
    images: [...p.images]
      .sort((a, b) => a.order - b.order)
      .map((img) => ({ key: img.id, url: img.url, caption: img.caption ?? '' })),
  };
}

/** Case-insensitive de-duplication that keeps the first spelling and drops blanks. */
export function dedupeAmenities(list: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const a = raw.trim();
    const k = a.toLowerCase();
    if (!a || seen.has(k)) continue;
    seen.add(k);
    out.push(a);
  }
  return out;
}

/** Move an item within a list (used for photo drag-and-drop). Out-of-range moves are no-ops. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= list.length || to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** True when the draft has no user-entered content worth restoring. */
export function isDraftPristine(draft: ListingDraft): boolean {
  const empty = createEmptyDraft();
  return JSON.stringify({ ...draft, status: empty.status }) === JSON.stringify(empty);
}

/** Shallow structural check for drafts read back from localStorage. */
export function isListingDraft(value: unknown): value is ListingDraft {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.title === 'string' &&
    typeof v.description === 'string' &&
    typeof v.price === 'string' &&
    Array.isArray(v.amenities) &&
    Array.isArray(v.images) &&
    !!v.address &&
    typeof v.address === 'object'
  );
}

/** Completion percentage (0..100) across the five input steps, for the progress bar. */
export function completion(draft: ListingDraft, now: Date = new Date()): number {
  const steps: EditorStepId[] = ['basics', 'location', 'details', 'amenities', 'photos'];
  const done = steps.filter((s) => !hasErrors(validateStep(s, { ...draft, status: 'active' }, now))).length;
  return Math.round((done / steps.length) * 100);
}
