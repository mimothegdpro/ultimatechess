import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Bot,
  Crown,
  Edit3,
  Eye,
  Flame,
  Gift,
  Megaphone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
  Swords,
  Trash2,
  Trophy,
  Unlock,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type {
  AdminServerStats,
  ArenaTournament,
  FlairId,
  PromoCodeRecord,
  PublicUserAccount,
  UserRole,
  WorkspaceSection,
} from '../../types/chess';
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

interface AdminPanelModalProps {
  onSpectateRoom?: (code: string) => void;
  onNavigate?: (section: WorkspaceSection) => void;
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  onSpectateRoom,
  onNavigate,
}) => {
  const {
    user,
    authToken,
    adminModalOpen,
    closeAdminModal,
    activeAnnouncement,
    applyUserUpdate,
    refreshAccount,
  } = useAuth();

  const [tab, setTab] = useState<'users' | 'tournaments' | 'rooms' | 'broadcast'>('users');
  const [users, setUsers] = useState<PublicUserAccount[]>([]);
  const [rooms, setRooms] = useState<AdminRoomRow[]>([]);
  const [tournaments, setTournaments] = useState<ArenaTournament[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [eloDrafts, setEloDrafts] = useState<Record<string, string>>({});
  const [giftTargetUser, setGiftTargetUser] = useState<PublicUserAccount | null>(null);
  const [giftItemKey, setGiftItemKey] = useState<string>('board:celestial-gold');
  const [giftCustomTitle, setGiftCustomTitle] = useState<string>('');
  const [giftSparks, setGiftSparks] = useState<string>('250');

  // Full User Editor drawer state
  const [editUser, setEditUser] = useState<PublicUserAccount | null>(null);
  const [editUsername, setEditUsername] = useState('');
  const [editRating, setEditRating] = useState('1200');
  const [editWins, setEditWins] = useState('0');
  const [editLosses, setEditLosses] = useState('0');
  const [editDraws, setEditDraws] = useState('0');
  const [editSparks, setEditSparks] = useState('100');
  const [editRole, setEditRole] = useState<UserRole>('user');
  const [editTitle, setEditTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Host Custom Tournament form inside Admin Panel
  const [tourneyName, setTourneyName] = useState("Owner's Grand Arena");
  const [tourneyTc, setTourneyTc] = useState<'1_0' | '3_2' | '10_0'>('3_2');
  const [tourneyDuration, setTourneyDuration] = useState(30);
  const [tourneyPrizeTitle, setTourneyPrizeTitle] = useState('Arena Master');
  const [tourneyPrizeFlair, setTourneyPrizeFlair] = useState<FlairId>('tournament-champion');

  // Broadcast & Airdrop & God-Mode Live Server Controls
  const [announceMsg, setAnnounceMsg] = useState('');
  const [airdropAmount, setAirdropAmount] = useState('150');
  const [serverStats, setServerStats] = useState<AdminServerStats | null>(null);
  const [promoCodes, setPromoCodes] = useState<PromoCodeRecord[]>([]);
  const [newPromoCode, setNewPromoCode] = useState('');
  const [newPromoSparks, setNewPromoSparks] = useState('150');
  const [newPromoCatalogKey, setNewPromoCatalogKey] = useState('');
  const [newPromoMaxUses, setNewPromoMaxUses] = useState('50');

  const loadOverview = useCallback(async () => {
    if (!authToken || user?.role !== 'owner') return;
    setLoading(true);
    try {
      const [overviewRes, tourneyRes] = await Promise.all([
        fetch('/api/admin/overview', {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        fetch('/api/admin/tournaments', {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
      ]);
      const data = (await overviewRes.json()) as {
        users?: PublicUserAccount[];
        rooms?: AdminRoomRow[];
        stats?: AdminServerStats;
        promoCodes?: PromoCodeRecord[];
        announcement?: { id: string; text: string; author: string; createdAt: number } | null;
        error?: string;
      };
      if (!overviewRes.ok) throw new Error(data.error || 'Failed to load admin overview.');
      setUsers(data.users || []);
      setRooms(data.rooms || []);
      setServerStats(data.stats || null);
      setPromoCodes(data.promoCodes || []);
      if (data.announcement) {
        setAnnounceMsg(data.announcement.text);
      }
      const nextElo: Record<string, string> = {};
      for (const u of data.users || []) nextElo[u.id] = String(u.rating);
      setEloDrafts(nextElo);

      if (tourneyRes.ok) {
        const tData = (await tourneyRes.json()) as { tournaments?: ArenaTournament[] };
        setTournaments(tData.tournaments || []);
      }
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

  const sendAdmin = async (
    path: string,
    body: Record<string, unknown>,
    method: 'POST' | 'PATCH' | 'DELETE' = 'POST'
  ) => {
    setNotice(null);
    const res = await fetch(path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: method === 'DELETE' ? undefined : JSON.stringify(body),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      code?: string;
      count?: number;
      amount?: number;
      added?: number;
      user?: PublicUserAccount;
      tournament?: ArenaTournament;
      announcement?: { id: string; text: string; author: string; createdAt: number } | null;
    };
    if (!res.ok) {
      setNotice({ type: 'err', text: data.error || 'Action failed.' });
      return null;
    }
    return data;
  };

  const openFullEditor = (u: PublicUserAccount) => {
    setGiftTargetUser(null);
    setEditUser(u);
    setEditUsername(u.username);
    setEditRating(String(u.rating));
    setEditWins(String(u.wins));
    setEditLosses(String(u.losses));
    setEditDraws(String(u.draws));
    setEditSparks(String(u.eventCurrency));
    setEditRole(u.role);
    setEditTitle(u.title || '');
  };

  const handleSaveFullEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    const res = await sendAdmin(
      `/api/admin/users/${encodeURIComponent(editUser.id)}/stats`,
      {
        username: editUsername.trim(),
        rating: Number(editRating),
        wins: Number(editWins),
        losses: Number(editLosses),
        draws: Number(editDraws),
        eventCurrency: Number(editSparks),
        role: editRole,
        title: editTitle.trim(),
      },
      'PATCH'
    );
    if (res) {
      setNotice({ type: 'ok', text: `Saved profile & stats for ${editUsername.trim()}.` });
      setEditUser(null);
      await loadOverview();
      if (editUser.id === user.id) await refreshAccount();
    }
  };

  const handleUnlockAllForUser = async (u: PublicUserAccount) => {
    const res = await sendAdmin(
      `/api/admin/users/${encodeURIComponent(u.id)}/stats`,
      { unlockAll: true },
      'PATCH'
    );
    if (res) {
      setNotice({ type: 'ok', text: `Unlocked ALL cosmetics in catalog for ${u.username}!` });
      await loadOverview();
      if (u.id === user.id) await refreshAccount();
    }
  };

  const handleDeleteUser = async (u: PublicUserAccount) => {
    const res = await sendAdmin(`/api/admin/users/${encodeURIComponent(u.id)}`, {}, 'DELETE');
    if (res) {
      setConfirmDeleteId(null);
      setNotice({ type: 'ok', text: `Deleted account "${u.username}".` });
      await loadOverview();
    }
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

  const handleCreateCustomTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await sendAdmin('/api/tournaments/custom', {
      name: tourneyName.trim(),
      timeControlId: tourneyTc,
      durationMin: tourneyDuration,
      prizeTitle: tourneyPrizeTitle.trim(),
      prizeFlair: tourneyPrizeFlair,
    });
    if (res) {
      setNotice({ type: 'ok', text: `Launched "${tourneyName}" & broadcast globally!` });
      await loadOverview();
    }
  };

  const handleTournamentBots = async (tId: string) => {
    const res = await sendAdmin(`/api/admin/tournaments/${encodeURIComponent(tId)}/add-bots`, {});
    if (res) {
      setNotice({ type: 'ok', text: `Added ${res.added ?? 4} rated challengers to tournament!` });
      await loadOverview();
    }
  };

  const handleTournamentConclude = async (tId: string) => {
    const res = await sendAdmin(`/api/admin/tournaments/${encodeURIComponent(tId)}/conclude`, {});
    if (res) {
      setNotice({ type: 'ok', text: 'Tournament concluded and Champion crowned!' });
      await loadOverview();
    }
  };

  const handleTournamentDelete = async (tId: string) => {
    const res = await sendAdmin(`/api/admin/tournaments/${encodeURIComponent(tId)}`, {}, 'DELETE');
    if (res) {
      setNotice({ type: 'ok', text: 'Tournament removed.' });
      await loadOverview();
    }
  };

  const handleCreateShowcase = async (mode: 'exhibition' | 'challenge') => {
    const res = await sendAdmin('/api/admin/rooms/create-showcase', { mode });
    if (res) {
      setNotice({
        type: 'ok',
        text:
          mode === 'challenge'
            ? `Opened Owner 5+2 Challenge room ${res.code}!`
            : `Started Live Bot Exhibition in room ${res.code}!`,
      });
      await loadOverview();
      if (mode === 'challenge' && res.code && onSpectateRoom) {
        closeAdminModal();
        onSpectateRoom(res.code);
      }
    }
  };

  const handleGlobalAirdrop = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(airdropAmount) || 100;
    const res = await sendAdmin('/api/admin/event/airdrop', { amount: amt, announce: true });
    if (res) {
      setNotice({
        type: 'ok',
        text: `Airdropped +${res.amount} Event Sparks to ${res.count} accounts & announced globally!`,
      });
      await loadOverview();
      await refreshAccount();
    }
  };

  const handleBoostActivity = async () => {
    const res = await sendAdmin('/api/admin/activity/boost', {});
    if (res) {
      setNotice({ type: 'ok', text: 'Spawned fresh club match activity & live lobby tables!' });
      await loadOverview();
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

  const handleToggleDoubleXp = async (minutes: number) => {
    const res = await sendAdmin('/api/admin/double-xp', { minutes });
    if (res) {
      setNotice({
        type: 'ok',
        text: minutes > 0 ? `Double XP Hour (2x Sparks) activated for ${minutes} minutes!` : 'Double XP Hour ended.',
      });
      await loadOverview();
    }
  };

  const handleCreatePromoCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await sendAdmin('/api/admin/promo-codes', {
      code: newPromoCode.trim().toUpperCase(),
      sparks: Number(newPromoSparks) || 0,
      catalogKey: newPromoCatalogKey || undefined,
      maxUses: Number(newPromoMaxUses) || 50,
    });
    if (res) {
      setNotice({ type: 'ok', text: `Gift code created & ready for players to redeem in Locker!` });
      setNewPromoCode('');
      await loadOverview();
    }
  };

  const handleDeletePromoCode = async (code: string) => {
    const res = await sendAdmin(`/api/admin/promo-codes/${encodeURIComponent(code)}`, {}, 'DELETE');
    if (res) {
      setNotice({ type: 'ok', text: `Promo code ${code} deleted.` });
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
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-amber-400/40 bg-[#12151D] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-amber-400/20 bg-gradient-to-r from-[#231B12] via-[#171822] to-[#131720] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Crown className="h-5 w-5 text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.7)]" />
            <div>
              <h2 className="font-display text-sm font-bold text-amber-100">
                Owner Command Center
              </h2>
              <p className="text-[11px] text-amber-300/75">
                Signed in as {user.username} · Unrestricted Platform, Tournament, Economy &amp; Room Controls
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0F1219] px-5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'users', label: `Users & Control (${users.length})` },
                { id: 'tournaments', label: `Tournaments (${tournaments.length})` },
                { id: 'rooms', label: `Live Rooms (${rooms.length})` },
                { id: 'broadcast', label: 'God Mode, Codes & Perks' },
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

          {serverStats && (
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-zinc-400">
              <span className="rounded bg-white/[0.05] px-2 py-0.5 text-emerald-300">
                {serverStats.onlineUsersCount} users / {serverStats.connectedSockets} sockets
              </span>
              <span className="rounded bg-white/[0.05] px-2 py-0.5 text-sky-300">
                {serverStats.activeRooms} rooms
              </span>
              <span className="rounded bg-white/[0.05] px-2 py-0.5 text-amber-300">
                {serverStats.totalGamesPlayed} games · {serverStats.totalClans} clans
              </span>
            </div>
          )}
        </div>

        {notice && (
          <div
            className={`mx-5 mt-3 rounded-lg border px-3 py-2 text-xs font-medium flex items-center justify-between ${
              notice.type === 'ok'
                ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-400/35 bg-rose-500/10 text-rose-200'
            }`}
          >
            <span>{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)} className="text-current opacity-70 hover:opacity-100">
              <X className="h-3.5 w-3.5" />
            </button>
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
                  placeholder="Search accounts by username or title..."
                  className="w-full rounded-lg border border-white/10 bg-[#0A0C10] pl-9 pr-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-400/50"
                />
              </div>

              {/* Full Account Editor Drawer */}
              {editUser && (
                <form
                  onSubmit={(e) => void handleSaveFullEditor(e)}
                  className="rounded-xl border border-sky-400/40 bg-[#121826] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-bold text-sky-200">
                      <Edit3 className="h-4 w-4" />
                      <span>Full Account Editor: {editUser.username}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditUser(null)}
                      className="text-xs text-zinc-400 hover:text-zinc-200"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">Username</label>
                      <input
                        type="text"
                        maxLength={20}
                        value={editUsername}
                        onChange={(e) => setEditUsername(e.target.value)}
                        className="w-full rounded border border-white/10 bg-[#0A0C10] px-2.5 py-1.5 text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">Rating (ELO)</label>
                      <input
                        type="number"
                        min={100}
                        max={4000}
                        value={editRating}
                        onChange={(e) => setEditRating(e.target.value)}
                        className="w-full rounded border border-white/10 bg-[#0A0C10] px-2.5 py-1.5 font-mono text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">Event Sparks</label>
                      <input
                        type="number"
                        min={0}
                        max={9999999}
                        value={editSparks}
                        onChange={(e) => setEditSparks(e.target.value)}
                        className="w-full rounded border border-white/10 bg-[#0A0C10] px-2.5 py-1.5 font-mono text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">Account Role</label>
                      <select
                        value={editRole}
                        onChange={(e) => setEditRole(e.target.value as UserRole)}
                        disabled={editUser.username.toLowerCase() === 'hp12lolol'}
                        className="w-full rounded border border-white/10 bg-[#0A0C10] px-2.5 py-1.5 text-zinc-100 disabled:opacity-60"
                      >
                        <option value="user">Player (user)</option>
                        <option value="owner">Owner (owner)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">Wins</label>
                      <input
                        type="number"
                        min={0}
                        value={editWins}
                        onChange={(e) => setEditWins(e.target.value)}
                        className="w-full rounded border border-white/10 bg-[#0A0C10] px-2.5 py-1.5 font-mono text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">Losses</label>
                      <input
                        type="number"
                        min={0}
                        value={editLosses}
                        onChange={(e) => setEditLosses(e.target.value)}
                        className="w-full rounded border border-white/10 bg-[#0A0C10] px-2.5 py-1.5 font-mono text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">Draws</label>
                      <input
                        type="number"
                        min={0}
                        value={editDraws}
                        onChange={(e) => setEditDraws(e.target.value)}
                        className="w-full rounded border border-white/10 bg-[#0A0C10] px-2.5 py-1.5 font-mono text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">Equipped Title</label>
                      <input
                        type="text"
                        maxLength={32}
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        placeholder="e.g. Grandmaster"
                        className="w-full rounded border border-white/10 bg-[#0A0C10] px-2.5 py-1.5 text-zinc-100"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => void handleUnlockAllForUser(editUser)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Unlock All Cosmetics (1-Click)</span>
                    </button>
                    <button
                      type="submit"
                      className="rounded-md bg-sky-500 px-4 py-1.5 text-xs font-bold text-[#07111C] hover:bg-sky-400"
                    >
                      Save Full Changes
                    </button>
                  </div>
                </form>
              )}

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
                          clanTag={u.clanTag}
                        />
                        {u.banned && (
                          <span className="rounded bg-rose-500/20 border border-rose-400/40 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">
                            BANNED
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-zinc-500 tabular-nums">
                        {u.rating} ELO · {u.wins}W / {u.losses}L / {u.draws}D ·{' '}
                        {u.infiniteUnlock ? 'INF' : u.eventCurrency} Sparks · {u.unlockedItems.length} unlocks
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
                        onClick={() => openFullEditor(u)}
                        className="inline-flex items-center gap-1 rounded border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>Edit All</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditUser(null);
                          setGiftTargetUser(u);
                        }}
                        className="inline-flex items-center gap-1 rounded border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
                      >
                        <Gift className="h-3 w-3" />
                        <span>Gift</span>
                      </button>

                      {u.role !== 'owner' && (
                        <>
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

                          {confirmDeleteId === u.id ? (
                            <button
                              type="button"
                              onClick={() => void handleDeleteUser(u)}
                              className="inline-flex items-center gap-1 rounded border border-rose-400 bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white"
                            >
                              Confirm Delete
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(u.id)}
                              className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#171A23] px-2 py-1 text-[11px] text-zinc-400 hover:border-rose-400/40 hover:text-rose-300"
                              title="Delete account"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'tournaments' && (
            <div className="space-y-5">
              {/* Inline Host Custom Tournament Form */}
              <form
                onSubmit={(e) => void handleCreateCustomTournament(e)}
                className="rounded-xl border border-amber-400/35 bg-gradient-to-br from-[#231B12] via-[#171822] to-[#12141B] p-4 space-y-3"
              >
                <div className="flex items-center gap-2 font-display text-sm font-bold text-amber-200">
                  <Plus className="h-4 w-4 text-amber-400" />
                  <span>Host Custom Arena Tournament</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                  <div className="lg:col-span-2">
                    <label className="block text-[11px] text-zinc-400 mb-1">Tournament Name</label>
                    <input
                      type="text"
                      required
                      value={tourneyName}
                      onChange={(e) => setTourneyName(e.target.value)}
                      className="w-full rounded border border-white/10 bg-[#0A0C10] px-2.5 py-1.5 text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Time Control</label>
                    <select
                      value={tourneyTc}
                      onChange={(e) => setTourneyTc(e.target.value as '1_0' | '3_2' | '10_0')}
                      className="w-full rounded border border-white/10 bg-[#0A0C10] px-2.5 py-1.5 text-zinc-100"
                    >
                      <option value="1_0">1+0 Bullet</option>
                      <option value="3_2">3+2 Blitz</option>
                      <option value="10_0">10+0 Rapid</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Duration</label>
                    <select
                      value={tourneyDuration}
                      onChange={(e) => setTourneyDuration(Number(e.target.value))}
                      className="w-full rounded border border-white/10 bg-[#0A0C10] px-2.5 py-1.5 text-zinc-100"
                    >
                      <option value={15}>15 Min</option>
                      <option value={30}>30 Min</option>
                      <option value={45}>45 Min</option>
                      <option value={60}>60 Min</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Prize Title</label>
                    <input
                      type="text"
                      value={tourneyPrizeTitle}
                      onChange={(e) => setTourneyPrizeTitle(e.target.value)}
                      className="w-full rounded border border-white/10 bg-[#0A0C10] px-2.5 py-1.5 text-zinc-100"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-[11px] text-zinc-400">Champion Flair:</span>
                    <select
                      value={tourneyPrizeFlair}
                      onChange={(e) => setTourneyPrizeFlair(e.target.value as FlairId)}
                      className="rounded border border-white/10 bg-[#0A0C10] px-2.5 py-1 text-xs text-zinc-100"
                    >
                      <option value="tournament-champion">Tournament Champion Trophy</option>
                      <option value="supreme-architect">Supreme Architect Crown</option>
                      <option value="tactician-flame">Tactician Flame</option>
                      <option value="knight-crest">Knight Crest</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-[#171104] hover:bg-amber-400"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    <span>Launch &amp; Broadcast</span>
                  </button>
                </div>
              </form>

              {/* Tournaments List */}
              <div className="space-y-2.5">
                {tournaments.map((t) => {
                  const playerCount = Object.keys(t.players).length;
                  const topLeader = Object.values(t.players).sort((a, b) => b.score - a.score)[0];
                  return (
                    <div
                      key={t.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#0D1017] p-3.5"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Trophy className="h-4 w-4 text-amber-400" />
                          <span className="font-display text-xs font-bold text-zinc-100">{t.name}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                              t.status === 'active'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : t.status === 'upcoming'
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'bg-zinc-700/40 text-zinc-400'
                            }`}
                          >
                            {t.status}
                          </span>
                          <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                            {t.timeControlId}
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          {playerCount} players · {t.recentResults.length} finished games
                          {topLeader ? ` · Leader: ${topLeader.username} (${topLeader.score} pts)` : ''}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {onNavigate && (
                          <button
                            type="button"
                            onClick={() => {
                              closeAdminModal();
                              onNavigate('tournaments');
                            }}
                            className="inline-flex items-center gap-1 rounded border border-white/15 bg-[#1B1F2A] px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-[#232938]"
                          >
                            <Eye className="h-3 w-3" />
                            <span>Open Arena</span>
                          </button>
                        )}
                        {t.status !== 'completed' && (
                          <button
                            type="button"
                            onClick={() => void handleTournamentBots(t.id)}
                            className="inline-flex items-center gap-1 rounded border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25"
                          >
                            <Users className="h-3 w-3" />
                            <span>+4 Bots</span>
                          </button>
                        )}
                        {t.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => void handleTournamentConclude(t.id)}
                            className="inline-flex items-center gap-1 rounded border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
                          >
                            <Crown className="h-3 w-3" />
                            <span>Force Conclude</span>
                          </button>
                        )}
                        {t.type === 'custom' && (
                          <button
                            type="button"
                            onClick={() => void handleTournamentDelete(t.id)}
                            className="inline-flex items-center gap-1 rounded border border-rose-400/35 bg-rose-500/15 px-2 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'rooms' && (
            <div className="space-y-4">
              {/* Quick Owner Room Creators */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#161A23] p-3.5">
                <div className="text-xs text-zinc-300">
                  <span className="font-semibold text-zinc-100">Instant Arena Tables:</span> Spawn a live public match or host your own Owner 5+2 Challenge table.
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCreateShowcase('challenge')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#81B64C] px-3 py-1.5 text-xs font-bold text-[#0C0D10] hover:bg-[#95CC5C]"
                  >
                    <Swords className="h-3.5 w-3.5" />
                    <span>Open Owner 5+2 Challenge</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCreateShowcase('exhibition')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
                  >
                    <Bot className="h-3.5 w-3.5" />
                    <span>Start Live Bot Exhibition</span>
                  </button>
                </div>
              </div>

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
                        <span className="text-[10px] text-zinc-500">{r.variantLabel}</span>
                      </div>
                      <div className="text-xs text-zinc-300">
                        {r.whiteName} vs {r.blackName} · {r.movesCount} ply · {r.spectators} spectators
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {onSpectateRoom && (
                        <button
                          type="button"
                          onClick={() => {
                            closeAdminModal();
                            onSpectateRoom(r.code);
                          }}
                          className="inline-flex items-center gap-1 rounded border border-teal-400/35 bg-teal-500/15 px-2.5 py-1 text-[11px] font-semibold text-teal-200 hover:bg-teal-500/25"
                        >
                          <Eye className="h-3 w-3" />
                          <span>Spectate / Enter</span>
                        </button>
                      )}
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

              {/* Global Event Sparks Airdrop + Activity Boost */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <form
                  onSubmit={(e) => void handleGlobalAirdrop(e)}
                  className="rounded-xl border border-emerald-400/30 bg-[#0D1017] p-4 space-y-3"
                >
                  <div className="flex items-center gap-2 font-display text-sm font-bold text-emerald-300">
                    <Gift className="h-4 w-4" />
                    <span>Global Event Sparks Airdrop</span>
                  </div>
                  <p className="text-xs text-zinc-400">
                    Gift bonus &quot;The Beginning&quot; Event Sparks to every active player account at once and broadcast a celebratory banner.
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={10}
                      max={10000}
                      value={airdropAmount}
                      onChange={(e) => setAirdropAmount(e.target.value)}
                      className="w-28 rounded border border-white/10 bg-[#090B10] px-3 py-1.5 font-mono text-xs text-zinc-100"
                    />
                    <button
                      type="submit"
                      className="flex-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-[#07130C] hover:bg-emerald-400"
                    >
                      Airdrop to All Players
                    </button>
                  </div>
                </form>

                <div className="rounded-xl border border-sky-400/30 bg-[#0D1017] p-4 space-y-3 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 font-display text-sm font-bold text-sky-300">
                      <Flame className="h-4 w-4" />
                      <span>Simulate Club Activity &amp; Live Tables</span>
                    </div>
                    <p className="text-xs text-zinc-400">
                      Instantly add fresh live match activity and ensure exhibition games are running in the Open Lobby.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleBoostActivity()}
                    className="w-full rounded-lg border border-sky-400/40 bg-sky-500/20 px-4 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/30"
                  >
                    Trigger Live Club Activity Pulse
                  </button>
                </div>
              </div>

              {/* Double XP Hour + Gift Code Generator */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-amber-400/35 bg-[#0D1017] p-4 space-y-3 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 font-display text-sm font-bold text-amber-300">
                      <Zap className="h-4 w-4" />
                      <span>Global Double XP Hour (2x Sparks)</span>
                    </div>
                    <p className="text-xs text-zinc-400">
                      {serverStats && serverStats.doubleXpUntilMs > Date.now()
                        ? `ACTIVE now — doubles all Puzzle, Bot, Boss, Online, & Quest Sparks until ${new Date(serverStats.doubleXpUntilMs).toLocaleTimeString()}.`
                        : 'Grant a server-wide 60-minute 2x Sparks boost to reward everyone playing right now.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleDoubleXp(60)}
                      className="flex-1 rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-[#171104] hover:bg-amber-400"
                    >
                      Activate 60-Min 2X XP
                    </button>
                    {serverStats && serverStats.doubleXpUntilMs > Date.now() && (
                      <button
                        type="button"
                        onClick={() => void handleToggleDoubleXp(0)}
                        className="rounded-lg border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
                      >
                        Stop
                      </button>
                    )}
                  </div>
                </div>

                <form
                  onSubmit={(e) => void handleCreatePromoCode(e)}
                  className="rounded-xl border border-purple-400/35 bg-[#0D1017] p-4 space-y-2.5"
                >
                  <div className="flex items-center gap-2 font-display text-sm font-bold text-purple-300">
                    <Gift className="h-4 w-4" />
                    <span>Free Gift Code Generator</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <input
                      type="text"
                      maxLength={20}
                      placeholder="CODE (optional)"
                      value={newPromoCode}
                      onChange={(e) => setNewPromoCode(e.target.value.toUpperCase())}
                      className="rounded border border-white/10 bg-[#090B10] px-2.5 py-1.5 font-mono uppercase text-zinc-100"
                    />
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      placeholder="Sparks"
                      value={newPromoSparks}
                      onChange={(e) => setNewPromoSparks(e.target.value)}
                      className="rounded border border-white/10 bg-[#090B10] px-2.5 py-1.5 font-mono text-zinc-100"
                    />
                    <input
                      type="number"
                      min={1}
                      max={5000}
                      placeholder="Max uses"
                      value={newPromoMaxUses}
                      onChange={(e) => setNewPromoMaxUses(e.target.value)}
                      className="rounded border border-white/10 bg-[#090B10] px-2.5 py-1.5 font-mono text-zinc-100"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={newPromoCatalogKey}
                      onChange={(e) => setNewPromoCatalogKey(e.target.value)}
                      className="flex-1 rounded border border-white/10 bg-[#090B10] px-2.5 py-1.5 text-xs text-zinc-100"
                    >
                      <option value="">Sparks Only (No Cosmetic)</option>
                      {COSMETIC_CATALOG.map((c) => (
                        <option key={c.catalogKey} value={c.catalogKey}>
                          [{c.category}] {c.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      className="rounded-lg bg-purple-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-purple-400"
                    >
                      Create Code
                    </button>
                  </div>
                  {promoCodes.length > 0 && (
                    <div className="max-h-24 overflow-y-auto space-y-1 pt-1">
                      {promoCodes.map((pc) => (
                        <div
                          key={pc.code}
                          className="flex items-center justify-between rounded border border-white/[0.06] bg-white/[0.03] px-2 py-1 text-[11px]"
                        >
                          <span className="font-mono font-bold text-purple-200">
                            {pc.code}{' '}
                            <span className="font-normal text-zinc-400">
                              (+{pc.sparks}⚡{pc.catalogKey ? ` + ${pc.catalogKey}` : ''}) · {pc.uses}/{pc.maxUses}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleDeletePromoCode(pc.code)}
                            className="text-zinc-500 hover:text-rose-300"
                            title="Delete promo code"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </form>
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

                <div className="flex flex-wrap gap-1.5">
                  {[
                    'ARENA LIVE: Hourly Blitz 3+2 Arena is underway! Join in the Tournaments tab!',
                    'EVENT BONUS: Earn +10 Event Sparks per tactical puzzle & +25 per bot victory!',
                    'OWNER CHALLENGE: Join Open Lobby to challenge the Owner live!',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAnnounceMsg(preset)}
                      className="rounded border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10px] text-zinc-300 hover:border-amber-400/40 hover:text-amber-200"
                    >
                      {preset.split(':')[0]}
                    </button>
                  ))}
                </div>

                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-400 mb-1">Message</label>
                    <textarea
                      rows={3}
                      maxLength={220}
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
