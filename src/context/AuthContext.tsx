import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type {
  BoardThemeId,
  FlairId,
  GlobalAnnouncement,
  PieceThemeId,
  PublicUserAccount,
  RippleAccentId,
  StarterSkillTier,
  UserPreferences,
} from '../types/chess';

export type AuthUserAccount = PublicUserAccount;

interface AuthContextValue {
  user: AuthUserAccount | null;
  authToken: string | null;
  isGuest: boolean;
  authModalOpen: boolean;
  authModalTab: 'login' | 'register';
  adminModalOpen: boolean;
  activeAnnouncement: GlobalAnnouncement | null;
  dismissAnnouncement: (id: string) => void;
  setActiveAnnouncement: (ann: GlobalAnnouncement | null) => void;
  openAuthModal: (tab?: 'login' | 'register') => void;
  closeAuthModal: () => void;
  setAuthModalTab: (tab: 'login' | 'register') => void;
  openAdminModal: () => void;
  closeAdminModal: () => void;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string, skillTier: StarterSkillTier) => Promise<void>;
  signOut: () => void;
  continueAsGuest: () => void;
  updateUsername: (nextUsername: string) => Promise<string>;
  updateCosmetics: (updates: {
    equippedBoard?: BoardThemeId;
    equippedPiece?: PieceThemeId;
    equippedHighlight?: RippleAccentId;
    flair?: FlairId;
    title?: string;
  }) => Promise<AuthUserAccount>;
  updatePreferences: (updates: Partial<UserPreferences>) => Promise<AuthUserAccount | null>;
  claimEventReward: (catalogKey: string) => Promise<AuthUserAccount>;
  recordBotResult: (botId: string, outcome: 'win' | 'loss' | 'draw') => Promise<void>;
  recordLocalGameResult: (outcome: 'win' | 'loss' | 'draw', opponentRating: number) => Promise<void>;
  claimPuzzleReward: (puzzleId: string) => Promise<number>;
  refreshAccount: () => Promise<void>;
  applyUserUpdate: (nextUser: AuthUserAccount) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const AUTH_SESSION_STORAGE_KEY = 'chess_studio_auth_session_v1';

interface StoredAuthSession {
  token: string;
  user: AuthUserAccount;
}

function readStoredAuthSession(): StoredAuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAuthSession>;
    if (
      typeof parsed.token === 'string' &&
      parsed.token.length > 0 &&
      parsed.user &&
      typeof parsed.user.id === 'string' &&
      typeof parsed.user.username === 'string'
    ) {
      return { token: parsed.token, user: parsed.user };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredAuthSession(token: string | null, user: AuthUserAccount | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (token && user) {
      window.localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify({ token, user }));
    } else {
      window.localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota / privacy mode failures
  }
}

