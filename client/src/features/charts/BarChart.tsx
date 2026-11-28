import { useMemo, useState, type KeyboardEvent } from 'react';
import { cn } from '@/utils/classNames';
import { bandScale, colorAt, extent, formatTick, labelStride, linearScale, niceDomain } from './scale';
import { ChartTooltip } from './ChartTooltip';
import { useChartWidth } from './useChartWidth';

export interface BarChartProps<T> {
  data: T[];
  label: (datum: T) => string;
  value: (datum: T) => number;
  /** Per-bar color; defaults to a single series color. */
  color?: (datum: T, index: number) => string;
  height?: number;
  formatValue?: (value: number) => string;
  formatAxisLabel?: (label: string) => string;
  ariaLabel: string;
  /** Name of the measure shown in the tooltip ("Signups"). */
  valueLabel?: string;
  /** Print the value above each bar when there is room. */
  showValues?: boolean;
  className?: string;
  emptyMessage?: string;
}

const MARGIN = { top: 20, right: 12, bottom: 28, left: 44 };

/** Responsive vertical bar chart with nice y ticks, hover/focus tooltips and auto-thinned labels. */
export function BarChart<T>({
  data,
  label,
  value,
  color,
  height = 260,
  formatValue = (v) => v.toLocaleString(),
  formatAxisLabel = (l) => l,
  ariaLabel,
  valueLabel = 'Value',
  showValues = false,
  className,
  emptyMessage = 'Nothing to show yet.',
}: BarChartProps<T>) {
  const [containerRef, width] = useChartWidth();
  const [active, setActive] = useState<number | null>(null);

  const innerWidth = Math.max(10, width - MARGIN.left - MARGIN.right);
  const innerHeight = Math.max(10, height - MARGIN.top - MARGIN.bottom);

  const model = useMemo(() => {
    const values = data.map(value);
    const [min, max] = extent(values, true);
    const domain = niceDomain(min, max, 4);
    const yScale = linearScale(domain, [MARGIN.top + innerHeight, MARGIN.top]);
    const band = bandScale(data.length, [MARGIN.left, MARGIN.left + innerWidth], data.length > 12 ? 0.15 : 0.3);
    const baseline = yScale(Math.max(domain[0], 0));
    const bars = data.map((d, i) => {
      const v = values[i];
      const y = yScale(v);
      return {
        x: band(i),
        y: Math.min(y, baseline),
        width: Math.max(1, band.bandwidth),
        height: Math.max(v === 0 ? 0 : 1, Math.abs(baseline - y)),
        value: v,
        color: color ? color(d, i) : colorAt(0),
      };
    });
    return { yScale, bars, ticks: yScale.ticks(4), band, stride: labelStride(data.length, innerWidth, 56) };
  }, [data, value, color, innerWidth, innerHeight]);

  if (data.length === 0) {
    return (
      <div className={cn('chart chart--empty', className)} style={{ minHeight: height }}>
        <p className="text-muted text-sm">{emptyMessage}</p>
      </div>
    );
  }

  const handleKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const delta = e.key === 'ArrowRight' ? 1 : -1;
    setActive((cur) => Math.min(data.length - 1, Math.max(0, (cur ?? (delta > 0 ? -1 : data.length)) + delta)));
  };

  const activeBar = active != null ? model.bars[active] : undefined;

  return (
    <div className={cn('chart chart--bar', className)}>
      <div ref={containerRef} className="chart__canvas">
        <svg
          className="chart__svg"
          width="100%"
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={ariaLabel}
          tabIndex={0}
          onKeyDown={handleKey}
          onBlur={() => setActive(null)}
          onPointerLeave={() => setActive(null)}
        >
          <g aria-hidden="true">
            {model.ticks.map((t) => (
              <g key={t} transform={`translate(0, ${model.yScale(t)})`}>
                <line x1={MARGIN.left} x2={MARGIN.left + innerWidth} className="chart__gridline" />
                <text x={MARGIN.left - 8} dy="0.32em" textAnchor="end" className="chart__tick">
                  {formatTick(t)}
                </text>
              </g>
            ))}
          </g>

          {model.bars.map((bar, i) => (
            <g key={i}>
              {/* Full-height hit area makes small bars easy to hover. */}
              <rect
                x={model.band(i) - (model.band.step - model.band.bandwidth) / 2}
                y={MARGIN.top}
                width={model.band.step}
                height={innerHeight}
                fill="transparent"
                onPointerEnter={() => setActive(i)}
                onPointerDown={() => setActive(i)}
              />
              <rect
                className={cn('chart__bar', active != null && active !== i && 'chart__bar--dim')}
                x={bar.x}
                y={bar.y}
                width={bar.width}
                height={bar.height}
                rx={Math.min(4, bar.width / 4)}
                fill={bar.color}
                pointerEvents="none"
              />
              {showValues && bar.width >= 22 && (
                <text
                  x={bar.x + bar.width / 2}
                  y={bar.y - 6}
                  textAnchor="middle"
                  className="chart__bar-value"
                  aria-hidden="true"
                >
                  {formatTick(bar.value)}
                </text>
              )}
            </g>
          ))}

          <g aria-hidden="true">
            {data.map((d, i) =>
              i % model.stride === 0 ? (
                <text
                  key={i}
                  x={model.bars[i].x + model.bars[i].width / 2}
                  y={height - 8}
                  textAnchor="middle"
                  className="chart__tick"
                >
                  {formatAxisLabel(label(d))}
                </text>
              ) : null,
            )}
          </g>
        </svg>
        {activeBar && active != null && (
          <ChartTooltip
            x={activeBar.x + activeBar.width / 2}
            y={activeBar.y}
            containerWidth={width}
            title={label(data[active])}
            rows={[{ label: valueLabel, value: formatValue(activeBar.value), color: activeBar.color }]}
          />
        )}
      </div>
    </div>
  );
}
