import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type {
  BoardThemeId,
  ChessVariantId,
  DirectChallengeInvite,
  FlairId,
  GlobalAnnouncement,
  PieceThemeId,
  PublicUserAccount,
  RippleAccentId,
  StarterSkillTier,
  UserPreferences,
} from '../types/chess';

export type AuthUserAccount = PublicUserAccount;

export interface AcceptedDirectChallengeMatch {
  code: string;
  seat: 'w' | 'b';
  playerToken: string;
  playerName: string;
}

interface AuthContextValue {
  user: AuthUserAccount | null;
  authToken: string | null;
  isGuest: boolean;
  authModalOpen: boolean;
  authModalTab: 'login' | 'register';
  adminModalOpen: boolean;
  friendsDrawerOpen: boolean;
  friendsVersion: number;
  doubleXpUntilMs: number;
  pendingIncomingChallenges: DirectChallengeInvite[];
  pendingAcceptedMatch: AcceptedDirectChallengeMatch | null;
  challengeFeedback: { kind: 'info' | 'error'; text: string } | null;
  activeAnnouncement: GlobalAnnouncement | null;
  dismissAnnouncement: (id: string) => void;
  setActiveAnnouncement: (ann: GlobalAnnouncement | null) => void;
  openAuthModal: (tab?: 'login' | 'register') => void;
  closeAuthModal: () => void;
  setAuthModalTab: (tab: 'login' | 'register') => void;
  openAdminModal: () => void;
  closeAdminModal: () => void;
  openFriendsDrawer: () => void;
  closeFriendsDrawer: () => void;
  clearPendingAcceptedMatch: () => void;
  clearChallengeFeedback: () => void;
  sendDirectChallenge: (targetUserId: string, variant: ChessVariantId, timeControlId: string) => boolean;
  respondDirectChallenge: (challengeId: string, accept: boolean) => void;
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
  const [friendsDrawerOpen, setFriendsDrawerOpen] = useState<boolean>(false);
  const [friendsVersion, setFriendsVersion] = useState<number>(0);
  const [doubleXpUntilMs, setDoubleXpUntilMs] = useState<number>(0);
  const [pendingIncomingChallenges, setPendingIncomingChallenges] = useState<DirectChallengeInvite[]>([]);
  const [pendingAcceptedMatch, setPendingAcceptedMatch] = useState<AcceptedDirectChallengeMatch | null>(null);
  const [challengeFeedback, setChallengeFeedback] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const [activeAnnouncement, setActiveAnnouncementState] = useState<GlobalAnnouncement | null>(null);
  const [dismissedAnnId, setDismissedAnnId] = useState<string | null>(null);

  const passiveWsRef = useRef<WebSocket | null>(null);

  const sendPresenceAuth = useCallback((sock: WebSocket | null, tok: string | null) => {
    if (!sock || sock.readyState !== WebSocket.OPEN) return;
    sock.send(
      JSON.stringify({
        type: 'presence:auth',
        authToken: tok || null,
      })
    );
  }, []);

  const applyAuthSession = useCallback(
    (nextToken: string | null, nextUser: AuthUserAccount | null) => {
      tokenRef.current = nextToken;
      setAuthToken(nextToken);
      setUser(nextUser);
      writeStoredAuthSession(nextToken, nextUser);
      sendPresenceAuth(passiveWsRef.current, nextToken);
      if (!nextUser) {
        setPendingIncomingChallenges([]);
      }
      if (!nextUser || nextUser.role !== 'owner') {
        setAdminModalOpen(false);
      }
    },
    [sendPresenceAuth]
  );

  const applyUserUpdate = useCallback((nextUser: AuthUserAccount) => {
    setUser(nextUser);
    if (tokenRef.current) {
      writeStoredAuthSession(tokenRef.current, nextUser);
    }
  }, []);

  // Passive global announcement + presence + double XP + direct challenge listener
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
      passiveWsRef.current = sock;

      sock.onopen = () => {
        if (tokenRef.current) {
          sendPresenceAuth(sock, tokenRef.current);
        }
      };

