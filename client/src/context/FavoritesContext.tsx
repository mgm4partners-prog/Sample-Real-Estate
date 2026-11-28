import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '@/api';
import { getErrorMessage, isAbortError } from '@/api/http';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

export interface FavoritesContextValue {
  ids: Set<string>;
  loading: boolean;
  isFavorite: (id: string) => boolean;
  /** Optimistic; resolves to the new favorited state. Signed out: toasts, goes to /login, resolves false. */
  toggle: (propertyId: string) => Promise<boolean>;
  refresh: () => Promise<void>;
}

const FavoritesContext = createContext<FavoritesContextValue | null>(null);

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [ids, setIds] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(false);
  const idsRef = useRef(ids);
  idsRef.current = ids;
  /** Property ids with a request in flight, so double-clicks don't race. */
  const pending = useRef(new Set<string>());
  const controllerRef = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    controllerRef.current?.abort();
    if (!isAuthenticated) {
      setIds(new Set());
      return;
    }
    const controller = new AbortController();
    controllerRef.current = controller;
    setLoading(true);
    try {
      const list = await api.favorites.list(controller.signal);
      if (!controller.signal.aborted) setIds(new Set(list.map((f) => f.propertyId)));
    } catch (e) {
      if (!isAbortError(e) && !controller.signal.aborted) {
        // Non-fatal: hearts just show as empty. Avoid toasting on every page load.
        if (import.meta.env?.DEV) console.warn('[favorites] failed to load', e); // eslint-disable-line no-console
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [isAuthenticated]);

  // Reload whenever the signed-in user changes.
  useEffect(() => {
    void refresh();
    return () => controllerRef.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const isFavorite = useCallback((id: string) => ids.has(id), [ids]);

  const toggle = useCallback(
    async (propertyId: string): Promise<boolean> => {
      if (!isAuthenticated) {
        toast.info('Sign in to save homes to your favorites.');
        const redirect = `${location.pathname}${location.search}`;
        navigate(`/login?redirect=${encodeURIComponent(redirect)}`);
        return false;
      }
      const wasFavorite = idsRef.current.has(propertyId);
      if (pending.current.has(propertyId)) return wasFavorite;
      pending.current.add(propertyId);

      const apply = (favorite: boolean) =>
        setIds((prev) => {
          const next = new Set(prev);
          if (favorite) next.add(propertyId);
          else next.delete(propertyId);
          return next;
        });

      apply(!wasFavorite);
      try {
        if (wasFavorite) await api.favorites.remove(propertyId);
        else await api.favorites.add(propertyId);
        return !wasFavorite;
      } catch (e) {
        apply(wasFavorite);
        toast.error(getErrorMessage(e, 'Could not update favorites.'));
        return wasFavorite;
      } finally {
        pending.current.delete(propertyId);
      }
    },
    [isAuthenticated, location.pathname, location.search, navigate, toast],
  );

  const value = useMemo<FavoritesContextValue>(
    () => ({ ids, loading, isFavorite, toggle, refresh }),
    [ids, loading, isFavorite, toggle, refresh],
  );

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export function useFavorites(): FavoritesContextValue {
  const ctx = useContext(FavoritesContext);
  if (!ctx) throw new Error('useFavorites must be used within <FavoritesProvider>');
  return ctx;
}
