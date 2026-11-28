import {
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/utils/classNames';
import { IconButton } from './Button';

/* -------------------------------------------------------------------------- */
/* Shared helpers: focus trap, scroll lock, escape stack                      */
/* -------------------------------------------------------------------------- */

const FOCUSABLE = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export function getFocusable(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true' && el.tabIndex !== -1,
  );
}

/** Stack of open dialogs so Escape / Tab only affect the top-most one. */
const dialogStack: Array<RefObject<HTMLElement>> = [];
let scrollLocks = 0;
let savedOverflow = '';
let savedPaddingRight = '';

function lockScroll() {
  if (typeof document === 'undefined') return;
  if (scrollLocks === 0) {
    const body = document.body;
    savedOverflow = body.style.overflow;
    savedPaddingRight = body.style.paddingRight;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
    body.style.overflow = 'hidden';
  }
  scrollLocks += 1;
}

function unlockScroll() {
  if (typeof document === 'undefined') return;
  scrollLocks = Math.max(0, scrollLocks - 1);
  if (scrollLocks === 0) {
    document.body.style.overflow = savedOverflow;
    document.body.style.paddingRight = savedPaddingRight;
  }
}

/**
 * While `active`: traps Tab inside `ref`, closes on Escape (top-most dialog only), locks body
 * scroll, focuses the first focusable (or `initialFocus`) and restores focus on deactivate.
 */
export function useDialogBehavior(
  ref: RefObject<HTMLElement>,
  active: boolean,
  onClose: () => void,
  initialFocus?: RefObject<HTMLElement>,
) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!active) return undefined;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    dialogStack.push(ref);
    lockScroll();

    const focusFrame = window.requestAnimationFrame(() => {
      const root = ref.current;
      if (!root) return;
      // Prefer the first real control over the header close button.
      const focusable = getFocusable(root);
      const target =
        initialFocus?.current ?? focusable.find((el) => !el.hasAttribute('data-dialog-close')) ?? focusable[0] ?? root;
      target.focus({ preventScroll: true });
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (dialogStack[dialogStack.length - 1] !== ref) return;
      const root = ref.current;
      if (!root) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = getFocusable(root);
      if (items.length === 0) {
        e.preventDefault();
        root.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement as HTMLElement | null;
      if (e.shiftKey && (current === first || !root.contains(current))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (current === last || !root.contains(current))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener('keydown', onKeyDown);
      const idx = dialogStack.lastIndexOf(ref);
      if (idx >= 0) dialogStack.splice(idx, 1);
      unlockScroll();
      if (previouslyFocused && typeof previouslyFocused.focus === 'function' && document.contains(previouslyFocused)) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
}

/** Keeps a component mounted for `ms` after `open` turns false so exit animations can run. */
function usePresence(open: boolean, ms = 200): { mounted: boolean; visible: boolean } {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(open);
  useEffect(() => {
    if (open) {
      setMounted(true);
      const raf = window.requestAnimationFrame(() => setVisible(true));
      return () => window.cancelAnimationFrame(raf);
    }
    setVisible(false);
    const reduced =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || ms <= 0) {
      setMounted(false);
      return undefined;
    }
    const t = window.setTimeout(() => setMounted(false), ms);
    return () => window.clearTimeout(t);
  }, [open, ms]);
  return { mounted, visible };
}

function Portal({ children }: { children: ReactNode }) {
  if (typeof document === 'undefined') return null;
  return createPortal(children, document.body);
}

/* -------------------------------------------------------------------------- */
/* Modal                                                                      */
/* -------------------------------------------------------------------------- */

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  footer?: ReactNode;
  closeOnOverlayClick?: boolean;
  /** Hide the X button (Escape still closes). */
  hideCloseButton?: boolean;
  initialFocus?: RefObject<HTMLElement>;
  className?: string;
  children?: ReactNode;
  /** Accessible name when no visible title is given. */
  ariaLabel?: string;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  size = 'md',
  footer,
  closeOnOverlayClick = true,
  hideCloseButton,
  initialFocus,
  className,
  children,
  ariaLabel,
}: ModalProps) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const { mounted, visible } = usePresence(open);
  useDialogBehavior(ref, open, onClose, initialFocus);

  // Only treat clicks that both start and end on the overlay as "outside" (text selection drags).
  const downOnOverlay = useRef(false);

  if (!mounted) return null;
  return (
    <Portal>
      <div
        className={cn('modal-overlay', { 'is-open': visible })}
        onMouseDown={(e) => {
          downOnOverlay.current = e.target === e.currentTarget;
        }}
        onClick={(e: MouseEvent) => {
          if (closeOnOverlayClick && downOnOverlay.current && e.target === e.currentTarget) onClose();
          downOnOverlay.current = false;
        }}
      >
        <div
          ref={ref}
          role="dialog"
          aria-modal="true"
          aria-labelledby={title ? `${id}-title` : undefined}
          aria-label={!title ? ariaLabel : undefined}
          aria-describedby={description ? `${id}-desc` : undefined}
          tabIndex={-1}
          className={cn('modal', `modal--${size}`, className)}
        >
          {(title || !hideCloseButton) && (
            <div className="modal__header">
              <div className="modal__heading">
                {title && (
                  <h2 className="modal__title" id={`${id}-title`}>
                    {title}
                  </h2>
                )}
                {description && (
                  <p className="modal__description" id={`${id}-desc`}>
                    {description}
                  </p>
                )}
              </div>
              {!hideCloseButton && (
                <IconButton
                  icon="close"
                  label="Close dialog"
                  size="sm"
                  className="modal__close"
                  onClick={onClose}
                  data-dialog-close=""
                />
              )}
            </div>
          )}
          <div className="modal__body">{children}</div>
          {footer && <div className="modal__footer">{footer}</div>}
        </div>
      </div>
    </Portal>
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  title: ReactNode;
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Small yes/no modal for destructive actions. */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger,
  loading,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={loading ? () => undefined : onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={cn('btn', danger ? 'btn--danger' : 'btn--primary', { 'btn--loading': loading })}
            onClick={onConfirm}
            disabled={loading}
            aria-busy={loading || undefined}
          >
            {loading && <span className="spinner spinner--sm btn__spinner" aria-hidden="true" />}
            <span className="btn__label">{confirmLabel}</span>
          </button>
        </>
      }
    >
      {message && <p className="text-muted">{message}</p>}
    </Modal>
  );
}

