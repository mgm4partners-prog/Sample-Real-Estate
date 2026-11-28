import type {
  AppointmentStatus,
  InquiryStatus,
  ListingStatus,
  ListingType,
  PropertyType,
  SortOption,
  UserRole,
} from '@shared/types';

export const PROPERTY_TYPE_LABELS: Record<PropertyType, string> = {
  house: 'House',
  apartment: 'Apartment',
  condo: 'Condo',
  townhouse: 'Townhouse',
  land: 'Land',
  commercial: 'Commercial',
};

export const LISTING_TYPE_LABELS: Record<ListingType, string> = {
  sale: 'For sale',
  rent: 'For rent',
};

export const LISTING_STATUS_LABELS: Record<ListingStatus, string> = {
  draft: 'Draft',
  active: 'Active',
  pending: 'Pending',
  sold: 'Sold',
  rented: 'Rented',
  archived: 'Archived',
};

export const SORT_LABELS: Record<SortOption, string> = {
  newest: 'Newest',
  price_asc: 'Price: low to high',
  price_desc: 'Price: high to low',
  area_desc: 'Largest area',
  popular: 'Most popular',
};

export const INQUIRY_STATUS_LABELS: Record<InquiryStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  closed: 'Closed',
};

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  requested: 'Requested',
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
  completed: 'Completed',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  buyer: 'Buyer',
  agent: 'Agent',
  admin: 'Administrator',
};

export type StatusBadgeVariant = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

/** Badge variant for any listing / inquiry / appointment status string. */
export const STATUS_BADGE_VARIANT: Record<ListingStatus | InquiryStatus | AppointmentStatus, StatusBadgeVariant> = {
  draft: 'neutral',
  active: 'success',
  pending: 'warning',
  sold: 'primary',
  rented: 'primary',
  archived: 'neutral',
  new: 'info',
  contacted: 'warning',
  closed: 'neutral',
  requested: 'warning',
  confirmed: 'success',
  cancelled: 'danger',
  completed: 'neutral',
};

const toOptions = <K extends string>(labels: Record<K, string>) =>
  (Object.keys(labels) as K[]).map((value) => ({ value, label: labels[value] }));

export const SORT_OPTIONS = toOptions(SORT_LABELS);
export const PROPERTY_TYPE_OPTIONS = toOptions(PROPERTY_TYPE_LABELS);
export const LISTING_TYPE_OPTIONS = toOptions(LISTING_TYPE_LABELS);
export const LISTING_STATUS_OPTIONS = toOptions(LISTING_STATUS_LABELS);
