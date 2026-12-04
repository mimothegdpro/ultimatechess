import React, { useEffect, useMemo, useState } from 'react';
import { Check, Clock, Crown, Gift, Lock, Palette, RotateCcw, Shield, Sparkles, Star, Swords } from 'lucide-react';
import type {
  BoardThemeId,
  CosmeticCategory,
  CosmeticItem,
  FlairId,
  PieceThemeId,
  RippleAccentId,
  StudioSettings,
} from '../../types/chess';
import { COSMETIC_CATALOG, THE_BEGINNING_EVENT } from '../../data/cosmetics';
import { useAuth } from '../../context/AuthContext';
import { ChessBoardStage } from '../board/ChessBoardStage';
import { PlayerIdentityBadge } from '../auth/PlayerIdentityBadge';

interface ThemesLockerWorkspaceProps {
  settings: StudioSettings;
  onUpdateSettings: (updates: Partial<StudioSettings>) => void;
}

type LockerTab = 'all-event' | CosmeticCategory;

const DEFAULT_CATEGORY_IDS: Record<CosmeticCategory, string> = {
  board: 'classic-green',
  piece: 'cburnett',
  highlight: 'teal',
  flair: 'none',
  title: '',
};

const DEFAULT_CATEGORY_LABELS: Record<CosmeticCategory, string> = {
  board: 'Default Board (Classic Green)',
  piece: 'Default Pieces (Cburnett)',
  highlight: 'Default Trail (Emerald)',
  flair: 'No Flair',
  title: 'No Title',
};

function formatEventCountdown(endsAtMs: number, nowMs: number) {
  const diff = Math.max(0, endsAtMs - nowMs);
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((diff / (1000 * 60)) % 60);
  const secs = Math.floor((diff / 1000) % 60);
  return { expired: diff <= 0, days, hours, mins, secs };
}