/* -------------------------------------------------------------------------- */
/* Drawer                                                                     */
/* -------------------------------------------------------------------------- */

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  side?: 'left' | 'right';
  footer?: ReactNode;
  /** CSS width, e.g. 360 or "28rem". Capped at the viewport width. */
  width?: number | string;
  className?: string;
  children?: ReactNode;
  ariaLabel?: string;
}

export function Drawer({ open, onClose, title, side = 'right', footer, width, className, children, ariaLabel }: DrawerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const { mounted, visible } = usePresence(open, 250);
  useDialogBehavior(ref, open, onClose);

  if (!mounted) return null;
  const style: CSSProperties | undefined =
    width != null ? { width: typeof width === 'number' ? `${width}px` : width } : undefined;
  return (
    <Portal>
      <div className={cn('drawer-overlay', { 'is-open': visible })} onClick={onClose} aria-hidden="true" />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? `${id}-title` : undefined}
        aria-label={!title ? ariaLabel : undefined}
        tabIndex={-1}
        className={cn('drawer', `drawer--${side}`, { 'is-open': visible }, className)}
        style={style}
      >
        <div className="drawer__header">
          {title ? (
            <h2 className="drawer__title" id={`${id}-title`}>
              {title}
            </h2>
          ) : (
            <span />
          )}
          <IconButton icon="close" label="Close panel" size="sm" onClick={onClose} data-dialog-close="" />
        </div>
        <div className="drawer__body">{children}</div>
        {footer && <div className="drawer__footer">{footer}</div>}
      </div>
    </Portal>
  );
}

