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
import { signInWithPassword, verifyTotpCode } from '../api/auth';
import { ApiClient } from '../api/client';
import { CookieJar, isApiError } from '../api/http';
import type { AuthUser, Membership } from '../api/types';
import { clearSessionToken, loadSessionToken, saveSessionToken } from './token-store';

export type AuthStatus = 'loading' | 'signed_out' | 'two_factor' | 'signed_in';

export interface AuthContextValue {
  readonly status: AuthStatus;
  readonly user: AuthUser | null;
  readonly memberships: readonly Membership[];
  readonly pendingEmail: string | null;
  readonly client: ApiClient;
  readonly signIn: (email: string, password: string) => Promise<void>;
  readonly verifyTotp: (code: string) => Promise<void>;
  readonly cancelTwoFactor: () => void;
  readonly signOut: () => Promise<void>;
  readonly reloadMemberships: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export interface AuthProviderProps {
  readonly baseUrl: string;
  readonly children: ReactNode;
}

export function AuthProvider({ baseUrl, children }: AuthProviderProps) {
  const clientRef = useRef<ApiClient | null>(null);
  if (!clientRef.current) {
    clientRef.current = new ApiClient(baseUrl);
  }
  const client = clientRef.current;
  const jarRef = useRef(new CookieJar());
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [memberships, setMemberships] = useState<readonly Membership[]>([]);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);

  const applySession = useCallback(
    async (token: string) => {
      client.setToken(token);
      const me = await client.getMe();
      setUser(me.user);
      setMemberships(me.memberships);
      setStatus('signed_in');
      setPendingEmail(null);
    },
    [client],
  );

  const clearSession = useCallback(async () => {
    client.setToken(null);
    jarRef.current.clear();
    setUser(null);
    setMemberships([]);
    setStatus('signed_out');
    await clearSessionToken();
  }, [client]);

  useEffect(() => {
    client.onUnauthorized(() => {
      void clearSession();
    });
    return () => client.onUnauthorized(null);
  }, [client, clearSession]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const token = await loadSessionToken();
      if (!active) {
        return;
      }
      if (!token) {
        setStatus('signed_out');
        return;
      }
      try {
        await applySession(token);
      } catch {
        if (active) {
          await clearSession();
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [applySession, clearSession]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const jar = new CookieJar();
      jarRef.current = jar;
      const outcome = await signInWithPassword(client.origin, jar, email, password);
      if (outcome.kind === 'two_factor') {
        setPendingEmail(email);
        setStatus('two_factor');
        return;
      }
      await saveSessionToken(outcome.token);
      await applySession(outcome.token);
    },
    [applySession, client.origin],
  );

  const verifyTotp = useCallback(
    async (code: string) => {
      const result = await verifyTotpCode(client.origin, jarRef.current, code);
      await saveSessionToken(result.token);
      await applySession(result.token);
    },
    [applySession, client.origin],
  );

  const cancelTwoFactor = useCallback(() => {
    jarRef.current.clear();
    setPendingEmail(null);
    setStatus('signed_out');
  }, []);

  const signOut = useCallback(async () => {
    try {
      await client.signOut();
    } catch {
      // The local session is cleared even if the server call fails.
    }
    await clearSession();
  }, [clearSession, client]);

  const reloadMemberships = useCallback(async () => {
    try {
      const me = await client.getMe();
      setUser(me.user);
      setMemberships(me.memberships);
    } catch (error) {
      if (isApiError(error) && error.status === 401) {
        await clearSession();
      }
      throw error;
    }
  }, [clearSession, client]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      memberships,
      pendingEmail,
      client,
      signIn,
      verifyTotp,
      cancelTwoFactor,
      signOut,
      reloadMemberships,
    }),
    [
      status,
      user,
      memberships,
      pendingEmail,
      client,
      signIn,
      verifyTotp,
      cancelTwoFactor,
      signOut,
      reloadMemberships,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return context;
}
