import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import { useToast } from './ToastContext';

const STORAGE_KEY = 'eventide.auth';
const AuthContext = createContext(null);

function readSession() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.token || !parsed?.user) return null;
    return parsed;
  } catch {
    window.localStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(readSession);
  const [initializing, setInitializing] = useState(() => Boolean(readSession()));
  const { push } = useToast();

  const clearSession = useCallback(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    setSession(null);
  }, []);

  const logout = useCallback(
    (options = {}) => {
      clearSession();
      if (!options.silent) push('You have been signed out.', 'info');
    },
    [clearSession, push],
  );

  useEffect(() => {
    const onUnauthorized = () => {
      clearSession();
      push('Your session expired. Please sign in again.', 'warning');
    };
    window.addEventListener('eventide:unauthorized', onUnauthorized);
    return () => window.removeEventListener('eventide:unauthorized', onUnauthorized);
  }, [clearSession, push]);

  useEffect(() => {
    if (!session?.token) {
      setInitializing(false);
      return undefined;
    }

    let active = true;
    setInitializing(true);
    api.auth
      .me(session.token)
      .then(({ user }) => {
        if (!active) return;
        const next = { token: session.token, user };
        setSession(next);
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      })
      .catch(() => {
        if (active) clearSession();
      })
      .finally(() => {
        if (active) setInitializing(false);
      });

    return () => {
      active = false;
    };
  }, [session?.token, clearSession]);

  const persist = useCallback((next) => {
    setSession(next);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setInitializing(false);
  }, []);

  const login = useCallback(
    async (email, password) => {
      const result = await api.auth.login({ email, password });
      persist(result);
      push(`Welcome back, ${result.user.name.split(' ')[0]}.`, 'success');
      return result.user;
    },
    [persist, push],
  );

  const register = useCallback(
    async (payload) => {
      const result = await api.auth.register(payload);
      persist(result);
      push('Your Eventide account is ready. Find something great.', 'success');
      return result.user;
    },
    [persist, push],
  );

  const value = useMemo(
    () => ({
      token: session?.token || null,
      user: session?.user || null,
      isAuthenticated: Boolean(session?.token),
      isAdmin: session?.user?.role === 'admin',
      initializing,
      login,
      register,
      logout,
    }),
    [session, initializing, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider.');
  return context;
}
