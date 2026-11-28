import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useToast } from './ToastContext';

export const COMPARE_MAX = 4 as const;
export const COMPARE_STORAGE_KEY = 'estatehub.compare';

export interface CompareContextValue {
  ids: string[];
  max: typeof COMPARE_MAX;
  isFull: boolean;
  has: (id: string) => boolean;
  /** Returns false (and shows a warning toast) when the list is full. */
  add: (id: string) => boolean;
  remove: (id: string) => void;
  /** Returns the new "in compare" state; false when adding failed because the list is full. */
  toggle: (id: string) => boolean;
  clear: () => void;
}

const CompareContext = createContext<CompareContextValue | null>(null);

function readIds(): string[] {
  try {
    const raw = window.localStorage.getItem(COMPARE_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const ids = parsed.filter((v): v is string => typeof v === 'string' && v.length > 0);
    return Array.from(new Set(ids)).slice(0, COMPARE_MAX);
  } catch {
    return [];
  }
}

function writeIds(ids: string[]) {
  try {
    window.localStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    /* storage unavailable */
  }
}

export function CompareProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [ids, setIds] = useState<string[]>(readIds);
  // Ref mirrors state so add/toggle can return a synchronous result.
  const idsRef = useRef(ids);

  const commit = useCallback((next: string[]) => {
    idsRef.current = next;
    setIds(next);
    writeIds(next);
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== COMPARE_STORAGE_KEY) return;
      const next = readIds();
      idsRef.current = next;
      setIds(next);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const has = useCallback((id: string) => ids.includes(id), [ids]);

  const add = useCallback(
    (id: string) => {
      const current = idsRef.current;
      if (current.includes(id)) return true;
      if (current.length >= COMPARE_MAX) {
        toast.warning(`You can compare up to ${COMPARE_MAX} properties. Remove one to add another.`, 'Compare list is full');
        return false;
      }
      commit([...current, id]);
      return true;
    },
    [commit, toast],
  );

  const remove = useCallback(
    (id: string) => {
      const current = idsRef.current;
      if (current.includes(id)) commit(current.filter((x) => x !== id));
    },
    [commit],
  );

  const toggle = useCallback(
    (id: string) => {
      if (idsRef.current.includes(id)) {
        remove(id);
        return false;
      }
      return add(id);
    },
    [add, remove],
  );

  const clear = useCallback(() => commit([]), [commit]);

  const value = useMemo<CompareContextValue>(
    () => ({ ids, max: COMPARE_MAX, isFull: ids.length >= COMPARE_MAX, has, add, remove, toggle, clear }),
    [ids, has, add, remove, toggle, clear],
  );

  return <CompareContext.Provider value={value}>{children}</CompareContext.Provider>;
}

export function useCompare(): CompareContextValue {
  const ctx = useContext(CompareContext);
  if (!ctx) throw new Error('useCompare must be used within <CompareProvider>');
  return ctx;
}
