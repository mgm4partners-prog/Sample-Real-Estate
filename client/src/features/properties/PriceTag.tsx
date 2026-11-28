import type { ListingType } from '@shared';
import { formatCurrency } from '@/utils/format';
import { cn } from '@/utils/classNames';

export interface PriceTagProps {
  price: number;
  listingType: ListingType;
  size?: 'sm' | 'md' | 'lg';
  /** Use compact notation ($1.25M) — handy in tight spaces like map pins. */
  compact?: boolean;
  /** Optional area to show price per square foot (sale listings only). */
  areaSqft?: number;
  className?: string;
}

export function PriceTag({ price, listingType, size = 'md', compact = false, areaSqft, className }: PriceTagProps) {
  const isRent = listingType === 'rent';
  const perSqft = !isRent && areaSqft && areaSqft > 0 ? Math.round(price / areaSqft) : null;
  return (
    <span className={cn('price-tag', `price-tag--${size}`, className)}>
      <span className="price-tag__amount">
        {formatCurrency(price, { compact, maximumFractionDigits: compact ? 2 : 0 })}
      </span>
      {isRent && <span className="price-tag__period">/mo</span>}
      {perSqft !== null && (
        <span className="price-tag__per-sqft">{formatCurrency(perSqft, { maximumFractionDigits: 0 })}/sqft</span>
      )}
    </span>
  );
}
