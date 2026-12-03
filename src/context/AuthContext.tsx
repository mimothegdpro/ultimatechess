import React, { createContext, useCallback, useContext, useRef, useState } from 'react';

export interface AuthUserAccount {
  id: string;
  username: string;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  createdAt: number;
  updatedAt: number;
}

interface AuthContextValue {
  user: AuthUserAccount | null;
  authToken: string | null;
  isGuest: boolean;
  authModalOpen: boolean;
  authModalTab: 'login' | 'register';
  openAuthModal: (tab?: 'login' | 'register') => void;
  closeAuthModal: () => void;
  setAuthModalTab: (tab: 'login' | 'register') => void;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string) => Promise<void>;
  signOut: () => void;
  continueAsGuest: () => void;
  updateUsername: (nextUsername: string) => Promise<string>;
  recordLocalGameResult: (outcome: 'win' | 'loss' | 'draw', opponentRating: number) => Promise<void>;
  refreshAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function parseAuthJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status}).`);
  }
  return data;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Keep session token strictly in memory (no localStorage/sessionStorage token persistence)
  const [user, setUser] = useState<AuthUserAccount | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const tokenRef = useRef<string | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authModalTab, setAuthModalTab] = useState<'login' | 'register'>('login');

  const applyAuthSession = useCallback((nextToken: string | null, nextUser: AuthUserAccount | null) => {
    tokenRef.current = nextToken;
    setAuthToken(nextToken);
    setUser(nextUser);
  }, []);

  const openAuthModal = useCallback((tab: 'login' | 'register' = 'login') => {
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const login = useCallback(
    async (username: string, password: string) => {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });
      const data = await parseAuthJson<{ token: string; user: AuthUserAccount }>(res);
      applyAuthSession(data.token, data.user);
      setAuthModalOpen(false);
    },
    [applyAuthSession]
  );

  const register = useCallback(
    async (username: string, password: string) => {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });
      const data = await parseAuthJson<{ token: string; user: AuthUserAccount }>(res);
      applyAuthSession(data.token, data.user);
      setAuthModalOpen(false);
    },
    [applyAuthSession]
  );

  const signOut = useCallback(() => {
    applyAuthSession(null, null);
  }, [applyAuthSession]);

  const continueAsGuest = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const refreshAccount = useCallback(async () => {
    const activeToken = tokenRef.current;
    if (!activeToken) return;
    try {
      const res = await fetch('/api/auth/me', {
        headers: {
          Authorization: `Bearer ${activeToken}`,
        },
      });
      if (res.status === 401) {
        applyAuthSession(null, null);
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { user?: AuthUserAccount };
      if (data.user) {
        setUser(data.user);
      }
    } catch {
      // keep current state on transient network failure
    }
  }, [applyAuthSession]);

  const updateUsername = useCallback(
    async (nextUsername: string) => {
      const activeToken = tokenRef.current;
      if (!activeToken) {
        throw new Error('Sign in to change your username.');
      }
      const res = await fetch('/api/auth/username', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeToken}`,
        },
        body: JSON.stringify({ username: nextUsername.trim() }),
      });
      const data = await parseAuthJson<{ token: string; user: AuthUserAccount }>(res);
      applyAuthSession(data.token, data.user);
      return data.user.username;
    },
    [applyAuthSession]
  );

  const recordLocalGameResult = useCallback(
    async (outcome: 'win' | 'loss' | 'draw', opponentRating: number) => {
      const activeToken = tokenRef.current;
      if (!activeToken) return;
      const res = await fetch('/api/auth/record-game', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeToken}`,
        },
        body: JSON.stringify({ outcome, opponentRating }),
      });
      if (res.status === 401) {
        applyAuthSession(null, null);
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { user?: AuthUserAccount };
      if (data.user) {
        setUser(data.user);
      }
    },
    [applyAuthSession]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        authToken,
        isGuest: !user,
        authModalOpen,
        authModalTab,
        openAuthModal,
        closeAuthModal,
        setAuthModalTab,
        login,
        register,
        signOut,
        continueAsGuest,
        updateUsername,
        recordLocalGameResult,
        refreshAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
