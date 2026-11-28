import type { Address, ListingType } from '@shared/types';

const LOCALE = 'en-US';

export interface CurrencyOptions {
  compact?: boolean;
  maximumFractionDigits?: number;
  currency?: string;
}

const currencyCache = new Map<string, Intl.NumberFormat>();

function currencyFormatter({ compact = false, maximumFractionDigits, currency = 'USD' }: CurrencyOptions) {
  const digits = maximumFractionDigits ?? (compact ? 2 : 0);
  const key = `${currency}|${compact}|${digits}`;
  let fmt = currencyCache.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat(LOCALE, {
      style: 'currency',
      currency,
      notation: compact ? 'compact' : 'standard',
      maximumFractionDigits: digits,
      minimumFractionDigits: 0,
    });
    currencyCache.set(key, fmt);
  }
  return fmt;
}

/** formatCurrency(1250000) -> "$1,250,000"; with { compact: true } -> "$1.25M". */
export function formatCurrency(value: number | null | undefined, options: CurrencyOptions = {}): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return currencyFormatter(options).format(value);
}

/** Price display aware of rentals: "$2,500/mo" for rent, "$450,000" for sale. */
export function formatPrice(price: number, listingType?: ListingType, options: CurrencyOptions = {}): string {
  const base = formatCurrency(price, options);
  return listingType === 'rent' ? `${base}/mo` : base;
}

export function formatNumber(value: number | null | undefined, maximumFractionDigits = 0): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat(LOCALE, { maximumFractionDigits }).format(value);
}

/** 1234 -> "1.2K", 2500000 -> "2.5M". */
export function formatCompactNumber(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat(LOCALE, { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

export function formatSqft(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${formatNumber(value)} sqft`;
}

/** Takes a percentage number: 6.5 -> "6.5%". */
export function formatPercent(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${new Intl.NumberFormat(LOCALE, { maximumFractionDigits: digits }).format(value)}%`;
}

type DateInput = string | number | Date | null | undefined;

function toDate(input: string | number | Date): Date | null {
  const d = input instanceof Date ? input : new Date(input);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDate(
  input: DateInput,
  options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' },
): string {
  if (input == null || input === '') return '—';
  const d = toDate(input);
  return d ? new Intl.DateTimeFormat(LOCALE, options).format(d) : '—';
}

export function formatDateTime(input: DateInput): string {
  return formatDate(input, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function formatTime(input: DateInput): string {
  return formatDate(input, { hour: 'numeric', minute: '2-digit' });
}

const RELATIVE_UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

/** "just now", "5 minutes ago", "yesterday", "in 2 days". */
export function formatRelativeTime(input: DateInput, now: number = Date.now()): string {
  if (input == null || input === '') return '—';
  const d = toDate(input);
  if (!d) return '—';
  const diffSeconds = Math.round((d.getTime() - now) / 1000);
  const abs = Math.abs(diffSeconds);
  if (abs < 45) return 'just now';
  const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });
  for (const [unit, seconds] of RELATIVE_UNITS) {
    if (abs >= seconds || unit === 'minute') {
      return rtf.format(Math.round(diffSeconds / seconds), unit);
    }
  }
  return 'just now';
}

export function formatAddress(address: Partial<Address> | null | undefined, options: { short?: boolean } = {}): string {
  if (!address) return '';
  const cityState = [address.city, address.state].filter(Boolean).join(', ');
  if (options.short) return cityState;
  const tail = [cityState, address.zip].filter(Boolean).join(' ');
  return [address.street, tail].filter(Boolean).join(', ');
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${formatNumber(count, 1)} ${count === 1 ? singular : plural}`;
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

export function initials(name: string | null | undefined): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? '' : '';
  return (first + last).toUpperCase();
}
