import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import type { ListingStatus, Property } from '@shared/types';
import { api, getErrorMessage } from '@/api';
import { Button, Dropdown, EmptyState, Icon, IconButton, Input, Pagination, Select, Skeleton } from '@/components/ui';
import { PageContainer } from '@/components/layout';
import { useToast } from '@/context/ToastContext';
import { useAsync, useDebounce } from '@/hooks';
import { ROUTES } from '@/App';
import { StatusBadge } from '@/features/properties';
import {
  ConfirmDialog,
  listingSortValue,
  matchesListingQuery,
  selectionState,
  sortBy,
  toggleAll,
  toggleSelection,
  toggleSort,
  type ListingSortKey,
  type SortState,
} from '@/features/dashboard';
import { formatAddress, formatNumber, formatPrice, formatRelativeTime } from '@/utils/format';
import { LISTING_STATUS_LABELS } from '@/utils/labels';
import { cn } from '@/utils/classNames';

const PAGE_SIZE = 25;
const STATUSES = Object.keys(LISTING_STATUS_LABELS) as ListingStatus[];
const STATUS_FILTERS = [{ value: '', label: 'All statuses' }, ...STATUSES.map((s) => ({ value: s, label: LISTING_STATUS_LABELS[s] }))];

const COLUMNS: Array<{ key: ListingSortKey; label: string; numeric?: boolean; className?: string }> = [
  { key: 'title', label: 'Listing' },
  { key: 'status', label: 'Status' },
  { key: 'price', label: 'Price', numeric: true },
  { key: 'viewCount', label: 'Views', numeric: true, className: 'hide-mobile' },
  { key: 'favoriteCount', label: 'Saves', numeric: true, className: 'hide-mobile' },
  { key: 'updatedAt', label: 'Updated', numeric: true, className: 'hide-mobile' },
];

/** A status can't contradict the listing type (sold rentals / rented sales). */
function statusAllowed(p: Property, status: ListingStatus): boolean {
  return !((p.listingType === 'rent' && status === 'sold') || (p.listingType === 'sale' && status === 'rented'));
}

type Confirm =
  | { kind: 'delete'; ids: string[] }
  | { kind: 'status'; ids: string[]; status: ListingStatus };

