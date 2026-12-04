import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type {
  AnimationSpeedId,
  BoardThemeId,
  ChessVariantId,
  MoveClassification,
  MoveInputMode,
  PieceThemeId,
  RippleAccentId,
} from '../../types/chess';
import { CLASSIFICATION_META } from '../../utils/moveClassifier';
import {
  getVariantLegalMoves,
  isKingInCheckVariant,
  parseFenState,
} from '../../utils/variants';
import { ChessPieceSvg, ClassificationIcon, type SvgPieceColor, type SvgPieceType } from './ChessPieceSvg';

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
  'boss-inferno': { light: '#f4d5c6', dark: '#8e2e24', border: '#f97316' },
  'boss-void': { light: '#cbd5e1', dark: '#312e59', border: '#a855f7' },
  'boss-aurelia': { light: '#fde68a', dark: '#422b12', border: '#fbbf24' },
  'clan-banner-gold': { light: '#dcefe3', dark: '#1e5b47', border: '#f59e0b' },
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

const RIPPLE_ACCENT_RGB: Record<RippleAccentId, string> = {
  teal: '45, 212, 191',
  amber: '245, 158, 11',
  ice: '96, 165, 250',
  'genesis-trail': '251, 191, 36',
};

const ANIMATION_MS: Record<AnimationSpeedId, number> = {
  none: 0,
  fast: 110,
  normal: 165,
  smooth: 240,
};

function squareToGridCoords(
  square: string,
  orientation: 'white' | 'black'
): { col: number; row: number } | null {
  if (!square || square.length < 2) return null;
  const fileIdx = FILES.indexOf(square[0] as (typeof FILES)[number]);
  const rankIdx = RANKS.indexOf(square[1] as (typeof RANKS)[number]);
  if (fileIdx === -1 || rankIdx === -1) return null;

  return {
    col: orientation === 'white' ? fileIdx : 7 - fileIdx,
    row: orientation === 'white' ? rankIdx : 7 - rankIdx,
  };
}

function buildArrowGeometry(
  fromSq: string,
  toSq: string,
  orientation: 'white' | 'black'
): {
  x1: number;
  y1: number;
  x2Line: number;
  y2Line: number;
  headPoints: string;
} | null {
  const from = squareToGridCoords(fromSq, orientation);
  const to = squareToGridCoords(toSq, orientation);
  if (!from || !to || (from.col === to.col && from.row === to.row)) return null;

  const x1 = (from.col + 0.5) * 100;
  const y1 = (from.row + 0.5) * 100;
  const x2 = (to.col + 0.5) * 100;
  const y2 = (to.row + 0.5) * 100;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return null;

  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  // Leave subtle offset from starting center and crisp arrowhead at destination center
  const startInset = 14;
  const headLen = 34;
  const headHalfWidth = 22;
  const tipX = x2 - ux * 6;
  const tipY = y2 - uy * 6;
  const baseX = tipX - ux * headLen;
  const baseY = tipY - uy * headLen;

  const p1 = `${tipX.toFixed(1)},${tipY.toFixed(1)}`;
  const p2 = `${(baseX + px * headHalfWidth).toFixed(1)},${(baseY + py * headHalfWidth).toFixed(1)}`;
  const p3 = `${(baseX - px * headHalfWidth).toFixed(1)},${(baseY - py * headHalfWidth).toFixed(1)}`;

  return {
    x1: x1 + ux * startInset,
    y1: y1 + uy * startInset,
    x2Line: baseX + ux * 3,
    y2Line: baseY + uy * 3,
    headPoints: `${p1} ${p2} ${p3}`,
  };
}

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
  variant?: ChessVariantId;
  startFen?: string;
  explosionSquares?: string[];
}

interface DragVisualState {
  from: string;
  piece: { color: SvgPieceColor; type: SvgPieceType };
  clientX: number;
  clientY: number;
  sqPx: number;
  hoverSq: string | null;
}

interface GlideAnimationState {
  square: string;
  dxPct: number;
  dyPct: number;
  key: string;
}