      sock.onmessage = (evt) => {
        try {
          const payload = JSON.parse(evt.data) as {
            type?: string;
            announcement?: GlobalAnnouncement | null;
            doubleXpUntilMs?: number;
            invite?: DirectChallengeInvite;
            challengeId?: string;
            byUsername?: string;
            error?: string;
            code?: string;
            seat?: 'w' | 'b';
            playerToken?: string;
            playerName?: string;
          };
          if (payload.type === 'announcement:update') {
            setActiveAnnouncementState(payload.announcement ?? null);
            if (payload.announcement) {
              setDismissedAnnId((prev) => (prev === payload.announcement?.id ? prev : null));
            }
          } else if (payload.type === 'doublexp:update') {
            setDoubleXpUntilMs(typeof payload.doubleXpUntilMs === 'number' ? payload.doubleXpUntilMs : 0);
          } else if (payload.type === 'friends:refresh') {
            setFriendsVersion((v) => v + 1);
          } else if (payload.type === 'challenge:incoming' && payload.invite) {
            const incoming = payload.invite;
            setPendingIncomingChallenges((prev) => [
              incoming,
              ...prev.filter((c) => c.id !== incoming.id && c.expiresAt > Date.now()),
            ]);
          } else if (payload.type === 'challenge:sent' && payload.invite) {
            setChallengeFeedback({
              kind: 'info',
              text: 'Challenge sent! Waiting for opponent to accept...',
            });
          } else if (payload.type === 'challenge:declined') {
            setChallengeFeedback({
              kind: 'info',
              text: `${payload.byUsername || 'Opponent'} declined your challenge.`,
            });
          } else if (payload.type === 'challenge:error') {
            setChallengeFeedback({
              kind: 'error',
              text: payload.error || 'Unable to send challenge.',
            });
          } else if (
            payload.type === 'challenge:accepted' &&
            payload.code &&
            payload.seat &&
            payload.playerToken
          ) {
            if (payload.challengeId) {
              setPendingIncomingChallenges((prev) => prev.filter((c) => c.id !== payload.challengeId));
            }
            setChallengeFeedback(null);
            setFriendsDrawerOpen(false);
            setPendingAcceptedMatch({
              code: payload.code,
              seat: payload.seat,
              playerToken: payload.playerToken,
              playerName: payload.playerName || 'Player',
            });
          }
        } catch {
          // ignore malformed frame
        }
      };

      sock.onclose = () => {
        if (passiveWsRef.current === sock) {
          passiveWsRef.current = null;
        }
        if (cancelled) return;
        ws = null;
        reconnectTimer = window.setTimeout(connectPassive, 4000);
      };
    };

    connectPassive();

    const expireTimer = window.setInterval(() => {
      const now = Date.now();
      setPendingIncomingChallenges((prev) => {
        const filtered = prev.filter((c) => c.expiresAt > now);
        return filtered.length === prev.length ? prev : filtered;
      });
    }, 2000);

    return () => {
      cancelled = true;
      window.clearInterval(expireTimer);
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (ws) {
        ws.close();
        ws = null;
      }
      if (passiveWsRef.current === ws) {
        passiveWsRef.current = null;
      }
    };
  }, [sendPresenceAuth]);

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

  const openFriendsDrawer = useCallback(() => {
    setFriendsDrawerOpen(true);
  }, []);

  const closeFriendsDrawer = useCallback(() => {
    setFriendsDrawerOpen(false);
  }, []);

  const clearPendingAcceptedMatch = useCallback(() => {
    setPendingAcceptedMatch(null);
  }, []);

  const clearChallengeFeedback = useCallback(() => {
    setChallengeFeedback(null);
  }, []);

  const sendDirectChallenge = useCallback(
    (targetUserId: string, variant: ChessVariantId, timeControlId: string): boolean => {
      const sock = passiveWsRef.current;
      const tok = tokenRef.current;
      if (!tok) {
        setChallengeFeedback({ kind: 'error', text: 'Sign in to send direct challenges.' });
        return false;
      }
      if (!sock || sock.readyState !== WebSocket.OPEN) {
        setChallengeFeedback({ kind: 'error', text: 'Lobby connection is reconnecting. Try again in a moment.' });
        return false;
      }
      sock.send(
        JSON.stringify({
          type: 'challenge:send',
          authToken: tok,
          targetUserId,
          variant,
          timeControlId,
        })
      );
      return true;
    },
    []
  );

  const respondDirectChallenge = useCallback((challengeId: string, accept: boolean) => {
    setPendingIncomingChallenges((prev) => prev.filter((c) => c.id !== challengeId));
    const sock = passiveWsRef.current;
    const tok = tokenRef.current;
    if (!tok || !sock || sock.readyState !== WebSocket.OPEN) return;
    sock.send(
      JSON.stringify({
        type: 'challenge:respond',
        authToken: tok,
        challengeId,
        accept,
      })
    );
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
        friendsDrawerOpen,
        friendsVersion,
        doubleXpUntilMs,
        pendingIncomingChallenges,
        pendingAcceptedMatch,
        challengeFeedback,
        openFriendsDrawer,
        closeFriendsDrawer,
        clearPendingAcceptedMatch,
        clearChallengeFeedback,
        sendDirectChallenge,
        respondDirectChallenge,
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
