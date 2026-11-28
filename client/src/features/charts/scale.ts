// Pure, dependency-free scale helpers used by the SVG charts.
// Kept framework-agnostic so they can be unit tested in isolation.

export interface LinearScale {
  (value: number): number;
  domain: [number, number];
  range: [number, number];
  invert: (pixel: number) => number;
  ticks: (count?: number) => number[];
}

/** Create a linear scale that maps [d0, d1] onto [r0, r1]. A zero-width domain maps to the range midpoint. */
export function linearScale(domain: [number, number], range: [number, number]): LinearScale {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const span = d1 - d0;
  const scale = ((value: number) => {
    if (span === 0) return (r0 + r1) / 2;
    return r0 + ((value - d0) / span) * (r1 - r0);
  }) as LinearScale;
  scale.domain = [d0, d1];
  scale.range = [r0, r1];
  scale.invert = (pixel: number) => {
    const rspan = r1 - r0;
    if (rspan === 0) return d0;
    return d0 + ((pixel - r0) / rspan) * span;
  };
  scale.ticks = (count = 5) => niceTicks(d0, d1, count);
  return scale;
}

/**
 * Return a "nice" step size (1, 2, 2.5, 5 x 10^n) for spanning `range` in roughly `count` steps.
 */
export function niceStep(range: number, count: number): number {
  if (!Number.isFinite(range) || range <= 0 || count <= 0) return 1;
  const rough = range / count;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rough)));
  const residual = rough / magnitude;
  let nice: number;
  if (residual <= 1) nice = 1;
  else if (residual <= 2) nice = 2;
  else if (residual <= 2.5) nice = 2.5;
  else if (residual <= 5) nice = 5;
  else nice = 10;
  return nice * magnitude;
}

/** Expand a domain outward so both ends fall on nice step boundaries. */
export function niceDomain(min: number, max: number, count = 5): [number, number] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (min === max) {
    if (min === 0) return [0, 1];
    const pad = Math.abs(min) * 0.1;
    return niceDomain(min - pad, max + pad, count);
  }
  if (min > max) [min, max] = [max, min];
  const step = niceStep(max - min, count);
  return [roundTo(Math.floor(min / step) * step), roundTo(Math.ceil(max / step) * step)];
}

/** Evenly spaced nice tick values covering [min, max] (inclusive where they land on a step). */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  if (min === max) return [min];
  if (min > max) [min, max] = [max, min];
  const step = niceStep(max - min, count);
  const start = Math.ceil(min / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 1e-9; v += step) {
    ticks.push(roundTo(v));
    if (ticks.length > 1000) break;
  }
  return ticks;
}

/** Remove floating point noise such as 0.30000000000000004. */
export function roundTo(value: number, digits = 10): number {
  const f = Math.pow(10, digits);
  return Math.round(value * f) / f;
}

/** Compute a domain for a series of values, always including zero when `includeZero` is true. */
export function extent(values: number[], includeZero = true): [number, number] {
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length === 0) return [0, 1];
  let min = Math.min(...finite);
  let max = Math.max(...finite);
  if (includeZero) {
    min = Math.min(0, min);
    max = Math.max(0, max);
  }
  return [min, max];
}

export interface BandScale {
  (index: number): number;
  bandwidth: number;
  step: number;
}

/**
 * Band scale for categorical bars: splits [r0, r1] into `count` bands separated by
 * `padding` (0..1, fraction of the step reserved for gaps).
 */
export function bandScale(count: number, range: [number, number], padding = 0.2): BandScale {
  const [r0, r1] = range;
  const n = Math.max(1, count);
  const p = Math.min(Math.max(padding, 0), 0.95);
  const step = (r1 - r0) / n;
  const bandwidth = step * (1 - p);
  const offset = (step - bandwidth) / 2;
  const scale = ((index: number) => r0 + index * step + offset) as BandScale;
  scale.bandwidth = bandwidth;
  scale.step = step;
  return scale;
}

/** Build an SVG path through the points. `smooth` uses a monotone-ish cardinal curve. */
export function linePath(points: Array<[number, number]>, smooth = false): string {
  if (points.length === 0) return '';
  if (points.length === 1 || !smooth) {
    return points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${fmt(x)},${fmt(y)}`).join(' ');
  }
  const tension = 0.2;
  let d = `M${fmt(points[0][0])},${fmt(points[0][1])}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) * tension;
    const c1y = p1[1] + (p2[1] - p0[1]) * tension;
    const c2x = p2[0] - (p3[0] - p1[0]) * tension;
    const c2y = p2[1] - (p3[1] - p1[1]) * tension;
    // Clamp control y values between the segment endpoints to avoid overshoot.
    const lo = Math.min(p1[1], p2[1]);
    const hi = Math.max(p1[1], p2[1]);
    d += ` C${fmt(c1x)},${fmt(clamp(c1y, lo, hi))} ${fmt(c2x)},${fmt(clamp(c2y, lo, hi))} ${fmt(p2[0])},${fmt(p2[1])}`;
  }
  return d;
}

