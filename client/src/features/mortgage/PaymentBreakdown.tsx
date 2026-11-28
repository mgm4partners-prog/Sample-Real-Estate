import { useMemo, useState } from 'react';
import type { MortgageResult } from '@shared';
import { cn } from '@/utils/classNames';
import { formatCurrency } from '@/utils/format';
import { paymentSlices } from './mortgageMath';
import '@/styles/features.css';

export interface BreakdownSlice {
  key: string;
  label: string;
  value: number;
}

export interface PaymentBreakdownProps {
  result: MortgageResult;
  /** Optional private mortgage insurance, shown as its own slice. */
  pmiMonthly?: number;
  /** Diameter of the donut in px. */
  size?: number;
  /** Hide the legend (e.g. in tight sidebars). */
  hideLegend?: boolean;
  className?: string;
}

export interface DonutArc {
  key: string;
  label: string;
  value: number;
  share: number;
  /** stroke-dasharray / dashoffset values for a circle of circumference `c`. */
  dash: number;
  offset: number;
  index: number;
}

/** Turn slices into arcs drawn as dashed circle strokes, starting at 12 o'clock. */
export function buildDonutArcs(slices: BreakdownSlice[], circumference: number, gap = 2): DonutArc[] {
  const total = slices.reduce((sum, s) => sum + Math.max(0, s.value), 0);
  if (total <= 0) return [];
  const usableGap = slices.length > 1 ? gap : 0;
  let cursor = 0;
  return slices.map((s, index) => {
    const share = Math.max(0, s.value) / total;
    const length = share * circumference;
    const arc: DonutArc = {
      key: s.key,
      label: s.label,
      value: s.value,
      share,
      dash: Math.max(0, length - usableGap),
      offset: -cursor,
      index,
    };
    cursor += length;
    return arc;
  });
}

export function PaymentBreakdown({ result, pmiMonthly = 0, size = 180, hideLegend = false, className }: PaymentBreakdownProps) {
  const [active, setActive] = useState<string | null>(null);

  const slices = useMemo<BreakdownSlice[]>(() => {
    const base: BreakdownSlice[] = paymentSlices(result);
    if (pmiMonthly > 0) base.push({ key: 'pmi', label: 'Mortgage insurance (PMI)', value: pmiMonthly });
    return base;
  }, [result, pmiMonthly]);

  const total = slices.reduce((s, x) => s + x.value, 0);
  const stroke = Math.max(14, Math.round(size * 0.12));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const arcs = buildDonutArcs(slices, circumference);
  const activeArc = arcs.find((a) => a.key === active) ?? null;

  return (
    <div className={cn('payment-breakdown', className)}>
      <div className="payment-breakdown__chart" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label={`Monthly payment ${formatCurrency(total)}: ${slices
            .map((s) => `${s.label} ${formatCurrency(s.value)}`)
            .join(', ')}`}
        >
          <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
            <circle
              className="payment-breakdown__track"
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              strokeWidth={stroke}
            />
            {arcs.map((a) => (
              <circle
                key={a.key}
                className={cn('payment-breakdown__arc', `payment-breakdown__arc--${a.index}`, {
                  'payment-breakdown__arc--dim': active !== null && active !== a.key,
                })}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                strokeWidth={active === a.key ? stroke + 4 : stroke}
                strokeDasharray={`${a.dash} ${circumference - a.dash}`}
                strokeDashoffset={a.offset}
                onMouseEnter={() => setActive(a.key)}
                onMouseLeave={() => setActive(null)}
              />
            ))}
          </g>
        </svg>
        <div className="payment-breakdown__center" aria-hidden="true">
          <span className="payment-breakdown__center-label">{activeArc ? activeArc.label : 'Per month'}</span>
          <span className="payment-breakdown__center-value">
            {formatCurrency(activeArc ? activeArc.value : total, { maximumFractionDigits: 0 })}
          </span>
          {activeArc && (
            <span className="payment-breakdown__center-share">{Math.round(activeArc.share * 100)}%</span>
          )}
        </div>
      </div>

      {!hideLegend && (
        <ul className="payment-breakdown__legend">
          {slices.map((s, i) => (
            <li
              key={s.key}
              className={cn('payment-breakdown__legend-item', { 'payment-breakdown__legend-item--active': active === s.key })}
              onMouseEnter={() => setActive(s.key)}
              onMouseLeave={() => setActive(null)}
            >
              <span className={cn('payment-breakdown__swatch', `payment-breakdown__swatch--${i}`)} aria-hidden="true" />
              <span className="payment-breakdown__legend-label">{s.label}</span>
              <span className="payment-breakdown__legend-value">{formatCurrency(s.value, { maximumFractionDigits: 0 })}</span>
            </li>
          ))}
          <li className="payment-breakdown__legend-item payment-breakdown__legend-item--total">
            <span className="payment-breakdown__legend-label">Total monthly</span>
            <span className="payment-breakdown__legend-value">{formatCurrency(total, { maximumFractionDigits: 0 })}</span>
          </li>
        </ul>
      )}
    </div>
  );
}