/* -------------------------------------------------------------------------- */
/* Tooltip                                                                    */
/* -------------------------------------------------------------------------- */

export type Placement = 'top' | 'bottom' | 'left' | 'right';

export interface TooltipProps {
  content: ReactNode;
  placement?: Placement;
  /** Delay before showing, ms. */
  delay?: number;
  disabled?: boolean;
  children: ReactElement;
}

const GAP = 8;

function positionFor(trigger: DOMRect, tip: DOMRect, placement: Placement): { top: number; left: number; placement: Placement } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const fits: Record<Placement, boolean> = {
    top: trigger.top - tip.height - GAP >= 0,
    bottom: trigger.bottom + tip.height + GAP <= vh,
    left: trigger.left - tip.width - GAP >= 0,
    right: trigger.right + tip.width + GAP <= vw,
  };
  const opposite: Record<Placement, Placement> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
  const final = fits[placement] || !fits[opposite[placement]] ? placement : opposite[placement];
  let top = 0;
  let left = 0;
  if (final === 'top' || final === 'bottom') {
    top = final === 'top' ? trigger.top - tip.height - GAP : trigger.bottom + GAP;
    left = trigger.left + trigger.width / 2 - tip.width / 2;
  } else {
    left = final === 'left' ? trigger.left - tip.width - GAP : trigger.right + GAP;
    top = trigger.top + trigger.height / 2 - tip.height / 2;
  }
  left = Math.min(Math.max(4, left), vw - tip.width - 4);
  top = Math.min(Math.max(4, top), vh - tip.height - 4);
  return { top, left, placement: final };
}

type TriggerProps = {
  onMouseEnter?: (e: unknown) => void;
  onMouseLeave?: (e: unknown) => void;
  onFocus?: (e: unknown) => void;
  onBlur?: (e: unknown) => void;
  'aria-describedby'?: string;
};

export function Tooltip({ content, placement = 'top', delay = 300, disabled, children }: TooltipProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; placement: Placement } | null>(null);
  const anchorRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number>();

  const show = () => {
    if (disabled || content == null || content === '') return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(true), delay);
  };
  const hide = () => {
    window.clearTimeout(timer.current);
    setOpen(false);
    setPos(null);
  };

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hide();
    };
    const onScroll = () => hide();
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !anchorRef.current || !tipRef.current) return;
    const triggerEl = (anchorRef.current.firstElementChild as HTMLElement | null) ?? anchorRef.current;
    setPos(positionFor(triggerEl.getBoundingClientRect(), tipRef.current.getBoundingClientRect(), placement));
  }, [open, placement, content]);

  if (!isValidElement(children)) return children;
  const childProps = children.props as TriggerProps;
  const trigger = cloneElement(children as ReactElement<TriggerProps>, {
    onMouseEnter: (e: unknown) => {
      childProps.onMouseEnter?.(e);
      show();
    },
    onMouseLeave: (e: unknown) => {
      childProps.onMouseLeave?.(e);
      hide();
    },
    onFocus: (e: unknown) => {
      childProps.onFocus?.(e);
      show();
    },
    onBlur: (e: unknown) => {
      childProps.onBlur?.(e);
      hide();
    },
    'aria-describedby': open
      ? [childProps['aria-describedby'], `${id}-tip`].filter(Boolean).join(' ')
      : childProps['aria-describedby'],
  });

  return (
    <span ref={anchorRef} className="tooltip-anchor">
      {trigger}
      {open && (
        <Portal>
          <div
            ref={tipRef}
            id={`${id}-tip`}
            role="tooltip"
            className={cn('tooltip', `tooltip--${pos?.placement ?? placement}`, { 'is-positioned': Boolean(pos) })}
            style={pos ? { top: pos.top, left: pos.left } : { top: -9999, left: -9999 }}
          >
            {content}
          </div>
        </Portal>
      )}
    </span>
  );
}