async function parseAuthJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status}).`);
  }
  return data;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialSessionRef = useRef<StoredAuthSession | null>(readStoredAuthSession());
  const [user, setUser] = useState<AuthUserAccount | null>(() => initialSessionRef.current?.user ?? null);
  const [authToken, setAuthToken] = useState<string | null>(() => initialSessionRef.current?.token ?? null);
  const tokenRef = useRef<string | null>(initialSessionRef.current?.token ?? null);

  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authModalTab, setAuthModalTab] = useState<'login' | 'register'>('login');
  const [adminModalOpen, setAdminModalOpen] = useState<boolean>(false);
  const [activeAnnouncement, setActiveAnnouncementState] = useState<GlobalAnnouncement | null>(null);
  const [dismissedAnnId, setDismissedAnnId] = useState<string | null>(null);

  const applyAuthSession = useCallback((nextToken: string | null, nextUser: AuthUserAccount | null) => {
    tokenRef.current = nextToken;
    setAuthToken(nextToken);
    setUser(nextUser);
    writeStoredAuthSession(nextToken, nextUser);
    if (!nextUser || nextUser.role !== 'owner') {
      setAdminModalOpen(false);
    }
  }, []);

  const applyUserUpdate = useCallback((nextUser: AuthUserAccount) => {
    setUser(nextUser);
    if (tokenRef.current) {
      writeStoredAuthSession(tokenRef.current, nextUser);
    }
  }, []);

  // Passive global announcement listener
  useEffect(() => {
    let cancelled = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;

    void fetch('/api/announcement')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { announcement?: GlobalAnnouncement | null } | null) => {
        if (!cancelled && data && data.announcement !== undefined) {
          setActiveAnnouncementState(data.announcement);
        }
      })
      .catch(() => {});

    const connectPassive = () => {
      if (cancelled) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const sock = new WebSocket(`${proto}//${window.location.host}/ws/lobby?passive=1`);
      ws = sock;

      sock.onmessage = (evt) => {
        try {
          const payload = JSON.parse(evt.data) as {
            type?: string;
            announcement?: GlobalAnnouncement | null;
          };
          if (payload.type === 'announcement:update') {
            setActiveAnnouncementState(payload.announcement ?? null);
            if (payload.announcement) {
              setDismissedAnnId((prev) => (prev === payload.announcement?.id ? prev : null));
            }
          }
        } catch {
          // ignore malformed frame
        }
      };

      sock.onclose = () => {
        if (cancelled) return;
        ws = null;
        reconnectTimer = window.setTimeout(connectPassive, 4000);
      };
    };

    connectPassive();

    return () => {
      cancelled = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (ws) {
        ws.close();
        ws = null;
      }
    };
  }, []);

  const openAuthModal = useCallback((tab: 'login' | 'register' = 'login') => {
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const openAdminModal = useCallback(() => {
    setAdminModalOpen(true);
  }, []);

  const closeAdminModal = useCallback(() => {
    setAdminModalOpen(false);
  }, []);

  const dismissAnnouncement = useCallback((id: string) => {
    setDismissedAnnId(id);
  }, []);

  const visibleAnnouncement =
    activeAnnouncement && activeAnnouncement.id !== dismissedAnnId ? activeAnnouncement : null;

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
    async (username: string, password: string, skillTier: StarterSkillTier) => {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password,
          skillTier,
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
      if (res.status === 401 || res.status === 403) {
        applyAuthSession(null, null);
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { user?: AuthUserAccount };
      if (data.user) {
        applyUserUpdate(data.user);
      }
    } catch {
      // keep current state on transient network failure
    }
  }, [applyAuthSession, applyUserUpdate]);

  // Verify and refresh persisted account session on initial load
  useEffect(() => {
    if (tokenRef.current) {
      void refreshAccount();
    }
  }, [refreshAccount]);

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

  const updateCosmetics = useCallback(
    async (updates: {
      equippedBoard?: BoardThemeId;
      equippedPiece?: PieceThemeId;
      equippedHighlight?: RippleAccentId;
      flair?: FlairId;
      title?: string;
    }) => {
      const activeToken = tokenRef.current;
      if (!activeToken) {
        throw new Error('Sign in to save locker cosmetics.');
      }
      const res = await fetch('/api/auth/cosmetics', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeToken}`,
        },
        body: JSON.stringify(updates),
      });
      const data = await parseAuthJson<{ user: AuthUserAccount }>(res);
      applyUserUpdate(data.user);
      return data.user;
    },
    [applyUserUpdate]
  );

  const updatePreferences = useCallback(
    async (updates: Partial<UserPreferences>): Promise<AuthUserAccount | null> => {
      const activeToken = tokenRef.current;
      if (!activeToken || Object.keys(updates).length === 0) return null;
      try {
        const res = await fetch('/api/auth/preferences', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${activeToken}`,
          },
          body: JSON.stringify(updates),
        });
        if (res.status === 401 || res.status === 403) {
          applyAuthSession(null, null);
          return null;
        }
        if (!res.ok) return null;
        const data = (await res.json()) as { user?: AuthUserAccount };
        if (data.user) {
          applyUserUpdate(data.user);
          return data.user;
        }
        return null;
      } catch {
        return null;
      }
    },
    [applyAuthSession, applyUserUpdate]
  );

  const claimEventReward = useCallback(async (catalogKey: string) => {
    const activeToken = tokenRef.current;
    if (!activeToken) {
      throw new Error('Sign in to claim launch event rewards.');
    }
    const res = await fetch('/api/event/claim', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${activeToken}`,
      },
      body: JSON.stringify({ catalogKey }),
    });
    const data = await parseAuthJson<{ user: AuthUserAccount }>(res);
    applyUserUpdate(data.user);
    return data.user;
  }, [applyUserUpdate]);

  const recordBotResult = useCallback(
    async (botId: string, outcome: 'win' | 'loss' | 'draw') => {
      const activeToken = tokenRef.current;
      if (!activeToken) return;
      const res = await fetch('/api/auth/bot-result', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeToken}`,
        },
        body: JSON.stringify({ botId, outcome }),
      });
      if (res.status === 401 || res.status === 403) {
        applyAuthSession(null, null);
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { user?: AuthUserAccount };
      if (data.user) {
        applyUserUpdate(data.user);
      }
    },
    [applyAuthSession, applyUserUpdate]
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
      if (res.status === 401 || res.status === 403) {
        applyAuthSession(null, null);
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { user?: AuthUserAccount };
      if (data.user) {
        applyUserUpdate(data.user);
      }
    },
    [applyAuthSession, applyUserUpdate]
  );

  const claimPuzzleReward = useCallback(
    async (puzzleId: string): Promise<number> => {
      const activeToken = tokenRef.current;
      if (!activeToken) return 0;
      const res = await fetch('/api/auth/puzzle-reward', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeToken}`,
        },
        body: JSON.stringify({ puzzleId }),
      });
      if (res.status === 401 || res.status === 403) {
        applyAuthSession(null, null);
        return 0;
      }
      if (!res.ok) return 0;
      const data = (await res.json()) as { user?: AuthUserAccount; awarded?: number };
      if (data.user) {
        applyUserUpdate(data.user);
      }
      return data.awarded || 10;
    },
    [applyAuthSession, applyUserUpdate]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        authToken,
        isGuest: !user,
        authModalOpen,
        authModalTab,
        adminModalOpen,
        activeAnnouncement: visibleAnnouncement,
        dismissAnnouncement,
        setActiveAnnouncement: setActiveAnnouncementState,
        openAuthModal,
        closeAuthModal,
        setAuthModalTab,
        openAdminModal,
        closeAdminModal,
        login,
        register,
        signOut,
        continueAsGuest,
        updateUsername,
        updateCosmetics,
        updatePreferences,
        claimEventReward,
        recordBotResult,
        recordLocalGameResult,
        claimPuzzleReward,
        refreshAccount,
        applyUserUpdate,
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
