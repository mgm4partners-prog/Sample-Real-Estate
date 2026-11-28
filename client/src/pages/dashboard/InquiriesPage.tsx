import { useMemo, useState, type ChangeEvent } from 'react';
import type { Inquiry, InquiryStatus } from '@shared/types';
import { api, getErrorMessage } from '@/api';
import { Badge, Button, EmptyState, Input, Pagination, Skeleton, Tabs } from '@/components/ui';
import { PageContainer } from '@/components/layout';
import { useToast } from '@/context/ToastContext';
import { useAsync, useDebounce } from '@/hooks';
import { InquiryDrawer, useDashboard } from '@/features/dashboard';
import { formatDateTime, formatRelativeTime, truncate } from '@/utils/format';
import { INQUIRY_STATUS_LABELS, STATUS_BADGE_VARIANT } from '@/utils/labels';
import { cn } from '@/utils/classNames';

const PAGE_SIZE = 20;
type StatusFilter = InquiryStatus | 'all';
const STATUS_TABS: StatusFilter[] = ['all', 'new', 'contacted', 'closed'];

function matches(inquiry: Inquiry, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return [inquiry.name, inquiry.email, inquiry.phone ?? '', inquiry.message, inquiry.property?.title ?? '']
    .some((v) => v.toLowerCase().includes(needle));
}

export default function InquiriesPage() {
  const toast = useToast();
  const { counts, setCount } = useDashboard();
  const [status, setStatus] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const q = useDebounce(query, 200);
  const [openId, setOpenId] = useState<string | null>(null);

  const { data, loading, error, reload, setData } = useAsync(
    (signal) =>
      api.inquiries.listForAgent({ page, pageSize: PAGE_SIZE, status: status === 'all' ? undefined : status }, signal),
    [page, status],
  );

  const rows = useMemo(() => (data?.items ?? []).filter((i) => matches(i, q)), [data, q]);
  const open = data?.items.find((i) => i.id === openId) ?? null;

  const updateStatus = async (inquiry: Inquiry, next: InquiryStatus) => {
    const prev = inquiry.status;
    if (prev === next) return;
    // Optimistic: update the row immediately, roll back on failure.
    setData((d) => (d ? { ...d, items: d.items.map((i) => (i.id === inquiry.id ? { ...i, status: next } : i)) } : d));
    if (prev === 'new') setCount('inquiries', (c) => c - 1);
    if (next === 'new') setCount('inquiries', (c) => c + 1);
    try {
      const updated = await api.inquiries.updateStatus(inquiry.id, next);
      setData((d) => (d ? { ...d, items: d.items.map((i) => (i.id === updated.id ? { ...i, ...updated } : i)) } : d));
      toast.success(`Marked as ${INQUIRY_STATUS_LABELS[next].toLowerCase()}`);
    } catch (e) {
      setData((d) => (d ? { ...d, items: d.items.map((i) => (i.id === inquiry.id ? { ...i, status: prev } : i)) } : d));
      if (prev === 'new') setCount('inquiries', (c) => c + 1);
      if (next === 'new') setCount('inquiries', (c) => c - 1);
      toast.error(getErrorMessage(e, 'Could not update the inquiry'));
    }
  };

  const tabItems = STATUS_TABS.map((s) => ({
    id: s,
    label: s === 'all' ? 'All' : INQUIRY_STATUS_LABELS[s],
    badge: s === 'new' && counts.inquiries > 0 ? counts.inquiries : undefined,
  }));

  return (
    <PageContainer title="Inquiries" subtitle="Questions from buyers about your listings" size="full">
      <div className="dashboard-page">
        <div className="toolbar toolbar--stack">
          <Tabs
            items={tabItems}
            value={status}
            variant="pill"
            onChange={(id: string) => {
              setStatus(id as StatusFilter);
              setPage(1);
            }}
          />
          <Input
            label="Search inquiries"
            leftIcon="search"
            placeholder="Name, email, message or listing"
            value={query}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setQuery(e.target.value)}
            className="toolbar__search"
          />
        </div>

        {error ? (
          <EmptyState icon="alert" title="Could not load inquiries" description={error.message}
            action={<Button onClick={() => void reload()}>Try again</Button>} />
        ) : loading && !data ? (
          <div className="stack">
            {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} height={84} variant="rect" />)}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon="mail"
            title={q ? 'No matching inquiries' : status === 'all' ? 'No inquiries yet' : `No ${INQUIRY_STATUS_LABELS[status as InquiryStatus].toLowerCase()} inquiries`}
            description={q ? 'Try a different search.' : 'When buyers contact you about a listing, their messages appear here.'}
          />
        ) : (
          <ul className="inquiry-list">
            {rows.map((inq) => (
              <li key={inq.id} className={cn('inquiry-row', inq.status === 'new' && 'inquiry-row--new', inq.id === openId && 'inquiry-row--active')}>
                <button type="button" className="inquiry-row__main" onClick={() => setOpenId(inq.id)}>
                  <span className="inquiry-row__top">
                    <span className="inquiry-row__name">{inq.name}</span>
                    <time className="inquiry-row__time" dateTime={inq.createdAt} title={formatDateTime(inq.createdAt)}>
                      {formatRelativeTime(inq.createdAt)}
                    </time>
                  </span>
                  {inq.property && <span className="inquiry-row__property truncate">Re: {inq.property.title}</span>}
                  <span className="inquiry-row__message">{truncate(inq.message, 160)}</span>
                </button>
                <div className="inquiry-row__side">
                  <Badge variant={STATUS_BADGE_VARIANT[inq.status]} size="sm">{INQUIRY_STATUS_LABELS[inq.status]}</Badge>
                  <select
                    className="select select--sm"
                    aria-label={`Status for inquiry from ${inq.name}`}
                    value={inq.status}
                    onChange={(e) => void updateStatus(inq, e.target.value as InquiryStatus)}
                  >
                    {(['new', 'contacted', 'closed'] as InquiryStatus[]).map((s) => (
                      <option key={s} value={s}>{INQUIRY_STATUS_LABELS[s]}</option>
                    ))}
                  </select>
                </div>
              </li>
            ))}
          </ul>
        )}
        {data && <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />}
      </div>

      <InquiryDrawer inquiry={open} onClose={() => setOpenId(null)} onStatusChange={updateStatus} />
    </PageContainer>
  );
}
