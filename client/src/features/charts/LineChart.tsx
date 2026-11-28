import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cn } from '@/utils/classNames';
import {
  areaPath,
  colorAt,
  extent,
  formatTick,
  labelStride,
  linearScale,
  linePath,
  nearestIndex,
  niceDomain,
} from './scale';
import { ChartLegend, ChartTooltip } from './ChartTooltip';
import { pointerToChart, useChartWidth } from './useChartWidth';

export interface LineSeries<T> {
  key: string;
  label: string;
  value: (datum: T) => number;
  color?: string;
}

export interface LineChartProps<T> {
  data: T[];
  /** Category label for each datum (x axis). */
  x: (datum: T) => string;
  series: LineSeries<T>[];
  height?: number;
  /** Fill the area under the first series. */
  area?: boolean;
  smooth?: boolean;
  /** Formats values in the tooltip. Axis ticks use compact formatting. */
  formatValue?: (value: number) => string;
  /** Formats the x label in the tooltip header (axis labels use `formatAxisLabel`). */
  formatTooltipTitle?: (label: string, datum: T) => string;
  formatAxisLabel?: (label: string) => string;
  /** Accessible description of what the chart shows. */
  ariaLabel: string;
  showLegend?: boolean;
  className?: string;
  emptyMessage?: string;
}

const MARGIN = { top: 16, right: 16, bottom: 28, left: 44 };

