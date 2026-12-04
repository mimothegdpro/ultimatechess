import React, { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  ChevronRight,
  Clock,
  ClipboardCheck,
  Compass,
  Crown,
  Flame,
  GitBranch,
  History,
  Library,
  LogIn,
  Medal,
  Palette,
  Play,
  Puzzle,
  Radio,
  Sparkles,
  Swords,
  Trophy,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';
import { CURATED_PUZZLES } from '../../data/puzzles';
import { THE_BEGINNING_EVENT } from '../../data/cosmetics';
import { useAuth } from '../../context/AuthContext';
import { FlairIcon, OwnerRoleBadge, PlayerIdentityBadge } from '../auth/PlayerIdentityBadge';
import { MatchReplayModal } from '../replay/MatchReplayModal';
import type {
  ActivityFeedItem,
  ArenaTournament,
  DailyQuestItem,
  GameReviewReport,
  LeaderboardEntry,
  MatchHistoryEntry,
  PuzzleStats,
  RepertoireLine,
  StoredGame,
  StudioSettings,
  WorkspaceSection,
  WorkspaceTab,
} from '../../types/chess';

interface HomeDashboardProps {
  settings: StudioSettings;
  tabs: WorkspaceTab[];
  games: StoredGame[];
  reviews: GameReviewReport[];
  puzzleStats: PuzzleStats;
  repertoireLines: RepertoireLine[];
  onNavigate: (section: WorkspaceSection) => void;
  onSelectTab: (tabId: string) => void;
  onNewAnalysisTab: () => void;
  onOpenGameInAnalysis: (pgn: string, title: string, targetPly?: number) => void;
  onOpenGameInReview: (pgn: string) => void;
}

function getCountdownParts(endsAtMs: number): {
  expired: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
} {
  const diff = endsAtMs - Date.now();
  if (diff <= 0) {
    return { expired: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { expired: false, days, hours, minutes, seconds };
}

function formatShortCountdown(msRemaining: number): string {
  if (msRemaining <= 0) return '00:00';
  const totalSec = Math.floor(msRemaining / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    return `${hrs}h ${String(mins % 60).padStart(2, '0')}m`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  settings,
  tabs,
  games,
  reviews,
  puzzleStats,
  repertoireLines,
  onNavigate,
  onSelectTab,
  onNewAnalysisTab,
  onOpenGameInAnalysis,
  onOpenGameInReview,
}) => {
  const { user, authToken, doubleXpUntilMs, openAuthModal, openAdminModal, refreshAccount } = useAuth();
  const [countdown, setCountdown] = useState(() => getCountdownParts(THE_BEGINNING_EVENT.endsAtMs));
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [lobbyOnline, setLobbyOnline] = useState<number>(42);
  const [openTablesCount, setOpenTablesCount] = useState<number>(3);
  const [activeTournament, setActiveTournament] = useState<ArenaTournament | null>(null);
  const [activityFeed, setActivityFeed] = useState<ActivityFeedItem[]>([]);
  const [topPlayers, setTopPlayers] = useState<LeaderboardEntry[]>([]);
  const [dailyQuests, setDailyQuests] = useState<DailyQuestItem[]>([]);
  const [matchHistory, setMatchHistory] = useState<MatchHistoryEntry[]>([]);
  const [replayMatch, setReplayMatch] = useState<MatchHistoryEntry | null>(null);
  const [claimingQuestId, setClaimingQuestId] = useState<string | null>(null);

  const loadLiveHub = useCallback(async () => {
    try {
      const [tourneyRes, lobbyRes, feedRes, lbRes] = await Promise.all([
        fetch('/api/tournaments'),
        fetch('/api/online/rooms'),
        fetch('/api/activity-feed'),
        fetch('/api/leaderboard'),
      ]);

      if (tourneyRes.ok) {
        const tData = (await tourneyRes.json()) as {
          active?: ArenaTournament[];
          upcoming?: ArenaTournament[];
        };
        setActiveTournament(tData.active?.[0] || tData.upcoming?.[0] || null);
      }
      if (lobbyRes.ok) {
        const lData = (await lobbyRes.json()) as {
          lobbyOnline?: number;
          rooms?: unknown[];
        };
        if (typeof lData.lobbyOnline === 'number') setLobbyOnline(lData.lobbyOnline);
        if (Array.isArray(lData.rooms)) setOpenTablesCount(lData.rooms.length);
      }
      if (feedRes.ok) {
        const fData = (await feedRes.json()) as { feed?: ActivityFeedItem[] };
        if (fData.feed) setActivityFeed(fData.feed.slice(0, 6));
      }
      if (lbRes.ok) {
        const lbData = (await lbRes.json()) as {
          leaderboard?: LeaderboardEntry[];
          clubMasters?: LeaderboardEntry[];
        };
        const merged = [...(lbData.leaderboard || []), ...(lbData.clubMasters || [])]
          .sort((a, b) => b.rating - a.rating)
          .slice(0, 5)
          .map((e, i) => ({ ...e, rank: i + 1 }));
        setTopPlayers(merged);
      }
    } catch {
      // ignore transient poll failures
    }
  }, []);

  useEffect(() => {
    void loadLiveHub();
    const poll = window.setInterval(() => void loadLiveHub(), 12_000);
    return () => window.clearInterval(poll);
  }, [loadLiveHub]);

  const loadPersonalProgress = useCallback(async () => {
    if (!authToken) {
      setDailyQuests([]);
      setMatchHistory([]);
      return;
    }
    try {
      const [qRes, mRes] = await Promise.all([
        fetch('/api/quests', { headers: { Authorization: `Bearer ${authToken}` } }),
        fetch('/api/match-history', { headers: { Authorization: `Bearer ${authToken}` } }),
      ]);
      if (qRes.ok) {
        const qData = (await qRes.json()) as { quests?: DailyQuestItem[] };
        setDailyQuests(qData.quests || []);
      }
      if (mRes.ok) {
        const mData = (await mRes.json()) as { matches?: MatchHistoryEntry[] };
        setMatchHistory(mData.matches || []);
      }
    } catch {
      // ignore transient error
    }
  }, [authToken]);

  useEffect(() => {
    void loadPersonalProgress();
  }, [loadPersonalProgress, user?.updatedAt]);

  const handleClaimQuest = async (questId: string) => {
    if (!authToken) return;
    setClaimingQuestId(questId);
    try {
      const res = await fetch('/api/quests/claim', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ questId }),
      });
      if (res.ok) {
        await Promise.all([loadPersonalProgress(), refreshAccount()]);
      }
    } finally {
      setClaimingQuestId(null);
    }
  };

  useEffect(() => {
    const id = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      setCountdown(getCountdownParts(THE_BEGINNING_EVENT.endsAtMs));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const dueCount = repertoireLines.filter((l) => l.nextReviewAt <= Date.now()).length;
  const whiteRepCount = repertoireLines.filter((l) => l.side === 'white').length;
  const blackRepCount = repertoireLines.filter((l) => l.side === 'black').length;

  const weakestRepertoire = [...repertoireLines]
    .filter((l) => l.attempts > 0)
    .sort((a, b) => a.correct / a.attempts - b.correct / b.attempts)[0];

  const unreviewedGame = games.find((g) => !g.reviewed);
  const defeatedBotCount = user?.defeatedBots.length ?? 0;

  return (
    <div className="h-full overflow-y-auto bg-[#16181C] p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Chess.com-Inspired Hero + Account Card */}
        <section className="rounded-lg border border-white/[0.08] bg-gradient-to-br from-[#1E2229] via-[#181B21] to-[#14171C] p-5 sm:p-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2 max-w-2xl">
              {user ? (
                <div className="space-y-2">
                  <PlayerIdentityBadge
                    username={user.username}
                    role={user.role}
                    title={user.title}
                    flair={user.flair}
                    clanTag={user.clanTag}
                    rating={user.rating}
                    showTitleAbove
                  />
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-100">
                    Ready for your next game?
                  </h1>
                  <p className="text-xs sm:text-sm text-zinc-400">
                    Record: {user.wins}W / {user.losses}L / {user.draws}D · Boss Gauntlet:{' '}
                    {user.bossStageCleared ?? 0}/10 · Event Sparks:{' '}
                    <span className="font-mono font-semibold text-amber-300 tabular-nums">
                      {user.role === 'owner' && user.infiniteUnlock ? 'INFINITE' : user.eventCurrency}
                    </span>
                    {doubleXpUntilMs > nowMs && (
                      <span className="ml-2 inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                        2X SPARKS ACTIVE
                      </span>
                    )}
                  </p>
                </div>
              ) : (
                <>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-100">
                    Play Chess Online &amp; Train Against Stockfish
                  </h1>
                  <p className="text-xs sm:text-sm text-zinc-400">
                    Join hourly Blitz Arenas, battle 7 rated personality bots, solve daily tactical puzzles for Event Sparks, or compete on the global leaderboard.
                  </p>
                </>
              )}
            </div>

            {/* Obvious Login / Sign Up OR Signed-in Quick Controls */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {user ? (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('online')}
                    className="flex h-10 items-center gap-2 rounded-md bg-[#81B64C] px-4 text-xs font-bold text-[#0C0D10] hover:bg-[#95CC5C] whitespace-nowrap"
                  >
                    <Zap className="h-4 w-4" />
                    <span>Quick Play Online</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('locker')}
                    className="flex h-10 items-center gap-2 rounded-md border border-white/15 bg-[#232730] px-4 text-xs font-semibold text-zinc-100 hover:bg-[#2C313D] whitespace-nowrap"
                  >
                    <Palette className="h-4 w-4 text-sky-300" />
                    <span>Themes &amp; Locker</span>
                  </button>
                  {user.role === 'owner' && (
                    <button
                      type="button"
                      onClick={openAdminModal}
                      className="flex h-10 items-center gap-2 rounded-md border border-amber-400/50 bg-amber-500/15 px-4 text-xs font-bold text-amber-200 hover:bg-amber-500/25 whitespace-nowrap shadow-[0_0_15px_rgba(245,158,11,0.2)]"
                    >
                      <Crown className="h-4 w-4" />
                      <span>Owner Command Center</span>
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => openAuthModal('register')}
                    className="flex h-10 items-center gap-2 rounded-md bg-[#81B64C] px-5 text-xs font-bold text-[#0C0D10] shadow-lg shadow-[#81B64C]/20 hover:bg-[#95CC5C] whitespace-nowrap"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>Sign Up Free</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openAuthModal('login')}
                    className="flex h-10 items-center gap-2 rounded-md border border-white/15 bg-[#232730] px-4 text-xs font-semibold text-zinc-100 hover:bg-[#2C313D] whitespace-nowrap"
                  >
                    <LogIn className="h-4 w-4 text-[#95CC5C]" />
                    <span>Log In</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Live Presence & Active Arena Tournament Strip */}
        <section className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {/* Live Online Pulse */}
          <div className="flex items-center justify-between gap-4 rounded-lg border border-emerald-500/30 bg-gradient-to-r from-emerald-500/10 via-[#181C23] to-[#161920] px-4 py-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-emerald-400/35 bg-emerald-500/15 text-emerald-300">
                <Radio className="h-5 w-5 animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-display text-sm font-bold text-zinc-100 tabular-nums">
                    {lobbyOnline} Players Online
                  </span>
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                </div>
                <p className="text-[11px] text-zinc-400 tabular-nums">
                  {openTablesCount} live lobby tables · Instant 5s Smart Pairing
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('online')}
              className="shrink-0 rounded-md border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
            >
              Open Lobby
            </button>
          </div>

          {/* Active Arena Tournament Card */}
          <div className="lg:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-amber-500/35 bg-gradient-to-r from-[#211C15] via-[#1B1D25] to-[#151820] px-4 py-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-amber-400/40 bg-amber-500/15 text-amber-300">
                <Trophy className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-amber-300">
                    {activeTournament?.status === 'active' ? 'Live Arena' : 'Next Arena'}
                  </span>
                  <span className="font-mono text-[11px] text-zinc-400">
                    {activeTournament?.timeControlId || '3+2'} ·{' '}
                    {activeTournament ? Object.keys(activeTournament.players).length : 3} contestants
                  </span>
                </div>
                <div className="truncate font-display text-sm font-bold text-zinc-100 mt-0.5">
                  {activeTournament?.name || 'Hourly Blitz Arena (3+2)'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {activeTournament && (
                <div className="rounded border border-white/[0.08] bg-black/40 px-2.5 py-1 text-right">
                  <div className="text-[9px] uppercase text-zinc-400">
                    {activeTournament.status === 'upcoming' ? 'Starts In' : 'Ends In'}
                  </div>
                  <div className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                    {formatShortCountdown(
                      (activeTournament.status === 'upcoming'
                        ? activeTournament.startsAt
                        : activeTournament.endsAt) - nowMs
                    )}
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={() => onNavigate('tournaments')}
                className="flex items-center gap-1.5 rounded-md bg-amber-500 px-3.5 py-2 text-xs font-bold text-[#171104] hover:bg-amber-400 whitespace-nowrap"
              >
                <Swords className="h-3.5 w-3.5" />
                <span>Enter Arena</span>
              </button>
            </div>
          </div>
        </section>

        {/* Limited-Time Event Banner: 'The Beginning' */}
        <section className="relative overflow-hidden rounded-lg border border-amber-400/35 bg-gradient-to-r from-[#231B12] via-[#1C1814] to-[#191B22] p-4 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded border border-amber-400/45 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-200">
                  <Sparkles className="h-3 w-3" />
                  <span>30-Day Launch Event</span>
                </span>
                <span className="font-mono text-[11px] text-zinc-400">
                  Ends January 2, 2027
                </span>
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-amber-100">
                The Beginning
              </h2>
              <p className="text-xs text-zinc-300 max-w-2xl">
                Earn Event Sparks from Puzzles (+10), Bot Gauntlet (+25), Online Wins (+30), and Arena Championships (+50) to unlock limited-edition legacy boards, piece trails, flairs, and titles!
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <div className="flex items-center gap-1.5 rounded-md border border-amber-400/30 bg-[#11100E] px-3 py-2">
                <Clock className="h-4 w-4 text-amber-300 shrink-0 mr-1" />
                {countdown.expired ? (
                  <span className="font-mono text-xs font-bold text-red-300">
                    Event Ended — Legacy Locked
                  </span>
                ) : (
                  <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                    <div className="text-sm font-bold text-amber-200">{countdown.days}d</div>
                    <span className="text-zinc-600">:</span>
                    <div className="text-sm font-bold text-amber-200">
                      {String(countdown.hours).padStart(2, '0')}h
                    </div>
                    <span className="text-zinc-600">:</span>
                    <div className="text-sm font-bold text-amber-200">
                      {String(countdown.minutes).padStart(2, '0')}m
                    </div>
                    <span className="text-zinc-600">:</span>
                    <div className="text-sm font-bold text-amber-300">
                      {String(countdown.seconds).padStart(2, '0')}s
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => onNavigate('locker')}
                className="flex h-10 items-center gap-1.5 rounded-md bg-amber-400 px-4 text-xs font-bold text-[#14110B] hover:bg-amber-300 whitespace-nowrap"
              >
                <span>{countdown.expired ? 'View Legacy Vault' : 'Claim Event Rewards'}</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>

        {/* 6 Quick-Play & Competitive Mode Cards */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <button
            type="button"
            onClick={() => onNavigate('online')}
            className="group flex flex-col justify-between rounded-lg border border-white/[0.08] bg-[#1E2127] p-4 text-left transition-colors hover:border-[#81B64C]/60 hover:bg-[#242830]"
          >
            <div className="flex items-start justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-[#81B64C]/18 text-[#95CC5C]">
                <Users className="h-5 w-5" />
              </div>
              <ChevronRight className="h-4 w-4 text-zinc-500 transition-transform group-hover:translate-x-0.5 group-hover:text-[#95CC5C]" />
            </div>
            <div className="mt-3">
              <div className="font-display text-sm font-bold text-zinc-100">Play Online</div>
              <p className="mt-1 text-xs text-zinc-400">
                Quick Match with 5s smart backfill, live spectator tables, emotes &amp; room codes.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('tournaments')}
            className="group flex flex-col justify-between rounded-lg border border-white/[0.08] bg-[#1E2127] p-4 text-left transition-colors hover:border-amber-400/60 hover:bg-[#242830]"
          >
            <div className="flex items-start justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-amber-500/18 text-amber-300">
                <Trophy className="h-5 w-5" />
              </div>
              <ChevronRight className="h-4 w-4 text-zinc-500 transition-transform group-hover:translate-x-0.5 group-hover:text-amber-300" />
            </div>
            <div className="mt-3">
              <div className="font-display text-sm font-bold text-zinc-100">Arena Tournaments</div>
              <p className="mt-1 text-xs text-zinc-400">
                Automated hourly 3+2 Arenas with fire streak bonuses &amp; Champion Flairs.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('bots')}
            className="group flex flex-col justify-between rounded-lg border border-white/[0.08] bg-[#1E2127] p-4 text-left transition-colors hover:border-emerald-400/60 hover:bg-[#242830]"
          >
            <div className="flex items-start justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-emerald-500/15 text-emerald-300">
                <Bot className="h-5 w-5" />
              </div>
              <ChevronRight className="h-4 w-4 text-zinc-500 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-300" />
            </div>
            <div className="mt-3">
              <div className="font-display text-sm font-bold text-zinc-100">Bot Gauntlet</div>
              <p className="mt-1 text-xs text-zinc-400">
                Beat bots from Martin (250) to Stockfish Master (2550) to earn Sparks &amp; badges.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('puzzles')}
            className="group flex flex-col justify-between rounded-lg border border-white/[0.08] bg-[#1E2127] p-4 text-left transition-colors hover:border-amber-400/50 hover:bg-[#242830]"
          >
            <div className="flex items-start justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-orange-500/15 text-orange-300">
                <Puzzle className="h-5 w-5" />
              </div>
              <ChevronRight className="h-4 w-4 text-zinc-500 transition-transform group-hover:translate-x-0.5 group-hover:text-orange-300" />
            </div>
            <div className="mt-3">
              <div className="font-display text-sm font-bold text-zinc-100">Puzzles &amp; Rush</div>
              <p className="mt-1 text-xs text-zinc-400">
                Solve Mate-in-1/2, Forks &amp; Pins to earn +10 Event Sparks per solve.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('leaderboard')}
            className="group flex flex-col justify-between rounded-lg border border-white/[0.08] bg-[#1E2127] p-4 text-left transition-colors hover:border-yellow-400/50 hover:bg-[#242830]"
          >
            <div className="flex items-start justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-yellow-500/15 text-yellow-300">
                <Crown className="h-5 w-5" />
              </div>
              <ChevronRight className="h-4 w-4 text-zinc-500 transition-transform group-hover:translate-x-0.5 group-hover:text-yellow-300" />
            </div>
            <div className="mt-3">
              <div className="font-display text-sm font-bold text-zinc-100">Global Leaderboard</div>
              <p className="mt-1 text-xs text-zinc-400">
                Climb the ELO rankings, showcase your Flairs, and chase #1 on the podium.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('locker')}
            className="group flex flex-col justify-between rounded-lg border border-white/[0.08] bg-[#1E2127] p-4 text-left transition-colors hover:border-sky-400/50 hover:bg-[#242830]"
          >
            <div className="flex items-start justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-sky-500/15 text-sky-300">
                <Palette className="h-5 w-5" />
              </div>
              <ChevronRight className="h-4 w-4 text-zinc-500 transition-transform group-hover:translate-x-0.5 group-hover:text-sky-300" />
            </div>
            <div className="mt-3">
              <div className="font-display text-sm font-bold text-zinc-100">Themes &amp; Locker</div>
              <p className="mt-1 text-xs text-zinc-400">
                Equip custom SVG piece sets (Staunton, Neo, Alpha, Royal Gold) &amp; board skins.
              </p>
            </div>
          </button>
        </section>

        {/* Live Community & Progression Hub (3 Columns) */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Column 1: Live Club Activity Feed */}
          <div className="rounded-lg border border-white/[0.08] bg-[#1B1E24] p-4 space-y-3 flex flex-col">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-2.5">
              <div className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-400" />
                <h2 className="font-display text-sm font-bold text-zinc-100">Live Club Feed</h2>
              </div>
              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />
                LIVE
              </span>
            </div>
            <div className="space-y-2 flex-1">
              {activityFeed.length === 0 ? (
                <div className="text-xs text-zinc-500 py-4 text-center">Loading club matches...</div>
              ) : (
                activityFeed.slice(0, 4).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-md border border-white/[0.06] bg-[#13151A] p-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-zinc-200">
                        {item.title}
                      </span>
                      {item.badge && (
                        <span className="shrink-0 rounded border border-amber-500/30 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-300">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-snug">{item.description}</p>
                  </div>
                ))
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('online')}
              className="w-full rounded border border-white/[0.08] bg-[#13151A] py-1.5 text-[11px] font-semibold text-zinc-300 hover:border-[#81B64C]/40 hover:text-[#95CC5C]"
            >
              Watch Live Tables in Lobby
            </button>
          </div>

          {/* Column 2: Top Leaderboard Preview */}
          <div className="rounded-lg border border-white/[0.08] bg-[#1B1E24] p-4 space-y-3 flex flex-col">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-2.5">
              <div className="flex items-center gap-2">
                <Medal className="h-4 w-4 text-amber-400" />
                <h2 className="font-display text-sm font-bold text-zinc-100">Top Club Ratings</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('leaderboard')}
                className="text-xs font-medium text-[#95CC5C] hover:underline"
              >
                Full Table
              </button>
            </div>
            <div className="space-y-1.5 flex-1">
              {topPlayers.map((p) => {
                const isOwnerRow = p.role === 'owner';
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between rounded-md border px-2.5 py-2 text-xs ${
                      isOwnerRow
                        ? 'border-amber-400/35 bg-amber-500/[0.08]'
                        : 'border-white/[0.06] bg-[#13151A]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-5 font-mono text-[11px] font-bold ${
                          p.rank === 1
                            ? 'text-amber-400'
                            : p.rank === 2
                              ? 'text-zinc-300'
                              : p.rank === 3
                                ? 'text-amber-600'
                                : 'text-zinc-500'
                        }`}
                      >
                        #{p.rank}
                      </span>
                      <span className={`truncate font-semibold ${isOwnerRow ? 'text-amber-300' : 'text-zinc-100'}`}>
                        {p.username}
                      </span>
                      {isOwnerRow && <OwnerRoleBadge compact />}
                      {p.flair && <FlairIcon flair={p.flair} className="h-3.5 w-3.5 shrink-0" />}
                    </div>
                    <span className="font-mono font-bold text-amber-300 tabular-nums shrink-0 ml-2">
                      {p.rating}
                    </span>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('leaderboard')}
              className="w-full rounded border border-white/[0.08] bg-[#13151A] py-1.5 text-[11px] font-semibold text-zinc-300 hover:border-amber-400/40 hover:text-amber-200"
            >
              View Global Leaderboard
            </button>
          </div>

          {/* Column 3: Solo Progression & Event Missions */}
          <div className="rounded-lg border border-white/[0.08] bg-[#1B1E24] p-4 space-y-3 flex flex-col">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-2.5">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-400" />
                <h2 className="font-display text-sm font-bold text-zinc-100">
                  24/7 Solo Progression
                </h2>
              </div>
              <span className="font-mono text-[11px] text-amber-300 font-bold">
                {user ? (user.role === 'owner' && user.infiniteUnlock ? 'INF' : `${user.eventCurrency} ⚡`) : 'Guest'}
              </span>
            </div>

            {/* Bot Gauntlet Bar */}
            <div className="rounded-md border border-white/[0.06] bg-[#13151A] p-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-zinc-200">Bot Gauntlet Progress</span>
                <span className="font-mono text-emerald-400 font-bold tabular-nums">
                  {defeatedBotCount} / 7 Bots
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#81B64C] to-emerald-400 transition-all"
                  style={{ width: `${Math.min(100, Math.round((defeatedBotCount / 7) * 100))}%` }}
                />
              </div>
              <p className="text-[10px] text-zinc-400">
                Defeat Martin (250) through Stockfish Master (2550) in order!
              </p>
            </div>

            {/* Daily Solo Quests */}
            <div className="space-y-1.5 flex-1">
              {user && dailyQuests.length > 0 ? (
                dailyQuests.map((q) => {
                  const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
                  const canClaim = q.progress >= q.target && !q.claimed;
                  return (
                    <div
                      key={q.id}
                      className="rounded-md border border-white/[0.06] bg-[#13151A] px-2.5 py-2 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-zinc-200 truncate">{q.title}</span>
                        {q.claimed ? (
                          <span className="font-mono text-[10px] font-bold text-emerald-400">CLAIMED</span>
                        ) : canClaim ? (
                          <button
                            type="button"
                            disabled={claimingQuestId === q.id}
                            onClick={() => void handleClaimQuest(q.id)}
                            className="rounded bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-[#140E05] hover:bg-amber-400"
                          >
                            Claim +{q.rewardSparks}⚡
                          </button>
                        ) : (
                          <span className="font-mono text-[10px] text-amber-300">
                            {q.progress}/{q.target} · +{q.rewardSparks}⚡
                          </span>
                        )}
                      </div>
                      <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                        <div
                          className="h-full rounded-full bg-amber-400 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('puzzles')}
                    className="flex w-full items-center justify-between rounded-md border border-white/[0.06] bg-[#13151A] px-2.5 py-2 text-left hover:border-amber-400/40"
                  >
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className={`h-3.5 w-3.5 ${puzzleStats.solvedIds.length > 0 ? 'text-emerald-400' : 'text-zinc-600'}`} />
                      <span className="text-xs text-zinc-200">Solve Tactical Puzzles</span>
                    </div>
                    <span className="font-mono text-[11px] font-bold text-amber-300">+10 ⚡</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigate('bots')}
                    className="flex w-full items-center justify-between rounded-md border border-white/[0.06] bg-[#13151A] px-2.5 py-2 text-left hover:border-emerald-400/40"
                  >
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className={`h-3.5 w-3.5 ${defeatedBotCount > 0 ? 'text-emerald-400' : 'text-zinc-600'}`} />
                      <span className="text-xs text-zinc-200">Challenge 10-Stage Boss Gauntlet</span>
                    </div>
                    <span className="font-mono text-[11px] font-bold text-emerald-300">+25 ⚡</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigate('tournaments')}
                    className="flex w-full items-center justify-between rounded-md border border-white/[0.06] bg-[#13151A] px-2.5 py-2 text-left hover:border-amber-400/40"
                  >
                    <div className="flex items-center gap-2">
                      <Trophy className="h-3.5 w-3.5 text-amber-400" />
                      <span className="text-xs text-zinc-200">Win Hourly Blitz Arena</span>
                    </div>
                    <span className="font-mono text-[11px] font-bold text-amber-300">+50 ⚡</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Personal Match History & Interactive Replays */}
        {user && (
          <section className="rounded-lg border border-white/[0.08] bg-[#1B1E24] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-sky-400" />
                <h2 className="font-display text-sm font-bold text-zinc-100">
                  Recent Match History &amp; Replays ({matchHistory.length})
                </h2>
              </div>
              <span className="text-[11px] text-zinc-500">
                1-click PGN export, move scrubber &amp; AI Blunder Explainer
              </span>
            </div>

            {matchHistory.length === 0 ? (
              <div className="rounded-md border border-dashed border-white/10 bg-[#13151A] p-4 text-center text-xs text-zinc-500">
                Play an online match, tournament round, or Boss Gauntlet stage to record interactive replays here.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {matchHistory.slice(0, 6).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setReplayMatch(m)}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-[#13151A] px-3 py-2.5 text-left hover:border-sky-400/45 hover:bg-[#171C26]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-white/[0.07] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-emerald-300">
                          {m.variant}
                        </span>
                        <span className="truncate text-xs font-semibold text-zinc-100">
                          {m.whiteName} vs {m.blackName}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-zinc-500">
                        {m.result} · {m.moves.length} plies · {m.resultReason}
                      </div>
                    </div>
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-sky-400/35 bg-sky-500/15 text-sky-300">
                      <Play className="h-3.5 w-3.5" />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 sm:divide-x divide-white/[0.07] rounded-lg border border-white/[0.08] bg-[#1B1E24]">
          <div className="p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Puzzle Rating</span>
              <Trophy className="h-3.5 w-3.5 text-[#95CC5C]" />
            </div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-zinc-100 tabular-nums">
              {puzzleStats.rating}
            </div>
            <div className="mt-1 text-xs text-zinc-500 tabular-nums">
              Streak {puzzleStats.streak} · {puzzleStats.solvedIds.length} solved
            </div>
          </div>

          <div className="p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Opening Repertoire</span>
              <GitBranch className="h-3.5 w-3.5 text-[#95CC5C]" />
            </div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-zinc-100 tabular-nums">
              {repertoireLines.length} lines
            </div>
            <div className="mt-1 text-xs text-zinc-500">
              {whiteRepCount} White · {blackRepCount} Black · {dueCount} due
            </div>
          </div>

          <div className="p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Game Library</span>
              <Library className="h-3.5 w-3.5 text-[#95CC5C]" />
            </div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-zinc-100 tabular-nums">
              {games.length}
            </div>
            <div className="mt-1 text-xs text-zinc-500">
              {reviews.length} engine review{reviews.length === 1 ? '' : 's'} saved
            </div>
          </div>

          <div className="p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Tactical Corpus</span>
              <Puzzle className="h-3.5 w-3.5 text-amber-300" />
            </div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-zinc-100 tabular-nums">
              {CURATED_PUZZLES.length}
            </div>
            <div className="mt-1 text-xs text-zinc-500">
              Best Rush {puzzleStats.rushBestScore ?? 0} · Vision {puzzleStats.visionBestScore ?? 0}
            </div>
          </div>
        </div>

        {/* Workspace Overview */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Open Analysis Sessions */}
          <section className="rounded-lg border border-white/[0.08] bg-[#1B1E24] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-zinc-100">
                Active Analysis Boards
              </h2>
              <button
                type="button"
                onClick={onNewAnalysisTab}
                className="text-xs font-medium text-[#95CC5C] hover:underline"
              >
                New Board
              </button>
            </div>
            <div className="space-y-2">
              {tabs.map((t) => {
                const node = t.tree.nodes[t.currentNodeId] || t.tree.nodes[t.tree.rootId];
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTab(t.id)}
                    className="flex w-full items-center justify-between rounded-md border border-white/[0.06] bg-[#13151A] px-3 py-2.5 text-left hover:border-[#81B64C]/40"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-zinc-100">{t.title}</div>
                      <div className="mt-0.5 truncate font-mono text-[11px] text-zinc-500">
                        Ply {node.ply} · {t.engineRunning ? 'Engine active' : 'Engine idle'}
                      </div>
                    </div>
                    <span className="ml-3 shrink-0 font-mono text-[11px] text-[#95CC5C]">Resume</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Training Queue */}
          <section className="rounded-lg border border-white/[0.08] bg-[#1B1E24] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-zinc-100">
                Recommended Training
              </h2>
              <ClipboardCheck className="h-4 w-4 text-[#95CC5C]" />
            </div>
            <div className="space-y-2">
              {dueCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('repertoire')}
                  className="flex w-full items-center justify-between rounded-md border border-white/[0.06] bg-[#13151A] px-3 py-2.5 text-left hover:border-[#81B64C]/40"
                >
                  <div>
                    <div className="text-xs font-medium text-zinc-100">
                      Practice {dueCount} Due Opening Line{dueCount > 1 ? 's' : ''}
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      Spaced-repetition drills ready in Opening Repertoire
                    </div>
                  </div>
                  <GitBranch className="h-4 w-4 text-[#95CC5C] shrink-0" />
                </button>
              )}

              {weakestRepertoire && (
                <button
                  type="button"
                  onClick={() => onNavigate('repertoire')}
                  className="flex w-full items-center justify-between rounded-md border border-white/[0.06] bg-[#13151A] px-3 py-2.5 text-left hover:border-amber-400/35"
                >
                  <div>
                    <div className="text-xs font-medium text-zinc-100">
                      Reinforce {weakestRepertoire.name}
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      Recall rate {Math.round((weakestRepertoire.correct / weakestRepertoire.attempts) * 100)}% across {weakestRepertoire.attempts} drills
                    </div>
                  </div>
                  <span className="font-mono text-xs text-amber-300">Drill</span>
                </button>
              )}

              {unreviewedGame && (
                <button
                  type="button"
                  onClick={() => onOpenGameInReview(unreviewedGame.pgn)}
                  className="flex w-full items-center justify-between rounded-md border border-white/[0.06] bg-[#13151A] px-3 py-2.5 text-left hover:border-[#81B64C]/40"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-zinc-100">
                      Review {unreviewedGame.white} vs {unreviewedGame.black}
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      Run Stockfish accuracy &amp; blunder detection
                    </div>
                  </div>
                  <ClipboardCheck className="h-4 w-4 text-[#95CC5C] shrink-0" />
                </button>
              )}

              <button
                type="button"
                onClick={() => onNavigate('explorer')}
                className="flex w-full items-center justify-between rounded-md border border-white/[0.06] bg-[#13151A] px-3 py-2.5 text-left hover:border-white/20"
              >
                <div>
                  <div className="text-xs font-medium text-zinc-100">
                    Explore Master Opening Lines
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    Browse ECO theory and save lines directly to your repertoire
                  </div>
                </div>
                <Compass className="h-4 w-4 text-zinc-400 shrink-0" />
              </button>
            </div>
          </section>

          {/* Recent Games */}
          <section className="rounded-lg border border-white/[0.08] bg-[#1B1E24] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-zinc-100">Recent Games</h2>
              <button
                type="button"
                onClick={() => onNavigate('library')}
                className="text-xs font-medium text-[#95CC5C] hover:underline"
              >
                Open Library
              </button>
            </div>
            <div className="space-y-1.5">
              {games.slice(0, 5).map((g) => (
                <div
                  key={g.id}
                  className="flex items-center justify-between rounded-md border border-white/[0.06] bg-[#13151A] px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-zinc-100">
                      {g.white} vs {g.black}
                    </div>
                    <div className="truncate text-[11px] text-zinc-500">
                      {g.eco} · {g.opening} · {g.result}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenGameInAnalysis(g.pgn, `${g.white} vs ${g.black}`)}
                    className="ml-2 shrink-0 rounded border border-white/10 px-2 py-1 text-[11px] text-zinc-200 hover:border-[#81B64C]/40"
                  >
                    Analyze
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Recent Game Reviews */}
          <section className="rounded-lg border border-white/[0.08] bg-[#1B1E24] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-zinc-100">
                Recent Game Reviews
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('review')}
                className="text-xs font-medium text-[#95CC5C] hover:underline"
              >
                New Review
              </button>
            </div>
            {reviews.length === 0 ? (
              <div className="rounded border border-white/[0.05] bg-[#13151A] p-4 text-xs text-zinc-400">
                No completed Stockfish reviews yet. Open Game Review to evaluate a PGN and generate an accuracy report.
              </div>
            ) : (
              <div className="space-y-1.5">
                {reviews.slice(0, 5).map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded-md border border-white/[0.06] bg-[#13151A] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-zinc-100">{r.title}</div>
                      <div className="text-[11px] text-zinc-500">
                        {r.eco} · Depth {r.depth} · {r.criticalMoments.length} critical moments
                      </div>
                    </div>
                    <div className="ml-2 font-mono text-xs text-[#95CC5C] shrink-0 tabular-nums">
                      {r.whiteAccuracy}% / {r.blackAccuracy}%
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {replayMatch && (
        <MatchReplayModal
          match={replayMatch}
          settings={settings}
          onClose={() => setReplayMatch(null)}
          onOpenInAnalysis={onOpenGameInAnalysis}
        />
      )}
    </div>
  );
};
