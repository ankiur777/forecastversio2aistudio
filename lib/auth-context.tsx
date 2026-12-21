'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { SessionUser } from './server-auth';

export type { SessionUser };

type AuthContextValue = {
  user: SessionUser | null;
  token: string | null;
  loading: boolean;
  dbSetupRequired: boolean;
  adminInitialized: boolean;
  refresh: () => Promise<SessionUser | null>;
  setSession: (user: SessionUser | null, token: string | null) => void;
  logout: () => Promise<void>;
  apiFetch: (input: string, init?: RequestInit) => Promise<Response>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [dbSetupRequired, setDbSetupRequired] = useState(false);
  const [adminInitialized, setAdminInitialized] = useState(true);

  const apiFetch = useCallback(
    (input: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers || {});
      headers.set('X-Requested-With', 'vidhata-app');
      if (token && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      return fetch(input, {
        ...init,
        headers,
        credentials: 'include',
      });
    },
    [token]
  );

  const refresh = useCallback(async (): Promise<SessionUser | null> => {
    try {
      const headers = new Headers({ 'X-Requested-With': 'vidhata-app' });
      if (token) headers.set('Authorization', `Bearer ${token}`);
      const res = await fetch('/api/auth/me', {
        headers,
        credentials: 'include',
        cache: 'no-store',
      });
      const data = await res.json().catch(() => ({}));
      setDbSetupRequired(Boolean(data?.db_setup_required));
      setAdminInitialized(data?.admin_initialized !== false);
      if (res.ok && data?.user) {
        setUser(data.user as SessionUser);
        return data.user as SessionUser;
      }
      setUser(null);
      return null;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setSession = useCallback((nextUser: SessionUser | null, nextToken: string | null) => {
    setUser(nextUser);
    setToken(nextToken);
    if (nextUser) setAdminInitialized(true);
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: {
          'X-Requested-With': 'vidhata-app',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include',
      });
    } finally {
      setUser(null);
      setToken(null);
    }
  }, [token]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      loading,
      dbSetupRequired,
      adminInitialized,
      refresh,
      setSession,
      logout,
      apiFetch,
    }),
    [user, token, loading, dbSetupRequired, adminInitialized, refresh, setSession, logout, apiFetch]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
}