/** Responsive multi-series line chart with gridlines, axes, crosshair and keyboard navigable tooltip. */
export function LineChart<T>({
  data,
  x,
  series,
  height = 260,
  area = false,
  smooth = true,
  formatValue = (v) => v.toLocaleString(),
  formatTooltipTitle,
  formatAxisLabel = (l) => l,
  ariaLabel,
  showLegend,
  className,
  emptyMessage = 'No data for this period yet.',
}: LineChartProps<T>) {
  const [containerRef, width] = useChartWidth();
  const svgRef = useRef<SVGSVGElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const gradientId = useId().replace(/:/g, '');

  const innerWidth = Math.max(10, width - MARGIN.left - MARGIN.right);
  const innerHeight = Math.max(10, height - MARGIN.top - MARGIN.bottom);

  const model = useMemo(() => {
    const values = data.flatMap((d) => series.map((s) => s.value(d)));
    const [min, max] = extent(values, true);
    const domain = niceDomain(min, max, 4);
    const yScale = linearScale(domain, [MARGIN.top + innerHeight, MARGIN.top]);
    const n = data.length;
    const xs = data.map((_, i) =>
      n <= 1 ? MARGIN.left + innerWidth / 2 : MARGIN.left + (i * innerWidth) / (n - 1),
    );
    const lines = series.map((s, si) => {
      const points = data.map((d, i) => [xs[i], yScale(s.value(d))] as [number, number]);
      return {
        key: s.key,
        label: s.label,
        color: s.color ?? colorAt(si),
        points,
        d: linePath(points, smooth),
        area: si === 0 && area ? areaPath(points, yScale(Math.max(domain[0], 0)), smooth) : '',
      };
    });
    return { yScale, xs, lines, ticks: yScale.ticks(4), stride: labelStride(n, innerWidth, 64) };
  }, [data, series, innerWidth, innerHeight, smooth, area]);

  if (data.length === 0) {
    return (
      <div className={cn('chart chart--empty', className)} style={{ minHeight: height }}>
        <p className="text-muted text-sm">{emptyMessage}</p>
      </div>
    );
  }

  const handlePointer = (e: PointerEvent<SVGSVGElement>) => {
    if (!svgRef.current) return;
    const [px] = pointerToChart(e, svgRef.current, width, height);
    setActive(nearestIndex(model.xs, px));
  };

  const handleKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const delta = e.key === 'ArrowRight' ? 1 : -1;
      setActive((cur) => {
        const start = cur ?? (delta > 0 ? -1 : data.length);
        return Math.min(data.length - 1, Math.max(0, start + delta));
      });
    } else if (e.key === 'Home') {
      setActive(0);
    } else if (e.key === 'End') {
      setActive(data.length - 1);
    } else if (e.key === 'Escape') {
      setActive(null);
    }
  };

  const activeDatum = active != null ? data[active] : undefined;
  const tooltipY =
    activeDatum !== undefined
      ? Math.min(...model.lines.map((l) => l.points[active as number][1]))
      : 0;

  return (
    <div className={cn('chart chart--line', className)}>
      <div ref={containerRef} className="chart__canvas">
        <svg
          ref={svgRef}
          className="chart__svg"
          width="100%"
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={ariaLabel}
          tabIndex={0}
          onPointerMove={handlePointer}
          onPointerDown={handlePointer}
          onPointerLeave={() => setActive(null)}
          onKeyDown={handleKey}
          onBlur={() => setActive(null)}
        >
          <defs>
            <linearGradient id={`lc-${gradientId}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={model.lines[0]?.color} stopOpacity={0.28} />
              <stop offset="100%" stopColor={model.lines[0]?.color} stopOpacity={0.02} />
            </linearGradient>
          </defs>

          <g className="chart__grid" aria-hidden="true">
            {model.ticks.map((t) => (
              <g key={t} transform={`translate(0, ${model.yScale(t)})`}>
                <line x1={MARGIN.left} x2={MARGIN.left + innerWidth} className="chart__gridline" />
                <text x={MARGIN.left - 8} dy="0.32em" textAnchor="end" className="chart__tick">
                  {formatTick(t)}
                </text>
              </g>
            ))}
          </g>

          <g className="chart__x-axis" aria-hidden="true">
            {data.map((d, i) =>
              i % model.stride === 0 || i === data.length - 1 ? (
                <text
                  key={i}
                  x={model.xs[i]}
                  y={height - 8}
                  textAnchor={i === 0 && data.length > 1 ? 'start' : i === data.length - 1 && data.length > 1 ? 'end' : 'middle'}
                  className="chart__tick"
                >
                  {formatAxisLabel(x(d))}
                </text>
              ) : null,
            )}
          </g>

          {model.lines.map((line) =>
            line.area ? <path key={`${line.key}-area`} d={line.area} fill={`url(#lc-${gradientId})`} /> : null,
          )}
          {model.lines.map((line) => (
            <path
              key={line.key}
              d={line.d}
              fill="none"
              stroke={line.color}
              strokeWidth={2.25}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}

          {active != null && (
            <g aria-hidden="true">
              <line
                className="chart__crosshair"
                x1={model.xs[active]}
                x2={model.xs[active]}
                y1={MARGIN.top}
                y2={MARGIN.top + innerHeight}
              />
              {model.lines.map((line) => (
                <circle
                  key={line.key}
                  cx={line.points[active][0]}
                  cy={line.points[active][1]}
                  r={4.5}
                  fill="var(--color-surface)"
                  stroke={line.color}
                  strokeWidth={2.5}
                />
              ))}
            </g>
          )}
          {data.length <= 1 &&
            model.lines.map((line) => (
              <circle key={`${line.key}-dot`} cx={line.points[0]?.[0]} cy={line.points[0]?.[1]} r={4} fill={line.color} />
            ))}
        </svg>
        {activeDatum !== undefined && active != null && (
          <ChartTooltip
            x={model.xs[active]}
            y={tooltipY}
            containerWidth={width}
            title={formatTooltipTitle ? formatTooltipTitle(x(activeDatum), activeDatum) : x(activeDatum)}
            rows={series.map((s, si) => ({
              label: s.label,
              value: formatValue(s.value(activeDatum)),
              color: s.color ?? colorAt(si),
            }))}
          />
        )}
      </div>
      {(showLegend ?? series.length > 1) && (
        <ChartLegend items={series.map((s, si) => ({ label: s.label, color: s.color ?? colorAt(si) }))} />
      )}
    </div>
  );
}
