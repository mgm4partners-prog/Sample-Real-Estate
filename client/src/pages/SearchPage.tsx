import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Paginated, Property, PropertySearchParams } from '@shared';
import { api } from '@/api';
import { getErrorMessage } from '@/api/http';
import { Button, Drawer, EmptyState, Pagination } from '@/components/ui';
import { PageContainer } from '@/components/layout';
import { ROUTES } from '@/App';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useAsync, useBreakpoint, useLocalStorage, useQueryParams } from '@/hooks';
import { PropertyGrid, PropertyMap, type MapBounds } from '@/features/properties';
import { CompareTray } from '@/features/properties/CompareTray';
import {
  ActiveFilterChips,
  FilterPanel,
  ResultsHeader,
  SaveSearchModal,
  SearchBar,
  SortSelect,
  ViewToggle,
  clearFilters,
  countActiveFilters,
  describeSearch,
  type ResultsView,
  type SearchSubmitValue,
} from '@/features/search';
import { cn } from '@/utils/classNames';
import { formatNumber } from '@/utils/format';
import { DEFAULT_PAGE_SIZE, serializeSearchParams } from '@/utils/queryString';
import '@/styles/features.css';

const VIEW_STORAGE_KEY = 'estatehub.searchView';
const VIEWS: ResultsView[] = ['grid', 'list', 'map'];
/** The map view loads a larger page so more pins are visible at once. */
const MAP_PAGE_SIZE = 50;

function isView(v: unknown): v is ResultsView {
  return typeof v === 'string' && (VIEWS as string[]).includes(v);
}

