import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon, Skeleton, type IconName } from '@/components/ui';
import { Sparkline } from '@/features/charts';
import { cn } from '@/utils/classNames';

export interface StatCardProps {
  label: string;
  value: ReactNode;
  icon?: IconName;
  /** Percent change vs. the previous period; positive is shown as an increase. */
  delta?: number | null;
  /** Whether a decrease is good (e.g. response time). */
  invertDelta?: boolean;
  hint?: ReactNode;
  trend?: number[];
  to?: string;
  loading?: boolean;
  tone?: 'default' | 'primary' | 'success' | 'warning' | 'danger';
}

/** KPI tile: label, big number, optional delta and sparkline. Becomes a link when `to` is set. */
export function StatCard({
  label,
  value,
  icon,
  delta,
  invertDelta,
  hint,
  trend,
  to,
  loading,
  tone = 'default',
}: StatCardProps) {
  const good = delta != null && (invertDelta ? delta < 0 : delta > 0);
  const bad = delta != null && (invertDelta ? delta > 0 : delta < 0);
  const body = (
    <>
      <div className="stat-card__top">
        <span className="stat-card__label">{label}</span>
        {icon && (
          <span className={cn('stat-card__icon', `stat-card__icon--${tone}`)} aria-hidden="true">
            <Icon name={icon} size={18} />
          </span>
        )}
      </div>
      {loading ? (
        <Skeleton width="60%" height={32} />
      ) : (
        <div className="stat-card__value">{value}</div>
      )}
      <div className="stat-card__bottom">
        {delta != null && Number.isFinite(delta) && (
          <span className={cn('stat-card__delta', good && 'stat-card__delta--up', bad && 'stat-card__delta--down')}>
            <Icon name={delta >= 0 ? 'chevron-up' : 'chevron-down'} size={14} />
            {Math.abs(delta).toFixed(Math.abs(delta) < 10 ? 1 : 0)}%
            <span className="sr-only"> {delta >= 0 ? 'increase' : 'decrease'}</span>
          </span>
        )}
        {hint && <span className="stat-card__hint">{hint}</span>}
      </div>
      {trend && trend.length > 1 && (
        <div className="stat-card__trend">
          <Sparkline values={trend} ariaLabel={`${label} trend`} />
        </div>
      )}
    </>
  );
  if (to) {
    return (
      <Link to={to} className="stat-card stat-card--link">
        {body}
      </Link>
    );
  }
  return <div className="stat-card">{body}</div>;
}

/** Percent change from `previous` to `current`; null when there is no baseline. */
export function percentChange(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}
