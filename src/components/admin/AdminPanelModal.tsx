import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Crown,
  Gift,
  Megaphone,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
  Swords,
  Unlock,
  X,
} from 'lucide-react';
import type { PublicUserAccount } from '../../types/chess';
import { COSMETIC_CATALOG } from '../../data/cosmetics';
import { useAuth } from '../../context/AuthContext';
import { PlayerIdentityBadge } from '../auth/PlayerIdentityBadge';

interface AdminRoomRow {
  code: string;
  status: string;
  result: string;
  whiteName: string;
  blackName: string;
  movesCount: number;
  spectators: number;
  variantLabel: string;
}

export const AdminPanelModal: React.FC = () => {
  const {
    user,
    authToken,
    adminModalOpen,
    closeAdminModal,
    activeAnnouncement,
    applyUserUpdate,
    refreshAccount,
  } = useAuth();

  const [tab, setTab] = useState<'users' | 'rooms' | 'broadcast'>('users');
  const [users, setUsers] = useState<PublicUserAccount[]>([]);
  const [rooms, setRooms] = useState<AdminRoomRow[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [eloDrafts, setEloDrafts] = useState<Record<string, string>>({});
  const [giftTargetUser, setGiftTargetUser] = useState<PublicUserAccount | null>(null);
  const [giftItemKey, setGiftItemKey] = useState<string>('board:celestial-gold');
  const [giftCustomTitle, setGiftCustomTitle] = useState<string>('');
  const [giftSparks, setGiftSparks] = useState<string>('250');

  const [announceMsg, setAnnounceMsg] = useState('');

  const loadOverview = useCallback(async () => {
    if (!authToken || user?.role !== 'owner') return;
    setLoading(true);
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json()) as {
        users?: PublicUserAccount[];
        rooms?: AdminRoomRow[];
        announcement?: { id: string; text: string; author: string; createdAt: number } | null;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Failed to load admin overview.');
      setUsers(data.users || []);
      setRooms(data.rooms || []);
      if (data.announcement) {
        setAnnounceMsg(data.announcement.text);
      }
      const nextElo: Record<string, string> = {};
      for (const u of data.users || []) nextElo[u.id] = String(u.rating);
      setEloDrafts(nextElo);
    } catch (err: unknown) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Admin error.' });
    } finally {
      setLoading(false);
    }
  }, [authToken, user?.role]);

  useEffect(() => {
    if (adminModalOpen && user?.role === 'owner') {
      void loadOverview();
    }
  }, [adminModalOpen, user?.role, loadOverview]);

  if (!adminModalOpen || user?.role !== 'owner') return null;

  const sendAdmin = async (path: string, body: Record<string, unknown>, method: 'POST' | 'PATCH' = 'POST') => {
    setNotice(null);
    const res = await fetch(path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      user?: PublicUserAccount;
      announcement?: { id: string; text: string; author: string; createdAt: number } | null;
    };
    if (!res.ok) {
      setNotice({ type: 'err', text: data.error || 'Action failed.' });
      return null;
    }
    return data;
  };

  const handleToggleBan = async (u: PublicUserAccount) => {
    const res = await sendAdmin(`/api/admin/users/${encodeURIComponent(u.id)}/ban`, {
      banned: !u.banned,
    });
    if (res) {
      setNotice({ type: 'ok', text: `${u.username} ${!u.banned ? 'banned' : 'unbanned'}.` });
      await loadOverview();
    }
  };

  const handleSaveElo = async (u: PublicUserAccount) => {
    const rating = Number(eloDrafts[u.id]);
    if (!Number.isFinite(rating)) return;
    const res = await sendAdmin(
      `/api/admin/users/${encodeURIComponent(u.id)}/rating`,
      { rating },
      'PATCH'
    );
    if (res) {
      setNotice({ type: 'ok', text: `Updated ${u.username} ELO to ${rating}.` });
      await loadOverview();
      if (u.id === user.id) await refreshAccount();
    }
  };

  const handleGiftSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!giftTargetUser) return;
    const addCurrency = Number(giftSparks) || 0;
    const res = await sendAdmin(`/api/admin/users/${encodeURIComponent(giftTargetUser.id)}/grant`, {
      catalogKey: giftItemKey || undefined,
      customTitle: giftCustomTitle.trim() || undefined,
      addCurrency: addCurrency > 0 ? addCurrency : undefined,
    });
    if (res) {
      setNotice({ type: 'ok', text: `Granted rewards to ${giftTargetUser.username}!` });
      setGiftTargetUser(null);
      setGiftCustomTitle('');
      await loadOverview();
      if (giftTargetUser.id === user.id) await refreshAccount();
    }
  };

  const handleToggleInfiniteUnlock = async () => {
    const res = await sendAdmin(
      '/api/admin/owner/instant-unlock',
      { enabled: !user.infiniteUnlock },
      'PATCH'
    );
    if (res?.user) {
      applyUserUpdate(res.user);
      setNotice({
        type: 'ok',
        text: res.user.infiniteUnlock
          ? 'Infinite Event Currency & Instant Unlock enabled.'
          : 'Instant Unlock disabled.',
      });
    }
  };

  const handlePublishBroadcast = async (clear = false) => {
    const res = await sendAdmin('/api/admin/announce', {
      text: clear ? '' : announceMsg.trim(),
    });
    if (res) {
      setNotice({
        type: 'ok',
        text: clear ? 'Global announcement cleared.' : 'Global announcement broadcast to all users!',
      });
      if (clear) setAnnounceMsg('');
    }
  };

  const handleResetRoom = async (code: string) => {
    const res = await sendAdmin(`/api/admin/rooms/${encodeURIComponent(code)}/reset`, {});
    if (res) {
      setNotice({ type: 'ok', text: `Room ${code} reset to starting position.` });
      await loadOverview();
    }
  };

  const handleForceEnd = async (code: string, result: '1-0' | '0-1' | '1/2-1/2') => {
    const res = await sendAdmin(`/api/admin/rooms/${encodeURIComponent(code)}/force-end`, {
      result,
      reason: 'Match ended by Owner Control Panel',
    });
    if (res) {
      setNotice({ type: 'ok', text: `Room ${code} force-ended (${result}).` });
      await loadOverview();
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return u.username.toLowerCase().includes(q) || (u.title || '').toLowerCase().includes(q);
  });

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-amber-400/40 bg-[#12151D] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-amber-400/20 bg-gradient-to-r from-[#231B12] via-[#171822] to-[#131720] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Crown className="h-5 w-5 text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.7)]" />
            <div>
              <h2 className="font-display text-sm font-bold text-amber-100">
                Owner Admin Control Panel
              </h2>
              <p className="text-[11px] text-amber-300/75">
                Signed in as {user.username} · Full Moderation, Gifting &amp; Room Control
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="rounded-md border border-white/10 bg-[#1A1E29] p-1.5 text-zinc-300 hover:bg-[#232836]"
              title="Refresh data"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-amber-300' : ''}`} />
            </button>
            <button
              type="button"
              onClick={closeAdminModal}
              className="rounded-md p-1.5 text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-white/[0.08] bg-[#0F1219] px-5 py-2.5">
          {(
            [
              { id: 'users', label: `Users & Gifting (${users.length})` },
              { id: 'rooms', label: `Live Rooms (${rooms.length})` },
              { id: 'broadcast', label: 'Broadcast & Owner Perks' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === t.id
                  ? 'bg-amber-500 text-[#171104]'
                  : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {notice && (
          <div
            className={`mx-5 mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
              notice.type === 'ok'
                ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-400/35 bg-rose-500/10 text-rose-200'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'users' && (
            <div className="space-y-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search accounts by username or email..."
                  className="w-full rounded-lg border border-white/10 bg-[#0A0C10] pl-9 pr-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-400/50"
                />
              </div>

              {/* Gift Drawer if selected */}
              {giftTargetUser && (
                <form
                  onSubmit={(e) => void handleGiftSubmit(e)}
                  className="rounded-xl border border-amber-400/40 bg-[#1A1713] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
                      <Gift className="h-4 w-4" />
                      <span>Grant Rewards / Skins / Title to {giftTargetUser.username}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setGiftTargetUser(null)}
                      className="text-xs text-zinc-400 hover:text-zinc-200"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">Grant Catalog Cosmetic</label>
                      <select
                        value={giftItemKey}
                        onChange={(e) => setGiftItemKey(e.target.value)}
                        className="w-full rounded border border-white/10 bg-[#0A0C10] px-2.5 py-1.5 text-xs text-zinc-100"
                      >
                        <option value="">-- None --</option>
                        {COSMETIC_CATALOG.map((c) => (
                          <option key={c.catalogKey} value={c.catalogKey}>
                            [{c.category}] {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">Or Grant Custom Title</label>
                      <input
                        type="text"
                        maxLength={32}
                        value={giftCustomTitle}
                        onChange={(e) => setGiftCustomTitle(e.target.value)}
                        placeholder="e.g. Inner Circle, Champion"
                        className="w-full rounded border border-white/10 bg-[#0A0C10] px-2.5 py-1.5 text-xs text-zinc-100"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">Add Launch Sparks</label>
                      <input
                        type="number"
                        min={0}
                        max={100000}
                        value={giftSparks}
                        onChange={(e) => setGiftSparks(e.target.value)}
                        className="w-full rounded border border-white/10 bg-[#0A0C10] px-2.5 py-1.5 text-xs text-zinc-100"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="rounded-md bg-amber-500 px-4 py-1.5 text-xs font-bold text-[#171104] hover:bg-amber-400"
                    >
                      Confirm Grant
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-2">
                {filteredUsers.map((u) => (
                  <div
                    key={u.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 ${
                      u.banned
                        ? 'border-rose-500/40 bg-rose-950/20'
                        : 'border-white/[0.08] bg-[#0D1017]'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <PlayerIdentityBadge
                          username={u.username}
                          role={u.role}
                          title={u.title}
                          flair={u.flair}
                        />
                        {u.banned && (
                          <span className="rounded bg-rose-500/20 border border-rose-400/40 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">
                            BANNED
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-zinc-500 tabular-nums">
                        {u.rating} ELO · {u.wins}W / {u.losses}L / {u.draws}D · {u.infiniteUnlock ? 'INF' : u.eventCurrency} Sparks · {u.unlockedItems.length} unlocks
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={100}
                          max={4000}
                          value={eloDrafts[u.id] ?? String(u.rating)}
                          onChange={(e) =>
                            setEloDrafts((prev) => ({ ...prev, [u.id]: e.target.value }))
                          }
                          className="w-16 rounded border border-white/10 bg-[#0A0C10] px-2 py-1 font-mono text-xs text-zinc-100"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveElo(u)}
                          className="rounded border border-white/15 bg-[#1B1F2A] px-2 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-[#232938]"
                        >
                          Set ELO
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setGiftTargetUser(u)}
                        className="inline-flex items-center gap-1 rounded border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
                      >
                        <Gift className="h-3 w-3" />
                        <span>Gift / Grant</span>
                      </button>

                      {u.role !== 'owner' && (
                        <button
                          type="button"
                          onClick={() => void handleToggleBan(u)}
                          className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-semibold ${
                            u.banned
                              ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                              : 'border-rose-400/35 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                          }`}
                        >
                          {u.banned ? <Unlock className="h-3 w-3" /> : <Ban className="h-3 w-3" />}
                          <span>{u.banned ? 'Unban' : 'Ban'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'rooms' && (
            <div className="space-y-3">
              {rooms.length === 0 ? (
                <div className="rounded-lg border border-white/[0.08] bg-[#0D1017] p-8 text-center text-xs text-zinc-400">
                  No active online multiplayer rooms at the moment.
                </div>
              ) : (
                rooms.map((r) => (
                  <div
                    key={r.code}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#0D1017] p-3.5"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Swords className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="font-mono text-xs font-bold text-zinc-100">{r.code}</span>
                        <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] uppercase text-zinc-300">
                          {r.status}
                        </span>
                      </div>
                      <div className="text-xs text-zinc-300">
                        {r.whiteName} vs {r.blackName} · {r.movesCount} ply · {r.spectators} spectators
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleResetRoom(r.code)}
                        className="inline-flex items-center gap-1 rounded border border-white/15 bg-[#1B1F2A] px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-[#232938]"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Reset Board</span>
                      </button>
                      {r.status !== 'ended' && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleForceEnd(r.code, '1-0')}
                            className="inline-flex items-center gap-1 rounded border border-rose-400/30 bg-rose-500/15 px-2 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25"
                          >
                            <Square className="h-3 w-3" />
                            <span>End 1-0</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleForceEnd(r.code, '1/2-1/2')}
                            className="rounded border border-rose-400/30 bg-rose-500/15 px-2 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25"
                          >
                            End Draw
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleForceEnd(r.code, '0-1')}
                            className="rounded border border-rose-400/30 bg-rose-500/15 px-2 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25"
                          >
                            End 0-1
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'broadcast' && (
            <div className="space-y-5">
              {/* Owner Infinite Unlock Card */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-400/35 bg-gradient-to-r from-[#231B12] to-[#171522] p-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 font-display text-sm font-bold text-amber-200">
                    <Sparkles className="h-4 w-4 text-amber-400" />
                    <span>Infinite Event Currency &amp; Instant Unlock Mode</span>
                  </div>
                  <p className="text-xs text-zinc-300">
                    Automatically unlocks every board skin, piece set, trail, flair, title, and Owner exclusive so you can equip anything immediately.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleInfiniteUnlock()}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                    user.infiniteUnlock
                      ? 'bg-emerald-500 text-[#09120D] hover:bg-emerald-400'
                      : 'border border-amber-400/40 bg-amber-500/20 text-amber-200'
                  }`}
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>{user.infiniteUnlock ? 'Enabled (Active)' : 'Enable Instant Unlock'}</span>
                </button>
              </div>

              {/* Global Announcement Composer */}
              <div className="rounded-xl border border-white/[0.08] bg-[#0D1017] p-4 space-y-3">
                <div className="flex items-center gap-2 font-display text-sm font-bold text-zinc-100">
                  <Megaphone className="h-4 w-4 text-amber-400" />
                  <span>Broadcast Global Announcement</span>
                </div>
                <p className="text-xs text-zinc-400">
                  Publishes a live banner immediately across all connected Chess Studio clients.
                </p>

                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-400 mb-1">Message</label>
                    <textarea
                      rows={3}
                      maxLength={280}
                      value={announceMsg}
                      onChange={(e) => setAnnounceMsg(e.target.value)}
                      placeholder="Write a global message for all online players..."
                      className="w-full rounded-lg border border-white/10 bg-[#090B10] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-400/50"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-zinc-500">
                    {activeAnnouncement ? `Currently live: "${activeAnnouncement.text}"` : 'No active broadcast'}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handlePublishBroadcast(true)}
                      className="rounded-lg border border-white/15 bg-[#1B1F2A] px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-[#232938]"
                    >
                      Clear Active
                    </button>
                    <button
                      type="button"
                      onClick={() => void handlePublishBroadcast(false)}
                      className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold text-[#171104] hover:bg-amber-400"
                    >
                      Broadcast Live
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
