import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import type { Notification, NotificationType } from '@shared/types';
import { api } from '@/api';
import { getErrorMessage, isAbortError } from '@/api/http';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useCompare } from '@/context/CompareContext';
import { useToast } from '@/context/ToastContext';
import { Avatar, Badge, Button, Drawer, Dropdown, Icon, IconButton, Spinner, type DropdownItem, type IconName } from '@/components/ui';
import { formatRelativeTime } from '@/utils/format';
import { ROLE_LABELS } from '@/utils/labels';
import { cn } from '@/utils/classNames';
import { ROUTES } from '@/routes';

interface NavItem {
  label: string;
  to: string;
  icon: IconName;
  /** Custom active check (e.g. Buy vs Rent both live on /search). */
  isActive?: (pathname: string, search: string) => boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    label: 'Buy',
    to: ROUTES.search({ listingType: 'sale' }),
    icon: 'home',
    isActive: (p, s) => p === '/search' && !s.includes('listingType=rent'),
  },
  {
    label: 'Rent',
    to: ROUTES.search({ listingType: 'rent' }),
    icon: 'building',
    isActive: (p, s) => p === '/search' && s.includes('listingType=rent'),
  },
  { label: 'Agents', to: ROUTES.agents, icon: 'user' },
  { label: 'Mortgage', to: ROUTES.mortgage, icon: 'calendar' },
];

const NOTIFICATION_ICONS: Record<NotificationType, IconName> = {
  inquiry: 'mail',
  appointment: 'calendar',
  message: 'chat',
  price_drop: 'chevron-down',
  saved_search: 'search',
  system: 'info',
};

const POLL_MS = 60_000;

/* -------------------------------------------------------------------------- */
/* Notifications bell                                                          */
/* -------------------------------------------------------------------------- */

function useNotifications(enabled: boolean) {
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(false);
  const controller = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    if (!enabled) return;
    controller.current?.abort();
    const c = new AbortController();
    controller.current = c;
    setLoading(true);
    try {
      const list = await api.notifications.list(c.signal);
      if (!c.signal.aborted) setItems(list);
    } catch (e) {
      if (!isAbortError(e)) {
        /* keep the previous list; the bell is non-critical */
      }
    } finally {
      if (!c.signal.aborted) setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setItems([]);
      return undefined;
    }
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      controller.current?.abort();
    };
  }, [enabled, load]);

  return { items, setItems, loading, reload: load };
}

