import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Property } from '@shared';
import { api } from '@/api';
import { Badge, Button, Checkbox, EmptyState, Icon, IconButton, PageLoader } from '@/components/ui';
import { PageContainer } from '@/components/layout';
import { ROUTES } from '@/App';
import { useCompare } from '@/context/CompareContext';
import { useAsync } from '@/hooks';
import {
  PriceTag,
  StatusBadge,
  amenityUnion,
  bestIndices,
  buildCompareRows,
  coverImage,
  hasMixedListingTypes,
  winCounts,
} from '@/features/properties';
import { cn } from '@/utils/classNames';
import { formatAddress, formatCurrency, formatSqft } from '@/utils/format';
import '@/styles/features.css';

interface LoadResult {
  properties: Property[];
  /** Ids that failed to load (deleted / unavailable listings). */
  missing: string[];
}

async function loadAll(ids: string[], signal: AbortSignal): Promise<LoadResult> {
  const settled = await Promise.allSettled(ids.map((id) => api.properties.get(id, signal)));
  const properties: Property[] = [];
  const missing: string[] = [];
  settled.forEach((r, i) => {
    if (r.status === 'fulfilled') properties.push(r.value);
    else if (!(r.reason instanceof Error && r.reason.name === 'AbortError')) missing.push(ids[i]);
  });
  return { properties, missing };
}

const fmt = {
  currency: (n: number) => formatCurrency(n, { maximumFractionDigits: 0 }),
  area: (n: number) => formatSqft(n),
};

