import {
  Component,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ErrorInfo,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/utils/classNames';
import { getPaginationRange } from '@/hooks/usePagination';
import { useOnClickOutside } from '@/hooks/useOnClickOutside';
import { Icon, type IconName } from './Icon';

/* -------------------------------------------------------------------------- */
/* Tabs                                                                       */
/* -------------------------------------------------------------------------- */

export interface TabItem {
  id: string;
  label: ReactNode;
  badge?: ReactNode;
  disabled?: boolean;
  content?: ReactNode;
}

export interface TabsProps {
  items: TabItem[];
  value: string;
  onChange: (id: string) => void;
  variant?: 'line' | 'pill';
  ariaLabel?: string;
  className?: string;
  /** Stretch tabs to fill the row. */
  fitted?: boolean;
}

export function Tabs({ items, value, onChange, variant = 'line', ariaLabel, className, fitted }: TabsProps) {
  const baseId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const active = items.find((t) => t.id === value);
  const hasPanels = items.some((t) => t.content !== undefined);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const enabled = items.filter((t) => !t.disabled);
    const index = enabled.findIndex((t) => t.id === value);
    let next: TabItem | undefined;
    if (e.key === 'ArrowRight') next = enabled[(index + 1) % enabled.length];
    else if (e.key === 'ArrowLeft') next = enabled[(index - 1 + enabled.length) % enabled.length];
    else if (e.key === 'Home') next = enabled[0];
    else if (e.key === 'End') next = enabled[enabled.length - 1];
    if (!next) return;
    e.preventDefault();
    onChange(next.id);
    const target = next.id;
    Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? [])
      .find((el) => el.dataset.tabId === target)
      ?.focus();
  };

  return (
    <div className={cn('tabs', `tabs--${variant}`, { 'tabs--fitted': fitted }, className)}>
      <div ref={listRef} role="tablist" aria-label={ariaLabel} className="tabs__list" onKeyDown={onKeyDown}>
        {items.map((t) => {
          const selected = t.id === value;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`${baseId}-tab-${t.id}`}
              data-tab-id={t.id}
              aria-selected={selected}
              aria-controls={hasPanels ? `${baseId}-panel-${t.id}` : undefined}
              tabIndex={selected ? 0 : -1}
              disabled={t.disabled}
              className={cn('tabs__tab', { 'tabs__tab--active': selected })}
              onClick={() => onChange(t.id)}
            >
              <span>{t.label}</span>
              {t.badge != null && t.badge !== false && <span className="tabs__badge">{t.badge}</span>}
            </button>
          );
        })}
      </div>
      {hasPanels && active && (
        <div
          role="tabpanel"
          id={`${baseId}-panel-${active.id}`}
          aria-labelledby={`${baseId}-tab-${active.id}`}
          tabIndex={0}
          className="tabs__panel"
        >
          {active.content}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Pagination                                                                 */
/* -------------------------------------------------------------------------- */

export interface PaginationProps {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
  siblingCount?: number;
  className?: string;
  ariaLabel?: string;
}

export function Pagination({ page, totalPages, onChange, siblingCount = 1, className, ariaLabel = 'Pagination' }: PaginationProps) {
  if (!Number.isFinite(totalPages) || totalPages <= 1) return null;
  const current = Math.min(Math.max(1, page), totalPages);
  const items = getPaginationRange(current, totalPages, siblingCount);
  const go = (p: number) => {
    if (p >= 1 && p <= totalPages && p !== current) onChange(p);
  };

  return (
    <nav className={cn('pagination', className)} aria-label={ariaLabel}>
      <button
        type="button"
        className="pagination__btn pagination__btn--nav"
        onClick={() => go(current - 1)}
        disabled={current <= 1}
        aria-label="Previous page"
      >
        <Icon name="chevron-left" size={18} />
        <span className="hide-mobile">Prev</span>
      </button>
      <ul className="pagination__list">
        {items.map((item, i) =>
          item === 'ellipsis' ? (
            <li key={`e${i}`} className="pagination__ellipsis" aria-hidden="true">
              …
            </li>
          ) : (
            <li key={item}>
              <button
                type="button"
                className={cn('pagination__btn', { 'pagination__btn--active': item === current })}
                aria-current={item === current ? 'page' : undefined}
                aria-label={`Page ${item}`}
                onClick={() => go(item)}
              >
                {item}
              </button>
            </li>
          ),
        )}
      </ul>
      <button
        type="button"
        className="pagination__btn pagination__btn--nav"
        onClick={() => go(current + 1)}
        disabled={current >= totalPages}
        aria-label="Next page"
      >
        <span className="hide-mobile">Next</span>
        <Icon name="chevron-right" size={18} />
      </button>
    </nav>
  );
}

/* -------------------------------------------------------------------------- */
/* Dropdown                                                                   */
/* -------------------------------------------------------------------------- */

export interface DropdownItem {
  id: string;
  label: ReactNode;
  icon?: IconName;
  onSelect?: () => void;
  to?: string;
  danger?: boolean;
  divider?: boolean;
  disabled?: boolean;
}

export interface DropdownTriggerProps {
  open: boolean;
  toggle: () => void;
  /** Spread onto your trigger button for correct ARIA wiring. */
  triggerProps: {
    'aria-haspopup': 'menu' | 'dialog';
    'aria-expanded': boolean;
    'aria-controls': string;
    id: string;
    onClick: () => void;
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
  };
}

export interface DropdownProps {
  trigger: ((props: DropdownTriggerProps) => ReactNode) | ReactNode;
  items?: DropdownItem[];
  align?: 'start' | 'end';
  header?: ReactNode;
  /** Custom panel content (rendered after items). With children and no items, the panel is a dialog. */
  children?: ReactNode | ((close: () => void) => ReactNode);
  className?: string;
  panelClassName?: string;
  /** Accessible name for the menu. */
  label?: string;
  onOpenChange?: (open: boolean) => void;
}

export function Dropdown({
  trigger,
  items = [],
  align = 'start',
  header,
  children,
  className,
  panelClassName,
  label,
  onOpenChange,
}: DropdownProps) {
  const id = useId();
  const [open, setOpenState] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const isMenu = items.length > 0;

  const setOpen = useCallback(
    (next: boolean) => {
      setOpenState(next);
      onOpenChange?.(next);
    },
    [onOpenChange],
  );
  const close = useCallback(() => setOpen(false), [setOpen]);
  const toggle = useCallback(() => setOpen(!open), [open, setOpen]);

  useOnClickOutside(rootRef, close, open);

  const focusItem = (index: number) => {
    const nodes = panelRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])');
    if (!nodes || nodes.length === 0) return;
    const i = ((index % nodes.length) + nodes.length) % nodes.length;
    nodes[i].focus();
  };

  useEffect(() => {
    if (!open) return undefined;
    const raf = window.requestAnimationFrame(() => {
      if (isMenu) focusItem(0);
    });
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        close();
        document.getElementById(`${id}-trigger`)?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const onTriggerKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowDown' && !open) {
      e.preventDefault();
      setOpen(true);
    }
  };

  const onMenuKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!isMenu) return;
    const nodes = Array.from(
      panelRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])') ?? [],
    );
    const current = nodes.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      focusItem(current + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusItem(current - 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      focusItem(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      focusItem(nodes.length - 1);
    } else if (e.key === 'Tab') {
      close();
    }
  };

  const triggerProps: DropdownTriggerProps['triggerProps'] = {
    'aria-haspopup': isMenu ? 'menu' : 'dialog',
    'aria-expanded': open,
    'aria-controls': `${id}-panel`,
    id: `${id}-trigger`,
    onClick: toggle,
    onKeyDown: onTriggerKeyDown,
  };

  const renderedTrigger =
    typeof trigger === 'function' ? (
      trigger({ open, toggle, triggerProps })
    ) : (
      <button type="button" className="dropdown__trigger" {...triggerProps}>
        {trigger}
      </button>
    );

  const select = (item: DropdownItem) => {
    if (item.disabled) return;
    item.onSelect?.();
    close();
  };

  return (
    <div ref={rootRef} className={cn('dropdown', { 'is-open': open }, className)}>
      {renderedTrigger}
      {open && (
        <div
          ref={panelRef}
          id={`${id}-panel`}
          role={isMenu ? 'menu' : 'dialog'}
          aria-label={label}
          aria-labelledby={label ? undefined : `${id}-trigger`}
          className={cn('dropdown__panel', `dropdown__panel--${align}`, panelClassName)}
          onKeyDown={onMenuKeyDown}
        >
          {header && <div className="dropdown__header">{header}</div>}
          {items.map((item) => {
            if (item.divider) return <div key={item.id} className="dropdown__divider" role="separator" />;
            const cls = cn('dropdown__item', { 'dropdown__item--danger': item.danger, 'is-disabled': item.disabled });
            const inner = (
              <>
                {item.icon && <Icon name={item.icon} size={16} />}
                <span>{item.label}</span>
              </>
            );
            return item.to && !item.disabled ? (
              <Link key={item.id} to={item.to} role="menuitem" tabIndex={-1} className={cls} onClick={() => select(item)}>
                {inner}
              </Link>
            ) : (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                tabIndex={-1}
                aria-disabled={item.disabled || undefined}
                className={cls}
                onClick={() => select(item)}
              >
                {inner}
              </button>
            );
          })}
          {typeof children === 'function' ? children(close) : children}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* ErrorBoundary                                                              */
/* -------------------------------------------------------------------------- */

export interface ErrorBoundaryProps {
  fallback?: ReactNode | ((error: Error, reset: () => void) => ReactNode);
  /** When any value changes (shallow), a caught error is cleared. Pass e.g. [location.pathname]. */
  resetKeys?: unknown[];
  onError?: (error: Error, info: ErrorInfo) => void;
  children?: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

const keysChanged = (a: unknown[] = [], b: unknown[] = []) =>
  a.length !== b.length || a.some((v, i) => !Object.is(v, b[i]));

/** True for the error thrown when a lazy chunk fails to load (stale deploy / offline). */
export function isChunkLoadError(error: Error): boolean {
  return /Loading chunk|dynamically imported module|Importing a module script failed|Failed to fetch dynamically/i.test(
    error.message,
  );
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    this.props.onError?.(error, info);
    if (import.meta.env?.DEV) {
      // eslint-disable-next-line no-console
      console.error('[ErrorBoundary]', error, info.componentStack);
    }
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.error && keysChanged(prevProps.resetKeys, this.props.resetKeys)) {
      this.reset();
    }
  }

  reset = () => {
    this.setState({ error: null });
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const { fallback } = this.props;
    if (typeof fallback === 'function') return fallback(error, this.reset);
    if (fallback !== undefined) return fallback;
    return <DefaultErrorFallback error={error} reset={this.reset} />;
  }
}

export function DefaultErrorFallback({ error, reset }: { error: Error; reset: () => void }) {
  const chunk = isChunkLoadError(error);
  return (
    <div className="error-fallback" role="alert">
      <span className="empty-state__icon" aria-hidden="true">
        <Icon name="alert" size={40} strokeWidth={1.5} />
      </span>
      <h2 className="empty-state__title">{chunk ? 'A new version is available' : 'Something went wrong'}</h2>
      <p className="empty-state__description">
        {chunk
          ? 'Part of the app failed to load, probably because it was just updated. Reload to get the latest version.'
          : 'An unexpected error occurred while showing this page. You can try again, or head back home.'}
      </p>
      {import.meta.env?.DEV && !chunk && <pre className="error-fallback__details">{error.message}</pre>}
      <div className="cluster" style={{ justifyContent: 'center' }}>
        {chunk ? (
          <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
            Reload page
          </button>
        ) : (
          <button type="button" className="btn btn--primary" onClick={reset}>
            Try again
          </button>
        )}
        <Link to="/" className="btn btn--outline" onClick={reset}>
          Go home
        </Link>
      </div>
    </div>
  );
}
