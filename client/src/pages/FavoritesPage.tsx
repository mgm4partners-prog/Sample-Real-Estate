import { useMemo, useState, type ReactNode } from 'react';
import type { Favorite, ListingType, Property } from '@shared';
import { api } from '@/api';
import { getErrorMessage } from '@/api/http';
import { Button, EmptyState, Select } from '@/components/ui';
import { PageContainer } from '@/components/layout';
import { ROUTES } from '@/App';
import { useCompare } from '@/context/CompareContext';
import { useFavorites } from '@/context/FavoritesContext';
import { useToast } from '@/context/ToastContext';
import { useAsync, useLocalStorage } from '@/hooks';
import { PropertyGrid } from '@/features/properties';
import { CompareTray } from '@/features/properties/CompareTray';
import { ViewToggle, type ResultsView } from '@/features/search';
import { cn } from '@/utils/classNames';
import { formatCurrency } from '@/utils/format';
import '@/styles/features.css';

export type FavoriteSort = 'saved_desc' | 'saved_asc' | 'price_asc' | 'price_desc' | 'listed_desc';

const SORT_OPTIONS: Array<{ value: FavoriteSort; label: string }> = [
  { value: 'saved_desc', label: 'Recently saved' },
  { value: 'saved_asc', label: 'Oldest saved' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'listed_desc', label: 'Newest listings' },
];

type TypeFilter = 'all' | ListingType;

interface SavedHome {
  favorite: Favorite;
  property: Property;
}

/** Load favorites and back-fill any whose property wasn't embedded in the response. */
async function loadFavorites(signal: AbortSignal): Promise<SavedHome[]> {
  const favorites = await api.favorites.list(signal);
  const missing = favorites.filter((f) => !f.property);
  const fetched = await Promise.allSettled(missing.map((f) => api.properties.get(f.propertyId, signal)));
  const byId = new Map<string, Property>();
  fetched.forEach((r, i) => {
    if (r.status === 'fulfilled') byId.set(missing[i].propertyId, r.value);
  });
  return favorites
    .map((favorite) => ({ favorite, property: favorite.property ?? byId.get(favorite.propertyId) }))
    .filter((x): x is SavedHome => !!x.property);
}

export function sortSavedHomes(items: SavedHome[], sort: FavoriteSort): SavedHome[] {
  const t = (iso: string) => new Date(iso).getTime();
  const copy = [...items];
  switch (sort) {
    case 'saved_asc':
      return copy.sort((a, b) => t(a.favorite.createdAt) - t(b.favorite.createdAt));
    case 'price_asc':
      return copy.sort((a, b) => a.property.price - b.property.price);
    case 'price_desc':
      return copy.sort((a, b) => b.property.price - a.property.price);
    case 'listed_desc':
      return copy.sort((a, b) => t(b.property.createdAt) - t(a.property.createdAt));
    default:
      return copy.sort((a, b) => t(b.favorite.createdAt) - t(a.favorite.createdAt));
  }
}