export const ThemesLockerWorkspace: React.FC<ThemesLockerWorkspaceProps> = ({
  settings,
  onUpdateSettings,
}) => {
  const { user, authToken, openAuthModal, updateCosmetics, claimEventReward, refreshAccount } = useAuth();
  const [activeTab, setActiveTab] = useState<LockerTab>('board');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [previewBoard, setPreviewBoard] = useState<BoardThemeId>(settings.boardTheme);
  const [previewPiece, setPreviewPiece] = useState<PieceThemeId>(settings.pieceTheme);
  const [previewHighlight, setPreviewHighlight] = useState<RippleAccentId>(settings.rippleAccent);
  const [previewFlair, setPreviewFlair] = useState<FlairId>(user?.flair || 'none');
  const [previewTitle, setPreviewTitle] = useState<string>(user?.title || '');
  const [rippleCounter, setRippleCounter] = useState(0);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [redeemingCode, setRedeemingCode] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    setPreviewBoard(settings.boardTheme);
    setPreviewPiece(settings.pieceTheme);
    setPreviewHighlight(settings.rippleAccent);
  }, [settings.boardTheme, settings.pieceTheme, settings.rippleAccent]);

  useEffect(() => {
    if (user) {
      setPreviewFlair(user.flair);
      setPreviewTitle(user.title);
    } else {
      setPreviewFlair('none');
      setPreviewTitle('');
    }
  }, [user]);

  const countdown = useMemo(
    () => formatEventCountdown(THE_BEGINNING_EVENT.endsAtMs, nowMs),
    [nowMs]
  );

  const isOwnerInfinite = Boolean(user?.role === 'owner' && user?.infiniteUnlock);

  const isUnlocked = (item: CosmeticItem): boolean => {
    if (!user) return item.availability === 'free';
    if (isOwnerInfinite) return true;
    return user.unlockedItems.includes(item.catalogKey);
  };

  const isEquipped = (item: CosmeticItem): boolean => {
    switch (item.category) {
      case 'board':
        return settings.boardTheme === item.id;
      case 'piece':
        return settings.pieceTheme === item.id;
      case 'highlight':
        return settings.rippleAccent === item.id;
      case 'flair':
        return (user?.flair || 'none') === item.id;
      case 'title':
        return (user?.title || '') === item.id;
      default:
        return false;
    }
  };

  const isDefaultItem = (item: CosmeticItem): boolean =>
    DEFAULT_CATEGORY_IDS[item.category] === item.id;

  const isCategoryCustomEquipped = (category: CosmeticCategory): boolean => {
    switch (category) {
      case 'board':
        return settings.boardTheme !== 'classic-green';
      case 'piece':
        return settings.pieceTheme !== 'cburnett';
      case 'highlight':
        return settings.rippleAccent !== 'teal';
      case 'flair':
        return Boolean(user && user.flair !== 'none');
      case 'title':
        return Boolean(user && user.title !== '');
    }
  };

  const hasAnyCustomEquipped =
    isCategoryCustomEquipped('board') ||
    isCategoryCustomEquipped('piece') ||
    isCategoryCustomEquipped('highlight') ||
    isCategoryCustomEquipped('flair') ||
    isCategoryCustomEquipped('title');

  const handlePreviewItem = (item: CosmeticItem) => {
    if (item.category === 'board') setPreviewBoard(item.id as BoardThemeId);
    if (item.category === 'piece') setPreviewPiece(item.id as PieceThemeId);
    if (item.category === 'highlight') {
      setPreviewHighlight(item.id as RippleAccentId);
      setRippleCounter((c) => c + 1);
    }
    if (item.category === 'flair') setPreviewFlair(item.id as FlairId);
    if (item.category === 'title') setPreviewTitle(item.id);
  };

  const handleEquip = async (item: CosmeticItem) => {
    handlePreviewItem(item);
    setFeedback(null);

    if (item.category === 'board') onUpdateSettings({ boardTheme: item.id as BoardThemeId });
    if (item.category === 'piece') onUpdateSettings({ pieceTheme: item.id as PieceThemeId });
    if (item.category === 'highlight') onUpdateSettings({ rippleAccent: item.id as RippleAccentId });

    if (!user) {
      if (item.category === 'flair' || item.category === 'title' || item.availability !== 'free') {
        openAuthModal('login');
      } else {
        setFeedback({ type: 'ok', text: `Applied ${item.name}` });
      }
      return;
    }

    setBusyKey(item.catalogKey);
    try {
      if (item.category === 'board') await updateCosmetics({ equippedBoard: item.id as BoardThemeId });
      if (item.category === 'piece') await updateCosmetics({ equippedPiece: item.id as PieceThemeId });
      if (item.category === 'highlight') await updateCosmetics({ equippedHighlight: item.id as RippleAccentId });
      if (item.category === 'flair') await updateCosmetics({ flair: item.id as FlairId });
      if (item.category === 'title') await updateCosmetics({ title: item.id });
      setFeedback({ type: 'ok', text: `Equipped ${item.name}` });
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Item is locked for this account.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleUnequipCategory = async (category: CosmeticCategory) => {
    setFeedback(null);
    const defaultId = DEFAULT_CATEGORY_IDS[category];

    if (category === 'board') {
      setPreviewBoard('classic-green');
      onUpdateSettings({ boardTheme: 'classic-green' });
    } else if (category === 'piece') {
      setPreviewPiece('cburnett');
      onUpdateSettings({ pieceTheme: 'cburnett' });
    } else if (category === 'highlight') {
      setPreviewHighlight('teal');
      onUpdateSettings({ rippleAccent: 'teal' });
    } else if (category === 'flair') {
      setPreviewFlair('none');
    } else if (category === 'title') {
      setPreviewTitle('');
    }

    if (!user) {
      setFeedback({ type: 'ok', text: `Reset to ${DEFAULT_CATEGORY_LABELS[category]}` });
      return;
    }

    setBusyKey(`reset:${category}`);
    try {
      if (category === 'board') await updateCosmetics({ equippedBoard: defaultId as BoardThemeId });
      if (category === 'piece') await updateCosmetics({ equippedPiece: defaultId as PieceThemeId });
      if (category === 'highlight') await updateCosmetics({ equippedHighlight: defaultId as RippleAccentId });
      if (category === 'flair') await updateCosmetics({ flair: 'none' });
      if (category === 'title') await updateCosmetics({ title: '' });
      setFeedback({ type: 'ok', text: `Reset to ${DEFAULT_CATEGORY_LABELS[category]}` });
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not reset cosmetic.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleResetAllDefaults = async () => {
    setFeedback(null);
    setPreviewBoard('classic-green');
    setPreviewPiece('cburnett');
    setPreviewHighlight('teal');
    setPreviewFlair('none');
    setPreviewTitle('');
    onUpdateSettings({
      boardTheme: 'classic-green',
      pieceTheme: 'cburnett',
      rippleAccent: 'teal',
    });

    if (!user) {
      setFeedback({ type: 'ok', text: 'Reset board, pieces, and move trails to clean default look.' });
      return;
    }

    setBusyKey('reset:all');
    try {
      await updateCosmetics({
        equippedBoard: 'classic-green',
        equippedPiece: 'cburnett',
        equippedHighlight: 'teal',
        flair: 'none',
        title: '',
      });
      setFeedback({ type: 'ok', text: 'All skins, flairs, and titles reset to clean defaults.' });
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not reset all cosmetics.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleClaimEvent = async (item: CosmeticItem) => {
    if (!user) {
      openAuthModal('register');
      return;
    }
    setBusyKey(item.catalogKey);
    setFeedback(null);
    try {
      await claimEventReward(item.catalogKey);
      setFeedback({ type: 'ok', text: `Unlocked ${item.name}!` });
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not claim reward.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleRedeemPromoCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) {
      openAuthModal('login');
      return;
    }
    const clean = promoCodeInput.trim().toUpperCase();
    if (!clean) return;
    setRedeemingCode(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/locker/redeem', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ code: clean }),
      });
      const data = (await res.json()) as {
        error?: string;
        sparksAwarded?: number;
        unlockedKey?: string | null;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Invalid or expired gift code.');
      }
      await refreshAccount();
      setPromoCodeInput('');
      const parts: string[] = [];
      if (data.sparksAwarded) parts.push(`+${data.sparksAwarded} Sparks`);
      if (data.unlockedKey) parts.push(`Unlocked ${data.unlockedKey}`);
      setFeedback({
        type: 'ok',
        text: `Code redeemed! ${parts.join(' & ') || 'Reward claimed.'}`,
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to redeem code.',
      });
    } finally {
      setRedeemingCode(false);
    }
  };

  const visibleItems = useMemo(() => {
    if (activeTab === 'all-event') {
      return COSMETIC_CATALOG.filter((c) => c.availability === 'event-beginning');
    }
    return COSMETIC_CATALOG.filter((c) => c.category === activeTab);
  }, [activeTab]);

  return (
    <div className="h-full overflow-y-auto bg-[#0D0F14] p-4 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* The Beginning 30-Day Event Header */}
        <section className="relative overflow-hidden rounded-xl border border-amber-400/35 bg-gradient-to-r from-[#1A1612] via-[#171A24] to-[#131E1A] p-4 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded bg-amber-500/20 border border-amber-400/35 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200">
                <Sparkles className="h-3 w-3" />
                <span>Limited-Time Event · 30 Days Only</span>
              </div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-zinc-100">
                Themes &amp; Styles Locker — &ldquo;{THE_BEGINNING_EVENT.name}&rdquo;
              </h1>
              <p className="max-w-2xl text-xs text-zinc-300">
                Earn Launch Sparks by defeating Stockfish Bots or playing rated games, then claim limited-edition rewards before January 2, 2027. After the timer ends, unclaimed event items lock permanently as legacy items.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <div className="rounded-lg border border-amber-400/30 bg-[#0D0F14]/90 px-3.5 py-2 text-center">
                <div className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                  <Clock className="h-3 w-3" />
                  <span>{countdown.expired ? 'Event Ended' : 'Event Closes Jan 2, 2027'}</span>
                </div>
                <div className="mt-0.5 font-mono text-base font-bold text-zinc-100 tabular-nums">
                  {countdown.expired
                    ? '00d : 00h : 00m : 00s'
                    : `${countdown.days}d : ${String(countdown.hours).padStart(2, '0')}h : ${String(countdown.mins).padStart(2, '0')}m : ${String(countdown.secs).padStart(2, '0')}s`}
                </div>
              </div>

              {user ? (
                <div className="rounded-lg border border-emerald-400/30 bg-[#0D0F14]/90 px-3.5 py-2 text-center">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                    Launch Sparks
                  </div>
                  <div className="mt-0.5 font-mono text-base font-bold text-amber-300 tabular-nums">
                    {isOwnerInfinite ? 'INFINITE' : user.eventCurrency}
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => openAuthModal('register')}
                  className="rounded-lg bg-emerald-500 px-3.5 py-2.5 text-xs font-bold text-[#09120D] hover:bg-emerald-400"
                >
                  Sign Up to Claim Rewards
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Redeem Free Gift Code Strip */}
        <form
          onSubmit={(e) => void handleRedeemPromoCode(e)}
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#13161E] px-4 py-3"
        >
          <div className="flex items-center gap-2.5 text-xs">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-400/35 bg-amber-500/15 text-amber-300">
              <Gift className="h-4 w-4" />
            </div>
            <div>
              <div className="font-semibold text-zinc-100">Redeem Owner Gift Code</div>
              <div className="text-[11px] text-zinc-400">
                Enter promotional codes hosted by the Owner for free Sparks or exclusive unlocks.
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input
              type="text"
              maxLength={24}
              value={promoCodeInput}
              onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
              placeholder="ENTER CODE"
              className="w-40 rounded-lg border border-white/10 bg-[#0A0C10] px-3 py-1.5 font-mono text-xs uppercase text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400/50 focus:outline-none"
            />
            <button
              type="submit"
              disabled={redeemingCode || !promoCodeInput.trim()}
              className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-[#140E05] hover:bg-amber-400 disabled:opacity-45"
            >
              {redeemingCode ? 'Redeeming...' : 'Redeem'}
            </button>
          </div>
        </form>

        {feedback && (
          <div
            className={`rounded-lg border px-3.5 py-2 text-xs font-medium ${
              feedback.type === 'ok'
                ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-400/35 bg-rose-500/10 text-rose-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Main 2-column Locker Layout */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Category Tabs & Item Cards */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#13161E] p-1.5">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'board', label: 'Board Skins' },
                    { id: 'piece', label: 'Piece Styles' },
                    { id: 'highlight', label: 'Move Trails' },
                    { id: 'flair', label: 'Flairs' },
                    { id: 'title', label: 'Titles' },
                    { id: 'all-event', label: 'The Beginning Event' },
                  ] as Array<{ id: LockerTab; label: string }>
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      activeTab === tab.id
                        ? tab.id === 'all-event'
                          ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                          : 'bg-emerald-500 text-[#09120D]'
                        : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={!hasAnyCustomEquipped || busyKey === 'reset:all'}
                onClick={() => void handleResetAllDefaults()}
                title="Unequip all custom skins, flairs, and titles"
                className="inline-flex items-center gap-1.5 rounded-md border border-white/12 bg-[#1A1E29] px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 transition-colors hover:border-white/25 hover:bg-[#232836] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <RotateCcw className="h-3 w-3 text-zinc-400" />
                <span>Reset All to Default</span>
              </button>
            </div>

            {activeTab !== 'all-event' && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-[#11141B] px-3.5 py-2.5 text-xs">
                <span className="text-zinc-400">
                  {isCategoryCustomEquipped(activeTab)
                    ? 'Custom style currently equipped in this category.'
                    : `Using clean default (${DEFAULT_CATEGORY_LABELS[activeTab]}).`}
                </span>
                <button
                  type="button"
                  disabled={!isCategoryCustomEquipped(activeTab) || busyKey === `reset:${activeTab}`}
                  onClick={() => void handleUnequipCategory(activeTab)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-[#191D27] px-2.5 py-1 text-[11px] font-semibold text-zinc-100 hover:border-emerald-400/40 hover:bg-emerald-500/15 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Default / None</span>
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {visibleItems.map((item) => {
                const owned = isUnlocked(item);
                const equipped = isEquipped(item);
                const isDefault = isDefaultItem(item);
                const isOwnerItem = item.availability === 'owner-only';
                const isEventItem = item.availability === 'event-beginning';
                const eventLockedForever = isEventItem && countdown.expired && !owned;

                return (
                  <div
                    key={item.catalogKey}
                    onMouseEnter={() => handlePreviewItem(item)}
                    className={`flex flex-col justify-between rounded-xl border p-3.5 transition-all ${
                      equipped
                        ? 'border-emerald-400/60 bg-emerald-500/10'
                        : isOwnerItem
                          ? 'border-amber-400/40 bg-gradient-to-br from-[#1B1726] to-[#14151D]'
                          : isEventItem
                            ? 'border-amber-400/25 bg-[#15171F]'
                            : 'border-white/[0.08] bg-[#13161E] hover:border-white/20'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {item.category === 'board' && item.previewLight && item.previewDark ? (
                            <span className="grid h-8 w-8 shrink-0 grid-cols-2 overflow-hidden rounded border border-white/20">
                              <span style={{ backgroundColor: item.previewLight }} />
                              <span style={{ backgroundColor: item.previewDark }} />
                              <span style={{ backgroundColor: item.previewDark }} />
                              <span style={{ backgroundColor: item.previewLight }} />
                            </span>
                          ) : (
                            <span
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-white/15 bg-[#0D0F14]"
                              style={{ color: item.previewAccent || '#34D399' }}
                            >
                              {isOwnerItem ? (
                                <Crown className="h-4 w-4 text-amber-400" />
                              ) : isEventItem ? (
                                <Star className="h-4 w-4 text-amber-300" />
                              ) : (
                                <Palette className="h-4 w-4" />
                              )}
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="truncate font-display text-xs font-bold text-zinc-100">
                              {item.name}
                            </div>
                            <div className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                              {isDefault
                                ? 'Default / Clean Look'
                                : isOwnerItem
                                  ? 'Owner Exclusive'
                                  : item.availability === 'boss-reward'
                                    ? 'Boss Gauntlet Reward'
                                    : item.availability === 'clan-reward'
                                      ? 'Clan Club Reward'
                                      : isEventItem
                                        ? 'The Beginning · 30-Day Limited'
                                        : 'Standard'}
                            </div>
                          </div>
                        </div>

                        {equipped && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                            <Check className="h-3 w-3" />
                            Equipped
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] leading-relaxed text-zinc-400">{item.description}</p>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
                      <button
                        type="button"
                        onClick={() => handlePreviewItem(item)}
                        className="text-[11px] font-medium text-zinc-400 hover:text-zinc-200"
                      >
                        Preview
                      </button>

                      {owned ? (
                        equipped && !isDefault ? (
                          <button
                            type="button"
                            disabled={busyKey === `reset:${item.category}`}
                            onClick={() => void handleUnequipCategory(item.category)}
                            className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-[#1B1F29] px-3 py-1 text-xs font-semibold text-zinc-200 transition-colors hover:border-rose-400/40 hover:bg-rose-500/15 hover:text-rose-200 disabled:opacity-50"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Unequip</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={equipped || busyKey === item.catalogKey}
                            onClick={() => void handleEquip(item)}
                            className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                              equipped
                                ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                                : 'bg-emerald-500 text-[#09120D] hover:bg-emerald-400'
                            }`}
                          >
                            {equipped ? (isDefault ? 'Active Default' : 'Equipped') : isDefault ? 'Use Default' : 'Equip'}
                          </button>
                        )
                      ) : isOwnerItem ? (
                        <span className="inline-flex items-center gap-1 rounded bg-purple-500/15 border border-purple-400/30 px-2 py-1 text-[10px] font-semibold text-purple-200">
                          <Shield className="h-3 w-3" />
                          Owner Granted Only
                        </span>
                      ) : item.availability === 'boss-reward' ? (
                        <span className="inline-flex items-center gap-1 rounded bg-rose-500/15 border border-rose-400/30 px-2 py-1 text-[10px] font-semibold text-rose-200">
                          <Swords className="h-3 w-3" />
                          Win Boss Gauntlet
                        </span>
                      ) : item.availability === 'clan-reward' ? (
                        <span className="inline-flex items-center gap-1 rounded bg-sky-500/15 border border-sky-400/30 px-2 py-1 text-[10px] font-semibold text-sky-200">
                          <Shield className="h-3 w-3" />
                          Join / Found a Clan
                        </span>
                      ) : eventLockedForever ? (
                        <span className="inline-flex items-center gap-1 rounded bg-zinc-800 px-2 py-1 text-[10px] font-semibold text-zinc-400">
                          <Lock className="h-3 w-3" />
                          Legacy Locked
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busyKey === item.catalogKey}
                          onClick={() => void handleClaimEvent(item)}
                          className="inline-flex items-center gap-1 rounded-md bg-amber-500 px-3 py-1 text-xs font-bold text-[#140E05] hover:bg-amber-400 disabled:opacity-50"
                        >
                          <Sparkles className="h-3 w-3" />
                          <span>{item.eventCost === 0 ? 'Claim Free' : `Claim (${item.eventCost} Sparks)`}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Live Preview Stage */}
          <div className="lg:col-span-5 space-y-4">
            <div className="sticky top-4 rounded-xl border border-white/[0.08] bg-[#13161E] p-4 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-sm font-bold text-zinc-100">Live Style Preview</h2>
                  <p className="text-[11px] text-zinc-400">Hover or click any item to preview immediately</p>
                </div>
                <button
                  type="button"
                  onClick={() => setRippleCounter((c) => c + 1)}
                  className="rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                >
                  Test Move Trail
                </button>
              </div>

              {/* Nameplate & Clock Preview */}
              <div className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#0D0F14] px-3 py-2">
                <PlayerIdentityBadge
                  username={user ? user.username : 'Guest Player'}
                  role={user?.role}
                  title={previewTitle}
                  flair={previewFlair}
                  rating={user ? user.rating : 800}
                />
                <span className="rounded bg-[#1B1F2A] px-2 py-0.5 font-mono text-xs font-bold text-zinc-200 tabular-nums">
                  05:00
                </span>
              </div>

              <div className="mx-auto max-w-[360px]">
                <ChessBoardStage
                  fen="r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 4 5"
                  orientation="white"
                  lastMove={['c1', 'g5']}
                  boardTheme={previewBoard}
                  pieceTheme={previewPiece}
                  waterRippleEnabled={true}
                  rippleAccent={previewHighlight}
                  showCoordinates={settings.showCoordinates}
                  interactive={false}
                  onMove={() => {}}
                  rippleTriggerKey={`locker_${rippleCounter}_${previewHighlight}`}
                />
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-lg border border-white/[0.06] bg-[#0D0F14] p-2.5 text-center text-[11px]">
                <div>
                  <div className="text-zinc-500">Board</div>
                  <div className="truncate font-semibold text-zinc-200">{previewBoard}</div>
                </div>
                <div>
                  <div className="text-zinc-500">Pieces</div>
                  <div className="truncate font-semibold text-zinc-200">{previewPiece}</div>
                </div>
                <div>
                  <div className="text-zinc-500">Trail</div>
                  <div className="truncate font-semibold text-zinc-200">{previewHighlight}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
