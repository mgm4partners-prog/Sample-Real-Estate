import { useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/utils/classNames';
import { arcPath, colorAt, pieSlices } from './scale';
import { ChartLegend } from './ChartTooltip';

export interface DonutChartProps<T> {
  data: T[];
  label: (datum: T) => string;
  value: (datum: T) => number;
  color?: (datum: T, index: number) => string;
  /** Diameter in viewBox units; the SVG scales down to fit its container. */
  size?: number;
  /** Ring thickness as a fraction of the radius (0..1). */
  thickness?: number;
  formatValue?: (value: number) => string;
  /** Shown in the middle when nothing is hovered. */
  centerLabel?: ReactNode;
  centerValue?: ReactNode;
  ariaLabel: string;
  showLegend?: boolean;
  className?: string;
  emptyMessage?: string;
}

/** Donut chart with hover/focus highlighting, a centered readout and a percentage legend. */
export function DonutChart<T>({
  data,
  label,
  value,
  color,
  size = 200,
  thickness = 0.36,
  formatValue = (v) => v.toLocaleString(),
  centerLabel = 'Total',
  centerValue,
  ariaLabel,
  showLegend = true,
  className,
  emptyMessage = 'Nothing to show yet.',
}: DonutChartProps<T>) {
  const [active, setActive] = useState<number | null>(null);
  const pad = 6;
  const outer = size / 2 - pad;
  const inner = outer * (1 - Math.min(Math.max(thickness, 0.05), 1));
  const c = size / 2;

  const { slices, total } = useMemo(() => {
    const s = pieSlices(data, value, 0.015);
    return { slices: s, total: data.reduce((sum, d) => sum + Math.max(0, value(d) || 0), 0) };
  }, [data, value]);

  const colorFor = (index: number) => (color ? color(data[index], index) : colorAt(index));

  if (slices.length === 0) {
    return (
      <div className={cn('chart chart--empty', className)} style={{ minHeight: size }}>
        <p className="text-muted text-sm">{emptyMessage}</p>
      </div>
    );
  }

  const activeSlice = active != null ? slices.find((s) => s.index === active) : undefined;

  const handleKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const order = slices.map((s) => s.index);
    const pos = active == null ? -1 : order.indexOf(active);
    const next = e.key === 'ArrowRight' ? (pos + 1) % order.length : (pos - 1 + order.length) % order.length;
    setActive(order[next]);
  };

  return (
    <div className={cn('chart chart--donut', className)}>
      <div className="chart-donut__figure" style={{ maxWidth: size }}>
        <svg
          className="chart__svg"
          viewBox={`0 0 ${size} ${size}`}
          width="100%"
          role="img"
          aria-label={ariaLabel}
          tabIndex={0}
          onKeyDown={handleKey}
          onBlur={() => setActive(null)}
          onPointerLeave={() => setActive(null)}
        >
          {slices.map((s) => {
            const isActive = s.index === active;
            return (
              <path
                key={s.index}
                d={arcPath(c, c, inner, isActive ? outer + pad - 1 : outer, s.startAngle, s.endAngle)}
                fill={colorFor(s.index)}
                className={cn('chart-donut__slice', active != null && !isActive && 'chart-donut__slice--dim')}
                onPointerEnter={() => setActive(s.index)}
                onPointerDown={() => setActive(s.index)}
              >
                <title>{`${label(s.datum)}: ${formatValue(s.value)} (${Math.round(s.fraction * 100)}%)`}</title>
              </path>
            );
          })}
          <text x={c} y={c - 8} textAnchor="middle" className="chart-donut__center-label">
            {activeSlice ? label(activeSlice.datum) : centerLabel}
          </text>
          <text x={c} y={c + 16} textAnchor="middle" className="chart-donut__center-value">
            {activeSlice
              ? `${Math.round(activeSlice.fraction * 100)}%`
              : centerValue ?? formatValue(total)}
          </text>
        </svg>
      </div>
      {showLegend && (
        <ChartLegend
          className="chart-legend--column"
          items={data.map((d, i) => {
            const v = Math.max(0, value(d) || 0);
            return {
              label: label(d),
              color: colorFor(i),
              value: `${formatValue(v)} · ${total > 0 ? Math.round((v / total) * 100) : 0}%`,
            };
          })}
        />
      )}
    </div>
  );
}
