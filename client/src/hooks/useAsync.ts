import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { isAbortError } from '../api/http';

export interface UseAsyncOptions {
  /** Run on mount and whenever deps change. Default true. */
  immediate?: boolean;
}

export interface UseAsyncResult<T> {
  data: T | undefined;
  error: Error | null;
  loading: boolean;
  reload: () => Promise<T | undefined>;
  setData: Dispatch<SetStateAction<T | undefined>>;
}

/**
 * Runs an async function with cancellation. The previous run is aborted when deps change,
 * when reload() is called again, or when the component unmounts; stale results are ignored.
 */
export function useAsync<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  deps: ReadonlyArray<unknown> = [],
  options: UseAsyncOptions = {},
): UseAsyncResult<T> {
  const { immediate = true } = options;
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState<boolean>(immediate);

  const fnRef = useRef(fn);
  fnRef.current = fn;
  const controllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  const run = useCallback(async (): Promise<T | undefined> => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const result = await fnRef.current(controller.signal);
      if (!controller.signal.aborted && mountedRef.current) {
        setData(result);
        setLoading(false);
      }
      return result;
    } catch (e) {
      if (controller.signal.aborted || isAbortError(e)) return undefined;
      if (mountedRef.current) {
        setError(e instanceof Error ? e : new Error(String(e)));
        setLoading(false);
      }
      return undefined;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    if (immediate) void run();
    return () => {
      controllerRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [immediate, run, ...deps]);

  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    [],
  );

  return { data, error, loading, reload: run, setData };
}
