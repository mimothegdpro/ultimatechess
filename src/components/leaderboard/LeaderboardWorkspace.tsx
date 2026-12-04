import React, { useEffect, useMemo, useState } from 'react';
import {
  Crown,
  Medal,
  RefreshCw,
  Search,
  Sparkles,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import type { LeaderboardEntry } from '../../types/chess';
import { useAuth } from '../../context/AuthContext';
import { FlairIcon, OwnerRoleBadge } from '../auth/PlayerIdentityBadge';

export const LeaderboardWorkspace: React.FC = () => {
  const { user } = useAuth();
  const [registeredEntries, setRegisteredEntries] = useState<LeaderboardEntry[]>([]);
  const [clubMasters, setClubMasters] = useState<LeaderboardEntry[]>([]);
  const [viewMode, setViewMode] = useState<'all' | 'registered'>('all');
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchLeaderboard = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/leaderboard');
      if (res.ok) {
        const data = (await res.json()) as {
          leaderboard?: LeaderboardEntry[];
          clubMasters?: LeaderboardEntry[];
        };
        if (data.leaderboard) {
          setRegisteredEntries(data.leaderboard);
        }
        if (data.clubMasters) {
          setClubMasters(data.clubMasters);
        }
      }
    } catch {
      // offline fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchLeaderboard();
  }, []);

  const entries = useMemo(() => {
    const base = viewMode === 'all' ? [...registeredEntries, ...clubMasters] : [...registeredEntries];
    return base
      .sort((a, b) => {
        if (b.rating !== a.rating) return b.rating - a.rating;
        return (b.wins - b.losses) - (a.wins - a.losses);
      })
      .map((entry, idx) => ({ ...entry, rank: idx + 1 }));
  }, [registeredEntries, clubMasters, viewMode]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.username.toLowerCase().includes(q) ||
        (e.title && e.title.toLowerCase().includes(q))
    );
  }, [entries, searchQuery]);

  const topThree = useMemo(() => {
    return entries.slice(0, 3);
  }, [entries]);

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[#131519] p-4 sm:p-6 lg:p-8 text-zinc-100">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-white/[0.08] pb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.25)]">
              <Trophy className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight font-display text-zinc-100">
                Global Player Leaderboard
              </h1>
              <p className="text-xs sm:text-sm text-zinc-400">
                Rankings for all registered chess competitors and Studio Club challengers, updated live.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center rounded-lg border border-white/[0.08] bg-black/40 p-1 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('all')}
                className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                  viewMode === 'all' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                All Rankings
              </button>
              <button
                type="button"
                onClick={() => setViewMode('registered')}
                className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                  viewMode === 'registered' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Registered ({registeredEntries.length})
              </button>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search player..."
                className="w-44 sm:w-56 rounded-lg border border-white/[0.08] bg-black/40 pl-9 pr-3 py-2 text-xs sm:text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={fetchLeaderboard}
              aria-label="Refresh leaderboard"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-200"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Podium Cards for Top 3 */}
        {entries.length >= 3 && !searchQuery && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
            {/* 2nd Place */}
            {topThree[1] && (
              <div className="order-2 md:order-1 rounded-xl border border-zinc-400/30 bg-gradient-to-b from-zinc-400/10 via-[#181B22] to-[#14161C] p-5 shadow-lg flex flex-col items-center text-center relative overflow-hidden">
                <div className="absolute top-3 left-3 text-xs font-mono font-bold text-zinc-400">
                  #2
                </div>
                <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-zinc-400 bg-zinc-800 text-zinc-200 shadow-md mb-2">
                  <Medal className="h-7 w-7 text-zinc-300" />
                </div>
                <div className="flex items-center gap-1.5 font-bold text-zinc-100 text-base">
                  {topThree[1].clanTag && (
                    <span className="rounded bg-amber-500/15 border border-amber-400/30 px-1 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                      [{topThree[1].clanTag}]
                    </span>
                  )}
                  <span>{topThree[1].username}</span>
                  {topThree[1].role === 'owner' && <OwnerRoleBadge compact />}
                  {topThree[1].flair && <FlairIcon flair={topThree[1].flair} className="h-4 w-4" />}
                </div>
                {topThree[1].title && (
                  <span className="text-[11px] text-zinc-400 mb-2">{topThree[1].title}</span>
                )}
                <span className="font-mono text-xl font-bold text-zinc-200 mt-1">
                  {topThree[1].rating} ELO
                </span>
                <span className="text-xs text-zinc-500 mt-1">
                  {topThree[1].wins}W / {topThree[1].draws}D / {topThree[1].losses}L
                </span>
              </div>
            )}

            {/* 1st Place Champion */}
            {topThree[0] && (
              <div className="order-1 md:order-2 rounded-xl border-2 border-amber-400/70 bg-gradient-to-b from-amber-500/20 via-[#1E222C] to-[#14161C] p-6 shadow-2xl flex flex-col items-center text-center relative overflow-hidden transform md:-translate-y-2">
                <div className="absolute top-3 left-3 text-xs font-mono font-bold text-amber-400">
                  #1
                </div>
                <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-amber-400 bg-amber-500/20 text-amber-300 shadow-[0_0_20px_rgba(245,158,11,0.4)] mb-2 animate-pulse">
                  <Crown className="h-9 w-9 text-amber-400" />
                </div>
                <div className="flex items-center gap-1.5 font-bold text-zinc-100 text-lg">
                  {topThree[0].clanTag && (
                    <span className="rounded bg-amber-500/20 border border-amber-400/35 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                      [{topThree[0].clanTag}]
                    </span>
                  )}
                  <span>{topThree[0].username}</span>
                  {topThree[0].role === 'owner' && <OwnerRoleBadge compact />}
                  {topThree[0].flair && <FlairIcon flair={topThree[0].flair} className="h-5 w-5" />}
                </div>
                {topThree[0].title ? (
                  <span className="rounded bg-amber-500/20 px-2 py-0.5 text-xs font-semibold text-amber-300 mb-2">
                    {topThree[0].title}
                  </span>
                ) : (
                  <span className="text-[11px] text-amber-400/80 mb-2">Current Champion</span>
                )}
                <span className="font-mono text-2xl font-bold text-amber-400 mt-1">
                  {topThree[0].rating} ELO
                </span>
                <span className="text-xs text-zinc-400 mt-1">
                  {topThree[0].wins}W / {topThree[0].draws}D / {topThree[0].losses}L
                </span>
              </div>
            )}

            {/* 3rd Place */}
            {topThree[2] && (
              <div className="order-3 md:order-3 rounded-xl border border-amber-700/40 bg-gradient-to-b from-amber-700/15 via-[#181B22] to-[#14161C] p-5 shadow-lg flex flex-col items-center text-center relative overflow-hidden">
                <div className="absolute top-3 left-3 text-xs font-mono font-bold text-amber-700">
                  #3
                </div>
                <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-amber-700 bg-amber-950 text-amber-600 shadow-md mb-2">
                  <Medal className="h-7 w-7 text-amber-600" />
                </div>
                <div className="flex items-center gap-1.5 font-bold text-zinc-100 text-base">
                  {topThree[2].clanTag && (
                    <span className="rounded bg-amber-500/15 border border-amber-400/30 px-1 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                      [{topThree[2].clanTag}]
                    </span>
                  )}
                  <span>{topThree[2].username}</span>
                  {topThree[2].role === 'owner' && <OwnerRoleBadge compact />}
                  {topThree[2].flair && <FlairIcon flair={topThree[2].flair} className="h-4 w-4" />}
                </div>
                {topThree[2].title && (
                  <span className="text-[11px] text-zinc-400 mb-2">{topThree[2].title}</span>
                )}
                <span className="font-mono text-xl font-bold text-amber-600 mt-1">
                  {topThree[2].rating} ELO
                </span>
                <span className="text-xs text-zinc-500 mt-1">
                  {topThree[2].wins}W / {topThree[2].draws}D / {topThree[2].losses}L
                </span>
              </div>
            )}
          </div>
        )}

        {/* Complete Leaderboard Table */}
        <div className="rounded-xl border border-white/[0.08] bg-[#171A21] p-5 shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/[0.08] text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  <th className="py-3 px-3">Rank</th>
                  <th className="py-3 px-3">Player</th>
                  <th className="py-3 px-3 text-right">Rating (ELO)</th>
                  <th className="py-3 px-3 text-center">Record (W / D / L)</th>
                  <th className="py-3 px-3 text-right">Win Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {filteredEntries.map((player) => {
                  const isCurrent = user && player.id === user.id;
                  const totalGames = player.wins + player.draws + player.losses;
                  const winRate =
                    totalGames > 0 ? Math.round((player.wins / totalGames) * 100) : 0;
                  const isOwnerPlayer = player.role === 'owner';

                  return (
                    <tr
                      key={player.id}
                      className={`transition-colors ${
                        isCurrent
                          ? 'bg-[#81B64C]/15 font-semibold text-[#A3E635]'
                          : isOwnerPlayer
                            ? 'bg-amber-500/[0.06] hover:bg-amber-500/[0.1]'
                            : 'hover:bg-white/[0.02]'
                      }`}
                    >
                      <td className="py-3.5 px-3">
                        {player.rank === 1 ? (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 font-bold text-amber-300">
                            <Crown className="h-3.5 w-3.5 text-amber-400" /> #1
                          </span>
                        ) : player.rank === 2 ? (
                          <span className="inline-flex items-center gap-1 rounded bg-zinc-400/20 px-2 py-0.5 font-bold text-zinc-300">
                            #2
                          </span>
                        ) : player.rank === 3 ? (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-700/20 px-2 py-0.5 font-bold text-amber-600">
                            #3
                          </span>
                        ) : (
                          <span className="font-mono text-zinc-500">#{player.rank}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-2">
                          {player.clanTag && (
                            <span className="rounded bg-amber-500/15 border border-amber-400/30 px-1 py-0.5 font-mono text-[10px] font-bold text-amber-300 shrink-0">
                              [{player.clanTag}]
                            </span>
                          )}
                          <span
                            className={`font-semibold ${
                              isOwnerPlayer ? 'text-amber-300 font-bold' : 'text-zinc-100'
                            }`}
                          >
                            {player.username}
                          </span>
                          {isOwnerPlayer && <OwnerRoleBadge compact />}
                          {player.flair && <FlairIcon flair={player.flair} className="h-4 w-4 shrink-0" />}
                          {player.title && (
                            <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-zinc-400">
                              {player.title}
                            </span>
                          )}
                          {isCurrent && (
                            <span className="rounded bg-[#81B64C]/20 border border-[#81B64C]/40 px-1.5 py-0.5 text-[10px] font-bold text-[#A3E635]">
                              YOU
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        <span className="font-mono font-bold text-amber-400 text-sm">
                          {player.rating}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono text-xs text-zinc-400">
                        <span className="text-emerald-400 font-semibold">{player.wins}</span> /{' '}
                        <span className="text-sky-400">{player.draws}</span> /{' '}
                        <span className="text-rose-400">{player.losses}</span>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs">
                        <span className={winRate >= 50 ? 'text-emerald-400 font-semibold' : 'text-zinc-400'}>
                          {winRate}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
