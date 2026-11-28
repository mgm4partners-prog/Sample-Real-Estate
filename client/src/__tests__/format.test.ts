import { describe, expect, it } from 'vitest';
import {
  formatAddress,
  formatCompactNumber,
  formatCurrency,
  formatDate,
  formatNumber,
  formatPercent,
  formatPrice,
  formatRelativeTime,
  formatSqft,
  initials,
  pluralize,
  truncate,
} from '@/utils/format';

describe('formatCurrency', () => {
  it('formats whole dollars by default', () => {
    expect(formatCurrency(1250000)).toBe('$1,250,000');
    expect(formatCurrency(0)).toBe('$0');
  });

  it('supports compact notation', () => {
    expect(formatCurrency(1250000, { compact: true })).toBe('$1.25M');
    expect(formatCurrency(450000, { compact: true })).toBe('$450K');
  });

  it('respects maximumFractionDigits', () => {
    expect(formatCurrency(1234.567, { maximumFractionDigits: 2 })).toBe('$1,234.57');
  });

  it('returns an em dash for missing or non-finite values', () => {
    expect(formatCurrency(null)).toBe('—');
    expect(formatCurrency(undefined)).toBe('—');
    expect(formatCurrency(Number.NaN)).toBe('—');
    expect(formatCurrency(Infinity)).toBe('—');
  });
});

describe('formatPrice', () => {
  it('appends /mo for rentals only', () => {
    expect(formatPrice(2500, 'rent')).toBe('$2,500/mo');
    expect(formatPrice(450000, 'sale')).toBe('$450,000');
    expect(formatPrice(450000)).toBe('$450,000');
  });

  it('passes currency options through', () => {
    expect(formatPrice(1250000, 'sale', { compact: true })).toBe('$1.25M');
  });
});

describe('number helpers', () => {
  it('formatNumber groups thousands', () => {
    expect(formatNumber(1234)).toBe('1,234');
    expect(formatNumber(1234.56, 1)).toBe('1,234.6');
    expect(formatNumber(null)).toBe('—');
  });

  it('formatCompactNumber abbreviates', () => {
    expect(formatCompactNumber(1234)).toBe('1.2K');
    expect(formatCompactNumber(2500000)).toBe('2.5M');
    expect(formatCompactNumber(999)).toBe('999');
  });

  it('formatSqft appends the unit', () => {
    expect(formatSqft(1850)).toBe('1,850 sqft');
    expect(formatSqft(undefined)).toBe('—');
  });

  it('formatPercent takes a percentage number', () => {
    expect(formatPercent(6.5)).toBe('6.5%');
    expect(formatPercent(6.4567, 2)).toBe('6.46%');
    expect(formatPercent(7)).toBe('7%');
    expect(formatPercent(null)).toBe('—');
  });
});

describe('dates', () => {
  it('formatDate formats ISO strings and rejects invalid input', () => {
    expect(formatDate('2024-03-15T12:00:00Z')).toMatch(/Mar 1[45], 2024/);
    expect(formatDate('not a date')).toBe('—');
    expect(formatDate('')).toBe('—');
    expect(formatDate(null)).toBe('—');
  });

  describe('formatRelativeTime', () => {
    const now = Date.UTC(2024, 5, 15, 12, 0, 0);
    const ago = (seconds: number) => new Date(now - seconds * 1000).toISOString();

    it('says "just now" within 45 seconds either way', () => {
      expect(formatRelativeTime(ago(10), now)).toBe('just now');
      expect(formatRelativeTime(ago(-30), now)).toBe('just now');
    });

    it('uses minutes, hours and days in the past', () => {
      expect(formatRelativeTime(ago(5 * 60), now)).toBe('5 minutes ago');
      expect(formatRelativeTime(ago(3 * 3600), now)).toBe('3 hours ago');
      expect(formatRelativeTime(ago(24 * 3600), now)).toBe('yesterday');
      expect(formatRelativeTime(ago(3 * 24 * 3600), now)).toBe('3 days ago');
    });

    it('handles future dates', () => {
      expect(formatRelativeTime(ago(-2 * 24 * 3600), now)).toBe('in 2 days');
      expect(formatRelativeTime(ago(-10 * 60), now)).toBe('in 10 minutes');
    });

    it('rounds up to weeks, months and years', () => {
      expect(formatRelativeTime(ago(14 * 24 * 3600), now)).toBe('2 weeks ago');
      expect(formatRelativeTime(ago(60 * 24 * 3600), now)).toBe('2 months ago');
      expect(formatRelativeTime(ago(400 * 24 * 3600), now)).toBe('last year');
    });

    it('returns an em dash for invalid input', () => {
      expect(formatRelativeTime('garbage', now)).toBe('—');
      expect(formatRelativeTime(null, now)).toBe('—');
    });
  });
});

describe('formatAddress', () => {
  const address = { street: '123 Elm St', city: 'Springfield', state: 'IL', zip: '62701', country: 'US', lat: 0, lng: 0 };

  it('formats a full address', () => {
    expect(formatAddress(address)).toBe('123 Elm St, Springfield, IL 62701');
  });

  it('formats a short city/state address', () => {
    expect(formatAddress(address, { short: true })).toBe('Springfield, IL');
  });

  it('skips missing parts', () => {
    expect(formatAddress({ city: 'Austin', state: 'TX' })).toBe('Austin, TX');
    expect(formatAddress({ street: '1 Main St', zip: '73301' })).toBe('1 Main St, 73301');
    expect(formatAddress(null)).toBe('');
  });
});

describe('text helpers', () => {
  it('pluralize picks the right form', () => {
    expect(pluralize(1, 'bed')).toBe('1 bed');
    expect(pluralize(3, 'bed')).toBe('3 beds');
    expect(pluralize(0, 'bed')).toBe('0 beds');
    expect(pluralize(2.5, 'bath')).toBe('2.5 baths');
    expect(pluralize(2, 'property', 'properties')).toBe('2 properties');
    expect(pluralize(1200, 'view')).toBe('1,200 views');
  });

  it('truncate adds an ellipsis only when needed', () => {
    expect(truncate('hello world', 20)).toBe('hello world');
    expect(truncate('hello world', 6)).toBe('hello…');
    expect(truncate('hello world', 6)).toHaveLength(6);
    expect(truncate('abc def', 5)).toBe('abc…');
  });

  it('initials uses first and last word', () => {
    expect(initials('Jane Doe')).toBe('JD');
    expect(initials('Jane Quinn Doe')).toBe('JD');
    expect(initials('cher')).toBe('C');
    expect(initials('  ')).toBe('?');
    expect(initials(null)).toBe('?');
  });
});