export default function ListingsPage() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<ListingStatus | ''>('');
  const [query, setQuery] = useState('');
  const q = useDebounce(query, 200);
  const [sort, setSort] = useState<SortState<ListingSortKey>>({ key: 'updatedAt', direction: 'desc' });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkStatus, setBulkStatus] = useState<ListingStatus | ''>('');
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);

  const { data, loading, error, reload, setData } = useAsync(
    (signal) => api.properties.mine({ page, pageSize: PAGE_SIZE, status: status || undefined }, signal),
    [page, status],
  );

  // Selection is page-scoped: clear it whenever the result set changes.
  useEffect(() => setSelected(new Set()), [page, status]);

  const rows = useMemo(() => {
    const items = (data?.items ?? []).filter((p) => matchesListingQuery(p, q));
    return sortBy(items, sort, listingSortValue);
  }, [data, q, sort]);

  const visibleIds = rows.map((r) => r.id);
  const selState = selectionState(selected, visibleIds);
  const selectedRows = rows.filter((r) => selected.has(r.id));

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = selState === 'some';
  }, [selState]);

  const patchRows = (updated: Property[]) => {
    const byId = new Map(updated.map((p) => [p.id, p]));
    setData((d) => (d ? { ...d, items: d.items.map((p) => byId.get(p.id) ?? p) } : d));
  };

  const applyStatus = async (ids: string[], next: ListingStatus) => {
    const targets = (data?.items ?? []).filter((p) => ids.includes(p.id) && p.status !== next);
    const skipped = targets.filter((p) => !statusAllowed(p, next));
    const eligible = targets.filter((p) => statusAllowed(p, next));
    const results = await Promise.allSettled(eligible.map((p) => api.properties.setStatus(p.id, next)));
    const ok = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
    const failed = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
    patchRows(ok);
    if (ok.length) toast.success(`${ok.length} listing${ok.length === 1 ? '' : 's'} set to ${LISTING_STATUS_LABELS[next]}`);
    if (skipped.length) toast.warning(`${skipped.length} skipped: status doesn’t match the listing type`);
    if (failed.length) toast.error(`${failed.length} failed: ${getErrorMessage(failed[0].reason)}`);
    setSelected(new Set());
    setBulkStatus('');
    setConfirm(null);
    // If filtering by status, updated rows may no longer belong to this view.
    if (status && ok.length) void reload();
  };

  const remove = async (ids: string[]) => {
    const results = await Promise.allSettled(ids.map((id) => api.properties.remove(id)));
    const removed = ids.filter((_, i) => results[i].status === 'fulfilled');
    const failed = results.length - removed.length;
    if (removed.length) toast.success(`Deleted ${removed.length} listing${removed.length === 1 ? '' : 's'}`);
    if (failed) toast.error(`${failed} listing${failed === 1 ? '' : 's'} could not be deleted`);
    setSelected(new Set());
    setConfirm(null);
    if (data && removed.length === data.items.length && page > 1) setPage(page - 1);
    else void reload();
  };

  const header = (col: (typeof COLUMNS)[number]) => {
    const active = sort.key === col.key;
    return (
      <th
        key={col.key}
        scope="col"
        className={cn(col.className, col.numeric && 'text-right')}
        aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      >
        <button
          type="button"
          className={cn('table-sort', active && 'table-sort--active')}
          onClick={() => setSort((s) => toggleSort(s, col.key, col.numeric ? 'desc' : 'asc'))}
        >
          {col.label}
          <Icon name={active && sort.direction === 'asc' ? 'chevron-up' : 'chevron-down'} size={14} />
        </button>
      </th>
    );
  };

  const total = data?.total ?? 0;

  return (
    <PageContainer
      title="My listings"
      subtitle={data ? `${formatNumber(total)} listing${total === 1 ? '' : 's'}` : undefined}
      size="full"
      actions={<Button to={ROUTES.newListing} leftIcon="plus">New listing</Button>}
    >
      <div className="dashboard-page">
        <div className="toolbar">
          <Input
            label="Search listings"
            leftIcon="search"
            placeholder="Title, street, city or ZIP"
            value={query}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setQuery(e.target.value)}
            className="toolbar__search"
          />
          <Select
            label="Status"
            value={status}
            options={STATUS_FILTERS}
            onChange={(e: ChangeEvent<HTMLSelectElement>) => {
              setStatus(e.target.value as ListingStatus | '');
              setPage(1);
            }}
          />
        </div>

        {selected.size > 0 && (
          <div className="bulk-bar" role="region" aria-label="Bulk actions">
            <span className="bulk-bar__count">{selected.size} selected</span>
            <select
              className="select select--sm"
              aria-label="New status for selected listings"
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value as ListingStatus | '')}
            >
              <option value="">Change status…</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{LISTING_STATUS_LABELS[s]}</option>
              ))}
            </select>
            <Button
              size="sm"
              disabled={!bulkStatus}
              onClick={() => bulkStatus && setConfirm({ kind: 'status', ids: [...selected], status: bulkStatus })}
            >
              Apply
            </Button>
            <Button size="sm" variant="danger" leftIcon="trash" onClick={() => setConfirm({ kind: 'delete', ids: [...selected] })}>
              Delete
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Clear
            </Button>
          </div>
        )}

        {error ? (
          <EmptyState
            icon="alert"
            title="Could not load listings"
            description={error.message}
            action={<Button onClick={() => void reload()}>Try again</Button>}
          />
        ) : !loading && data && data.total === 0 && !status ? (
          <EmptyState
            icon="building"
            title="You have no listings yet"
            description="Create your first listing to start getting views and inquiries."
            action={<Button to={ROUTES.newListing} leftIcon="plus">Create a listing</Button>}
          />
        ) : (
          <div className="table-wrap">
            <table className="table listings-table">
              <thead>
                <tr>
                  <th scope="col" className="table__check">
                    <input
                      ref={selectAllRef}
                      type="checkbox"
                      aria-label="Select all listings on this page"
                      checked={selState === 'all'}
                      disabled={rows.length === 0}
                      onChange={() => setSelected((s) => toggleAll(s, visibleIds))}
                    />
                  </th>
                  {COLUMNS.map(header)}
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {loading && !data
                  ? Array.from({ length: 5 }, (_, i) => (
                      <tr key={i}>
                        <td colSpan={COLUMNS.length + 2}><Skeleton height={48} /></td>
                      </tr>
                    ))
                  : rows.map((p) => (
                      <tr key={p.id} className={cn(selected.has(p.id) && 'table__row--selected')}>
                        <td className="table__check">
                          <input
                            type="checkbox"
                            aria-label={`Select ${p.title}`}
                            checked={selected.has(p.id)}
                            onChange={() => setSelected((s) => toggleSelection(s, p.id))}
                          />
                        </td>
                        <td>
                          <div className="listing-cell">
                            {p.images[0] ? (
                              <img src={p.images[0].url} alt="" className="listing-cell__thumb" loading="lazy" />
                            ) : (
                              <span className="listing-cell__thumb listing-cell__thumb--empty"><Icon name="home" size={18} /></span>
                            )}
                            <div className="listing-cell__text">
                              <Link to={ROUTES.editListing(p.id)} className="listing-cell__title">{p.title}</Link>
                              <span className="text-sm text-muted truncate">{formatAddress(p.address, { short: true })}</span>
                            </div>
                          </div>
                        </td>
                        <td><StatusBadge status={p.status} /></td>
                        <td className="text-right nowrap">{formatPrice(p.price, p.listingType)}</td>
                        <td className="text-right hide-mobile">{formatNumber(p.viewCount)}</td>
                        <td className="text-right hide-mobile">{formatNumber(p.favoriteCount)}</td>
                        <td className="text-right hide-mobile text-sm text-muted nowrap">{formatRelativeTime(p.updatedAt)}</td>
                        <td className="text-right">
                          <Dropdown
                            align="end"
                            trigger={({ toggle, open }) => (
                              <IconButton icon="settings" label={`Actions for ${p.title}`} variant="ghost" size="sm" active={open} onClick={toggle} />
                            )}
                            items={[
                              { id: 'edit', label: 'Edit', icon: 'edit', to: ROUTES.editListing(p.id) },
                              { id: 'view', label: 'View public page', icon: 'eye', to: ROUTES.property(p.slug) },
                              { id: 'd1', label: '', divider: true },
                              ...(['active', 'pending', p.listingType === 'rent' ? 'rented' : 'sold', 'archived'] as ListingStatus[])
                                .filter((s) => s !== p.status)
                                .map((s) => ({
                                  id: `status-${s}`,
                                  label: `Mark ${LISTING_STATUS_LABELS[s].toLowerCase()}`,
                                  onSelect: () => void applyStatus([p.id], s),
                                })),
                              { id: 'd2', label: '', divider: true },
                              { id: 'delete', label: 'Delete', icon: 'trash', danger: true, onSelect: () => setConfirm({ kind: 'delete', ids: [p.id] }) },
                            ]}
                          />
                        </td>
                      </tr>
                    ))}
                {data && rows.length === 0 && (
                  <tr>
                    <td colSpan={COLUMNS.length + 2} className="text-center text-muted">
                      No listings match {q ? `“${q}”` : 'this filter'}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />}
      </div>

      <ConfirmDialog
        open={confirm?.kind === 'delete'}
        title={confirm?.ids.length === 1 ? 'Delete listing?' : `Delete ${confirm?.ids.length ?? 0} listings?`}
        description="Deleted listings are removed from search, favorites and your stats. This cannot be undone. Consider archiving instead."
        confirmLabel="Delete"
        danger
        onClose={() => setConfirm(null)}
        onConfirm={() => (confirm?.kind === 'delete' ? remove(confirm.ids) : undefined)}
      >
        {confirm?.kind === 'delete' && confirm.ids.length > 1 && (
          <ul className="confirm-list">
            {selectedRows.slice(0, 5).map((p) => <li key={p.id}>{p.title}</li>)}
            {selectedRows.length > 5 && <li className="text-muted">and {selectedRows.length - 5} more</li>}
          </ul>
        )}
      </ConfirmDialog>
      <ConfirmDialog
        open={confirm?.kind === 'status'}
        title="Change status?"
        description={
          confirm?.kind === 'status'
            ? `Set ${confirm.ids.length} listing${confirm.ids.length === 1 ? '' : 's'} to “${LISTING_STATUS_LABELS[confirm.status]}”.`
            : undefined
        }
        confirmLabel="Change status"
        onClose={() => setConfirm(null)}
        onConfirm={() => (confirm?.kind === 'status' ? applyStatus(confirm.ids, confirm.status) : undefined)}
      />
    </PageContainer>
  );
}