export default function ComparePage() {
  const compare = useCompare();
  const idsKey = compare.ids.join(',');
  const [differencesOnly, setDifferencesOnly] = useState(false);

  const { data, loading, error, reload } = useAsync((signal) => loadAll(compare.ids, signal), [idsKey]);

  // Drop listings that no longer exist so they don't block the comparison forever.
  useEffect(() => {
    data?.missing.forEach((id) => compare.remove(id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.missing.join(',')]);

  // Preserve the user's chosen column order even though requests resolve in any order.
  const properties = useMemo(() => {
    const byId = new Map((data?.properties ?? []).map((p) => [p.id, p]));
    return compare.ids.map((id) => byId.get(id)).filter((p): p is Property => !!p);
  }, [data, compare.ids]);

  const rows = useMemo(() => buildCompareRows(properties, fmt), [properties]);
  const wins = useMemo(() => winCounts(properties, rows), [properties, rows]);
  const amenities = useMemo(() => amenityUnion(properties), [properties]);
  const mixed = hasMixedListingTypes(properties);
  const topWins = Math.max(0, ...wins);
  const overallPick = topWins > 0 && wins.filter((w) => w === topWins).length === 1 ? wins.indexOf(topWins) : -1;

  const visibleRows = differencesOnly
    ? rows.filter((r) => new Set(properties.map((p) => r.display(p))).size > 1)
    : rows;
  const visibleAmenities = differencesOnly
    ? amenities.filter((a) => {
        const count = properties.filter((p) => p.amenities.includes(a)).length;
        return count > 0 && count < properties.length;
      })
    : amenities;

  const actions =
    compare.ids.length > 0 ? (
      <>
        <Button variant="ghost" size="sm" onClick={compare.clear} leftIcon="trash">
          Clear all
        </Button>
        {compare.ids.length < compare.max && (
          <Button variant="outline" size="sm" to={ROUTES.search()} leftIcon="plus">
            Add homes
          </Button>
        )}
      </>
    ) : undefined;

  let content: ReactNode;
  if (compare.ids.length === 0) {
    content = (
      <EmptyState
        icon="compare"
        title="Nothing to compare yet"
        description={`Tap the compare icon on up to ${compare.max} listings to see them side by side.`}
        action={<Button to={ROUTES.search()}>Find homes</Button>}
      />
    );
  } else if (loading && !data) {
    content = <PageLoader />;
  } else if (error) {
    content = (
      <EmptyState
        icon="alert"
        title="Could not load these listings"
        action={
          <Button variant="outline" onClick={() => void reload()}>
            Try again
          </Button>
        }
      />
    );
  } else {
    content = (
      <>
        <div className="compare-page__toolbar">
          <Checkbox
            label="Only show differences"
            checked={differencesOnly}
            onChange={(e) => setDifferencesOnly(e.target.checked)}
          />
          {properties.length < 2 && (
            <span className="text-sm text-muted">Add at least one more home to highlight the best values.</span>
          )}
        </div>

        {mixed && (
          <div className="compare-page__notice" role="note">
            <Icon name="info" size={18} />
            You are comparing homes for sale with rentals, so prices are shown but not ranked.
          </div>
        )}

        <div className="table-wrap compare-page__wrap">
          <table className="table compare-table" style={{ '--compare-cols': properties.length } as CSSProperties}>
            <caption className="sr-only">Side-by-side comparison of {properties.length} properties</caption>
            <thead>
              <tr>
                <th scope="col" className="compare-table__corner">
                  <span className="sr-only">Attribute</span>
                </th>
                {properties.map((p, i) => {
                  const img = coverImage(p);
                  return (
                    <th key={p.id} scope="col" className="compare-table__head">
                      <div className="compare-table__card">
                        <IconButton
                          icon="close"
                          label={`Remove ${p.title} from comparison`}
                          size="sm"
                          variant="ghost"
                          className="compare-table__remove"
                          onClick={() => compare.remove(p.id)}
                        />
                        <Link to={ROUTES.property(p.slug)} className="compare-table__media">
                          {img ? <img src={img} alt="" loading="lazy" /> : <Icon name="home" size={32} />}
                        </Link>
                        {i === overallPick && (
                          <Badge variant="success" size="sm" className="compare-table__pick">
                            Best overall · {wins[i]} wins
                          </Badge>
                        )}
                        <Link to={ROUTES.property(p.slug)} className="compare-table__title">
                          {p.title}
                        </Link>
                        <span className="compare-table__address">{formatAddress(p.address, { short: true })}</span>
                        <div className="cluster">
                          <PriceTag price={p.price} listingType={p.listingType} size="sm" />
                          <StatusBadge status={p.status} listingType={p.listingType} />
                        </div>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => {
                const winners = bestIndices(properties.map(row.value), row.better);
                return (
                  <tr key={row.key}>
                    <th scope="row" className="compare-table__label">
                      {row.label}
                    </th>
                    {properties.map((p, i) => {
                      const best = winners.includes(i);
                      return (
                        <td key={p.id} className={cn('compare-table__cell', { 'compare-table__cell--best': best })}>
                          {row.display(p)}
                          {best && (
                            <span className="compare-table__best">
                              <Icon name="check" size={14} />
                              <span className="sr-only">Best</span>
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              {visibleRows.length === 0 && (
                <tr>
                  <td colSpan={properties.length + 1} className="text-center text-muted">
                    These homes share the same basic facts.
                  </td>
                </tr>
              )}
            </tbody>
            {visibleAmenities.length > 0 && (
              <tbody className="compare-table__amenities">
                <tr>
                  <th scope="rowgroup" colSpan={properties.length + 1} className="compare-table__group">
                    Amenities
                  </th>
                </tr>
                {visibleAmenities.map((a) => (
                  <tr key={a}>
                    <th scope="row" className="compare-table__label">
                      {a}
                    </th>
                    {properties.map((p) => {
                      const has = p.amenities.includes(a);
                      return (
                        <td key={p.id} className={cn('compare-table__cell compare-table__cell--center', { 'compare-table__cell--yes': has })}>
                          {has ? <Icon name="check" size={18} title="Included" /> : <span className="text-subtle" aria-label="Not included">—</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            )}
          </table>
        </div>
      </>
    );
  }

  return (
    <PageContainer
      title="Compare homes"
      subtitle={compare.ids.length > 0 ? `${compare.ids.length} of ${compare.max} slots used` : undefined}
      actions={actions}
      breadcrumbs={[{ label: 'Home', to: ROUTES.home }, { label: 'Compare' }]}
    >
      <div className="compare-page">{content}</div>
    </PageContainer>
  );
}
