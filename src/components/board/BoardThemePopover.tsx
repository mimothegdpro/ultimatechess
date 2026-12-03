import React, { useState } from 'react';
import { Lock, Palette } from 'lucide-react';
import type { BoardThemeId, PieceThemeId, StudioSettings } from '../../types/chess';
import { COSMETIC_CATALOG } from '../../data/cosmetics';
import { useAuth } from '../../context/AuthContext';

export const STUDIO_BOARD_THEMES: Array<{
  id: BoardThemeId;
  catalogKey: string;
  name: string;
  light: string;
  dark: string;
}> = COSMETIC_CATALOG.filter((c) => c.category === 'board').map((c) => ({
  id: c.id as BoardThemeId,
  catalogKey: c.catalogKey,
  name: c.name,
  light: c.previewLight || '#b6c0cc',
  dark: c.previewDark || '#637385',
}));

export const STUDIO_PIECE_THEMES: Array<{ id: PieceThemeId; catalogKey: string; name: string }> =
  COSMETIC_CATALOG.filter((c) => c.category === 'piece').map((c) => ({
    id: c.id as PieceThemeId,
    catalogKey: c.catalogKey,
    name: c.name,
  }));

interface BoardThemeQuickButtonProps {
  settings: StudioSettings;
  onUpdateSettings: (updates: Partial<StudioSettings>) => void;
  compact?: boolean;
}

export const BoardThemeQuickButton: React.FC<BoardThemeQuickButtonProps> = ({
  settings,
  onUpdateSettings,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const { user, updateCosmetics } = useAuth();

  const isOwned = (catalogKey: string, freeDefault: boolean) => {
    if (!user) return freeDefault;
    if (user.role === 'owner' && user.infiniteUnlock) return true;
    return user.unlockedItems.includes(catalogKey);
  };

  const handleSelectBoard = (id: BoardThemeId) => {
    onUpdateSettings({ boardTheme: id });
    if (user) {
      void updateCosmetics({ equippedBoard: id });
    }
  };

  const handleSelectPiece = (id: PieceThemeId) => {
    onUpdateSettings({ pieceTheme: id });
    if (user) {
      void updateCosmetics({ equippedPiece: id });
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="Board & piece themes"
        className={`flex items-center gap-1 rounded text-xs transition-colors whitespace-nowrap ${
          compact
            ? 'h-7 px-2 border border-white/10 bg-[#171A23] text-zinc-300 hover:bg-[#1E222E]'
            : 'h-7 px-2 text-zinc-300 hover:bg-white/[0.06]'
        }`}
      >
        <Palette className="h-3.5 w-3.5 text-emerald-400" />
        <span className="hidden sm:inline">Theme</span>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute bottom-9 right-0 z-50 w-72 rounded-lg border border-white/15 bg-[#141720] p-3 shadow-2xl space-y-3">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-zinc-300">
                <span>Board Theme</span>
                <span className="text-[10px] text-zinc-500">Locker for exclusives</span>
              </div>
              <div className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto pr-0.5">
                {STUDIO_BOARD_THEMES.map((t) => {
                  const catalogItem = COSMETIC_CATALOG.find((c) => c.catalogKey === t.catalogKey);
                  const unlocked = isOwned(t.catalogKey, catalogItem?.availability === 'free');
                  const active = settings.boardTheme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => handleSelectBoard(t.id)}
                      className={`flex items-center gap-1.5 rounded border px-2 py-1 text-left text-[11px] transition-colors ${
                        active
                          ? 'border-emerald-400/50 bg-emerald-500/15 text-zinc-100'
                          : unlocked
                            ? 'border-white/[0.08] bg-[#0D0F14] text-zinc-300 hover:border-white/20'
                            : 'border-white/[0.05] bg-[#0A0B0E] text-zinc-600 cursor-not-allowed'
                      }`}
                    >
                      <span className="grid h-4 w-4 shrink-0 grid-cols-2 overflow-hidden rounded-[2px] border border-white/15">
                        <span style={{ backgroundColor: t.light }} />
                        <span style={{ backgroundColor: t.dark }} />
                        <span style={{ backgroundColor: t.dark }} />
                        <span style={{ backgroundColor: t.light }} />
                      </span>
                      <span className="min-w-0 flex-1 truncate">{t.name}</span>
                      {!unlocked && <Lock className="h-3 w-3 shrink-0 text-zinc-600" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-[11px] font-semibold text-zinc-300">Piece Style</div>
              <div className="grid grid-cols-2 gap-1">
                {STUDIO_PIECE_THEMES.map((pt) => (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => handleSelectPiece(pt.id)}
                    className={`rounded border px-1.5 py-1 text-[10px] font-medium transition-colors truncate ${
                      settings.pieceTheme === pt.id
                        ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                        : 'border-white/[0.08] bg-[#0D0F14] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {pt.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
