import React, { useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import type {
  AnimationSpeedId,
  BoardThemeId,
  MoveClassification,
  MoveInputMode,
  PieceThemeId,
  RippleAccentId,
} from '../../types/chess';
import { CLASSIFICATION_META } from '../../utils/moveClassifier';
import { ChessPieceSvg, ClassificationIcon } from './ChessPieceSvg';

export const BOARD_THEME_COLORS: Record<BoardThemeId, { light: string; dark: string; border: string }> = {
  'classic-green': { light: '#eeeed2', dark: '#769656', border: '#58743c' },
  'tournament-blue': { light: '#dee3e6', dark: '#4b7399', border: '#385878' },
  walnut: { light: '#e8d0b0', dark: '#a67853', border: '#8c613e' },
  'neon-obsidian': { light: '#363d4a', dark: '#1c2129', border: '#10b981' },
  ice: { light: '#e4eef7', dark: '#7ca1c4', border: '#5c84a8' },
  slate: { light: '#b6c0cc', dark: '#637385', border: '#4a5968' },
  emerald: { light: '#d7e2d9', dark: '#4b7462', border: '#395b4c' },
  tournament: { light: '#eeeed2', dark: '#769656', border: '#58743c' },
  rosewood: { light: '#e6d2c0', dark: '#8b4c42', border: '#6e3931' },
  midnight: { light: '#899bb2', dark: '#334358', border: '#222f42' },
  obsidian: { light: '#525866', dark: '#282c35', border: '#1a1d24' },
  'founders-gold': { light: '#f3dfac', dark: '#8f6a2b', border: '#b5883d' },
  'celestial-gold': { light: '#ffe694', dark: '#1b1824', border: '#f59e0b' },
};

interface ChessBoardStageProps {
  fen: string;
  orientation: 'white' | 'black';
  lastMove?: [string, string] | null;
  lastMoveMeta?: {
    isCapture?: boolean;
    isPromotion?: boolean;
    isCastle?: boolean;
    classification?: MoveClassification;
  };
  bestMoveUci?: string;
  threatMoveUci?: string;
  showBestMoveArrow?: boolean;
  showThreatArrow?: boolean;
  boardTheme: BoardThemeId;
  pieceTheme: PieceThemeId;
  waterRippleEnabled: boolean;
  rippleAccent: RippleAccentId;
  showCoordinates: boolean;
  showClassificationBadge?: boolean;
  interactive?: boolean;
  allowedTurnColor?: 'white' | 'black' | 'both';
  onMove: (move: { from: string; to: string; promotion?: string }) => void;
  rippleTriggerKey?: string | number;
  blindfoldMode?: boolean;
  sizePx?: number;
  premovesEnabled?: boolean;
  allowPremove?: boolean;
  autoQueen?: boolean;
  animationSpeed?: AnimationSpeedId;
  moveInputMode?: MoveInputMode;
  showLegalMoves?: boolean;
  highlightLastMove?: boolean;
  premoveResetKey?: string | number;
  onPremoveChange?: (premove: [string, string] | null) => void;
}

export const ChessBoardStage: React.FC<ChessBoardStageProps> = ({
  fen,
  orientation,
  lastMove,
  lastMoveMeta,
  showCoordinates = true,
  showClassificationBadge = true,
  interactive = true,
  allowedTurnColor = 'both',
  onMove,
  blindfoldMode = false,
  autoQueen = true,
  showLegalMoves = true,
  highlightLastMove = true,
  boardTheme = 'classic-green',
  pieceTheme = 'cburnett',
}) => {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string; color: 'w' | 'b' } | null>(null);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const turnColor = chess.turn() === 'w' ? 'white' : 'black';
  const isPlayersTurn = interactive && (allowedTurnColor === 'both' || allowedTurnColor === turnColor);

  const legalDestinations = useMemo(() => {
    if (!selectedSquare || !isPlayersTurn) return new Set<string>();
    try {
      const moves = chess.moves({ square: selectedSquare as any, verbose: true });
      return new Set(moves.map((m) => m.to));
    } catch {
      return new Set<string>();
    }
  }, [chess, selectedSquare, isPlayersTurn]);

  const themeColors = BOARD_THEME_COLORS[boardTheme] || BOARD_THEME_COLORS['classic-green'];

  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const ranks = ['8', '7', '6', '5', '4', '3', '2', '1'];

  const displayFiles = orientation === 'white' ? files : [...files].reverse();
  const displayRanks = orientation === 'white' ? ranks : [...ranks].reverse();

  const handleSquareClick = (square: string) => {
    if (!isPlayersTurn) return;

    if (selectedSquare === square) {
      setSelectedSquare(null);
      return;
    }

    if (selectedSquare && legalDestinations.has(square)) {
      try {
        const piece = chess.get(selectedSquare as any);
        const isPawn = piece?.type === 'p';
        const targetRank = square[1];
        if (isPawn && ((piece.color === 'w' && targetRank === '8') || (piece.color === 'b' && targetRank === '1'))) {
          if (autoQueen) {
            onMove({ from: selectedSquare, to: square, promotion: 'q' });
            setSelectedSquare(null);
            return;
          }
          setPendingPromotion({ from: selectedSquare, to: square, color: piece.color });
          setSelectedSquare(null);
          return;
        }

        onMove({ from: selectedSquare, to: square });
        setSelectedSquare(null);
      } catch {
        setSelectedSquare(null);
      }
      return;
    }

    const piece = chess.get(square as any);
    if (piece && piece.color === chess.turn()) {
      setSelectedSquare(square);
    } else {
      setSelectedSquare(null);
    }
  };

  const handleSelectPromotion = (piece: 'q' | 'r' | 'b' | 'n') => {
    if (!pendingPromotion) return;
    onMove({ from: pendingPromotion.from, to: pendingPromotion.to, promotion: piece });
    setPendingPromotion(null);
  };

  const badgePos = useMemo(() => {
    if (!showClassificationBadge || !lastMove || !lastMoveMeta?.classification) return null;
    const [_, toSq] = lastMove;
    const fileIdx = files.indexOf(toSq[0]);
    const rankIdx = ranks.indexOf(toSq[1]);
    if (fileIdx === -1 || rankIdx === -1) return null;

    const col = orientation === 'white' ? fileIdx : 7 - fileIdx;
    const row = orientation === 'white' ? 7 - rankIdx : rankIdx;

    return {
      leftPct: (col + 0.5) * 12.5,
      topPct: (row + 0.5) * 12.5,
      meta: CLASSIFICATION_META[lastMoveMeta.classification],
      classification: lastMoveMeta.classification,
    };
  }, [showClassificationBadge, lastMove, lastMoveMeta, orientation]);

  return (
    <div
      className="relative aspect-square w-full select-none overflow-hidden rounded-md shadow-2xl"
      style={{
        border: `3px solid ${themeColors.border}`,
        backgroundColor: themeColors.dark,
      }}
    >
      <div className="grid h-full w-full grid-cols-8 grid-rows-8">
        {displayRanks.map((rank, rIdx) =>
          displayFiles.map((file, fIdx) => {
            const square = `${file}${rank}`;
            const isLight = (rIdx + fIdx) % 2 === 0;
            const piece = blindfoldMode ? null : chess.get(square as any);
            const isSelected = selectedSquare === square;
            const isLegalDest = legalDestinations.has(square);
            const isLastMove = highlightLastMove && lastMove && (lastMove[0] === square || lastMove[1] === square);

            let bg = isLight ? themeColors.light : themeColors.dark;
            if (isSelected) bg = 'rgba(45, 212, 191, 0.45)';
            else if (isLastMove) bg = 'rgba(45, 212, 191, 0.28)';

            return (
              <div
                key={square}
                onClick={() => handleSquareClick(square)}
                className="relative flex items-center justify-center cursor-pointer transition-colors"
                style={{ backgroundColor: bg }}
              >
                {/* Coordinates */}
                {showCoordinates && fIdx === 0 && (
                  <span
                    className="absolute left-1 top-0.5 font-mono text-[10px] font-bold pointer-events-none opacity-75"
                    style={{ color: isLight ? themeColors.dark : themeColors.light }}
                  >
                    {rank}
                  </span>
                )}
                {showCoordinates && rIdx === 7 && (
                  <span
                    className="absolute bottom-0.5 right-1 font-mono text-[10px] font-bold pointer-events-none opacity-75"
                    style={{ color: isLight ? themeColors.dark : themeColors.light }}
                  >
                    {file}
                  </span>
                )}

                {/* Legal Move Indicator */}
                {isLegalDest && showLegalMoves && (
                  <div
                    className={`absolute rounded-full pointer-events-none ${
                      piece ? 'inset-0 border-4 border-teal-400/60' : 'h-3.5 w-3.5 bg-teal-400/60'
                    }`}
                  />
                )}

                {/* Piece */}
                {piece && (
                  <div className="z-10 flex h-full w-full items-center justify-center p-1 drop-shadow-md">
                    <ChessPieceSvg color={piece.color} type={piece.type} pieceTheme={pieceTheme} className="h-4/5 w-4/5" />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Move Classification Badge */}
      {badgePos && (
        <div
          className="pointer-events-none absolute z-30 flex h-5 min-w-5 items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold shadow-md"
          style={{
            left: `calc(${badgePos.leftPct}% + 2.8%)`,
            top: `calc(${badgePos.topPct}% - 5.4%)`,
            transform: 'translate(-50%, -50%)',
            backgroundColor: '#111318',
            color: badgePos.meta.color,
            border: `1.5px solid ${badgePos.meta.color}`,
          }}
        >
          <ClassificationIcon classification={badgePos.classification} iconClassName="h-2.5 w-2.5" />
        </div>
      )}

      {/* Promotion Modal */}
      {pendingPromotion && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-[2px]">
          <div className="rounded-lg border border-white/15 bg-[#151820] p-4 shadow-2xl">
            <div className="mb-3 text-center font-display text-xs font-semibold text-zinc-200">
              Choose Promotion Piece
            </div>
            <div className="flex items-center gap-2">
              {(['q', 'r', 'b', 'n'] as const).map((code) => {
                const names: Record<string, string> = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' };
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleSelectPromotion(code)}
                    className="flex h-16 w-14 flex-col items-center justify-center gap-1 rounded-md border border-white/10 bg-[#1C2029] text-zinc-100 hover:border-teal-400/50 hover:bg-teal-500/15"
                  >
                    <ChessPieceSvg color={pendingPromotion.color} type={code} pieceTheme={pieceTheme} className="h-7 w-7" />
                    <span className="text-[10px] font-medium text-zinc-400">{names[code]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
