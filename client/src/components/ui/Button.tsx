import { forwardRef, type ButtonHTMLAttributes, type MouseEvent, type ReactNode, type Ref } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/utils/classNames';
import { Icon, renderIcon, type IconName } from './Icon';
import { Spinner } from './Spinner';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'link';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  leftIcon?: IconName | ReactNode;
  rightIcon?: IconName | ReactNode;
  /** Renders a react-router <Link>. */
  to?: string;
  /** Renders a plain <a>. External links (http...) open in a new tab unless `target` is set. */
  href?: string;
  target?: string;
  rel?: string;
  /** Router state passed with `to`. */
  state?: unknown;
  replace?: boolean;
}

const ICON_SIZE: Record<ButtonSize, number> = { sm: 16, md: 18, lg: 20 };

export const Button = forwardRef<HTMLButtonElement | HTMLAnchorElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    fullWidth = false,
    leftIcon,
    rightIcon,
    to,
    href,
    target,
    rel,
    state,
    replace,
    className,
    children,
    disabled,
    type = 'button',
    onClick,
    ...rest
  },
  ref,
) {
  const isDisabled = disabled || loading;
  const classes = cn(
    'btn',
    `btn--${variant}`,
    size !== 'md' && `btn--${size}`,
    { 'btn--block': fullWidth, 'btn--loading': loading, 'btn--disabled': isDisabled },
    className,
  );
  const iconSize = ICON_SIZE[size];

  const content = (
    <>
      {loading ? (
        <Spinner size="sm" className="btn__spinner" />
      ) : (
        leftIcon != null && <span className="btn__icon">{renderIcon(leftIcon, iconSize)}</span>
      )}
      {children != null && children !== false && <span className="btn__label">{children}</span>}
      {rightIcon != null && <span className="btn__icon">{renderIcon(rightIcon, iconSize)}</span>}
    </>
  );

  if (to !== undefined || href !== undefined) {
    const anchorProps = {
      className: classes,
      'aria-disabled': isDisabled || undefined,
      tabIndex: isDisabled ? -1 : undefined,
      title: rest.title,
      id: rest.id,
      'aria-label': rest['aria-label'],
      'aria-current': rest['aria-current'],
      onClick: (e: MouseEvent<HTMLAnchorElement>) => {
        if (isDisabled) {
          e.preventDefault();
          return;
        }
        onClick?.(e as unknown as MouseEvent<HTMLButtonElement>);
      },
    };
    if (to !== undefined) {
      return (
        <Link ref={ref as Ref<HTMLAnchorElement>} to={to} state={state} replace={replace} target={target} rel={rel} {...anchorProps}>
          {content}
        </Link>
      );
    }
    const external = /^https?:\/\//i.test(href ?? '');
    const finalTarget = target ?? (external ? '_blank' : undefined);
    return (
      <a
        ref={ref as Ref<HTMLAnchorElement>}
        href={isDisabled ? undefined : href}
        target={finalTarget}
        rel={rel ?? (finalTarget === '_blank' ? 'noopener noreferrer' : undefined)}
        {...anchorProps}
      >
        {content}
      </a>
    );
  }

  return (
    <button
      ref={ref as Ref<HTMLButtonElement>}
      type={type}
      className={classes}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      onClick={onClick}
      {...rest}
    >
      {content}
    </button>
  );
});

export type IconButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: IconName;
  /** Accessible name; also used as the native tooltip. */
  label: string;
  variant?: IconButtonVariant;
  size?: ButtonSize;
  /** Numeric badge (e.g. unread count). Hidden when 0 or undefined; shows "99+" above 99. */
  badge?: number;
  /** Pressed/toggled state; sets aria-pressed. */
  active?: boolean;
  loading?: boolean;
}

const ICON_BUTTON_SIZE: Record<ButtonSize, number> = { sm: 16, md: 20, lg: 22 };

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon, label, variant = 'ghost', size = 'md', badge, active, loading, className, type = 'button', disabled, title, ...rest },
  ref,
) {
  const showBadge = typeof badge === 'number' && badge > 0;
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'icon-btn',
        `icon-btn--${variant}`,
        `icon-btn--${size}`,
        { 'icon-btn--active': active },
        className,
      )}
      aria-label={showBadge ? `${label} (${badge})` : label}
      aria-pressed={active === undefined ? undefined : active}
      title={title ?? label}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner size="sm" /> : <Icon name={icon} size={ICON_BUTTON_SIZE[size]} />}
      {showBadge && (
        <span className="icon-btn__badge" aria-hidden="true">
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </button>
  );
});