/** Close a line path down to a baseline to form an area. */
export function areaPath(points: Array<[number, number]>, baseline: number, smooth = false): string {
  if (points.length === 0) return '';
  const line = linePath(points, smooth);
  const first = points[0];
  const last = points[points.length - 1];
  return `${line} L${fmt(last[0])},${fmt(baseline)} L${fmt(first[0])},${fmt(baseline)} Z`;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(Math.max(v, lo), hi);
}

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

export interface ArcSlice<T> {
  datum: T;
  value: number;
  startAngle: number;
  endAngle: number;
  fraction: number;
  index: number;
}

/** Convert values into donut slices measured in radians, starting at 12 o'clock and going clockwise. */
export function pieSlices<T>(data: T[], value: (d: T) => number, padAngle = 0): ArcSlice<T>[] {
  const values = data.map((d) => Math.max(0, value(d) || 0));
  const total = values.reduce((a, b) => a + b, 0);
  if (total === 0) return [];
  const full = Math.PI * 2;
  let angle = 0;
  const slices: ArcSlice<T>[] = [];
  data.forEach((datum, index) => {
    const v = values[index];
    if (v === 0) return;
    const sweep = (v / total) * full;
    const pad = Math.min(padAngle, sweep / 2);
    slices.push({
      datum,
      value: v,
      startAngle: angle + pad / 2,
      endAngle: angle + sweep - pad / 2,
      fraction: v / total,
      index,
    });
    angle += sweep;
  });
  return slices;
}

/** Polar to cartesian with 0 radians at 12 o'clock. */
export function polar(cx: number, cy: number, r: number, angle: number): [number, number] {
  return [cx + r * Math.sin(angle), cy - r * Math.cos(angle)];
}

/** SVG path for a donut segment. */
export function arcPath(
  cx: number,
  cy: number,
  innerRadius: number,
  outerRadius: number,
  startAngle: number,
  endAngle: number,
): string {
  const sweep = endAngle - startAngle;
  // A full circle cannot be drawn with a single arc command; split it in two.
  if (sweep >= Math.PI * 2 - 1e-6) {
    const mid = startAngle + Math.PI;
    return (
      arcPath(cx, cy, innerRadius, outerRadius, startAngle, mid) +
      ' ' +
      arcPath(cx, cy, innerRadius, outerRadius, mid, endAngle - 1e-6)
    );
  }
  const large = sweep > Math.PI ? 1 : 0;
  const [ox0, oy0] = polar(cx, cy, outerRadius, startAngle);
  const [ox1, oy1] = polar(cx, cy, outerRadius, endAngle);
  if (innerRadius <= 0) {
    return `M${fmt(cx)},${fmt(cy)} L${fmt(ox0)},${fmt(oy0)} A${fmt(outerRadius)},${fmt(outerRadius)} 0 ${large} 1 ${fmt(ox1)},${fmt(oy1)} Z`;
  }
  const [ix1, iy1] = polar(cx, cy, innerRadius, endAngle);
  const [ix0, iy0] = polar(cx, cy, innerRadius, startAngle);
  return [
    `M${fmt(ox0)},${fmt(oy0)}`,
    `A${fmt(outerRadius)},${fmt(outerRadius)} 0 ${large} 1 ${fmt(ox1)},${fmt(oy1)}`,
    `L${fmt(ix1)},${fmt(iy1)}`,
    `A${fmt(innerRadius)},${fmt(innerRadius)} 0 ${large} 0 ${fmt(ix0)},${fmt(iy0)}`,
    'Z',
  ].join(' ');
}

/** Index of the data point nearest to pixel x, given the x positions of each point. */
export function nearestIndex(xs: number[], x: number): number {
  if (xs.length === 0) return -1;
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < xs.length; i++) {
    const d = Math.abs(xs[i] - x);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

/** Choose which category labels to render so they don't overlap: every n-th label. */
export function labelStride(count: number, availableWidth: number, minLabelWidth = 48): number {
  if (count <= 0) return 1;
  const fit = Math.max(1, Math.floor(availableWidth / minLabelWidth));
  return Math.max(1, Math.ceil(count / fit));
}

/** Compact number formatting for axis labels: 1200 -> 1.2k, 3500000 -> 3.5M. */
export function formatTick(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${trim(value / 1e9)}B`;
  if (abs >= 1e6) return `${trim(value / 1e6)}M`;
  if (abs >= 1e3) return `${trim(value / 1e3)}k`;
  return trim(value);
}

function trim(n: number): string {
  return String(roundTo(n, 1));
}

/** Default categorical palette, mapped to CSS variables with literal fallbacks. */
export const CHART_COLORS = [
  'var(--chart-1, #2563eb)',
  'var(--chart-2, #16a34a)',
  'var(--chart-3, #f59e0b)',
  'var(--chart-4, #db2777)',
  'var(--chart-5, #7c3aed)',
  'var(--chart-6, #0891b2)',
];

export function colorAt(index: number): string {
  return CHART_COLORS[((index % CHART_COLORS.length) + CHART_COLORS.length) % CHART_COLORS.length];
}
