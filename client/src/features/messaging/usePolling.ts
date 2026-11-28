import { useEffect, useRef } from 'react';

/**
 * Call `callback` every `intervalMs` while `enabled`. Pauses while the tab is hidden and
 * fires immediately when it becomes visible again. Never overlaps runs: the next tick is
 * scheduled only after the previous callback settles.
 */
export function usePolling(callback: () => Promise<unknown> | unknown, intervalMs: number, enabled = true): void {
  const saved = useRef(callback);
  saved.current = callback;

  useEffect(() => {
    if (!enabled) return;
    let timer: number | undefined;
    let stopped = false;
    let running = false;

    const schedule = () => {
      window.clearTimeout(timer);
      if (stopped || document.visibilityState === 'hidden') return;
      timer = window.setTimeout(tick, intervalMs);
    };

    const tick = async () => {
      if (running || stopped) return;
      running = true;
      try {
        await saved.current();
      } catch {
        // Polling errors are transient; the next tick retries.
      } finally {
        running = false;
        schedule();
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') void tick();
      else window.clearTimeout(timer);
    };

    schedule();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [intervalMs, enabled]);
}
