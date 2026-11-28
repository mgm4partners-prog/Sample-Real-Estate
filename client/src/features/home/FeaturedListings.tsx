import { useMemo, useState } from 'react';
import type { ListingType } from '@shared';
import { api } from '@/api';
import { getErrorMessage } from '@/api/http';
import { Button, EmptyState } from '@/components/ui';
import { ROUTES } from '@/App';
import { useAsync } from '@/hooks';
import { PropertyGrid } from '@/features/properties';
import { cn } from '@/utils/classNames';
import '@/styles/features.css';

export interface FeaturedListingsProps {
  limit?: number;
  className?: string;
}

type Filter = 'all' | ListingType;

const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'sale', label: 'For sale' },
  { value: 'rent', label: 'For rent' },
];

export function FeaturedListings({ limit = 6, className }: FeaturedListingsProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const { data, loading, error, reload } = useAsync((signal) => api.properties.featured(signal), []);

  const items = useMemo(() => {
    const all = data ?? [];
    return (filter === 'all' ? all : all.filter((p) => p.listingType === filter)).slice(0, limit);
  }, [data, filter, limit]);

  return (
    <section className={cn('section home-section', className)} aria-labelledby="featured-title">
      <div className="container">
        <div className="home-section__header">
          <div>
            <span className="home-section__eyebrow">Hand-picked</span>
            <h2 id="featured-title" className="home-section__title">
              Featured listings
            </h2>
            <p className="home-section__subtitle">Standout homes our agents think you'll love.</p>
          </div>
          <div className="home-section__controls">
            <div className="featured__filters" role="group" aria-label="Filter featured listings">
              {FILTERS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  className={cn('chip', { 'chip--active': filter === f.value })}
                  aria-pressed={filter === f.value}
                  onClick={() => setFilter(f.value)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <Button variant="link" to={ROUTES.search({ sort: 'popular' })} rightIcon="chevron-right">
              View all
            </Button>
          </div>
        </div>

        {error ? (
          <EmptyState
            icon="alert"
            title="Featured listings are unavailable"
            description={getErrorMessage(error)}
            action={
              <Button variant="outline" onClick={() => void reload()}>
                Try again
              </Button>
            }
          />
        ) : (
          <PropertyGrid
            properties={items}
            loading={loading && !data}
            skeletonCount={limit}
            emptyTitle="Nothing featured right now"
            emptyDescription="Check back soon or browse every listing."
            emptyAction={<Button to={ROUTES.search()}>Browse listings</Button>}
          />
        )}
      </div>
    </section>
  );
}