function NotificationBell() {
  const navigate = useNavigate();
  const toast = useToast();
  const { items, setItems, loading, reload } = useNotifications(true);
  const unread = items.filter((n) => !n.read).length;
  const recent = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6);

  const markRead = async (n: Notification) => {
    if (n.read) return;
    setItems((list) => list.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    try {
      await api.notifications.markRead(n.id);
    } catch {
      setItems((list) => list.map((x) => (x.id === n.id ? { ...x, read: false } : x)));
    }
  };

  const markAll = async () => {
    const before = items;
    setItems((list) => list.map((x) => ({ ...x, read: true })));
    try {
      await api.notifications.markAllRead();
    } catch (e) {
      setItems(before);
      toast.error(getErrorMessage(e, 'Could not mark notifications as read.'));
    }
  };

  return (
    <Dropdown
      align="end"
      label="Notifications"
      panelClassName="notif-panel"
      onOpenChange={(open) => {
        if (open) void reload();
      }}
      trigger={({ open, triggerProps }) => (
        <IconButton
          icon="bell"
          label="Notifications"
          badge={unread}
          active={open}
          {...triggerProps}
          aria-pressed={undefined}
        />
      )}
    >
      {(close) => (
        <div className="notif-panel__inner">
          <div className="notif-panel__header">
            <span className="font-semibold">Notifications</span>
            {unread > 0 && (
              <button type="button" className="btn btn--link btn--sm" onClick={() => void markAll()}>
                Mark all read
              </button>
            )}
          </div>
          {loading && items.length === 0 ? (
            <div className="notif-panel__empty">
              <Spinner size="sm" label="Loading notifications" />
            </div>
          ) : recent.length === 0 ? (
            <div className="notif-panel__empty">
              <Icon name="bell" size={24} strokeWidth={1.5} />
              <span>You're all caught up.</span>
            </div>
          ) : (
            <ul className="notif-panel__list">
              {recent.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    className={cn('notif-item', { 'notif-item--unread': !n.read })}
                    onClick={() => {
                      void markRead(n);
                      close();
                      if (n.link && n.link.startsWith('/')) navigate(n.link);
                      else navigate(ROUTES.notifications);
                    }}
                  >
                    <span className="notif-item__icon" aria-hidden="true">
                      <Icon name={NOTIFICATION_ICONS[n.type] ?? 'info'} size={16} />
                    </span>
                    <span className="notif-item__text">
                      <span className="notif-item__title">{n.title}</span>
                      <span className="notif-item__body line-clamp-2">{n.body}</span>
                      <span className="notif-item__time">{formatRelativeTime(n.createdAt)}</span>
                    </span>
                    {!n.read && <span className="notif-item__dot" aria-label="Unread" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="notif-panel__footer">
            <Link to={ROUTES.notifications} className="btn btn--ghost btn--sm btn--block" onClick={close}>
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </Dropdown>
  );
}

/* -------------------------------------------------------------------------- */
/* Header                                                                      */
/* -------------------------------------------------------------------------- */

function useAccountItems(onLogout: () => void): DropdownItem[] {
  const { user, hasRole } = useAuth();
  if (!user) return [];
  const items: DropdownItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: 'home', to: ROUTES.dashboard },
    { id: 'favorites', label: 'Favorites', icon: 'heart', to: ROUTES.favorites },
    { id: 'messages', label: 'Messages', icon: 'chat', to: ROUTES.messages },
    { id: 'appointments', label: 'Appointments', icon: 'calendar', to: ROUTES.appointments },
  ];
  if (hasRole('agent', 'admin')) {
    items.push({ id: 'listings', label: 'My listings', icon: 'building', to: ROUTES.listings });
  }
  items.push({ id: 'saved', label: 'Saved searches', icon: 'search', to: ROUTES.savedSearches });
  if (hasRole('admin')) items.push({ id: 'admin', label: 'Admin', icon: 'settings', to: ROUTES.admin });
  items.push(
    { id: 'settings', label: 'Settings', icon: 'settings', to: ROUTES.settings },
    { id: 'div', label: '', divider: true },
    { id: 'logout', label: 'Sign out', icon: 'logout', danger: true, onSelect: onLogout },
  );
  return items;
}

export function Header() {
  const { user, isAuthenticated, loading, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const compare = useCompare();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // Close the mobile menu on navigation.
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleLogout = useCallback(async () => {
    await logout();
    toast.success('You have been signed out.');
    navigate(ROUTES.home);
  }, [logout, navigate, toast]);

  const accountItems = useAccountItems(() => void handleLogout());
  const loginHref = ROUTES.login(
    location.pathname.startsWith('/login') ? undefined : `${location.pathname}${location.search}`,
  );
  const themeLabel = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';

  const navLinks = (variant: 'desktop' | 'mobile') =>
    NAV_ITEMS.map((item) => (
      <NavLink
        key={item.label}
        to={item.to}
        className={({ isActive }) => {
          const active = item.isActive ? item.isActive(location.pathname, location.search) : isActive;
          return cn(variant === 'desktop' ? 'header__link' : 'mobile-nav__link', { 'is-active': active });
        }}
      >
        {variant === 'mobile' && <Icon name={item.icon} size={18} />}
        {item.label}
      </NavLink>
    ));

  return (
    <header className={cn('header', { 'header--scrolled': scrolled })}>
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <div className="header__inner container">
        <IconButton
          icon="menu"
          label="Open menu"
          className="header__menu-btn show-mobile"
          onClick={() => setMobileOpen(true)}
          aria-expanded={mobileOpen}
        />

        <Link to={ROUTES.home} className="header__brand" aria-label="EstateHub home">
          <span className="header__logo" aria-hidden="true">
            <Icon name="home" size={22} />
          </span>
          <span className="header__brand-name">EstateHub</span>
        </Link>

        <nav className="header__nav hide-mobile" aria-label="Main">
          {navLinks('desktop')}
        </nav>

        <div className="header__actions">
          {compare.ids.length > 0 && (
            <Link to={ROUTES.compare} className="header__compare hide-mobile" aria-label={`Compare ${compare.ids.length} properties`}>
              <Icon name="compare" size={18} />
              <span>Compare</span>
              <Badge variant="primary" size="sm">
                {compare.ids.length}
              </Badge>
            </Link>
          )}

          <IconButton icon={theme === 'dark' ? 'sun' : 'moon'} label={themeLabel} onClick={toggleTheme} />

          {loading ? (
            <Spinner size="sm" label="Loading account" />
          ) : isAuthenticated && user ? (
            <>
              <NotificationBell />
              <Dropdown
                align="end"
                items={accountItems}
                label="Account"
                header={
                  <div className="account-menu__header">
                    <span className="account-menu__name">{user.name}</span>
                    <span className="account-menu__meta">
                      {user.email} · {ROLE_LABELS[user.role]}
                    </span>
                  </div>
                }
                trigger={({ triggerProps }) => (
                  <button type="button" className="header__account" {...triggerProps} aria-label={`Account menu for ${user.name}`}>
                    <Avatar src={user.avatarUrl} name={user.name} size="sm" />
                    <Icon name="chevron-down" size={16} className="hide-mobile" />
                  </button>
                )}
              />
            </>
          ) : (
            <>
              <Button to={loginHref} variant="ghost" size="sm" className="hide-mobile">
                Sign in
              </Button>
              <Button to={ROUTES.register} size="sm">
                Sign up
              </Button>
            </>
          )}
        </div>
      </div>

      <Drawer open={mobileOpen} onClose={() => setMobileOpen(false)} side="left" title="EstateHub" width={300}>
        <nav className="mobile-nav" aria-label="Mobile">
          {navLinks('mobile')}
          <NavLink to={ROUTES.compare} className={({ isActive }) => cn('mobile-nav__link', { 'is-active': isActive })}>
            <Icon name="compare" size={18} />
            Compare
            {compare.ids.length > 0 && (
              <Badge variant="primary" size="sm">
                {compare.ids.length}
              </Badge>
            )}
          </NavLink>
          {isAuthenticated && user ? (
            <>
              <div className="mobile-nav__divider" role="separator" />
              <div className="mobile-nav__user">
                <Avatar src={user.avatarUrl} name={user.name} size="md" />
                <div>
                  <div className="font-semibold">{user.name}</div>
                  <div className="text-sm text-muted">{ROLE_LABELS[user.role]}</div>
                </div>
              </div>
              {accountItems
                .filter((i) => !i.divider && i.to)
                .map((i) => (
                  <NavLink
                    key={i.id}
                    to={i.to!}
                    end={i.to === ROUTES.dashboard}
                    className={({ isActive }) => cn('mobile-nav__link', { 'is-active': isActive })}
                  >
                    {i.icon && <Icon name={i.icon} size={18} />}
                    {i.label}
                  </NavLink>
                ))}
              <button type="button" className="mobile-nav__link mobile-nav__link--danger" onClick={() => void handleLogout()}>
                <Icon name="logout" size={18} />
                Sign out
              </button>
            </>
          ) : (
            <div className="mobile-nav__auth">
              <Button to={loginHref} variant="outline" fullWidth>
                Sign in
              </Button>
              <Button to={ROUTES.register} fullWidth>
                Create account
              </Button>
            </div>
          )}
        </nav>
      </Drawer>
    </header>
  );
}
