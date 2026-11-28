import {
  createElement,
  useEffect,
  useState,
  type CSSProperties,
  type ElementType,
  type KeyboardEvent,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { cn } from '@/utils/classNames';
import { initials } from '@/utils/format';
import { Icon, type IconName } from './Icon';

/* -------------------------------------------------------------------------- */
/* Badge                                                                      */
/* -------------------------------------------------------------------------- */

export type BadgeVariant = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: 'sm' | 'md';
  /** Leading colored dot. */
  dot?: boolean;
}

export function Badge({ variant = 'neutral', size = 'md', dot, className, children, ...rest }: BadgeProps) {
  return (
    <span className={cn('badge', `badge--${variant}`, size === 'sm' && 'badge--sm', className)} {...rest}>
      {dot && <span className="badge__dot" aria-hidden="true" />}
      {children}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Card                                                                       */
/* -------------------------------------------------------------------------- */

export interface CardProps extends HTMLAttributes<HTMLElement> {
  hoverable?: boolean;
  /** Adds default inner padding (use when not composing CardHeader/Body/Footer). */
  padded?: boolean;
  as?: ElementType;
}

export function Card({ hoverable, padded, as = 'div', className, children, ...rest }: CardProps) {
  return createElement(
    as,
    { className: cn('card', { 'card--hoverable': hoverable, 'card--padded': padded }, className), ...rest },
    children,
  );
}

export interface CardHeaderProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}

export function CardHeader({ title, subtitle, actions, className, children, ...rest }: CardHeaderProps) {
  return (
    <div className={cn('card__header', className)} {...rest}>
      {(title || subtitle) && (
        <div className="card__heading">
          {title && <h3 className="card__title">{title}</h3>}
          {subtitle && <p className="card__subtitle">{subtitle}</p>}
        </div>
      )}
      {children}
      {actions && <div className="card__actions">{actions}</div>}
    </div>
  );
}

export function CardBody({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('card__body', className)} {...rest} />;
}

export function CardFooter({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('card__footer', className)} {...rest} />;
}

/* -------------------------------------------------------------------------- */
/* Avatar                                                                     */
/* -------------------------------------------------------------------------- */

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface AvatarProps extends HTMLAttributes<HTMLSpanElement> {
  src?: string | null;
  name: string;
  size?: AvatarSize;
}

/** Deterministic hue from a name so the same person always gets the same fallback color. */
function hueFor(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return Math.abs(hash) % 360;
}

export function Avatar({ src, name, size = 'md', className, style, ...rest }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const showImage = Boolean(src) && !failed;
  return (
    <span
      className={cn('avatar', `avatar--${size}`, className)}
      style={showImage ? style : ({ '--avatar-hue': hueFor(name || '?'), ...style } as CSSProperties)}
      role="img"
      aria-label={name}
      title={name}
      {...rest}
    >
      {showImage ? (
        <img src={src ?? undefined} alt="" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <span className="avatar__initials" aria-hidden="true">
          {initials(name)}
        </span>
      )}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* EmptyState                                                                 */
/* -------------------------------------------------------------------------- */

export interface EmptyStateProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  icon?: IconName;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}

export function EmptyState({ icon, title, description, action, compact, className, children, ...rest }: EmptyStateProps) {
  return (
    <div className={cn('empty-state', { 'empty-state--compact': compact }, className)} {...rest}>
      {icon && (
        <span className="empty-state__icon" aria-hidden="true">
          <Icon name={icon} size={compact ? 28 : 40} strokeWidth={1.5} />
        </span>
      )}
      <h2 className="empty-state__title">{title}</h2>
      {description && <p className="empty-state__description">{description}</p>}
      {children}
      {action && <div className="empty-state__action">{action}</div>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Rating                                                                     */
/* -------------------------------------------------------------------------- */

export interface RatingProps {
  value: number;
  max?: number;
  /** Makes the rating interactive (radio-group semantics). */
  onChange?: (value: number) => void;
  size?: 'sm' | 'md' | 'lg';
  showValue?: boolean;
  /** Number of reviews, shown as "(12)". */
  count?: number;
  label?: string;
  className?: string;
}

const STAR_SIZE = { sm: 14, md: 18, lg: 24 } as const;

export function Rating({
  value,
  max = 5,
  onChange,
  size = 'md',
  showValue = false,
  count,
  label = 'Rating',
  className,
}: RatingProps) {
  const [hover, setHover] = useState<number | null>(null);
  const interactive = typeof onChange === 'function';
  const display = hover ?? value;
  const px = STAR_SIZE[size];
  const safeValue = Number.isFinite(value) ? value : 0;

  if (!interactive) {
    return (
      <span
        className={cn('rating', `rating--${size}`, className)}
        role="img"
        aria-label={`${label}: ${safeValue.toFixed(1)} out of ${max}${count != null ? `, ${count} reviews` : ''}`}
      >
        <span className="rating__stars" aria-hidden="true">
          {Array.from({ length: max }, (_, i) => {
            const fill = Math.max(0, Math.min(1, safeValue - i));
            return (
              <span key={i} className="rating__star">
                <Icon name="star" size={px} />
                {fill > 0 && (
                  <span className="rating__star-fill" style={{ width: `${fill * 100}%` }}>
                    <Icon name="star-filled" size={px} />
                  </span>
                )}
              </span>
            );
          })}
        </span>
        {showValue && <span className="rating__value">{safeValue.toFixed(1)}</span>}
        {count != null && <span className="rating__count">({count})</span>}
      </span>
    );
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = Math.min(max, Math.round(value) + 1);
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = Math.max(1, Math.round(value) - 1);
    if (e.key === 'Home') next = 1;
    if (e.key === 'End') next = max;
    if (next != null) {
      e.preventDefault();
      onChange?.(next);
      const el = e.currentTarget.querySelector<HTMLButtonElement>(`[data-star="${next}"]`);
      el?.focus();
    }
  };

  return (
    <div
      className={cn('rating', 'rating--interactive', `rating--${size}`, className)}
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      onMouseLeave={() => setHover(null)}
    >
      <span className="rating__stars">
        {Array.from({ length: max }, (_, i) => {
          const star = i + 1;
          const on = star <= display;
          const checked = Math.round(value) === star;
          return (
            <button
              key={star}
              type="button"
              role="radio"
              data-star={star}
              aria-checked={checked}
              aria-label={`${star} star${star === 1 ? '' : 's'}`}
              tabIndex={checked || (value < 1 && star === 1) ? 0 : -1}
              className={cn('rating__button', { 'rating__button--on': on })}
              onMouseEnter={() => setHover(star)}
              onFocus={() => setHover(null)}
              onClick={() => onChange?.(star)}
            >
              <Icon name={on ? 'star-filled' : 'star'} size={px} />
            </button>
          );
        })}
      </span>
      {showValue && <span className="rating__value">{value ? value.toFixed(0) : '–'}</span>}
    </div>
  );
}
