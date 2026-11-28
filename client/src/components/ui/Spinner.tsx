import type { CSSProperties, HTMLAttributes } from 'react';
import { cn } from '@/utils/classNames';

export interface SpinnerProps extends HTMLAttributes<HTMLSpanElement> {
  size?: 'sm' | 'md' | 'lg';
  /** Screen-reader text. When omitted the spinner is decorative. */
  label?: string;
}

export function Spinner({ size = 'md', label, className, ...rest }: SpinnerProps) {
  return (
    <span
      className={cn('spinner', `spinner--${size}`, className)}
      role={label ? 'status' : undefined}
      aria-live={label ? 'polite' : undefined}
      aria-hidden={label ? undefined : true}
      {...rest}
    >
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}

export interface PageLoaderProps {
  label?: string;
  /** Fill the viewport below the header instead of the parent area. */
  fullScreen?: boolean;
  className?: string;
}

/** Centered spinner filling its container; used as Suspense fallback and while pages load data. */
export function PageLoader({ label = 'Loading…', fullScreen = false, className }: PageLoaderProps) {
  return (
    <div className={cn('page-loader', { 'page-loader--full': fullScreen }, className)}>
      <Spinner size="lg" label={label} />
    </div>
  );
}

export interface SkeletonProps extends HTMLAttributes<HTMLSpanElement> {
  width?: number | string;
  height?: number | string;
  variant?: 'text' | 'rect' | 'circle';
  /** Renders N text lines; the last one is shorter. */
  lines?: number;
}

const toCss = (v: number | string | undefined) => (typeof v === 'number' ? `${v}px` : v);

export function Skeleton({ width, height, variant = 'text', lines, className, style, ...rest }: SkeletonProps) {
  if (lines && lines > 1) {
    return (
      <span className={cn('skeleton-lines', className)} aria-hidden="true" {...rest}>
        {Array.from({ length: lines }, (_, i) => (
          <span
            key={i}
            className="skeleton skeleton--text"
            style={{ width: i === lines - 1 ? '60%' : toCss(width) ?? '100%', height: toCss(height) }}
          />
        ))}
      </span>
    );
  }
  const size: CSSProperties = { width: toCss(width), height: toCss(height) };
  if (variant === 'circle' && width != null && height == null) size.height = size.width;
  return (
    <span
      className={cn('skeleton', `skeleton--${variant}`, className)}
      style={{ ...size, ...style }}
      aria-hidden="true"
      {...rest}
    />
  );
}
