import type { UserRole } from '@shared/types';
import type { IconName } from '@/components/ui';

export type NavBadgeKey = 'messages' | 'notifications' | 'inquiries';

export interface DashboardNavItem {
  id: string;
  label: string;
  to: string;
  icon: IconName;
  /** Roles that see this item. */
  roles: UserRole[];
  /** Match only the exact path (for the index route). */
  end?: boolean;
  badge?: NavBadgeKey;
}

export interface DashboardNavSection {
  id: string;
  label: string;
  items: DashboardNavItem[];
}

const ALL: UserRole[] = ['buyer', 'agent', 'admin'];
const SELLERS: UserRole[] = ['agent', 'admin'];

export const DASHBOARD_NAV: DashboardNavSection[] = [
  {
    id: 'main',
    label: 'Overview',
    items: [
      { id: 'overview', label: 'Overview', to: '/dashboard', icon: 'home', roles: ALL, end: true },
      { id: 'notifications', label: 'Notifications', to: '/dashboard/notifications', icon: 'bell', roles: ALL, badge: 'notifications' },
      { id: 'messages', label: 'Messages', to: '/dashboard/messages', icon: 'chat', roles: ALL, badge: 'messages' },
      { id: 'appointments', label: 'Appointments', to: '/dashboard/appointments', icon: 'calendar', roles: ALL },
    ],
  },
  {
    id: 'selling',
    label: 'Selling',
    items: [
      { id: 'listings', label: 'My listings', to: '/dashboard/listings', icon: 'building', roles: SELLERS },
      { id: 'new-listing', label: 'New listing', to: '/dashboard/listings/new', icon: 'plus', roles: SELLERS, end: true },
      { id: 'inquiries', label: 'Inquiries', to: '/dashboard/inquiries', icon: 'mail', roles: SELLERS, badge: 'inquiries' },
    ],
  },
  {
    id: 'buying',
    label: 'Buying',
    items: [
      { id: 'favorites', label: 'Favorites', to: '/favorites', icon: 'heart', roles: ['buyer', 'admin'] },
      { id: 'saved-searches', label: 'Saved searches', to: '/dashboard/saved-searches', icon: 'search', roles: ALL },
    ],
  },
  {
    id: 'account',
    label: 'Account',
    items: [
      { id: 'settings', label: 'Settings', to: '/dashboard/settings', icon: 'settings', roles: ALL },
      { id: 'admin', label: 'Admin console', to: '/admin', icon: 'user', roles: ['admin'] },
    ],
  },
];

/** Navigation sections visible to a role; empty sections are dropped. */
export function navForRole(role: UserRole): DashboardNavSection[] {
  return DASHBOARD_NAV.map((section) => ({
    ...section,
    items: section.items.filter((item) => item.roles.includes(role)),
  })).filter((section) => section.items.length > 0);
}
