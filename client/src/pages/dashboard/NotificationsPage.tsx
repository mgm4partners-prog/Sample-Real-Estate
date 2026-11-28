import { useEffect, useMemo, useState } from 'react';
import type { Notification, NotificationType } from '@shared/types';
import { api, getErrorMessage } from '@/api';
import { Button, EmptyState, PageLoader, Tabs } from '@/components/ui';
import { PageContainer } from '@/components/layout';
import { useToast } from '@/context/ToastContext';
import { useAsync } from '@/hooks';
import {
  DAY_BUCKET_LABELS,
  NOTIFICATION_TYPE_LABELS,
  NotificationItem,
  dayBucket,
  useDashboard,
  type DayBucket,
} from '@/features/dashboard';
import { cn } from '@/utils/classNames';

type ReadFilter = 'all' | 'unread';
const BUCKET_ORDER: DayBucket[] = ['upcoming', 'today', 'yesterday', 'thisWeek', 'earlier'];

export default function NotificationsPage() {
  const toast = useToast();
  const { setCount } = useDashboard();
  const [readFilter, setReadFilter] = useState<ReadFilter>('all');
  const [typeFilter, setTypeFilter] = useState<NotificationType | 'all'>('all');
  const [markingAll, setMarkingAll] = useState(false);

  const { data, loading, error, reload, setData } = useAsync((signal) => api.notifications.list(signal), []);
  const all = useMemo(() => data ?? [], [data]);
  const unread = all.filter((n) => !n.read).length;

  useEffect(() => {
    if (data) setCount('notifications', unread);
  }, [data, unread, setCount]);

  const presentTypes = useMemo(
    () => (Object.keys(NOTIFICATION_TYPE_LABELS) as NotificationType[]).filter((t) => all.some((n) => n.type === t)),
    [all],
  );

  const groups = useMemo(() => {
    const now = new Date();
    const filtered = all
      .filter((n) => (readFilter === 'unread' ? !n.read : true))
      .filter((n) => (typeFilter === 'all' ? true : n.type === typeFilter))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const map = new Map<DayBucket, Notification[]>();
    for (const n of filtered) {
      const bucket = dayBucket(new Date(n.createdAt), now);
      map.set(bucket, [...(map.get(bucket) ?? []), n]);
    }
    return BUCKET_ORDER.filter((b) => map.has(b)).map((b) => ({ bucket: b, items: map.get(b)! }));
  }, [all, readFilter, typeFilter]);

  const markRead = async (n: Notification) => {
    if (n.read) return;
    setData((list) => list?.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    try {
      await api.notifications.markRead(n.id);
    } catch (e) {
      setData((list) => list?.map((x) => (x.id === n.id ? { ...x, read: false } : x)));
      toast.error(getErrorMessage(e, 'Could not mark as read'));
    }
  };

  const markAll = async () => {
    const snapshot = data;
    setMarkingAll(true);
    setData((list) => list?.map((x) => ({ ...x, read: true })));
    try {
      await api.notifications.markAllRead();
      toast.success('All notifications marked as read');
    } catch (e) {
      setData(snapshot);
      toast.error(getErrorMessage(e, 'Could not mark all as read'));
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <PageContainer
      title="Notifications"
      subtitle={unread > 0 ? `${unread} unread` : 'You’re all caught up'}
      size="md"
      actions={
        <Button variant="outline" size="sm" leftIcon="check" onClick={markAll} loading={markingAll} disabled={unread === 0}>
          Mark all as read
        </Button>
      }
    >
      <div className="dashboard-page">
        <div className="toolbar toolbar--stack">
          <Tabs
            items={[
              { id: 'all', label: 'All' },
              { id: 'unread', label: 'Unread', badge: unread || undefined },
            ]}
            value={readFilter}
            onChange={(id: string) => setReadFilter(id as ReadFilter)}
          />
          {presentTypes.length > 1 && (
            <div className="cluster" role="group" aria-label="Filter by type">
              {(['all', ...presentTypes] as Array<NotificationType | 'all'>).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={cn('chip', typeFilter === t && 'chip--active')}
                  aria-pressed={typeFilter === t}
                  onClick={() => setTypeFilter(t)}
                >
                  {t === 'all' ? 'All types' : NOTIFICATION_TYPE_LABELS[t]}
                </button>
              ))}
            </div>
          )}
        </div>

        {loading && !data ? (
          <PageLoader />
        ) : error ? (
          <EmptyState icon="alert" title="Could not load notifications" description={error.message}
            action={<Button onClick={() => void reload()}>Try again</Button>} />
        ) : groups.length === 0 ? (
          <EmptyState
            icon="bell"
            title={readFilter === 'unread' ? 'No unread notifications' : 'No notifications'}
            description="Price drops, new matches, messages and appointment updates show up here."
          />
        ) : (
          groups.map((g) => (
            <section key={g.bucket} className="notification-group">
              <h2 className="notification-group__title">{DAY_BUCKET_LABELS[g.bucket]}</h2>
              <ul className="notification-list">
                {g.items.map((n) => (
                  <NotificationItem key={n.id} notification={n} onMarkRead={markRead} onOpen={markRead} />
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </PageContainer>
  );
}
