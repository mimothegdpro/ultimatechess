import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Crown,
  Flame,
  Plus,
  RefreshCw,
  Swords,
  Trophy,
  Users,
  Zap,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Sparkles,
} from 'lucide-react';
import type {
  ArenaTournament,
  FlairId,
  TournamentPlayer,
  WorkspaceSection,
} from '../../types/chess';
import { useAuth } from '../../context/AuthContext';
import { FlairIcon, OwnerRoleBadge, TournamentChampionFlairSvg } from '../auth/PlayerIdentityBadge';

interface TournamentsWorkspaceProps {
  onNavigateToRoom: (roomCode: string) => void;
  onNavigate: (section: WorkspaceSection) => void;
}

function formatCountdown(msRemaining: number): string {
  if (msRemaining <= 0) return '00:00';
  const totalSec = Math.floor(msRemaining / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) {
    return `${hours}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const TournamentsWorkspace: React.FC<TournamentsWorkspaceProps> = ({
  onNavigateToRoom,
}) => {
  const { user, authToken, openAuthModal } = useAuth();
  const [activeTournaments, setActiveTournaments] = useState<ArenaTournament[]>([]);
  const [upcomingTournaments, setUpcomingTournaments] = useState<ArenaTournament[]>([]);
  const [completedTournaments, setCompletedTournaments] = useState<ArenaTournament[]>([]);
  const [selectedTournamentId, setSelectedTournamentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(Date.now());
  const [joining, setJoining] = useState(false);

  // Owner Host Custom Modal
  const [hostModalOpen, setHostModalOpen] = useState(false);
  const [customName, setCustomName] = useState("Creator's Arena Championship");
  const [customTc, setCustomTc] = useState<'1_0' | '3_2' | '10_0'>('3_2');
  const [customDuration, setCustomDuration] = useState<number>(30);
  const [customPrizeTitle, setCustomPrizeTitle] = useState('Arena Master');
  const [customPrizeFlair, setCustomPrizeFlair] = useState<FlairId>('tournament-champion');
  const [hostError, setHostError] = useState<string | null>(null);
  const [hosting, setHosting] = useState(false);

  const isOwner = user?.role === 'owner';

  const fetchTournaments = useCallback(async () => {
    try {
      const res = await fetch('/api/tournaments');
      if (!res.ok) return;
      const data = (await res.json()) as {
        active?: ArenaTournament[];
        upcoming?: ArenaTournament[];
        completed?: ArenaTournament[];
      };
      if (data.active) setActiveTournaments(data.active);
      if (data.upcoming) setUpcomingTournaments(data.upcoming);
      if (data.completed) setCompletedTournaments(data.completed);

      // Auto-select first active or upcoming
      if (!selectedTournamentId) {
        if (data.active && data.active.length > 0) {
          setSelectedTournamentId(data.active[0].id);
        } else if (data.upcoming && data.upcoming.length > 0) {
          setSelectedTournamentId(data.upcoming[0].id);
        }
      }
    } catch {
      // offline fallback
    } finally {
      setLoading(false);
    }
  }, [selectedTournamentId]);

  useEffect(() => {
    void fetchTournaments();
    const pollInterval = window.setInterval(fetchTournaments, 3000);
    const clockInterval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearInterval(pollInterval);
      window.clearInterval(clockInterval);
    };
  }, [fetchTournaments]);

  const selectedTournament = useMemo(() => {
    return (
      activeTournaments.find((t) => t.id === selectedTournamentId) ||
      upcomingTournaments.find((t) => t.id === selectedTournamentId) ||
      completedTournaments.find((t) => t.id === selectedTournamentId) ||
      activeTournaments[0] ||
      upcomingTournaments[0] ||
      null
    );
  }, [selectedTournamentId, activeTournaments, upcomingTournaments, completedTournaments]);

  const currentParticipant = useMemo<TournamentPlayer | null>(() => {
    if (!selectedTournament) return null;
    if (user && selectedTournament.players[user.id]) {
      return selectedTournament.players[user.id];
    }
    return null;
  }, [selectedTournament, user]);

  const sortedLeaderboard = useMemo(() => {
    if (!selectedTournament) return [];
    return Object.values(selectedTournament.players).sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return a.username.localeCompare(b.username);
    });
  }, [selectedTournament]);

  const handleJoinTournament = async () => {
    if (!selectedTournament) return;
    if (!user) {
      openAuthModal('register');
      return;
    }
    setJoining(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/tournaments/join', {
        method: 'POST',
        headers,
        body: JSON.stringify({ tournamentId: selectedTournament.id }),
      });
      if (res.ok) {
        await fetchTournaments();
      }
    } finally {
      setJoining(false);
    }
  };

  const handleLeaveTournament = async () => {
    if (!selectedTournament || !user) return;
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      await fetch('/api/tournaments/leave', {
        method: 'POST',
        headers,
        body: JSON.stringify({ tournamentId: selectedTournament.id, playerId: user.id }),
      });
      await fetchTournaments();
    } catch {
      // ignore
    }
  };

  const handleOwnerTourneyAction = async (action: 'add-bots' | 'conclude') => {
    if (!isOwner || !authToken || !selectedTournament) return;
    try {
      await fetch(`/api/admin/tournaments/${encodeURIComponent(selectedTournament.id)}/${action}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      await fetchTournaments();
    } catch {
      // ignore
    }
  };

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || !authToken) return;
    setHosting(true);
    setHostError(null);
    try {
      const res = await fetch('/api/tournaments/custom', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          name: customName,
          timeControlId: customTc,
          durationMin: customDuration,
          prizeTitle: customPrizeTitle,
          prizeFlair: customPrizeFlair,
        }),
      });
      const data = (await res.json()) as { error?: string; tournament?: ArenaTournament };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create tournament.');
      }
      setHostModalOpen(false);
      await fetchTournaments();
      if (data.tournament) {
        setSelectedTournamentId(data.tournament.id);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setHostError(message);
    } finally {
      setHosting(false);
    }
  };

  const msRemaining = selectedTournament
    ? selectedTournament.status === 'upcoming'
      ? selectedTournament.startsAt - now
      : selectedTournament.endsAt - now
    : 0;

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[#131519] p-4 sm:p-6 lg:p-8 text-zinc-100">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-white/[0.08] pb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-400 shadow-[0_0_15px_rgba(245,158,11,0.2)]">
              <Trophy className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight font-display text-zinc-100">
                Arena Tournaments
              </h1>
              <p className="text-xs sm:text-sm text-zinc-400">
                Fast-paced automated arena tournaments inspired by Chess.com. Earn +50 Event Points & Champion Flairs!
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {isOwner && (
              <button
                type="button"
                onClick={() => setHostModalOpen(true)}
                className="flex items-center gap-2 rounded-lg border border-amber-400/50 bg-gradient-to-r from-amber-500 to-amber-600 px-4 py-2 text-xs sm:text-sm font-semibold text-zinc-950 shadow-[0_0_15px_rgba(245,158,11,0.35)] transition-all hover:brightness-110 active:scale-95"
              >
                <Plus className="h-4 w-4" />
                Host Custom Tournament
              </button>
            )}
            <button
              type="button"
              onClick={() => void fetchTournaments()}
              aria-label="Refresh tournaments"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-200"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Tournament Selection Selector */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-thin">
          {activeTournaments.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedTournamentId(t.id)}
              className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-all shrink-0 ${
                selectedTournament?.id === t.id
                  ? 'border border-[#81B64C] bg-[#81B64C]/20 text-[#A3E635] shadow-[0_0_12px_rgba(129,182,76,0.25)]'
                  : 'border border-white/[0.08] bg-[#1A1D24] text-zinc-300 hover:bg-[#222630]'
              }`}
            >
              <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="font-semibold">{t.name}</span>
              <span className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-[11px] text-zinc-400">
                {t.timeControlId}
              </span>
            </button>
          ))}
          {upcomingTournaments.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedTournamentId(t.id)}
              className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-all shrink-0 ${
                selectedTournament?.id === t.id
                  ? 'border border-amber-500/70 bg-amber-500/20 text-amber-300'
                  : 'border border-white/[0.08] bg-[#1A1D24] text-zinc-400 hover:bg-[#222630]'
              }`}
            >
              <Clock className="h-3.5 w-3.5 text-amber-400" />
              <span>{t.name}</span>
              <span className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                Upcoming
              </span>
            </button>
          ))}
        </div>

        {/* Selected Tournament Main View */}
        {selectedTournament ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Cols: Tournament Info + Standings */}
            <div className="lg:col-span-2 space-y-6">
              {/* Live Status Hero Card */}
              <div className="rounded-xl border border-white/[0.1] bg-gradient-to-br from-[#1B1F27] via-[#16181F] to-[#121418] p-5 sm:p-6 shadow-xl relative overflow-hidden">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      {selectedTournament.status === 'active' ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider text-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.3)]">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />
                          Live Arena
                        </span>
                      ) : selectedTournament.status === 'upcoming' ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider text-amber-300">
                          <Clock className="h-3.5 w-3.5" />
                          Starts Soon
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-800 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                          Completed
                        </span>
                      )}
                      <span className="text-xs font-mono text-zinc-400">
                        {selectedTournament.timeControlId} Blitz ({selectedTournament.durationMin}m)
                      </span>
                    </div>
                    <h2 className="text-2xl font-bold font-display text-zinc-100">
                      {selectedTournament.name}
                    </h2>
                    {selectedTournament.createdBy && (
                      <p className="text-xs text-amber-300/80 mt-0.5">
                        Hosted by Creator: {selectedTournament.createdBy}
                      </p>
                    )}
                  </div>

                  {/* Timer Display */}
                  <div className="flex flex-col items-start sm:items-end rounded-lg border border-white/[0.08] bg-black/40 px-4 py-3 shrink-0">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      {selectedTournament.status === 'upcoming' ? 'Starts In' : 'Time Remaining'}
                    </span>
                    <span className="text-2xl font-mono font-bold text-amber-400">
                      {formatCountdown(msRemaining)}
                    </span>
                  </div>
                </div>

                {/* Scoring Rules Ribbon */}
                <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/[0.08] pt-4 text-center">
                  <div className="rounded-lg bg-white/[0.03] p-2.5">
                    <span className="text-xs text-zinc-400 block">Win</span>
                    <span className="text-sm font-bold text-emerald-400">+2 pts</span>
                  </div>
                  <div className="rounded-lg bg-white/[0.03] p-2.5">
                    <span className="text-xs text-zinc-400 block">Fire Streak (2+ wins)</span>
                    <span className="text-sm font-bold text-amber-400 inline-flex items-center gap-1 justify-center">
                      <Flame className="h-3.5 w-3.5 text-amber-400" />
                      +4 pts (2x)
                    </span>
                  </div>
                  <div className="rounded-lg bg-white/[0.03] p-2.5">
                    <span className="text-xs text-zinc-400 block">Draw</span>
                    <span className="text-sm font-bold text-sky-400">+1 pt</span>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  {!currentParticipant ? (
                    <button
                      type="button"
                      disabled={joining || selectedTournament.status === 'completed'}
                      onClick={handleJoinTournament}
                      className="flex items-center gap-2 rounded-lg border border-[#81B64C] bg-gradient-to-r from-[#81B64C] to-[#699E37] px-6 py-2.5 text-sm font-bold text-white shadow-[0_0_15px_rgba(129,182,76,0.4)] transition-all hover:brightness-110 active:scale-95 disabled:opacity-50"
                    >
                      <Swords className="h-4 w-4" />
                      {joining ? 'Joining...' : 'Join Tournament'}
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300">
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        Joined as {currentParticipant.username} (Score: {currentParticipant.score} pts)
                      </span>

                      {currentParticipant.currentRoomCode ? (
                        <button
                          type="button"
                          onClick={() => onNavigateToRoom(currentParticipant.currentRoomCode!)}
                          className="flex items-center gap-2 rounded-lg border border-amber-400 bg-amber-500 px-4 py-2 text-xs sm:text-sm font-bold text-zinc-950 shadow-[0_0_15px_rgba(245,158,11,0.4)] transition-all hover:brightness-110 animate-bounce"
                        >
                          <ExternalLink className="h-4 w-4" />
                          Match Ready! Enter Room ({currentParticipant.currentRoomCode})
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
                          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping mr-1" />
                          Searching for pairing in arena queue...
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={handleLeaveTournament}
                        className="rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-200"
                      >
                        Leave Arena
                      </button>
                    </div>
                  )}

                  {isOwner && selectedTournament.status !== 'completed' && (
                    <div className="flex flex-wrap items-center gap-2 ml-auto">
                      <button
                        type="button"
                        onClick={() => void handleOwnerTourneyAction('add-bots')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
                      >
                        <Users className="h-3.5 w-3.5" />
                        Add +4 Bots
                      </button>
                      {selectedTournament.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => void handleOwnerTourneyAction('conclude')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
                        >
                          <Crown className="h-3.5 w-3.5" />
                          End &amp; Crown Winner
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Tournament Leaderboard Table */}
              <div className="rounded-xl border border-white/[0.08] bg-[#171A21] p-5 shadow-lg">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Trophy className="h-4 w-4 text-amber-400" />
                    <h3 className="font-display text-base font-bold text-zinc-100">
                      Live Standings ({sortedLeaderboard.length} Players)
                    </h3>
                  </div>
                  <span className="text-xs text-zinc-400">Updates live every round</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        <th className="py-2.5 px-3">Rank</th>
                        <th className="py-2.5 px-3">Player</th>
                        <th className="py-2.5 px-3 text-center">Score</th>
                        <th className="py-2.5 px-3 text-center">Streak</th>
                        <th className="py-2.5 px-3 text-right">W / D / L</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.04]">
                      {sortedLeaderboard.map((p, idx) => {
                        const isSelf = user && p.id === user.id;
                        return (
                          <tr
                            key={p.id}
                            className={`transition-colors ${
                              isSelf ? 'bg-[#81B64C]/15 font-semibold text-[#A3E635]' : 'hover:bg-white/[0.02]'
                            }`}
                          >
                            <td className="py-3 px-3">
                              {idx === 0 ? (
                                <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 font-bold text-amber-300">
                                  <Trophy className="h-3 w-3 text-amber-400" /> #1
                                </span>
                              ) : idx === 1 ? (
                                <span className="inline-flex items-center gap-1 rounded bg-zinc-400/20 px-2 py-0.5 font-bold text-zinc-300">
                                  #2
                                </span>
                              ) : idx === 2 ? (
                                <span className="inline-flex items-center gap-1 rounded bg-amber-700/20 px-2 py-0.5 font-bold text-amber-600">
                                  #3
                                </span>
                              ) : (
                                <span className="text-zinc-500 font-mono">#{idx + 1}</span>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-zinc-100">{p.username}</span>
                                {p.role === 'owner' && <OwnerRoleBadge compact />}
                                {p.flair && <FlairIcon flair={p.flair} className="h-3.5 w-3.5 shrink-0" />}
                                {p.title && (
                                  <span className="rounded bg-white/[0.06] px-1 py-0.5 text-[10px] text-zinc-400">
                                    {p.title}
                                  </span>
                                )}
                                {p.isBot && (
                                  <span className="rounded bg-sky-500/15 border border-sky-500/30 px-1 py-0.5 text-[9px] uppercase font-mono text-sky-400">
                                    BOT
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-center">
                              <span className="font-mono font-bold text-amber-400 text-sm">
                                {p.score}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-center">
                              {p.streak >= 2 ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-400 animate-pulse">
                                  <Flame className="h-3 w-3 text-amber-400" />
                                  {p.streak}🔥
                                </span>
                              ) : (
                                <span className="text-zinc-500 text-xs">{p.streak}</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-xs text-zinc-400">
                              <span className="text-emerald-400">{p.wins}</span> /{' '}
                              <span className="text-sky-400">{p.draws}</span> /{' '}
                              <span className="text-rose-400">{p.losses}</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Right Col: Rewards & Recent Results */}
            <div className="space-y-6">
              {/* Prize Card */}
              <div className="rounded-xl border border-amber-500/30 bg-gradient-to-b from-amber-500/10 via-[#191C24] to-[#14161C] p-5 shadow-lg">
                <div className="flex items-center gap-2 mb-3">
                  <TournamentChampionFlairSvg className="h-5 w-5" />
                  <h3 className="font-display text-base font-bold text-amber-300">
                    Tournament Rewards
                  </h3>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed mb-4">
                  When this 30-minute arena concludes, the #1 champion on the live standings automatically earns:
                </p>
                <div className="space-y-2.5">
                  <div className="flex items-center gap-3 rounded-lg border border-white/[0.08] bg-black/30 p-2.5">
                    <TournamentChampionFlairSvg className="h-5 w-5 shrink-0" />
                    <div>
                      <span className="text-xs font-bold text-zinc-200 block">
                        Tournament Champion Trophy Flair
                      </span>
                      <span className="text-[10px] text-zinc-400">
                        Equippable in Themes & Locker permanently
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 rounded-lg border border-white/[0.08] bg-black/30 p-2.5">
                    <Sparkles className="h-5 w-5 text-amber-400 shrink-0" />
                    <div>
                      <span className="text-xs font-bold text-zinc-200 block">
                        +50 Event Points
                      </span>
                      <span className="text-[10px] text-zinc-400">
                        Spend on limited launch cosmetic unlocks
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Recent Results Feed */}
              <div className="rounded-xl border border-white/[0.08] bg-[#171A21] p-5 shadow-lg">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Swords className="h-4 w-4 text-zinc-400" />
                    <h3 className="font-display text-sm font-bold text-zinc-200">
                      Recent Match Results
                    </h3>
                  </div>
                </div>
                {selectedTournament.recentResults.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-3 text-center">
                    No completed games yet. Games will appear here as they conclude!
                  </p>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {selectedTournament.recentResults.map((r, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between rounded-lg border border-white/[0.04] bg-white/[0.02] p-2 text-xs"
                      >
                        <div className="flex items-center gap-1.5 truncate max-w-[70%]">
                          <span className="font-semibold text-zinc-200 truncate">{r.whiteName}</span>
                          <span className="text-zinc-500 text-[10px]">vs</span>
                          <span className="font-semibold text-zinc-200 truncate">{r.blackName}</span>
                        </div>
                        <span className="font-mono font-bold text-[11px] text-amber-400 shrink-0">
                          {r.result}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-white/[0.08] bg-[#171A21] p-12 text-center">
            <Trophy className="h-10 w-10 text-zinc-500 mx-auto mb-3" />
            <h3 className="text-base font-bold text-zinc-300">No active tournaments</h3>
            <p className="text-xs text-zinc-500 mt-1">
              Hourly Blitz Arena will automatically start at the top of the hour!
            </p>
          </div>
        )}

        {/* Owner Host Custom Tournament Modal */}
        {hostModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-xl border border-amber-500/40 bg-[#1A1D24] p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                <div className="flex items-center gap-2">
                  <Crown className="h-5 w-5 text-amber-400" />
                  <h3 className="font-display text-lg font-bold text-zinc-100">
                    Host Custom Tournament (Owner)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setHostModalOpen(false)}
                  className="rounded p-1 text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-200"
                >
                  ✕
                </button>
              </div>

              {hostError && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{hostError}</span>
                </div>
              )}

              <form onSubmit={handleCreateCustom} className="space-y-4 text-xs sm:text-sm">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    Tournament Name
                  </label>
                  <input
                    type="text"
                    required
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    className="w-full rounded-lg border border-white/[0.1] bg-black/40 px-3 py-2 text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none"
                    placeholder="e.g. Creator's Blitz Arena Cup"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1">
                      Time Control
                    </label>
                    <select
                      value={customTc}
                      onChange={(e) => setCustomTc(e.target.value as '1_0' | '3_2' | '10_0')}
                      className="w-full rounded-lg border border-white/[0.1] bg-black/40 px-3 py-2 text-zinc-100 focus:border-amber-400 focus:outline-none"
                    >
                      <option value="1_0">1+0 Bullet</option>
                      <option value="3_2">3+2 Blitz</option>
                      <option value="10_0">10+0 Rapid</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1">
                      Duration (Minutes)
                    </label>
                    <select
                      value={customDuration}
                      onChange={(e) => setCustomDuration(Number(e.target.value))}
                      className="w-full rounded-lg border border-white/[0.1] bg-black/40 px-3 py-2 text-zinc-100 focus:border-amber-400 focus:outline-none"
                    >
                      <option value="15">15 Minutes</option>
                      <option value="30">30 Minutes</option>
                      <option value="45">45 Minutes</option>
                      <option value="60">60 Minutes</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1">
                      Custom Prize Title
                    </label>
                    <input
                      type="text"
                      value={customPrizeTitle}
                      onChange={(e) => setCustomPrizeTitle(e.target.value)}
                      className="w-full rounded-lg border border-white/[0.1] bg-black/40 px-3 py-2 text-zinc-100 focus:border-amber-400 focus:outline-none"
                      placeholder="Arena Master"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1">
                      Prize Flair
                    </label>
                    <select
                      value={customPrizeFlair}
                      onChange={(e) => setCustomPrizeFlair(e.target.value as FlairId)}
                      className="w-full rounded-lg border border-white/[0.1] bg-black/40 px-3 py-2 text-zinc-100 focus:border-amber-400 focus:outline-none"
                    >
                      <option value="tournament-champion">Tournament Champion Trophy</option>
                      <option value="supreme-architect">Supreme Architect Crown</option>
                      <option value="tactician-flame">Tactician Flame</option>
                      <option value="knight-crest">Knight Crest</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setHostModalOpen(false)}
                    className="rounded-lg border border-white/[0.08] px-4 py-2 text-xs font-medium text-zinc-400 hover:bg-white/[0.04]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={hosting}
                    className="flex items-center gap-1.5 rounded-lg border border-amber-400 bg-amber-500 px-5 py-2 text-xs font-bold text-zinc-950 shadow-[0_0_15px_rgba(245,158,11,0.4)] hover:brightness-110 active:scale-95 disabled:opacity-50"
                  >
                    <Zap className="h-4 w-4" />
                    {hosting ? 'Launching...' : 'Launch Tournament & Announce'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
