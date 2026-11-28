import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '@/api';
import { Button, EmptyState, PageLoader, Tabs } from '@/components/ui';
import { PageContainer } from '@/components/layout';
import { useAsync } from '@/hooks';
import { ROUTES } from '@/App';
import { AdminStatsPanel, AgentVerificationQueue, UserTable } from '@/features/admin';
import '@/styles/dashboard.css';

type AdminTab = 'overview' | 'users' | 'verification';
const TABS: AdminTab[] = ['overview', 'users', 'verification'];

function StatsTab() {
  const { data, loading, error, reload } = useAsync((signal) => api.admin.stats(signal), []);
  if (loading && !data) return <PageLoader />;
  if (error || !data) {
    return (
      <EmptyState
        icon="alert"
        title="Could not load statistics"
        description={error?.message}
        action={<Button onClick={() => void reload()}>Try again</Button>}
      />
    );
  }
  return (
    <>
      <div className="cluster cluster--end mb-4">
        <Button size="sm" variant="ghost" onClick={() => void reload()} loading={loading}>
          Refresh
        </Button>
      </div>
      <AdminStatsPanel stats={data} />
    </>
  );
}

/** Admin console: site statistics, user management and the agent verification queue. */
export default function AdminPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('tab') as AdminTab | null;
  const tab: AdminTab = requested && TABS.includes(requested) ? requested : 'overview';
  const [pendingAgents, setPendingAgents] = useState<number | undefined>(undefined);

  const setTab = (id: string) => {
    const next = new URLSearchParams(searchParams);
    if (id === 'overview') next.delete('tab');
    else next.set('tab', id);
    setSearchParams(next, { replace: true });
  };

  const onCount = useCallback((n: number) => setPendingAgents(n), []);

  // Prefetch the queue size so the tab badge shows before the tab is opened.
  useEffect(() => {
    const controller = new AbortController();
    api.agents
      .list({ page: 1, pageSize: 100 }, controller.signal)
      .then((res) => setPendingAgents((cur) => cur ?? res.items.filter((a) => !a.verified).length))
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  return (
    <PageContainer
      title="Admin console"
      subtitle="Site health, people and trust"
      size="full"
      breadcrumbs={[{ label: 'Dashboard', to: ROUTES.dashboard }, { label: 'Admin' }]}
    >
      <div className="admin-page">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { id: 'overview', label: 'Overview', content: <StatsTab /> },
            { id: 'users', label: 'Users', content: <UserTable /> },
            {
              id: 'verification',
              label: 'Agent verification',
              badge: pendingAgents || undefined,
              content: <AgentVerificationQueue onCountChange={onCount} />,
            },
          ]}
        />
      </div>
    </PageContainer>
  );
}
