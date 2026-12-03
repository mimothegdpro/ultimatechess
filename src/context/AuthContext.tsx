import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type {
  BoardThemeId,
  FlairId,
  GlobalAnnouncement,
  PieceThemeId,
  PublicUserAccount,
  RippleAccentId,
  StarterSkillTier,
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
  claimEventReward: (catalogKey: string) => Promise<AuthUserAccount>;
  recordBotResult: (botId: string, outcome: 'win' | 'loss' | 'draw') => Promise<void>;
  recordLocalGameResult: (outcome: 'win' | 'loss' | 'draw', opponentRating: number) => Promise<void>;
  refreshAccount: () => Promise<void>;
  applyUserUpdate: (nextUser: AuthUserAccount) => void;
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
  const [adminModalOpen, setAdminModalOpen] = useState<boolean>(false);
  const [activeAnnouncement, setActiveAnnouncementState] = useState<GlobalAnnouncement | null>(null);
  const [dismissedAnnId, setDismissedAnnId] = useState<string | null>(null);

  const applyAuthSession = useCallback((nextToken: string | null, nextUser: AuthUserAccount | null) => {
    tokenRef.current = nextToken;
    setAuthToken(nextToken);
    setUser(nextUser);
    if (!nextUser || nextUser.role !== 'owner') {
      setAdminModalOpen(false);
    }
  }, []);

  const applyUserUpdate = useCallback((nextUser: AuthUserAccount) => {
    setUser(nextUser);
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
      setUser(data.user);
      return data.user;
    },
    []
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
    setUser(data.user);
    return data.user;
  }, []);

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
        setUser(data.user);
      }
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
      if (res.status === 401 || res.status === 403) {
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
        claimEventReward,
        recordBotResult,
        recordLocalGameResult,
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
