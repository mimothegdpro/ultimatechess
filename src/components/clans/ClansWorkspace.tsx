import React, { useCallback, useEffect, useState } from 'react';
import {
  Crown,
  Flame,
  LogOut,
  Plus,
  Shield,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import type { ClanProfile } from '../../types/chess';
import { useAuth } from '../../context/AuthContext';

const EMBLEM_OPTIONS: Array<{
  id: ClanProfile['emblem'];
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'shield', label: 'Shield', icon: Shield },
  { id: 'crown', label: 'Crown', icon: Crown },
  { id: 'flame', label: 'Flame', icon: Flame },
  { id: 'swords', label: 'Swords', icon: Swords },
];

export const ClansWorkspace: React.FC = () => {
  const { user, authToken, openAuthModal, refreshAccount } = useAuth();
  const [clans, setClans] = useState<ClanProfile[]>([]);
  const [weeklyLeaderboard, setWeeklyLeaderboard] = useState<ClanProfile[]>([]);
  const [weekKey, setWeekKey] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [tag, setTag] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [emblem, setEmblem] = useState<ClanProfile['emblem']>('shield');
  const [submitting, setSubmitting] = useState(false);

  const loadClans = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/clans');
      if (!res.ok) return;
      const data = (await res.json()) as {
        clans?: ClanProfile[];
        weeklyLeaderboard?: ClanProfile[];
        weekKey?: string;
      };
      setClans(data.clans || []);
      setWeeklyLeaderboard(data.weeklyLeaderboard || []);
      setWeekKey(data.weekKey || '');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadClans();
  }, [loadClans]);

  const myClan = clans.find((c) => c.id === user?.clanId) || null;

  const handleCreateClan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) {
      openAuthModal('login');
      return;
    }
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/clans', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          tag: tag.trim().toUpperCase(),
          name: name.trim(),
          description: description.trim(),
          emblem,
        }),
      });
      const data = (await res.json()) as { error?: string; clan?: ClanProfile };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create clan.');
      }
      setNotice(`Clan [${data.clan?.tag}] ${data.clan?.name} created! Clan Captain flair & Clan Banner Gold board unlocked.`);
      setShowCreateForm(false);
      setTag('');
      setName('');
      setDescription('');
      await Promise.all([loadClans(), refreshAccount()]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to create clan.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinClan = async (clanId: string) => {
    if (!authToken) {
      openAuthModal('login');
      return;
    }
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/clans/${encodeURIComponent(clanId)}/join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; clan?: ClanProfile };
    if (!res.ok) {
      setError(data.error || 'Failed to join clan.');
      return;
    }
    setNotice(`Joined [${data.clan?.tag}] ${data.clan?.name}! Unlocked Clan Captain flair.`);
    await Promise.all([loadClans(), refreshAccount()]);
  };

  const handleLeaveClan = async () => {
    if (!authToken) return;
    setError(null);
    setNotice(null);
    const res = await fetch('/api/clans/leave', {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(data.error || 'Unable to leave clan.');
      return;
    }
    setNotice('You left your clan.');
    await Promise.all([loadClans(), refreshAccount()]);
  };

  const renderEmblemIcon = (emb: ClanProfile['emblem'], className = 'h-4 w-4') => {
    const Found = EMBLEM_OPTIONS.find((e) => e.id === emb)?.icon || Shield;
    return <Found className={className} />;
  };

  return (
    <div className="h-full overflow-y-auto bg-[#0A0B0E] p-4 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#13161F] p-5">
          <div>
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-amber-400" />
              <h1 className="font-display text-xl font-bold text-zinc-100">
                Chess Clans & Weekly Clan Wars
              </h1>
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              Form or join a club, wear your <span className="font-mono text-amber-300">[TAG]</span> badge everywhere, and score Clan War points for every rated or variant win!
            </p>
          </div>

          {!myClan && (
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  openAuthModal('login');
                } else {
                  setShowCreateForm((v) => !v);
                }
              }}
              className="flex items-center gap-1.5 rounded-xl bg-[#81B64C] px-4 py-2 text-xs font-bold text-[#0C0D10] hover:bg-[#95CC5C]"
            >
              <Plus className="h-4 w-4" />
              <span>Create Clan</span>
            </button>
          )}
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
            {notice}
          </div>
        )}

        {/* Create Form */}
        {showCreateForm && !myClan && (
          <form
            onSubmit={handleCreateClan}
            className="rounded-2xl border border-amber-400/30 bg-[#141822] p-5 space-y-4"
          >
            <h2 className="font-display text-sm font-bold text-zinc-100">Found a New Clan</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                  Clan Tag (3-4 chars)
                </label>
                <input
                  type="text"
                  maxLength={4}
                  required
                  value={tag}
                  onChange={(e) => setTag(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  placeholder="APEX"
                  className="w-full rounded-lg border border-white/10 bg-[#0D1016] px-3 py-2 font-mono text-xs uppercase text-zinc-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                  Clan Name
                </label>
                <input
                  type="text"
                  maxLength={32}
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Apex Tacticians"
                  className="w-full rounded-lg border border-white/10 bg-[#0D1016] px-3 py-2 text-xs text-zinc-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                  Clan Motto / Description
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Daily blitz, variant grinders, and endgame study"
                  className="w-full rounded-lg border border-white/10 bg-[#0D1016] px-3 py-2 text-xs text-zinc-100"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-400 mb-1">Emblem</label>
                <div className="flex gap-2">
                  {EMBLEM_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setEmblem(opt.id)}
                        className={`flex flex-1 items-center justify-center gap-1 rounded-lg border py-2 text-xs font-medium ${
                          emblem === opt.id
                            ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                            : 'border-white/10 bg-[#0D1016] text-zinc-400 hover:text-zinc-100'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span className="hidden md:inline">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-zinc-300 hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-[#81B64C] px-4 py-1.5 text-xs font-bold text-[#0C0D10] hover:bg-[#95CC5C] disabled:opacity-50"
              >
                {submitting ? 'Creating...' : 'Create & Claim Rewards'}
              </button>
            </div>
          </form>
        )}

        {/* My Clan Banner */}
        {myClan && (
          <div className="rounded-2xl border border-amber-400/40 bg-gradient-to-r from-[#1A2118] via-[#151A24] to-[#1A1722] p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-amber-400/45 bg-amber-500/20 text-amber-300">
                  {renderEmblemIcon(myClan.emblem, 'h-6 w-6')}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-amber-500/20 px-2 py-0.5 font-mono text-xs font-bold text-amber-200">
                      [{myClan.tag}]
                    </span>
                    <h2 className="font-display text-lg font-bold text-zinc-100">{myClan.name}</h2>
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    {myClan.description || 'Active Chess Studio Clan'} • Leader: {myClan.leaderName}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="text-right">
                  <div className="font-mono text-lg font-bold text-emerald-300">
                    {myClan.weeklyPoints} pts
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    {myClan.weeklyWins} wins • {myClan.memberIds.length} members
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleLeaveClan()}
                  className="flex items-center gap-1 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Leave</span>
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Weekly Clan Wars Leaderboard */}
          <div className="rounded-2xl border border-white/10 bg-[#13161F] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-400" />
                <h2 className="font-display text-sm font-bold text-zinc-100">
                  Weekly Clan Wars Standings
                </h2>
              </div>
              {weekKey && <span className="font-mono text-[11px] text-zinc-500">{weekKey}</span>}
            </div>

            {loading ? (
              <div className="text-xs text-zinc-500 py-6 text-center">Loading clan rankings...</div>
            ) : weeklyLeaderboard.length === 0 ? (
              <div className="text-xs text-zinc-500 py-6 text-center">No clans registered yet.</div>
            ) : (
              <div className="space-y-2">
                {weeklyLeaderboard.map((c, idx) => (
                  <div
                    key={c.id}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                      c.id === myClan?.id
                        ? 'border-amber-400/40 bg-amber-500/10'
                        : 'border-white/[0.07] bg-[#171B26]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-6 text-center font-mono text-xs font-bold ${
                          idx === 0
                            ? 'text-amber-300'
                            : idx === 1
                              ? 'text-zinc-300'
                              : idx === 2
                                ? 'text-amber-600'
                                : 'text-zinc-500'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-amber-300">
                        {renderEmblemIcon(c.emblem, 'h-4 w-4')}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-amber-300">
                            [{c.tag}]
                          </span>
                          <span className="truncate text-xs font-semibold text-zinc-100">
                            {c.name}
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          {c.memberIds.length} members • {c.weeklyWins} weekly wins
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono text-sm font-bold text-[#A7DF6E]">
                        {c.weeklyPoints}
                      </div>
                      <div className="text-[10px] text-zinc-500">WAR PTS</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* All Clubs Directory */}
          <div className="rounded-2xl border border-white/10 bg-[#13161F] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-sky-400" />
              <h2 className="font-display text-sm font-bold text-zinc-100">
                Browse All Clans ({clans.length})
              </h2>
            </div>

            {loading ? (
              <div className="text-xs text-zinc-500 py-6 text-center">Loading directory...</div>
            ) : clans.length === 0 ? (
              <div className="text-xs text-zinc-500 py-6 text-center">
                Be the first player to found a Chess Clan!
              </div>
            ) : (
              <div className="space-y-2.5">
                {clans.map((c) => {
                  const isMember = user?.clanId === c.id;
                  return (
                    <div
                      key={c.id}
                      className="rounded-xl border border-white/[0.08] bg-[#171B26] p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-amber-300">{renderEmblemIcon(c.emblem, 'h-4 w-4')}</span>
                          <span className="font-mono text-xs font-bold text-amber-300">[{c.tag}]</span>
                          <span className="truncate text-sm font-bold text-zinc-100">{c.name}</span>
                        </div>
                        <p className="text-xs text-zinc-400 line-clamp-1">
                          {c.description || 'Competitive Chess Studio club.'}
                        </p>
                        <div className="text-[11px] text-zinc-500">
                          {c.memberIds.length} members • {c.totalGames} games played
                        </div>
                      </div>

                      {isMember ? (
                        <span className="shrink-0 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300">
                          Joined
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleJoinClan(c.id)}
                          disabled={Boolean(user?.clanId)}
                          title={user?.clanId ? 'Leave your current clan first' : 'Join this clan'}
                          className="shrink-0 rounded-lg bg-[#81B64C]/20 border border-[#81B64C]/40 px-3 py-1.5 text-xs font-bold text-[#A7DF6E] hover:bg-[#81B64C]/30 disabled:opacity-40"
                        >
                          Join
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
