import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { User, UserRole } from '@shared/types';
import { api } from '@/api';
import { isApiError, onSessionExpired, tokenStorage } from '@/api/http';
import type { RegisterInput } from '@/api/auth';
import type { UserPatch } from '@/api/users';

export interface AuthContextValue {
  user: User | null;
  /** True while restoring the session on boot. */
  loading: boolean;
  isAuthenticated: boolean;
  hasRole: (...roles: UserRole[]) => boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (input: RegisterInput) => Promise<User>;
  logout: () => Promise<void>;
  /** PATCH /users/me, then updates state. */
  updateUser: (patch: Partial<User>) => Promise<User>;
  /** Local-only update (e.g. after an avatar upload returned the new user). */
  setUser: (user: User | null) => void;
  refreshUser: () => Promise<User | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Broadcast sign-in / sign-out to other tabs so they don't keep a stale session. */
const CHANNEL_KEY = 'estatehub.auth';

const PATCHABLE: Array<keyof UserPatch> = ['name', 'email', 'phone', 'avatarUrl', 'bio', 'role'];

function toUserPatch(patch: Partial<User>): UserPatch {
  const out: UserPatch = {};
  for (const key of PATCHABLE) {
    if (key in patch) (out as Record<string, unknown>)[key] = patch[key];
  }
  return out;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(() => Boolean(tokenStorage.getAccessToken() || tokenStorage.getRefreshToken()));
  const userRef = useRef<User | null>(null);
  userRef.current = user;

  const setUser = useCallback((next: User | null) => {
    setUserState(next);
  }, []);

  const refreshUser = useCallback(async (): Promise<User | null> => {
    if (!tokenStorage.getAccessToken() && !tokenStorage.getRefreshToken()) {
      setUserState(null);
      return null;
    }
    try {
      const me = await api.auth.me();
      setUserState(me);
      return me;
    } catch (e) {
      // Only an auth rejection means the session is gone; keep state on network hiccups.
      if (isApiError(e) && (e.status === 401 || e.status === 403)) {
        tokenStorage.clear();
        setUserState(null);
        return null;
      }
      throw e;
    }
  }, []);

  // Restore the session on boot.
  useEffect(() => {
    let cancelled = false;
    if (!tokenStorage.getAccessToken() && !tokenStorage.getRefreshToken()) {
      setLoading(false);
      return undefined;
    }
    refreshUser()
      .catch(() => {
        /* offline at boot: stay signed-out in UI but keep tokens for the next attempt */
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshUser]);

  // Refresh failure anywhere in the app signs the user out.
  useEffect(
    () =>
      onSessionExpired(() => {
        setUserState(null);
      }),
    [],
  );

  // Cross-tab: tokens changed in another tab.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== CHANNEL_KEY) return;
      if (e.newValue == null) {
        setUserState(null);
      } else if (!userRef.current) {
        void refreshUser().catch(() => undefined);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.auth.login({ email: email.trim(), password });
    tokenStorage.set(res.tokens);
    setUserState(res.user);
    return res.user;
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const res = await api.auth.register({ ...input, email: input.email.trim(), name: input.name.trim() });
    tokenStorage.set(res.tokens);
    setUserState(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    const refreshToken = tokenStorage.getRefreshToken();
    // Clear locally first so the UI responds immediately, even if the server call fails.
    tokenStorage.clear();
    setUserState(null);
    if (refreshToken) {
      try {
        await api.auth.logout(refreshToken);
      } catch {
        /* token may already be invalid; nothing else to do */
      }
    }
  }, []);

  const updateUser = useCallback(async (patch: Partial<User>) => {
    const updated = await api.users.updateMe(toUserPatch(patch));
    setUserState(updated);
    return updated;
  }, []);

  const hasRole = useCallback((...roles: UserRole[]) => Boolean(user && roles.includes(user.role)), [user]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      isAuthenticated: user !== null,
      hasRole,
      login,
      register,
      logout,
      updateUser,
      setUser,
      refreshUser,
    }),
    [user, loading, hasRole, login, register, logout, updateUser, setUser, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>');
  return ctx;
}
