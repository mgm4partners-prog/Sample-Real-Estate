import { useId, useMemo } from 'react';
import { cn } from '@/utils/classNames';
import { areaPath, extent, linearScale, linePath } from './scale';

export interface SparklineProps {
  values: number[];
  width?: number;
  height?: number;
  color?: string;
  /** Fill under the line. */
  area?: boolean;
  /** Mark the last point with a dot. */
  showLast?: boolean;
  /** Accessible summary, e.g. "Views over the last 14 days". */
  ariaLabel?: string;
  className?: string;
}

/**
 * Tiny trend line for stat cards. Scales to its container width (preserveAspectRatio="none")
 * while keeping a constant stroke width via vector-effect.
 */
export function Sparkline({
  values,
  width = 120,
  height = 32,
  color = 'var(--color-primary)',
  area = true,
  showLast = true,
  ariaLabel,
  className,
}: SparklineProps) {
  const gradientId = `sl-${useId().replace(/:/g, '')}`;
  const pad = 3;

  const model = useMemo(() => {
    const finite = values.filter((v) => Number.isFinite(v));
    if (finite.length === 0) return null;
    const [min, max] = extent(finite, false);
    const y = linearScale([min, max === min ? min + 1 : max], [height - pad, pad]);
    const n = finite.length;
    const points = finite.map(
      (v, i) => [n === 1 ? width / 2 : (i * width) / (n - 1), y(v)] as [number, number],
    );
    return { points, line: linePath(points, true), area: areaPath(points, height, true) };
  }, [values, width, height]);

  const label =
    ariaLabel ??
    (values.length > 1
      ? `Trend from ${values[0].toLocaleString()} to ${values[values.length - 1].toLocaleString()}`
      : 'Trend');

  if (!model) return <span className={cn('sparkline sparkline--empty', className)} aria-hidden="true" />;
  const last = model.points[model.points.length - 1];

  return (
    <svg
      className={cn('sparkline', className)}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      width="100%"
      height={height}
      role="img"
      aria-label={label}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.25} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      {area && <path d={model.area} fill={`url(#${gradientId})`} />}
      <path
        d={model.line}
        fill="none"
        stroke={color}
        strokeWidth={1.75}
        vectorEffect="non-scaling-stroke"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {showLast && last && (
        <circle cx={last[0]} cy={last[1]} r={2.5} fill={color} vectorEffect="non-scaling-stroke" />
      )}
    </svg>
  );
}
