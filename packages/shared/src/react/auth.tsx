import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { ApiClient, SessionHolder } from '../client';
import type { AuthSession, User } from '../types';

/** Where the session is persisted (localStorage in the browser). */
export interface SessionStorage {
  get(): Promise<string | null>;
  set(value: string): Promise<void>;
  remove(): Promise<void>;
}

/** `guest` = browsing without an account (tracked players are kept on this device only). */
export type AuthStatus = 'loading' | 'signedOut' | 'signedIn' | 'guest';

interface AuthValue {
  status: AuthStatus;
  user: User | null;
  /** Call with the session returned by `api.auth.verify` / `api.auth.reset`. */
  completeSignIn: (session: AuthSession) => Promise<void>;
  /** Skip the login and browse as a guest. */
  continueAsGuest: () => Promise<void>;
  signOut: () => Promise<void>;
  setUser: (user: User) => void;
}

const Ctx = createContext<AuthValue | null>(null);

export function AuthProvider({
  api,
  session,
  storage,
  children,
}: {
  api: ApiClient;
  session: SessionHolder;
  storage: SessionStorage;
  children: ReactNode;
}) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUserState] = useState<User | null>(null);

  const clear = useCallback(async () => {
    session.token = null;
    setUserState(null);
    setStatus('signedOut');
    await storage.remove().catch(() => {});
  }, [session, storage]);

  const persist = useCallback(
    async (token: string, u: User) => {
      session.token = token;
      await storage.set(JSON.stringify({ token, user: u })).catch(() => {});
    },
    [session, storage],
  );

  // Restore a saved session on launch. The cached user lets the app open even when the server
  // is temporarily unreachable; a 401 from any request signs the user out.
  useEffect(() => {
    let live = true;
    session.onExpired = () => void clear();
    storage
      .get()
      .then(async (raw) => {
        if (!live) return;
        const saved = raw ? (JSON.parse(raw) as { token?: string; user?: User; guest?: boolean }) : null;
        if (saved?.guest) return setStatus('guest');
        if (!saved?.token || !saved.user) return clear();
        session.token = saved.token;
        setUserState(saved.user);
        setStatus('signedIn');
        try {
          const fresh = await api.auth.me();
          if (live) {
            setUserState(fresh);
            await persist(saved.token, fresh);
          }
        } catch {
          // Offline or server down: keep the cached session. 401s are handled by onExpired.
        }
      })
      .catch(() => {
        // Couldn't read the saved session (e.g. the phone's keychain is locked). Show signed out for
        // now but keep what's saved, so the next launch can still restore it.
        if (!live) return;
        session.token = null;
        setStatus('signedOut');
      });
    return () => {
      live = false;
    };
  }, [api, session, storage, clear, persist]);

  const completeSignIn = useCallback(
    async (s: AuthSession) => {
      await persist(s.token, s.user);
      setUserState(s.user);
      setStatus('signedIn');
    },
    [persist],
  );

  const continueAsGuest = useCallback(async () => {
    session.token = null;
    setUserState(null);
    setStatus('guest');
    await storage.set(JSON.stringify({ guest: true })).catch(() => {});
  }, [session, storage]);

  const signOut = useCallback(async () => {
    if (session.token) await api.auth.logout().catch(() => {});
    await clear();
  }, [api, clear, session]);

  const setUser = useCallback(
    (u: User) => {
      setUserState(u);
      if (session.token) void persist(session.token, u);
    },
    [persist, session],
  );

  const value = useMemo(
    () => ({ status, user, completeSignIn, continueAsGuest, signOut, setUser }),
    [status, user, completeSignIn, continueAsGuest, signOut, setUser],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside <AuthProvider>');
  return v;
}
