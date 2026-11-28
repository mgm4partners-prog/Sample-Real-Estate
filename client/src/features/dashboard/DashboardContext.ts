import { useOutletContext } from 'react-router-dom';
import type { NavBadgeKey } from './navItems';

export type DashboardCounts = Record<NavBadgeKey, number>;

/** Value passed by DashboardLayout to its child routes through `<Outlet context>`. */
export interface DashboardOutletContext {
  counts: DashboardCounts;
  /** Re-fetch badge counts (e.g. after reading messages or notifications). */
  refreshCounts: () => void;
  /** Locally adjust a badge without a round-trip. */
  setCount: (key: NavBadgeKey, value: number | ((prev: number) => number)) => void;
}

const NOOP_CONTEXT: DashboardOutletContext = {
  counts: { messages: 0, notifications: 0, inquiries: 0 },
  refreshCounts: () => undefined,
  setCount: () => undefined,
};

/** Access dashboard badge counts; safe to call from pages rendered outside the dashboard layout. */
export function useDashboard(): DashboardOutletContext {
  const ctx = useOutletContext<DashboardOutletContext | undefined>();
  return ctx ?? NOOP_CONTEXT;
}
