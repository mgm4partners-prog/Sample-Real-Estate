import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Tracks the rendered width of a chart container so the SVG viewBox can match it 1:1.
 * Keeping viewBox units equal to CSS pixels keeps text and strokes crisp at every size
 * and lets pointer coordinates map straight onto chart coordinates.
 */
export function useChartWidth<T extends HTMLElement = HTMLDivElement>(
  fallback = 600,
): [(node: T | null) => void, number] {
  const [width, setWidth] = useState(fallback);
  const observerRef = useRef<ResizeObserver | null>(null);

  const ref = useCallback(
    (node: T | null) => {
      observerRef.current?.disconnect();
      observerRef.current = null;
      if (!node) return;
      const measure = (w: number) => {
        if (w > 0) setWidth(Math.round(w));
      };
      measure(node.getBoundingClientRect().width);
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (entry) measure(entry.contentRect.width);
      });
      observer.observe(node);
      observerRef.current = observer;
    },
    [],
  );

  useEffect(() => () => observerRef.current?.disconnect(), []);

  return [ref, width];
}

/** Convert a pointer event to chart coordinates, compensating for any CSS scaling of the SVG. */
export function pointerToChart(
  event: { clientX: number; clientY: number },
  svg: SVGSVGElement,
  viewWidth: number,
  viewHeight: number,
): [number, number] {
  const rect = svg.getBoundingClientRect();
  const sx = rect.width > 0 ? viewWidth / rect.width : 1;
  const sy = rect.height > 0 ? viewHeight / rect.height : 1;
  return [(event.clientX - rect.left) * sx, (event.clientY - rect.top) * sy];
}
