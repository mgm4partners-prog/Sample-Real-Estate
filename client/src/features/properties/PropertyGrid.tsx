import type { ReactNode } from 'react';
import type { Property } from '@shared';
import { EmptyState, Skeleton } from '@/components/ui';
import { cn } from '@/utils/classNames';
import { PropertyCard, type PropertyCardVariant } from './PropertyCard';

export interface PropertyGridProps {
  properties: Property[];
  variant?: PropertyCardVariant;
  loading?: boolean;
  /** Number of skeleton cards to show while loading. */
  skeletonCount?: number;
  highlightedId?: string | null;
  onHoverChange?: (id: string | null) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  className?: string;
}

export function PropertyCardSkeleton({ variant = 'grid' }: { variant?: PropertyCardVariant }) {
  return (
    <div className={cn('property-card', `property-card--${variant}`, 'property-card--skeleton')} aria-hidden="true">
      <div className="property-card__media">
        <Skeleton variant="rect" height="100%" />
      </div>
      <div className="property-card__body">
        <Skeleton variant="text" width="40%" height={24} />
        <Skeleton variant="text" width="85%" />
        <Skeleton variant="text" width="60%" />
        <Skeleton variant="text" width="70%" />
      </div>
    </div>
  );
}

export function PropertyGrid({
  properties,
  variant = 'grid',
  loading = false,
  skeletonCount = 6,
  highlightedId,
  onHoverChange,
  emptyTitle = 'No properties found',
  emptyDescription = 'Try adjusting your filters or searching a different area.',
  emptyAction,
  className,
}: PropertyGridProps) {
  const listClass = cn('property-grid', `property-grid--${variant}`, className);

  if (loading && properties.length === 0) {
    return (
      <div className={listClass} aria-busy="true" aria-label="Loading properties">
        {Array.from({ length: skeletonCount }, (_, i) => (
          <PropertyCardSkeleton key={i} variant={variant} />
        ))}
      </div>
    );
  }

  if (properties.length === 0) {
    return <EmptyState icon="search" title={emptyTitle} description={emptyDescription} action={emptyAction} />;
  }

  return (
    <ul className={cn(listClass, { 'property-grid--refreshing': loading })} aria-busy={loading}>
      {properties.map((p) => (
        <li key={p.id} className="property-grid__item">
          <PropertyCard
            property={p}
            variant={variant}
            highlighted={highlightedId === p.id}
            onHoverChange={onHoverChange}
          />
        </li>
      ))}
    </ul>
  );
}