export const ChessBoardStage: React.FC<ChessBoardStageProps> = ({
  fen,
  orientation,
  lastMove,
  lastMoveMeta,
  bestMoveUci,
  threatMoveUci,
  showBestMoveArrow = false,
  showThreatArrow = false,
  boardTheme = 'classic-green',
  pieceTheme = 'cburnett',
  rippleAccent = 'teal',
  showCoordinates = true,
  showClassificationBadge = true,
  interactive = true,
  allowedTurnColor = 'both',
  onMove,
  blindfoldMode = false,
  autoQueen = true,
  animationSpeed = 'normal',
  moveInputMode = 'both',
  showLegalMoves = true,
  highlightLastMove = true,
  variant = 'standard',
  startFen,
  explosionSquares = [],
}) => {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    color: 'w' | 'b';
  } | null>(null);
  const [dragVisual, setDragVisual] = useState<DragVisualState | null>(null);
  const [activeGlide, setActiveGlide] = useState<GlideAnimationState | null>(null);

  // Right-click square highlights & tactical SVG arrows
  const [markedSquares, setMarkedSquares] = useState<Record<string, 'red' | 'amber'>>({});
  const [userArrows, setUserArrows] = useState<Array<{ from: string; to: string }>>([]);
  const [rightPreviewArrow, setRightPreviewArrow] = useState<{ from: string; to: string } | null>(null);

  const prevFenRef = useRef<string>(fen);
  const lastDropRef = useRef<{ from: string; to: string } | null>(null);
  const cleanupListenersRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupListenersRef.current?.();
      cleanupListenersRef.current = null;
    };
  }, []);

  const parsedFen = useMemo(() => parseFenState(fen), [fen]);
  const allLegalMoves = useMemo(
    () => (interactive ? getVariantLegalMoves(fen, variant, { startFen }) : []),
    [fen, interactive, startFen, variant]
  );

  const turnColor = parsedFen.turn === 'w' ? 'white' : 'black';
  const isPlayersTurn = interactive && (allowedTurnColor === 'both' || allowedTurnColor === turnColor);

  // Reset pending selection/promotion if FEN changes underneath
  useEffect(() => {
    setSelectedSquare(null);
    setPendingPromotion(null);
  }, [fen]);

  // Trigger smooth CSS piece glide when FEN changes with a lastMove (unless caused by manual drag-drop)
  useLayoutEffect(() => {
    if (prevFenRef.current === fen) return;
    prevFenRef.current = fen;

    const glideMs = ANIMATION_MS[animationSpeed] ?? 165;
    if (!lastMove || glideMs <= 0) {
      lastDropRef.current = null;
      setActiveGlide(null);
      return;
    }

    if (
      lastDropRef.current &&
      lastDropRef.current.from === lastMove[0] &&
      lastDropRef.current.to === lastMove[1]
    ) {
      lastDropRef.current = null;
      setActiveGlide(null);
      return;
    }

    lastDropRef.current = null;
    const fromCoords = squareToGridCoords(lastMove[0], orientation);
    const toCoords = squareToGridCoords(lastMove[1], orientation);
    if (!fromCoords || !toCoords) {
      setActiveGlide(null);
      return;
    }

    const dxPct = (fromCoords.col - toCoords.col) * 100;
    const dyPct = (fromCoords.row - toCoords.row) * 100;
    if (dxPct === 0 && dyPct === 0) {
      setActiveGlide(null);
      return;
    }

    setActiveGlide({
      square: lastMove[1],
      dxPct,
      dyPct,
      key: `${fen}|${lastMove[0]}|${lastMove[1]}`,
    });

    const timer = window.setTimeout(() => {
      setActiveGlide((cur) => (cur?.square === lastMove[1] ? null : cur));
    }, glideMs + 45);
    return () => window.clearTimeout(timer);
  }, [fen, lastMove, orientation, animationSpeed]);

  // Detect check & locate threatened King square
  const inCheck = useMemo(
    () => isKingInCheckVariant(parsedFen.board, parsedFen.turn, variant),
    [parsedFen.board, parsedFen.turn, variant]
  );
  const isCheckmate = useMemo(() => {
    if (!inCheck) return false;
    return getVariantLegalMoves(fen, variant, { startFen }).length === 0;
  }, [fen, inCheck, startFen, variant]);

  const checkedKingSquare = useMemo(() => {
    if (!inCheck) return null;
    for (const [sq, p] of Object.entries(parsedFen.board)) {
      if (p.type === 'k' && p.color === parsedFen.turn) return sq;
    }
    return null;
  }, [parsedFen.board, parsedFen.turn, inCheck]);

  const getLegalDestinationsFor = useCallback(
    (sq: string | null): Set<string> => {
      if (!sq || !isPlayersTurn) return new Set<string>();
      const set = new Set<string>();
      for (const m of allLegalMoves) {
        if (m.from === sq) set.add(m.to);
      }
      return set;
    },
    [allLegalMoves, isPlayersTurn]
  );

  const legalDestinations = useMemo(
    () => getLegalDestinationsFor(selectedSquare),
    [getLegalDestinationsFor, selectedSquare]
  );

  const pointToSquare = useCallback(
    (clientX: number, clientY: number): string | null => {
      const el = boardRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      if (
        rect.width <= 0 ||
        rect.height <= 0 ||
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom
      ) {
        return null;
      }
      const col = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
      const row = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
      const file = orientation === 'white' ? FILES[col] : FILES[7 - col];
      const rank = orientation === 'white' ? RANKS[row] : RANKS[7 - row];
      return `${file}${rank}`;
    },
    [orientation]
  );

  const executeOrPromptMove = useCallback(
    (from: string, to: string, fromDrag = false): boolean => {
      const matching = allLegalMoves.filter((m) => m.from === from && m.to === to);
      if (matching.length === 0) return false;

      const piece = parsedFen.board[from];
      const hasPromotion = matching.some((m) => Boolean(m.promotion));
      if (hasPromotion && piece) {
        if (autoQueen) {
          if (fromDrag) lastDropRef.current = { from, to };
          onMove({ from, to, promotion: 'q' });
          setSelectedSquare(null);
          return true;
        }
        setPendingPromotion({ from, to, color: piece.color });
        setSelectedSquare(null);
        return true;
      }

      if (fromDrag) lastDropRef.current = { from, to };
      onMove({ from, to });
      setSelectedSquare(null);
      return true;
    },
    [allLegalMoves, autoQueen, onMove, parsedFen.board]
  );

  const handleTapSquare = useCallback(
    (square: string) => {
      if (!isPlayersTurn || moveInputMode === 'drag') return;

      if (selectedSquare === square) {
        setSelectedSquare(null);
        return;
      }

      if (selectedSquare && legalDestinations.has(square)) {
        executeOrPromptMove(selectedSquare, square, false);
        return;
      }

      const piece = parsedFen.board[square];
      if (piece && piece.color === parsedFen.turn) {
        setSelectedSquare(square);
      } else {
        setSelectedSquare(null);
      }
    },
    [executeOrPromptMove, isPlayersTurn, legalDestinations, moveInputMode, parsedFen.board, parsedFen.turn, selectedSquare]
  );

  const handleBoardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pendingPromotion) return;

    // Right mouse button: square highlight on tap OR tactical arrow on drag
    if (e.button === 2) {
      e.preventDefault();
      const startSq = pointToSquare(e.clientX, e.clientY);
      if (!startSq) return;

      cleanupListenersRef.current?.();
      setRightPreviewArrow({ from: startSq, to: startSq });

      const onWindowPointerMove = (ev: PointerEvent) => {
        const hoverSq = pointToSquare(ev.clientX, ev.clientY);
        setRightPreviewArrow({ from: startSq, to: hoverSq || startSq });
      };

      const finishRightPointer = (ev: PointerEvent) => {
        window.removeEventListener('pointermove', onWindowPointerMove);
        window.removeEventListener('pointerup', finishRightPointer);
        window.removeEventListener('pointercancel', cancelRightPointer);
        cleanupListenersRef.current = null;
        setRightPreviewArrow(null);

        const endSq = pointToSquare(ev.clientX, ev.clientY) || startSq;
        if (endSq === startSq) {
          const modifierColor: 'red' | 'amber' = ev.shiftKey ? 'amber' : 'red';
          setMarkedSquares((prev) => {
            const next = { ...prev };
            if (next[startSq]) {
              delete next[startSq];
            } else {
              next[startSq] = modifierColor;
            }
            return next;
          });
        } else {
          setUserArrows((prev) => {
            const exists = prev.some((a) => a.from === startSq && a.to === endSq);
            if (exists) {
              return prev.filter((a) => !(a.from === startSq && a.to === endSq));
            }
            return [...prev, { from: startSq, to: endSq }];
          });
        }
      };

      const cancelRightPointer = () => {
        window.removeEventListener('pointermove', onWindowPointerMove);
        window.removeEventListener('pointerup', finishRightPointer);
        window.removeEventListener('pointercancel', cancelRightPointer);
        cleanupListenersRef.current = null;
        setRightPreviewArrow(null);
      };

      window.addEventListener('pointermove', onWindowPointerMove);
      window.addEventListener('pointerup', finishRightPointer);
      window.addEventListener('pointercancel', cancelRightPointer);
      cleanupListenersRef.current = cancelRightPointer;
      return;
    }

    // Left pointer: automatically clear right-click highlights & drawn arrows
    if (e.button !== 0) return;
    setMarkedSquares((prev) => (Object.keys(prev).length > 0 ? {} : prev));
    setUserArrows((prev) => (prev.length > 0 ? [] : prev));

    if (!isPlayersTurn) return;

    const startSq = pointToSquare(e.clientX, e.clientY);
    if (!startSq || !boardRef.current) return;

    const rect = boardRef.current.getBoundingClientRect();
    const sqPx = rect.width / 8;
    const piece = blindfoldMode ? null : parsedFen.board[startSq] || null;
    const canDragPiece = moveInputMode !== 'click' && Boolean(piece && piece.color === parsedFen.turn);

    cleanupListenersRef.current?.();
    const startX = e.clientX;
    const startY = e.clientY;
    let isDragging = false;

    const onWindowPointerMove = (ev: PointerEvent) => {
      if (!canDragPiece || !piece) return;
      const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (!isDragging && dist > 5) {
        isDragging = true;
        setSelectedSquare(startSq);
      }
      if (isDragging) {
        const hoverSq = pointToSquare(ev.clientX, ev.clientY);
        setDragVisual({
          from: startSq,
          piece: { color: piece.color as SvgPieceColor, type: piece.type as SvgPieceType },
          clientX: ev.clientX,
          clientY: ev.clientY,
          sqPx,
          hoverSq,
        });
      }
    };

    const cleanupLeftListeners = () => {
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerCancel);
      cleanupListenersRef.current = null;
    };

    const onWindowPointerUp = (ev: PointerEvent) => {
      cleanupLeftListeners();
      setDragVisual(null);

      if (isDragging) {
        const dropSq = pointToSquare(ev.clientX, ev.clientY);
        if (dropSq && dropSq !== startSq) {
          const moved = executeOrPromptMove(startSq, dropSq, true);
          if (!moved) {
            setSelectedSquare(null);
          }
        } else {
          setSelectedSquare(null);
        }
        return;
      }

      handleTapSquare(startSq);
    };

    const onWindowPointerCancel = () => {
      cleanupLeftListeners();
      setDragVisual(null);
    };

    window.addEventListener('pointermove', onWindowPointerMove);
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerCancel);
    cleanupListenersRef.current = onWindowPointerCancel;
  };

  const handleSelectPromotion = (piece: 'q' | 'r' | 'b' | 'n') => {
    if (!pendingPromotion) return;
    onMove({ from: pendingPromotion.from, to: pendingPromotion.to, promotion: piece });
    setPendingPromotion(null);
  };

  const themeColors = BOARD_THEME_COLORS[boardTheme] || BOARD_THEME_COLORS['classic-green'];
  const accentRgb = RIPPLE_ACCENT_RGB[rippleAccent] || RIPPLE_ACCENT_RGB.teal;
  const displayFiles = orientation === 'white' ? FILES : [...FILES].reverse();
  const displayRanks = orientation === 'white' ? RANKS : [...RANKS].reverse();
  const glideMs = ANIMATION_MS[animationSpeed] ?? 165;

  const badgePos = useMemo(() => {
    if (!showClassificationBadge || !lastMove || !lastMoveMeta?.classification) return null;
    const coords = squareToGridCoords(lastMove[1], orientation);
    if (!coords) return null;

    return {
      leftPct: (coords.col + 0.5) * 12.5,
      topPct: (coords.row + 0.5) * 12.5,
      meta: CLASSIFICATION_META[lastMoveMeta.classification],
      classification: lastMoveMeta.classification,
    };
  }, [showClassificationBadge, lastMove, lastMoveMeta, orientation]);

  const renderedArrows = useMemo(() => {
    const list: Array<{ key: string; from: string; to: string; color: string; opacity: number }> = [];

    if (showThreatArrow && threatMoveUci && threatMoveUci.length >= 4) {
      list.push({
        key: `threat_${threatMoveUci}`,
        from: threatMoveUci.slice(0, 2),
        to: threatMoveUci.slice(2, 4),
        color: '#f59e0b',
        opacity: 0.72,
      });
    }

    if (showBestMoveArrow && bestMoveUci && bestMoveUci.length >= 4) {
      list.push({
        key: `best_${bestMoveUci}`,
        from: bestMoveUci.slice(0, 2),
        to: bestMoveUci.slice(2, 4),
        color: '#10b981',
        opacity: 0.78,
      });
    }

    userArrows.forEach((arrow, idx) => {
      list.push({
        key: `user_${idx}_${arrow.from}_${arrow.to}`,
        from: arrow.from,
        to: arrow.to,
        color: '#f97316',
        opacity: 0.84,
      });
    });

    if (rightPreviewArrow && rightPreviewArrow.from !== rightPreviewArrow.to) {
      list.push({
        key: `preview_${rightPreviewArrow.from}_${rightPreviewArrow.to}`,
        from: rightPreviewArrow.from,
        to: rightPreviewArrow.to,
        color: '#fb923c',
        opacity: 0.56,
      });
    }

    return list
      .map((item) => {
        const geom = buildArrowGeometry(item.from, item.to, orientation);
        return geom ? { ...item, geom } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [showThreatArrow, threatMoveUci, showBestMoveArrow, bestMoveUci, userArrows, rightPreviewArrow, orientation]);

  return (
    <div
      ref={boardRef}
      onPointerDown={handleBoardPointerDown}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative aspect-square w-full select-none overflow-hidden rounded-md shadow-2xl ${
        interactive ? 'touch-none' : ''
      }`}
      style={{
        border: `3px solid ${themeColors.border}`,
        backgroundColor: themeColors.dark,
        touchAction: interactive ? 'none' : 'auto',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
      }}
    >
      {/* Clear CHECK! / CHECKMATE! alert banner near top of board */}
      {inCheck && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute left-1/2 top-1.5 sm:top-2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-md border border-rose-400/80 bg-rose-950/95 px-2.5 py-0.5 sm:px-3 sm:py-1 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-widest text-rose-100 shadow-[0_4px_18px_rgba(225,29,72,0.55)] backdrop-blur-sm whitespace-nowrap"
        >
          <AlertTriangle className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-rose-300" />
          <span>{isCheckmate ? 'CHECKMATE!' : 'CHECK!'}</span>
        </div>
      )}

      {/* 8x8 Square Grid */}
      <div className="grid h-full w-full grid-cols-8 grid-rows-8">
        {displayRanks.map((rank, rIdx) =>
          displayFiles.map((file, fIdx) => {
            const square = `${file}${rank}`;
            const isLight = (rIdx + fIdx) % 2 === 0;
            const piece = blindfoldMode ? null : parsedFen.board[square] || null;
            const isSelected = selectedSquare === square;
            const isLegalDest = legalDestinations.has(square);
            const isLastMove =
              highlightLastMove && lastMove && (lastMove[0] === square || lastMove[1] === square);
            const isDraggingThisSource = dragVisual?.from === square;
            const isDragHoverLegal = Boolean(dragVisual && dragVisual.hoverSq === square && isLegalDest);
            const isCheckedKingSq = checkedKingSquare === square;
            const markedColor = markedSquares[square];
            const isKothHill = variant === 'koth' && (square === 'd4' || square === 'e4' || square === 'd5' || square === 'e5');
            const isExploded = variant === 'atomic' && explosionSquares.includes(square);

            const glide =
              activeGlide && activeGlide.square === square && !isDraggingThisSource
                ? activeGlide
                : null;

            const baseSquareHex = isLight ? themeColors.light : themeColors.dark;

            return (
              <div
                key={square}
                className={`relative flex items-center justify-center ${
                  isPlayersTurn ? 'cursor-pointer' : 'cursor-default'
                }`}
                style={{ backgroundColor: baseSquareHex }}
              >
                {/* KOTH Hill center throne marker */}
                {isKothHill && (
                  <div className="pointer-events-none absolute inset-[10%] z-[2] rounded-sm border border-dashed border-amber-400/55 bg-amber-500/10" />
                )}

                {/* Atomic blast highlight */}
                {isExploded && (
                  <div className="pointer-events-none absolute inset-0 z-[4] animate-pulse bg-orange-500/45 ring-1 ring-inset ring-red-400/80" />
                )}
                {/* Selected / Last-Move highlight overlay preserving crisp square contrast */}
                {(isSelected || isLastMove) && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      backgroundColor: isSelected
                        ? `rgba(${accentRgb}, 0.46)`
                        : `rgba(${accentRgb}, 0.28)`,
                    }}
                  />
                )}

                {/* Drag hover legal destination ring */}
                {isDragHoverLegal && (
                  <div
                    className="pointer-events-none absolute inset-0 z-[5] ring-2 ring-inset ring-white/85"
                    style={{ backgroundColor: `rgba(${accentRgb}, 0.34)` }}
                  />
                )}

                {/* Right-click tactical highlight */}
                {markedColor && (
                  <div
                    className="pointer-events-none absolute inset-0 z-[6]"
                    style={{
                      backgroundColor:
                        markedColor === 'amber'
                          ? 'rgba(245, 158, 11, 0.56)'
                          : 'rgba(239, 68, 68, 0.58)',
                      boxShadow:
                        markedColor === 'amber'
                          ? 'inset 0 0 0 2px rgba(251, 191, 36, 0.8)'
                          : 'inset 0 0 0 2px rgba(251, 113, 133, 0.85)',
                    }}
                  />
                )}

                {/* Threatened King pulsing radial red check glow */}
                {isCheckedKingSq && (
                  <div className="cs-king-check-glow pointer-events-none absolute inset-0 z-[7]" />
                )}

                {/* Coordinates */}
                {showCoordinates && fIdx === 0 && (
                  <span
                    className="pointer-events-none absolute left-1 top-0.5 z-[8] font-mono text-[10px] font-bold opacity-80"
                    style={{ color: isLight ? themeColors.dark : themeColors.light }}
                  >
                    {rank}
                  </span>
                )}
                {showCoordinates && rIdx === 7 && (
                  <span
                    className="pointer-events-none absolute bottom-0.5 right-1 z-[8] font-mono text-[10px] font-bold opacity-80"
                    style={{ color: isLight ? themeColors.dark : themeColors.light }}
                  >
                    {file}
                  </span>
                )}

                {/* Piece */}
                {piece && (
                  <div
                    key={glide ? `glide_${glide.key}` : `static_${square}`}
                    className={`flex h-full w-full items-center justify-center p-[6%] transition-opacity duration-75 ${
                      glide ? 'cs-piece-glide z-20' : 'z-10'
                    } ${isDraggingThisSource ? 'opacity-0' : 'opacity-100'}`}
                    style={
                      {
                        filter: 'drop-shadow(0 2px 2.5px rgba(0, 0, 0, 0.32))',
                        ...(glide
                          ? {
                              '--cs-glide-x': `${glide.dxPct}%`,
                              '--cs-glide-y': `${glide.dyPct}%`,
                              '--cs-glide-ms': `${glideMs}ms`,
                            }
                          : {}),
                      } as React.CSSProperties
                    }
                  >
                    <ChessPieceSvg
                      color={piece.color as SvgPieceColor}
                      type={piece.type as SvgPieceType}
                      pieceTheme={pieceTheme}
                      className="h-full w-full"
                    />
                  </div>
                )}

                {/* Legal Move Indicator */}
                {isLegalDest && showLegalMoves && (
                  <div
                    className={`pointer-events-none absolute z-[15] rounded-full ${
                      piece
                        ? 'inset-[5%] border-[4px]'
                        : 'h-[28%] w-[28%]'
                    }`}
                    style={
                      piece
                        ? { borderColor: `rgba(${accentRgb}, 0.65)` }
                        : { backgroundColor: `rgba(${accentRgb}, 0.62)` }
                    }
                  />
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Tactical SVG Arrows Overlay */}
      {renderedArrows.length > 0 && (
        <svg
          viewBox="0 0 800 800"
          className="pointer-events-none absolute inset-0 z-20 h-full w-full"
          aria-hidden="true"
        >
          {renderedArrows.map(({ key, color, opacity, geom }) => (
            <g key={key} opacity={opacity}>
              <line
                x1={geom.x1}
                y1={geom.y1}
                x2={geom.x2Line}
                y2={geom.y2Line}
                stroke={color}
                strokeWidth="16"
                strokeLinecap="round"
              />
              <polygon points={geom.headPoints} fill={color} />
            </g>
          ))}
        </svg>
      )}

      {/* Move Classification Badge */}
      {badgePos && (
        <div
          className="pointer-events-none absolute z-30 flex h-5 min-w-5 items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold shadow-md"
          style={{
            left: `calc(${badgePos.leftPct}% + 3.2%)`,
            top: `calc(${badgePos.topPct}% - 4.4%)`,
            transform: 'translate(-50%, -50%)',
            backgroundColor: '#111318',
            color: badgePos.meta.color,
            border: `1.5px solid ${badgePos.meta.color}`,
          }}
        >
          <ClassificationIcon classification={badgePos.classification} iconClassName="h-2.5 w-2.5" />
        </div>
      )}

      {/* Floating Cursor-Following Dragged Piece */}
      {dragVisual && (
        <div
          className="pointer-events-none fixed z-50 flex items-center justify-center"
          style={{
            left: dragVisual.clientX,
            top: dragVisual.clientY,
            width: dragVisual.sqPx,
            height: dragVisual.sqPx,
            transform: 'translate(-50%, -50%) scale(1.12)',
            filter: 'drop-shadow(0 8px 14px rgba(0, 0, 0, 0.55))',
          }}
        >
          <ChessPieceSvg
            color={dragVisual.piece.color}
            type={dragVisual.piece.type}
            pieceTheme={pieceTheme}
            className="h-[92%] w-[92%]"
          />
        </div>
      )}

      {/* Promotion Modal */}
      {pendingPromotion && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-[2px]"
        >
          <div className="mx-3 rounded-lg border border-white/15 bg-[#151820] p-3 sm:p-4 shadow-2xl">
            <div className="mb-2.5 sm:mb-3 text-center font-display text-xs font-semibold text-zinc-200">
              Choose Promotion Piece
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2">
              {(['q', 'r', 'b', 'n'] as const).map((code) => {
                const names: Record<string, string> = {
                  q: 'Queen',
                  r: 'Rook',
                  b: 'Bishop',
                  n: 'Knight',
                };
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleSelectPromotion(code)}
                    className="flex h-14 w-12 sm:h-16 sm:w-14 flex-col items-center justify-center gap-1 rounded-md border border-white/10 bg-[#1C2029] text-zinc-100 hover:border-teal-400/50 hover:bg-teal-500/15"
                  >
                    <ChessPieceSvg
                      color={pendingPromotion.color}
                      type={code}
                      pieceTheme={pieceTheme}
                      className="h-7 w-7 sm:h-8 sm:w-8"
                    />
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
