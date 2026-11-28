import { useEffect, useState } from 'react';
import { useIntersectionObserver } from '@/hooks';
import { cn } from '@/utils/classNames';
import '@/styles/features.css';

export interface StatItem {
  value: number;
  suffix?: string;
  prefix?: string;
  label: string;
  decimals?: number;
}

export const DEFAULT_STATS: StatItem[] = [
  { value: 12_500, suffix: '+', label: 'Active listings' },
  { value: 850, suffix: '+', label: 'Local agents' },
  { value: 4.8, decimals: 1, suffix: '/5', label: 'Average agent rating' },
  { value: 36, label: 'Cities covered' },
];

const DURATION_MS = 1400;

/** easeOutCubic for a count-up that settles gently. */
export function easeOut(t: number): number {
  return 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
}

function useCountUp(target: number, run: boolean, decimals = 0): string {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!run) return;
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setValue(target);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / DURATION_MS;
      setValue(target * easeOut(t));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, run]);

  return new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
}

function Stat({ item, run }: { item: StatItem; run: boolean }) {
  const display = useCountUp(item.value, run, item.decimals);
  return (
    <li className="stats-band__item">
      <span className="stats-band__value">
        {item.prefix}
        {display}
        {item.suffix}
      </span>
      <span className="stats-band__label">{item.label}</span>
    </li>
  );
}

export interface StatsBandProps {
  items?: StatItem[];
  className?: string;
}

export function StatsBand({ items = DEFAULT_STATS, className }: StatsBandProps) {
  const { ref, isIntersecting } = useIntersectionObserver<HTMLElement>({ threshold: 0.4, freezeOnceVisible: true });
  return (
    <section ref={ref} className={cn('stats-band', className)} aria-label="EstateHub in numbers">
      <ul className="container stats-band__list">
        {items.map((item) => (
          <Stat key={item.label} item={item} run={isIntersecting} />
        ))}
      </ul>
    </section>
  );
}
