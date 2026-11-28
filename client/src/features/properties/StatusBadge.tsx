import type { ListingStatus, ListingType } from '@shared';
import { Badge } from '@/components/ui';
import { LISTING_STATUS_LABELS, STATUS_BADGE_VARIANT } from '@/utils/labels';

export interface StatusBadgeProps {
  status: ListingStatus;
  listingType?: ListingType;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Listing status pill. Active listings read "For sale" / "For rent" since that
 * is what buyers care about; other states use their status label.
 */
export function StatusBadge({ status, listingType, size = 'sm', className }: StatusBadgeProps) {
  const label =
    status === 'active' && listingType
      ? listingType === 'rent'
        ? 'For rent'
        : 'For sale'
      : LISTING_STATUS_LABELS[status] ?? status;
  const variant = STATUS_BADGE_VARIANT[status] ?? 'neutral';
  return (
    <Badge variant={variant} size={size} dot className={className}>
      {label}
    </Badge>
  );
}
