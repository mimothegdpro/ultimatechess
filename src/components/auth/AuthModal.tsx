import React, { useEffect, useState } from 'react';
import {
  Check,
  Edit2,
  Lock,
  LogIn,
  LogOut,
  Palette,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trophy,
  User as UserIcon,
  UserPlus,
  X,
} from 'lucide-react';
import type { StarterSkillTier } from '../../types/chess';
import { STARTER_SKILL_TIERS } from '../../data/cosmetics';
import { useAuth } from '../../context/AuthContext';
import { BrandKnightSvg } from '../board/ChessPieceSvg';
import { OwnerCrownSvg, PlayerIdentityBadge } from './PlayerIdentityBadge';

interface AuthModalProps {
  onOpenLocker?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ onOpenLocker }) => {
  const {
    user,
    authModalOpen,
    authModalTab,
    closeAuthModal,
    setAuthModalTab,
    openAdminModal,
    login,
    register,
    signOut,
    continueAsGuest,
    updateUsername,
  } = useAuth();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [skillTier, setSkillTier] = useState<StarterSkillTier>('casual');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [nameSaved, setNameSaved] = useState(false);

  useEffect(() => {
    if (authModalOpen) {
      setError(null);
      setEditingName(false);
      setNameSaved(false);
      setPassword('');
      setConfirmPassword('');
      if (user?.username) {
        setDraftName(user.username);
      }
    }
  }, [authModalOpen, user?.username]);

  if (!authModalOpen) return null;

  const handleSubmitAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanName = username.trim();
    if (cleanName.length < 2 || cleanName.length > 24) {
      setError('Username must be between 2 and 24 characters.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (authModalTab === 'register' && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      if (authModalTab === 'login') {
        await login(cleanName, password);
      } else {
        await register(cleanName, password, skillTier);
      }
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveUsername = async () => {
    const clean = draftName.trim();
    if (clean.length < 2 || clean.length > 24) {
      setError('Username must be between 2 and 24 characters.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await updateUsername(clean);
      setEditingName(false);
      setNameSaved(true);
      window.setTimeout(() => setNameSaved(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update username.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = () => {
    setError(null);
    signOut();
    closeAuthModal();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-[2px]"
      onClick={closeAuthModal}
    >
      <div
        className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-lg border border-white/12 bg-[#16181C] text-zinc-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#111317] px-5 py-3.5 rounded-t-lg">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded border border-[#81B64C]/40 bg-[#81B64C]/15 text-[#95CC5C]">
              <BrandKnightSvg className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-zinc-100">
                {user
                  ? 'Chess Profile & Career'
                  : authModalTab === 'login'
                    ? 'Log In to Chess Studio'
                    : 'Create Your Chess Account'}
              </h2>
              <p className="text-[11px] text-zinc-400">
                {user
                  ? 'Your rating, board cosmetics, titles, and event rewards'
                  : 'Track your ELO rating, unlock skins & flairs, or continue as guest'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close authentication modal"
            className="flex h-7 w-7 items-center justify-center rounded text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {user ? (
          /* Signed-in Player Profile View */
          <div className="p-5 space-y-4">
            <div className="rounded-md border border-white/[0.08] bg-[#111317] p-4 space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Active Competitor
                  </div>
                  {editingName ? (
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <input
                        type="text"
                        maxLength={24}
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleSaveUsername();
                          if (e.key === 'Escape') setEditingName(false);
                        }}
                        className="flex-1 rounded border border-[#81B64C]/50 bg-[#0C0D10] px-2.5 py-1 text-xs text-zinc-100 outline-none"
                        autoFocus
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSaveUsername()}
                        className="flex h-7 items-center gap-1 rounded bg-[#81B64C] px-2.5 text-xs font-semibold text-[#0C0D10] hover:bg-[#95CC5C] disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Save</span>
                      </button>
                    </div>
                  ) : (
                    <div className="mt-1 flex items-center gap-2">
                      <PlayerIdentityBadge
                        username={user.username}
                        role={user.role}
                        title={user.title}
                        flair={user.flair}
                        showTitleAbove
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setDraftName(user.username);
                          setEditingName(true);
                        }}
                        title="Rename account"
                        className="rounded p-1 text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      {nameSaved && (
                        <span className="text-[11px] font-medium text-emerald-400">Saved</span>
                      )}
                    </div>
                  )}
                </div>

                <div className="shrink-0 rounded-md border border-[#81B64C]/35 bg-[#81B64C]/12 px-3 py-1.5 text-right">
                  <div className="flex items-center justify-end gap-1 text-[10px] font-medium uppercase tracking-wider text-[#95CC5C]">
                    <Trophy className="h-3 w-3" />
                    <span>Rating</span>
                  </div>
                  <div className="font-mono text-lg font-bold text-zinc-100 tabular-nums">
                    {user.rating}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 pt-1">
                <div className="rounded border border-white/[0.06] bg-[#0C0D10] p-2.5 text-center">
                  <div className="font-mono text-base font-bold text-emerald-300 tabular-nums">
                    {user.wins}
                  </div>
                  <div className="text-[11px] text-zinc-400">Wins</div>
                </div>
                <div className="rounded border border-white/[0.06] bg-[#0C0D10] p-2.5 text-center">
                  <div className="font-mono text-base font-bold text-red-300 tabular-nums">
                    {user.losses}
                  </div>
                  <div className="text-[11px] text-zinc-400">Losses</div>
                </div>
                <div className="rounded border border-white/[0.06] bg-[#0C0D10] p-2.5 text-center">
                  <div className="font-mono text-base font-bold text-zinc-200 tabular-nums">
                    {user.draws}
                  </div>
                  <div className="text-[11px] text-zinc-400">Draws</div>
                </div>
                <div className="rounded border border-amber-400/25 bg-amber-500/10 p-2.5 text-center">
                  <div className="font-mono text-base font-bold text-amber-300 tabular-nums">
                    {user.role === 'owner' && user.infiniteUnlock ? 'INF' : user.eventCurrency}
                  </div>
                  <div className="text-[11px] text-amber-200/80">Sparks</div>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-white/[0.06] pt-2.5 text-xs text-zinc-400">
                <span>
                  Bots Defeated:{' '}
                  <span className="font-mono font-semibold text-zinc-200 tabular-nums">
                    {user.defeatedBots.length}/7
                  </span>
                </span>
                <span>
                  Items Unlocked:{' '}
                  <span className="font-mono font-semibold text-zinc-200 tabular-nums">
                    {user.unlockedItems.length}
                  </span>
                </span>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded border border-red-400/30 bg-red-500/10 p-2.5 text-xs text-red-300">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {onOpenLocker && (
                <button
                  type="button"
                  onClick={() => {
                    closeAuthModal();
                    onOpenLocker();
                  }}
                  className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md border border-white/12 bg-[#1D2026] px-3 text-xs font-medium text-zinc-100 hover:bg-[#252932]"
                >
                  <Palette className="h-3.5 w-3.5 text-[#95CC5C]" />
                  <span>Themes &amp; Locker</span>
                </button>
              )}
              {user.role === 'owner' && (
                <button
                  type="button"
                  onClick={() => {
                    closeAuthModal();
                    openAdminModal();
                  }}
                  className="flex h-9 items-center justify-center gap-1.5 rounded-md border border-amber-400/50 bg-amber-500/15 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
                >
                  <OwnerCrownSvg className="h-3.5 w-3.5" />
                  <span>Admin Panel</span>
                </button>
              )}
              <button
                type="button"
                onClick={closeAuthModal}
                className="flex h-9 flex-1 items-center justify-center rounded-md bg-[#81B64C] px-4 text-xs font-bold text-[#0C0D10] hover:bg-[#95CC5C]"
              >
                Back to Board
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleSignOut}
                className="flex h-9 items-center justify-center gap-1.5 rounded-md border border-white/15 bg-[#1C1F26] px-3.5 text-xs font-medium text-zinc-200 hover:bg-[#242832] disabled:opacity-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        ) : (
          /* Login / Register View */
          <div className="p-5 space-y-4">
            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-1 rounded-md bg-[#0E1014] p-1">
              <button
                type="button"
                onClick={() => {
                  setAuthModalTab('login');
                  setError(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded py-2 text-xs font-bold transition-colors ${
                  authModalTab === 'login'
                    ? 'bg-[#262930] text-[#95CC5C]'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Log In</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthModalTab('register');
                  setError(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded py-2 text-xs font-bold transition-colors ${
                  authModalTab === 'register'
                    ? 'bg-[#262930] text-[#95CC5C]'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Sign Up</span>
              </button>
            </div>

            {/* Username / Password Form */}
            <form onSubmit={(e) => void handleSubmitAuth(e)} className="space-y-3">
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-zinc-400">Username</label>
                <div className="relative">
                  <UserIcon className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-500" />
                  <input
                    type="text"
                    maxLength={24}
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Grandmaster42"
                    className="w-full rounded border border-white/10 bg-[#0D0F13] py-2 pl-8 pr-3 text-xs text-zinc-100 outline-none focus:border-[#81B64C]/60"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-zinc-400">Password</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-500" />
                  <input
                    type="password"
                    autoComplete={authModalTab === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full rounded border border-white/10 bg-[#0D0F13] py-2 pl-8 pr-3 text-xs text-zinc-100 outline-none focus:border-[#81B64C]/60"
                  />
                </div>
              </div>

              {authModalTab === 'register' && (
                <>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-zinc-400">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-500" />
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full rounded border border-white/10 bg-[#0D0F13] py-2 pl-8 pr-3 text-xs text-zinc-100 outline-none focus:border-[#81B64C]/60"
                      />
                    </div>
                  </div>

                  {/* Chess.com-style Starter Skill Picker */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-semibold text-zinc-300">
                        What is your chess skill level?
                      </label>
                      <span className="text-[10px] text-[#95CC5C]">Sets starting ELO</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(Object.values(STARTER_SKILL_TIERS) as Array<(typeof STARTER_SKILL_TIERS)['beginner']>).map(
                        (tier) => {
                          const selected = skillTier === tier.id;
                          return (
                            <button
                              key={tier.id}
                              type="button"
                              onClick={() => setSkillTier(tier.id)}
                              className={`flex flex-col items-start rounded-md border p-2.5 text-left transition-colors ${
                                selected
                                  ? 'border-[#81B64C] bg-[#81B64C]/15 text-zinc-100'
                                  : 'border-white/[0.08] bg-[#0E1014] text-zinc-300 hover:border-white/20'
                              }`}
                            >
                              <div className="flex w-full items-center justify-between">
                                <span className="text-xs font-bold">{tier.label}</span>
                                <span className="font-mono text-[11px] font-bold text-[#95CC5C] tabular-nums">
                                  {tier.elo}
                                </span>
                              </div>
                              <span className="mt-0.5 text-[10px] leading-snug text-zinc-400">
                                {tier.subtitle}
                              </span>
                            </button>
                          );
                        }
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 rounded border border-[#81B64C]/25 bg-[#81B64C]/10 px-2.5 py-1.5 text-[11px] text-[#B7E389]">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      <span>Includes Opening Spark flair + 100 Launch Event Sparks</span>
                    </div>
                  </div>
                </>
              )}

              {error && (
                <div className="flex items-start gap-2 rounded border border-red-400/30 bg-red-500/10 p-2.5 text-xs text-red-300">
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#81B64C] text-xs font-bold text-[#0C0D10] shadow-md hover:bg-[#95CC5C] disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>
                  {busy
                    ? 'Please wait...'
                    : authModalTab === 'login'
                      ? 'Log In & Play'
                      : `Create Account (${STARTER_SKILL_TIERS[skillTier].elo} Elo)`}
                </span>
              </button>
            </form>

            {/* Continue as Guest Bypass */}
            <div className="border-t border-white/[0.08] pt-3">
              <button
                type="button"
                onClick={continueAsGuest}
                className="flex h-9 w-full items-center justify-center gap-2 rounded-md border border-white/10 bg-[#111317] text-xs font-medium text-zinc-300 transition-colors hover:border-white/20 hover:bg-[#1B1F26] hover:text-zinc-100"
              >
                <span>Continue as Guest</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
