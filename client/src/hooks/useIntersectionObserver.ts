import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseIntersectionObserverOptions {
  threshold?: number | number[];
  root?: Element | null;
  rootMargin?: string;
  /** Stop observing after the first time the element becomes visible (lazy images, infinite load). */
  freezeOnceVisible?: boolean;
}

/** Observe an element via a callback ref: `<div ref={ref} />`. */
export function useIntersectionObserver<T extends Element = HTMLDivElement>({
  threshold = 0,
  root = null,
  rootMargin = '0px',
  freezeOnceVisible = false,
}: UseIntersectionObserverOptions = {}) {
  const [node, setNode] = useState<T | null>(null);
  const [entry, setEntry] = useState<IntersectionObserverEntry | null>(null);
  const frozenRef = useRef(false);

  const ref = useCallback((el: T | null) => setNode(el), []);
  const thresholdKey = Array.isArray(threshold) ? threshold.join(',') : String(threshold);

  useEffect(() => {
    if (!node || frozenRef.current) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      // Old browsers / test env: treat as visible so content still loads.
      frozenRef.current = freezeOnceVisible;
      setEntry({ isIntersecting: true, target: node } as IntersectionObserverEntry);
      return undefined;
    }
    const observer = new IntersectionObserver(
      ([e]) => {
        setEntry(e);
        if (e.isIntersecting && freezeOnceVisible) {
          frozenRef.current = true;
          observer.disconnect();
        }
      },
      { threshold, root, rootMargin },
    );
    observer.observe(node);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node, root, rootMargin, thresholdKey, freezeOnceVisible]);

  return { ref, entry, isIntersecting: !!entry?.isIntersecting };
}
