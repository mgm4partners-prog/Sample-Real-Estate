import type { ReactNode } from 'react';
import { cn } from '@/utils/classNames';

export interface ChartTooltipRow {
  label: ReactNode;
  value: ReactNode;
  color?: string;
}

export interface ChartTooltipProps {
  /** Position in container pixels (anchor point the tooltip points at). */
  x: number;
  y: number;
  /** Width of the container, used to flip the tooltip so it never overflows. */
  containerWidth: number;
  title?: ReactNode;
  rows: ChartTooltipRow[];
}

/** Floating tooltip rendered inside a `.chart` container (which is position: relative). */
export function ChartTooltip({ x, y, containerWidth, title, rows }: ChartTooltipProps) {
  const flip = x > containerWidth * 0.6;
  return (
    <div
      className={cn('chart-tooltip', flip && 'chart-tooltip--flip')}
      style={{ left: x, top: y }}
      role="status"
      aria-live="polite"
    >
      {title != null && <div className="chart-tooltip__title">{title}</div>}
      <ul className="chart-tooltip__rows">
        {rows.map((row, i) => (
          <li key={i} className="chart-tooltip__row">
            {row.color && <span className="chart-tooltip__swatch" style={{ background: row.color }} aria-hidden="true" />}
            <span className="chart-tooltip__label">{row.label}</span>
            <span className="chart-tooltip__value">{row.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface ChartLegendItem {
  label: ReactNode;
  color: string;
  value?: ReactNode;
}

export function ChartLegend({ items, className }: { items: ChartLegendItem[]; className?: string }) {
  if (items.length === 0) return null;
  return (
    <ul className={cn('chart-legend', className)}>
      {items.map((item, i) => (
        <li key={i} className="chart-legend__item">
          <span className="chart-legend__swatch" style={{ background: item.color }} aria-hidden="true" />
          <span className="chart-legend__label">{item.label}</span>
          {item.value != null && <span className="chart-legend__value">{item.value}</span>}
        </li>
      ))}
    </ul>
  );
}