export default function FavoritesPage() {
  const favorites = useFavorites();
  const compare = useCompare();
  const toast = useToast();
  const [sort, setSort] = useState<FavoriteSort>('saved_desc');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [view, setView] = useLocalStorage<ResultsView>('estatehub.favoritesView', 'grid');

  const { data, loading, error, reload } = useAsync((signal) => loadFavorites(signal), []);

  // Hide homes the user un-hearts on this page without refetching.
  const live = useMemo(
    () => (data ?? []).filter((x) => favorites.loading || favorites.isFavorite(x.property.id)),
    [data, favorites],
  );

  const counts = useMemo(
    () => ({
      all: live.length,
      sale: live.filter((x) => x.property.listingType === 'sale').length,
      rent: live.filter((x) => x.property.listingType === 'rent').length,
    }),
    [live],
  );

  const visible = useMemo(() => {
    const filtered = typeFilter === 'all' ? live : live.filter((x) => x.property.listingType === typeFilter);
    return sortSavedHomes(filtered, sort).map((x) => x.property);
  }, [live, typeFilter, sort]);

  const unavailable = visible.filter((p) => p.status !== 'active' && p.status !== 'pending').length;
  const saleValues = live.filter((x) => x.property.listingType === 'sale').map((x) => x.property.price);
  const avgSale = saleValues.length ? saleValues.reduce((a, b) => a + b, 0) / saleValues.length : null;

  const compareVisible = () => {
    const room = compare.max - compare.ids.length;
    const candidates = visible.filter((p) => !compare.has(p.id)).slice(0, room);
    if (candidates.length === 0) {
      toast.info(room === 0 ? 'Your compare list is full.' : 'These homes are already in your compare list.');
      return;
    }
    candidates.forEach((p) => compare.add(p.id));
    toast.success(`Added ${candidates.length} ${candidates.length === 1 ? 'home' : 'homes'} to compare.`);
  };

  const subtitle =
    live.length > 0
      ? `${live.length} saved ${live.length === 1 ? 'home' : 'homes'}${
          avgSale !== null ? ` · avg. sale price ${formatCurrency(avgSale, { compact: true })}` : ''
        }`
      : 'Homes you heart show up here.';

  const actions = (
    <>
      <Button variant="ghost" size="sm" to={ROUTES.savedSearches} leftIcon="bell">
        Saved searches
      </Button>
      {visible.length > 1 && (
        <Button variant="outline" size="sm" leftIcon="compare" onClick={compareVisible}>
          Compare these
        </Button>
      )}
    </>
  );

  let body: ReactNode;
  if (error) {
    body = (
      <EmptyState
        icon="alert"
        title="Could not load your favorites"
        description={getErrorMessage(error)}
        action={
          <Button variant="outline" onClick={() => void reload()}>
            Try again
          </Button>
        }
      />
    );
  } else if (!loading && live.length === 0) {
    body = (
      <EmptyState
        icon="heart"
        title="No favorites yet"
        description="Tap the heart on any listing to keep it here and get notified about price changes."
        action={<Button to={ROUTES.search()}>Start browsing</Button>}
      />
    );
  } else {
    body = (
      <>
        <div className="favorites-page__toolbar">
          <div className="favorites-page__filters" role="group" aria-label="Filter by listing type">
            {(
              [
                ['all', 'All'],
                ['sale', 'For sale'],
                ['rent', 'For rent'],
              ] as Array<[TypeFilter, string]>
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={cn('chip', { 'chip--active': typeFilter === value })}
                aria-pressed={typeFilter === value}
                disabled={value !== 'all' && counts[value] === 0}
                onClick={() => setTypeFilter(value)}
              >
                {label} <span className="favorites-page__count">{counts[value]}</span>
              </button>
            ))}
          </div>
          <div className="cluster">
            <Select
              aria-label="Sort favorites"
              options={SORT_OPTIONS}
              value={sort}
              onChange={(e) => setSort(e.target.value as FavoriteSort)}
            />
            <ViewToggle value={view === 'list' ? 'list' : 'grid'} onChange={setView} views={['grid', 'list']} />
          </div>
        </div>

        {unavailable > 0 && (
          <p className="favorites-page__note text-sm text-muted">
            {unavailable} of these {unavailable === 1 ? 'home is' : 'homes are'} no longer on the market.
          </p>
        )}

        <PropertyGrid
          properties={visible}
          variant={view === 'list' ? 'list' : 'grid'}
          loading={loading && !data}
          skeletonCount={6}
          emptyTitle="Nothing in this category"
          emptyAction={
            <Button variant="outline" onClick={() => setTypeFilter('all')}>
              Show all favorites
            </Button>
          }
        />
      </>
    );
  }

  return (
    <PageContainer
      title="Favorites"
      subtitle={subtitle}
      actions={actions}
      breadcrumbs={[{ label: 'Home', to: ROUTES.home }, { label: 'Favorites' }]}
    >
      <div className="favorites-page">{body}</div>
      <CompareTray />
    </PageContainer>
  );
}
