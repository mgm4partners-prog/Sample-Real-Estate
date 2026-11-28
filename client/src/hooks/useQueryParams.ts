import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { PropertySearchParams } from '@shared/types';
import { parseSearchParams, serializeSearchParams } from '../utils/queryString';

export interface SetParamsOptions {
  /** Replace the history entry instead of pushing. Default false. */
  replace?: boolean;
  /** Reset to page 1 when anything other than `page` changes. Default true. */
  resetPage?: boolean;
}

const isEmpty = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

/** Two-way binding between PropertySearchParams and the URL query string. */
export function useQueryParams() {
  const [searchParams, setSearchParams] = useSearchParams();
  const raw = searchParams.toString();
  const params = useMemo(() => parseSearchParams(raw), [raw]);

  const replaceParams = useCallback(
    (next: PropertySearchParams, opts: { replace?: boolean } = {}) => {
      setSearchParams(new URLSearchParams(serializeSearchParams(next)), { replace: opts.replace });
    },
    [setSearchParams],
  );

  const setParams = useCallback(
    (patch: Partial<PropertySearchParams>, opts: SetParamsOptions = {}) => {
      const { replace = false, resetPage = true } = opts;
      // Functional update so several calls in one tick compose instead of clobbering.
      setSearchParams(
        (prev) => {
          const next: Record<string, unknown> = { ...parseSearchParams(prev) };
          for (const [key, value] of Object.entries(patch)) {
            if (isEmpty(value)) delete next[key];
            else next[key] = value;
          }
          const touchesOtherThanPage = Object.keys(patch).some((k) => k !== 'page');
          if (resetPage && touchesOtherThanPage && !('page' in patch)) delete next.page;
          return new URLSearchParams(serializeSearchParams(next as PropertySearchParams));
        },
        { replace },
      );
    },
    [setSearchParams],
  );

  const clearParams = useCallback(() => {
    setSearchParams(new URLSearchParams(), { replace: false });
  }, [setSearchParams]);

  return { params, setParams, replaceParams, clearParams };
}
