import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Eye,
  Loader2,
  Search,
  Swords,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { ChessVariantId, FriendSummary } from '../../types/chess';
import { CHESS_VARIANTS } from '../../utils/variants';
import { useAuth } from '../../context/AuthContext';
import { PlayerIdentityBadge } from '../auth/PlayerIdentityBadge';

interface FriendsDrawerProps {
  onSpectateRoom: (roomCode: string) => void;
}

const CHALLENGE_TIME_CONTROLS = [
  { id: '1_0', label: '1+0 Bullet' },
  { id: '3_2', label: '3+2 Blitz' },
  { id: '5_0', label: '5+0 Blitz' },
  { id: '10_0', label: '10+0 Rapid' },
];

export const FriendsDrawer: React.FC<FriendsDrawerProps> = ({ onSpectateRoom }) => {
  const {
    user,
    authToken,
    friendsDrawerOpen,
    friendsVersion,
    challengeFeedback,
    closeFriendsDrawer,
    openAuthModal,
    sendDirectChallenge,
    clearChallengeFeedback,
  } = useAuth();

  const [friends, setFriends] = useState<FriendSummary[]>([]);
  const [incoming, setIncoming] = useState<FriendSummary[]>([]);
  const [outgoingIds, setOutgoingIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<FriendSummary[]>([]);
  const [searching, setSearching] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [challengeTargetId, setChallengeTargetId] = useState<string | null>(null);
  const [challengeVariant, setChallengeVariant] = useState<ChessVariantId>('standard');
  const [challengeTc, setChallengeTc] = useState<string>('5_0');

  const fetchFriends = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    try {
      const res = await fetch('/api/friends', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        friends?: FriendSummary[];
        incomingRequests?: FriendSummary[];
        outgoingRequests?: FriendSummary[];
      };
      setFriends(data.friends || []);
      setIncoming(data.incomingRequests || []);
      setOutgoingIds((data.outgoingRequests || []).map((u) => u.id));
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    if (!friendsDrawerOpen || !authToken) return;
    void fetchFriends();
    const timer = window.setInterval(() => {
      void fetchFriends();
    }, 6000);
    return () => window.clearInterval(timer);
  }, [friendsDrawerOpen, authToken, friendsVersion, fetchFriends]);

  useEffect(() => {
    if (!friendsDrawerOpen || !authToken) return;
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/friends/search?q=${encodeURIComponent(q)}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.ok) {
          const data = (await res.json()) as { results?: FriendSummary[] };
          setSearchResults(data.results || []);
        }
      } finally {
        setSearching(false);
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchQuery, friendsDrawerOpen, authToken]);

  if (!friendsDrawerOpen) return null;

  const friendIdSet = new Set(friends.map((f) => f.id));

  const sendFriendRequest = async (targetUserId: string) => {
    if (!authToken) return;
    setStatusError(null);
    const res = await fetch('/api/friends/request', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ targetUserId }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setStatusError(data.error || 'Could not send friend request.');
      return;
    }
    await fetchFriends();
  };

  const respondRequest = async (fromUserId: string, accept: boolean) => {
    if (!authToken) return;
    setStatusError(null);
    await fetch('/api/friends/respond', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ fromUserId, accept }),
    });
    await fetchFriends();
  };

  const removeFriend = async (friendId: string) => {
    if (!authToken) return;
    await fetch(`/api/friends/${encodeURIComponent(friendId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    await fetchFriends();
  };

  const presenceDot = (presence: FriendSummary['presence']) => {
    if (presence === 'online') return 'bg-emerald-400';
    if (presence === 'in-game') return 'bg-amber-400 animate-pulse';
    return 'bg-zinc-600';
  };

  const presenceLabel = (presence: FriendSummary['presence']) => {
    if (presence === 'online') return 'Online';
    if (presence === 'in-game') return 'In Game';
    return 'Offline';
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/60 backdrop-blur-[1px]" onClick={closeFriendsDrawer} />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-white/15 bg-[#12151D] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#161A23] px-4 py-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#95CC5C]" />
            <h2 className="font-display text-sm font-bold text-zinc-100">
              Social & Friends ({friends.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={closeFriendsDrawer}
            aria-label="Close friends drawer"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!user ? (
          <div className="flex flex-1 flex-col items-center justify-center p-6 text-center space-y-3">
            <Users className="h-10 w-10 text-zinc-600" />
            <p className="text-sm font-semibold text-zinc-200">
              Sign in to add friends, track online status, and send direct variant challenges.
            </p>
            <button
              type="button"
              onClick={() => {
                closeFriendsDrawer();
                openAuthModal('login');
              }}
              className="rounded-xl bg-[#81B64C] px-4 py-2 text-xs font-bold text-[#0C0D10] hover:bg-[#95CC5C]"
            >
              Sign In / Create Account
            </button>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            {statusError && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {statusError}
              </div>
            )}

            {challengeFeedback && (
              <div
                className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                  challengeFeedback.kind === 'error'
                    ? 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                    : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                }`}
              >
                <span>{challengeFeedback.text}</span>
                <button type="button" onClick={clearChallengeFeedback} className="text-zinc-400 hover:text-white">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Player Search */}
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Find Players
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search username..."
                  className="w-full rounded-xl border border-white/10 bg-[#0D1016] py-2 pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-[#81B64C]/50 focus:outline-none"
                />
              </div>

              {searching && (
                <div className="mt-2 flex items-center gap-2 text-xs text-zinc-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Searching...</span>
                </div>
              )}

              {!searching && searchResults.length > 0 && (
                <div className="mt-2 space-y-1.5 rounded-xl border border-white/10 bg-[#0E1118] p-2">
                  {searchResults.map((p) => {
                    const isFriend = friendIdSet.has(p.id);
                    const isOutgoing = outgoingIds.includes(p.id);
                    return (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-white/[0.04]"
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full shrink-0 ${presenceDot(p.presence)}`} />
                          <PlayerIdentityBadge
                            username={p.username}
                            role={p.role}
                            title={p.title}
                            flair={p.flair}
                            clanTag={p.clanTag}
                            rating={p.rating}
                            compact
                          />
                        </div>
                        {isFriend ? (
                          <span className="text-[11px] font-medium text-emerald-400">Friends</span>
                        ) : isOutgoing ? (
                          <span className="text-[11px] text-zinc-500">Pending</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void sendFriendRequest(p.id)}
                            className="flex items-center gap-1 rounded-lg border border-[#81B64C]/40 bg-[#81B64C]/15 px-2 py-1 text-[11px] font-semibold text-[#A7DF6E] hover:bg-[#81B64C]/25"
                          >
                            <UserPlus className="h-3 w-3" />
                            <span>Add</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Incoming Requests */}
            {incoming.length > 0 && (
              <div>
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                  Incoming Requests ({incoming.length})
                </div>
                <div className="space-y-2">
                  {incoming.map((reqUser) => (
                    <div
                      key={reqUser.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-amber-500/5 px-3 py-2"
                    >
                      <PlayerIdentityBadge
                        username={reqUser.username}
                        role={reqUser.role}
                        title={reqUser.title}
                        flair={reqUser.flair}
                        clanTag={reqUser.clanTag}
                        rating={reqUser.rating}
                        compact
                      />
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void respondRequest(reqUser.id, true)}
                          className="rounded-lg bg-emerald-500/20 p-1.5 text-emerald-300 hover:bg-emerald-500/30"
                          title="Accept friend request"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void respondRequest(reqUser.id, false)}
                          className="rounded-lg bg-rose-500/15 p-1.5 text-rose-300 hover:bg-rose-500/25"
                          title="Decline friend request"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Friends Roster */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Friends List
                </span>
                {loading && <Loader2 className="h-3 w-3 animate-spin text-zinc-500" />}
              </div>

              {friends.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-zinc-500">
                  No friends added yet. Search usernames above to connect and challenge players!
                </div>
              ) : (
                <div className="space-y-2">
                  {friends.map((friend) => {
                    const isConfiguring = challengeTargetId === friend.id;
                    return (
                      <div
                        key={friend.id}
                        className="rounded-xl border border-white/10 bg-[#171B25] p-3 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <PlayerIdentityBadge
                              username={friend.username}
                              role={friend.role}
                              title={friend.title}
                              flair={friend.flair}
                              clanTag={friend.clanTag}
                              rating={friend.rating}
                              compact
                            />
                            <div className="mt-1 flex items-center gap-1.5 text-[11px] text-zinc-400">
                              <span className={`h-2 w-2 rounded-full ${presenceDot(friend.presence)}`} />
                              <span>{presenceLabel(friend.presence)}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {friend.currentRoomCode && (
                              <button
                                type="button"
                                onClick={() => {
                                  onSpectateRoom(friend.currentRoomCode!);
                                  closeFriendsDrawer();
                                }}
                                title="Spectate friend's live match"
                                className="flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25"
                              >
                                <Eye className="h-3 w-3" />
                                <span>Watch</span>
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={friend.presence === 'offline'}
                              onClick={() =>
                                setChallengeTargetId((prev) => (prev === friend.id ? null : friend.id))
                              }
                              title={
                                friend.presence === 'offline'
                                  ? 'Friend must be online to challenge'
                                  : 'Send direct challenge'
                              }
                              className="flex items-center gap-1 rounded-lg border border-[#81B64C]/40 bg-[#81B64C]/15 px-2 py-1 text-[11px] font-semibold text-[#A7DF6E] hover:bg-[#81B64C]/25 disabled:opacity-35"
                            >
                              <Swords className="h-3 w-3" />
                              <span>Challenge</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => void removeFriend(friend.id)}
                              title="Remove friend"
                              className="rounded-lg p-1.5 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-300"
                            >
                              <UserMinus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {isConfiguring && (
                          <div className="rounded-lg border border-white/10 bg-[#0D1016] p-2.5 space-y-2">
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[10px] text-zinc-500 mb-1">Variant</label>
                                <select
                                  value={challengeVariant}
                                  onChange={(e) => setChallengeVariant(e.target.value as ChessVariantId)}
                                  className="w-full rounded border border-white/10 bg-[#161B26] px-2 py-1 text-[11px] text-zinc-100"
                                >
                                  {CHESS_VARIANTS.map((v) => (
                                    <option key={v.id} value={v.id}>
                                      {v.shortLabel}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-[10px] text-zinc-500 mb-1">Time Control</label>
                                <select
                                  value={challengeTc}
                                  onChange={(e) => setChallengeTc(e.target.value)}
                                  className="w-full rounded border border-white/10 bg-[#161B26] px-2 py-1 text-[11px] text-zinc-100"
                                >
                                  {CHALLENGE_TIME_CONTROLS.map((tc) => (
                                    <option key={tc.id} value={tc.id}>
                                      {tc.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const sent = sendDirectChallenge(friend.id, challengeVariant, challengeTc);
                                if (sent) setChallengeTargetId(null);
                              }}
                              className="w-full rounded-lg bg-[#81B64C] py-1.5 text-xs font-bold text-[#0C0D10] hover:bg-[#95CC5C]"
                            >
                              Send Live Challenge
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};