export default function SearchPage() {
  const { params, setParams, replaceParams } = useQueryParams();
  const { isAuthenticated } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const { isDesktop, isMobile } = useBreakpoint();

  const [storedView, setStoredView] = useLocalStorage<ResultsView>(VIEW_STORAGE_KEY, 'grid');
  const view: ResultsView = isView(storedView) ? storedView : 'grid';
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileMapOpen, setMobileMapOpen] = useState(false);
  const resultsTopRef = useRef<HTMLDivElement>(null);

  const pageSize = view === 'map' ? MAP_PAGE_SIZE : params.pageSize ?? DEFAULT_PAGE_SIZE;
  const page = params.page ?? 1;
  const queryKey = serializeSearchParams({ ...params, pageSize });

  const { data, loading, error, reload } = useAsync(
    (signal) => api.properties.search({ ...params, pageSize }, signal),
    [queryKey],
  );

  // Keep showing the previous results while the next page/filter loads.
  const lastResult = useRef<Paginated<Property> | undefined>(undefined);
  if (data) lastResult.current = data;
  const result = data ?? lastResult.current;
  const properties = result?.items ?? [];
  const total = result?.total;
  const totalPages = result?.totalPages ?? 0;

  const showMapView = view === 'map' && !isMobile;
  // The sidebar replaces the drawer on desktop, except in map view where there is no sidebar.
  const filtersInDrawer = !isDesktop || showMapView;

  useEffect(() => {
    if (!filtersInDrawer) setFiltersOpen(false);
  }, [filtersInDrawer]);

  // If a URL points past the last page (e.g. results shrank), clamp it.
  useEffect(() => {
    if (data && data.totalPages > 0 && page > data.totalPages) {
      setParams({ page: data.totalPages }, { replace: true, resetPage: false });
    }
  }, [data, page, setParams]);

  const onFilterChange = useCallback(
    (patch: Partial<PropertySearchParams>) => setParams(patch, { replace: false }),
    [setParams],
  );

  const onReset = useCallback(() => replaceParams(clearFilters(params)), [params, replaceParams]);

  const onSearchSubmit = (v: SearchSubmitValue) => setParams({ q: v.q, city: v.city });

  const onPageChange = (next: number) => {
    setParams({ page: next }, { resetPage: false });
    const top = resultsTopRef.current;
    if (top) window.scrollTo({ top: top.getBoundingClientRect().top + window.scrollY - 96, behavior: 'smooth' });
  };

  const onSearchArea = (bounds: MapBounds) => setParams({ bounds });

  const onSaveSearch = () => {
    if (!isAuthenticated) {
      toast.info('Sign in to save searches and get alerts for new listings.');
      navigate(ROUTES.login(location.pathname + location.search));
      return;
    }
    setSaveOpen(true);
  };

  const activeFilters = countActiveFilters(params);
  const title = describeSearch(params);

  const headerActions = (
    <>
      <Button
        variant="outline"
        size="sm"
        leftIcon="filter"
        className="search-page__filters-btn"
        onClick={() => setFiltersOpen(true)}
        aria-haspopup="dialog"
      >
        Filters{activeFilters > 0 ? ` (${activeFilters})` : ''}
      </Button>
      <SortSelect value={params.sort} onChange={(sort) => setParams({ sort })} />
      <ViewToggle value={view} onChange={setStoredView} views={isMobile ? ['grid', 'list'] : VIEWS} />
      <Button variant="secondary" size="sm" leftIcon="bell" onClick={onSaveSearch}>
        Save search
      </Button>
    </>
  );

  const emptyAction =
    activeFilters > 0 ? (
      <Button onClick={onReset} variant="outline">
        Clear all filters
      </Button>
    ) : (
      <Button to={ROUTES.home}>Back to home</Button>
    );

  const resultsBody = error ? (
    <EmptyState
      icon="alert"
      title="We couldn't load listings"
      description={getErrorMessage(error)}
      action={
        <Button variant="outline" onClick={() => void reload()}>
          Try again
        </Button>
      }
    />
  ) : (
    <PropertyGrid
      properties={properties}
      variant={view === 'list' || view === 'map' ? 'list' : 'grid'}
      loading={loading}
      skeletonCount={view === 'map' ? 4 : 6}
      highlightedId={highlightedId ?? selectedId}
      onHoverChange={setHighlightedId}
      emptyTitle="No homes match these filters"
      emptyDescription="Try widening the price range, removing a filter or searching a nearby city."
      emptyAction={emptyAction}
      className={cn({ 'property-grid--map-list': view === 'map' })}
    />
  );

  return (
    <PageContainer size="full" documentTitle={title}>
      <div className={cn('search-page', `search-page--${showMapView ? 'map' : 'list'}`)}>
        <div className="search-page__top">
          <SearchBar initialValue={params.q ?? params.city ?? ''} onSubmit={onSearchSubmit} className="search-page__search" />
          {isMobile && (
            <Button variant="outline" size="sm" leftIcon="map" onClick={() => setMobileMapOpen(true)}>
              Map
            </Button>
          )}
        </div>

        <div className="search-page__layout">
          {!filtersInDrawer && (
            <aside className="search-page__sidebar" aria-label="Search filters">
              <FilterPanel value={params} onChange={onFilterChange} onReset={onReset} />
            </aside>
          )}

          <section className="search-page__results" aria-label="Search results">
            <div ref={resultsTopRef} />
            <ResultsHeader
              params={params}
              total={total}
              page={page}
              pageSize={pageSize}
              loading={loading}
              actions={headerActions}
            />
            <ActiveFilterChips
              params={params}
              onRemove={(patch) => setParams(patch)}
              onClearAll={onReset}
              className="search-page__chips"
            />

            {showMapView ? (
              <div className="search-page__split">
                <div className="search-page__split-list">
                  {resultsBody}
                  <Pagination page={page} totalPages={totalPages} onChange={onPageChange} />
                </div>
                <div className="search-page__split-map">
                  <PropertyMap
                    properties={properties}
                    highlightedId={highlightedId}
                    selectedId={selectedId}
                    onSelect={setSelectedId}
                    onHoverChange={setHighlightedId}
                    onSearchArea={onSearchArea}
                    height="100%"
                  />
                </div>
              </div>
            ) : (
              <>
                {resultsBody}
                <Pagination page={page} totalPages={totalPages} onChange={onPageChange} />
              </>
            )}

            {total !== undefined && total > 0 && totalPages > 1 && (
              <p className="search-page__page-info text-sm text-subtle text-center">
                Page {page} of {totalPages} · {formatNumber(total)} homes
              </p>
            )}
          </section>
        </div>

        <Drawer
          open={filtersOpen && filtersInDrawer}
          onClose={() => setFiltersOpen(false)}
          title="Filters"
          side="right"
          footer={
            <div className="search-page__drawer-footer">
              <Button variant="ghost" onClick={onReset} disabled={activeFilters === 0}>
                Reset
              </Button>
              <Button onClick={() => setFiltersOpen(false)} loading={loading}>
                {total === undefined ? 'Show results' : `Show ${formatNumber(total)} ${total === 1 ? 'home' : 'homes'}`}
              </Button>
            </div>
          }
        >
          <FilterPanel value={params} onChange={onFilterChange} className="filter-panel--drawer" />
        </Drawer>

        <Drawer open={mobileMapOpen && isMobile} onClose={() => setMobileMapOpen(false)} title="Map" side="right" width="100%">
          <PropertyMap
            properties={properties}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onSearchArea={(b) => {
              onSearchArea(b);
              setMobileMapOpen(false);
            }}
            height="calc(100vh - 140px)"
          />
        </Drawer>

        <SaveSearchModal open={saveOpen} onClose={() => setSaveOpen(false)} params={params} />
        <CompareTray />
      </div>
    </PageContainer>
  );
}
