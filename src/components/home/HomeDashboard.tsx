import React, { useEffect, useState } from 'react';
import {
  Bot,
  ChevronRight,
  Clock,
  ClipboardCheck,
  Compass,
  Crown,
  GitBranch,
  Library,
  LogIn,
  Palette,
  Puzzle,
  Sparkles,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { CURATED_PUZZLES } from '../../data/puzzles';
import { THE_BEGINNING_EVENT } from '../../data/cosmetics';
import { useAuth } from '../../context/AuthContext';
import { PlayerIdentityBadge } from '../auth/PlayerIdentityBadge';
import type {
  GameReviewReport,
  PuzzleStats,
  RepertoireLine,
  StoredGame,
  WorkspaceSection,
  WorkspaceTab,
} from '../../types/chess';

interface HomeDashboardProps {
  tabs: WorkspaceTab[];
  games: StoredGame[];
  reviews: GameReviewReport[];
  puzzleStats: PuzzleStats;
  repertoireLines: RepertoireLine[];
  onNavigate: (section: WorkspaceSection) => void;
  onSelectTab: (tabId: string) => void;
  onNewAnalysisTab: () => void;
  onOpenGameInAnalysis: (pgn: string, title: string) => void;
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

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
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
  const { user, openAuthModal, openAdminModal } = useAuth();
  const [countdown, setCountdown] = useState(() => getCountdownParts(THE_BEGINNING_EVENT.endsAtMs));

  useEffect(() => {
    const id = window.setInterval(() => {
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

  return (
    <div className="h-full overflow-y-auto bg-[#16181C] p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Chess.com-Inspired Hero + Obvious Onboarding / Account Card */}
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
                    rating={user.rating}
                    showTitleAbove
                  />
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-100">
                    Ready for your next game?
                  </h1>
                  <p className="text-xs sm:text-sm text-zinc-400">
                    Record: {user.wins}W / {user.losses}L / {user.draws}D · Bots defeated:{' '}
                    {user.defeatedBots.length}/7 · Event Sparks:{' '}
                    <span className="font-mono font-semibold text-amber-300 tabular-nums">
                      {user.role === 'owner' && user.infiniteUnlock ? 'INFINITE' : user.eventCurrency}
                    </span>
                  </p>
                </div>
              ) : (
                <>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-100">
                    Play Chess Online &amp; Train Against Stockfish
                  </h1>
                  <p className="text-xs sm:text-sm text-zinc-400">
                    Create a free account to pick your starting ELO (400–1600), claim limited launch rewards, and save match stats—or play immediately as a guest.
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
                    onClick={() => onNavigate('locker')}
                    className="flex h-10 items-center gap-2 rounded-md bg-[#81B64C] px-4 text-xs font-bold text-[#0C0D10] hover:bg-[#95CC5C] whitespace-nowrap"
                  >
                    <Palette className="h-4 w-4" />
                    <span>Open Themes &amp; Locker</span>
                  </button>
                  {user.role === 'owner' && (
                    <button
                      type="button"
                      onClick={openAdminModal}
                      className="flex h-10 items-center gap-2 rounded-md border border-amber-400/50 bg-amber-500/15 px-4 text-xs font-bold text-amber-200 hover:bg-amber-500/25 whitespace-nowrap"
                    >
                      <Crown className="h-4 w-4" />
                      <span>Owner Admin Panel</span>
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

        {/* Limited-Time Event Banner: 'The Beginning' (30 Days Only -> Jan 2, 2027) */}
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
                Unlock limited-edition legacy cosmetics before the 30-day timer expires: Founder&apos;s Golden Board, &apos;Genesis&apos; Piece Trail, &apos;The Beginning&apos; Animated Flair, and Day One / Pioneer / Genesis Grandmaster titles.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {/* Live Countdown Timer */}
              <div className="flex items-center gap-1.5 rounded-md border border-amber-400/30 bg-[#11100E] px-3 py-2">
                <Clock className="h-4 w-4 text-amber-300 shrink-0 mr-1" />
                {countdown.expired ? (
                  <span className="font-mono text-xs font-bold text-red-300">
                    Event Ended — Legacy Locked
                  </span>
                ) : (
                  <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                    <div className="text-center">
                      <div className="text-sm font-bold text-amber-200">{countdown.days}d</div>
                    </div>
                    <span className="text-zinc-600">:</span>
                    <div className="text-center">
                      <div className="text-sm font-bold text-amber-200">
                        {String(countdown.hours).padStart(2, '0')}h
                      </div>
                    </div>
                    <span className="text-zinc-600">:</span>
                    <div className="text-center">
                      <div className="text-sm font-bold text-amber-200">
                        {String(countdown.minutes).padStart(2, '0')}m
                      </div>
                    </div>
                    <span className="text-zinc-600">:</span>
                    <div className="text-center">
                      <div className="text-sm font-bold text-amber-300">
                        {String(countdown.seconds).padStart(2, '0')}s
                      </div>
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

        {/* 4 Chess.com-Style Quick-Play Mode Cards */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
            <div className="mt-4">
              <div className="font-display text-sm font-bold text-zinc-100">Play Online</div>
              <p className="mt-1 text-xs text-zinc-400">
                Real-time 1v1 lobby, quick-match queue, and shareable invite room codes.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('bots')}
            className="group flex flex-col justify-between rounded-lg border border-white/[0.08] bg-[#1E2127] p-4 text-left transition-colors hover:border-[#81B64C]/60 hover:bg-[#242830]"
          >
            <div className="flex items-start justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-emerald-500/15 text-emerald-300">
                <Bot className="h-5 w-5" />
              </div>
              <ChevronRight className="h-4 w-4 text-zinc-500 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-300" />
            </div>
            <div className="mt-4">
              <div className="font-display text-sm font-bold text-zinc-100">Play Bots</div>
              <p className="mt-1 text-xs text-zinc-400">
                Battle Martin (250) up to Stockfish Master (2550) powered by local Stockfish.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('puzzles')}
            className="group flex flex-col justify-between rounded-lg border border-white/[0.08] bg-[#1E2127] p-4 text-left transition-colors hover:border-amber-400/50 hover:bg-[#242830]"
          >
            <div className="flex items-start justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-amber-500/15 text-amber-300">
                <Puzzle className="h-5 w-5" />
              </div>
              <ChevronRight className="h-4 w-4 text-zinc-500 transition-transform group-hover:translate-x-0.5 group-hover:text-amber-300" />
            </div>
            <div className="mt-4">
              <div className="font-display text-sm font-bold text-zinc-100">Puzzles &amp; Train</div>
              <p className="mt-1 text-xs text-zinc-400">
                Tactical Rush, Endgame Lab, and spaced-repetition opening drills.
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
            <div className="mt-4">
              <div className="font-display text-sm font-bold text-zinc-100">Customize</div>
              <p className="mt-1 text-xs text-zinc-400">
                Equip board skins, piece styles, move trails, animated flairs, and titles.
              </p>
            </div>
          </button>
        </section>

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
    </div>
  );
};
