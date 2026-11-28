import { useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { api } from '@/api';
import { Button, PageLoader } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useBreakpoint } from '@/hooks';
import {
  DashboardSidebar,
  type DashboardCounts,
  type DashboardOutletContext,
  type NavBadgeKey,
} from '@/features/dashboard';
import { usePolling } from '@/features/messaging';
import '@/styles/dashboard.css';

const COUNTS_POLL_MS = 60_000;
const SIDEBAR_ID = 'dashboard-sidebar';

/** Shell for every /dashboard route: role-aware sidebar + routed content via <Outlet />. */
export default function DashboardLayout() {
  const { user, loading, hasRole } = useAuth();
  const { isDesktop } = useBreakpoint();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [counts, setCounts] = useState<DashboardCounts>({ messages: 0, notifications: 0, inquiries: 0 });
  const isSeller = hasRole('agent', 'admin');

  const refreshCounts = useCallback(async () => {
    if (!user) return;
    const [notifications, conversations, inquiries] = await Promise.allSettled([
      api.notifications.list(),
      api.messages.conversations(),
      isSeller ? api.inquiries.listForAgent({ page: 1, pageSize: 1, status: 'new' }) : Promise.resolve(null),
    ]);
    setCounts((prev) => ({
      notifications:
        notifications.status === 'fulfilled' ? notifications.value.filter((n) => !n.read).length : prev.notifications,
      messages:
        conversations.status === 'fulfilled'
          ? conversations.value.reduce((sum, c) => sum + (c.unreadCount || 0), 0)
          : prev.messages,
      inquiries: inquiries.status === 'fulfilled' && inquiries.value ? inquiries.value.total : prev.inquiries,
    }));
  }, [user, isSeller]);

  useEffect(() => {
    void refreshCounts();
  }, [refreshCounts]);
  usePolling(refreshCounts, COUNTS_POLL_MS, !!user);

  // Close the mobile drawer on navigation and when growing to desktop.
  useEffect(() => setMenuOpen(false), [location.pathname]);
  useEffect(() => {
    if (isDesktop) setMenuOpen(false);
  }, [isDesktop]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const setCount = useCallback((key: NavBadgeKey, value: number | ((prev: number) => number)) => {
    setCounts((prev) => ({ ...prev, [key]: Math.max(0, typeof value === 'function' ? value(prev[key]) : value) }));
  }, []);

  const context = useMemo<DashboardOutletContext>(
    () => ({ counts, refreshCounts: () => void refreshCounts(), setCount }),
    [counts, refreshCounts, setCount],
  );

  if (loading || !user) return <PageLoader />;

  const totalBadges = counts.messages + counts.notifications + counts.inquiries;

  return (
    <div className="dashboard">
      <div className="dashboard__mobile-bar">
        <Button
          variant="outline"
          size="sm"
          leftIcon="menu"
          aria-expanded={menuOpen}
          aria-controls={SIDEBAR_ID}
          onClick={() => setMenuOpen((o) => !o)}
        >
          Dashboard menu
          {totalBadges > 0 && <span className="dashboard__mobile-dot" aria-label={`${totalBadges} unread`} />}
        </Button>
      </div>
      {menuOpen && <div className="dashboard__scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />}
      <DashboardSidebar
        id={SIDEBAR_ID}
        user={user}
        counts={counts}
        open={menuOpen}
        onNavigate={() => setMenuOpen(false)}
      />
      <div className="dashboard__content">
        <Outlet context={context} />
      </div>
    </div>
  );
}
