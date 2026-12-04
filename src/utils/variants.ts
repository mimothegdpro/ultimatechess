import { Chess } from 'chess.js';
import type { ChessVariantId } from '../types/chess';

export interface ChessVariantMeta {
  id: ChessVariantId;
  label: string;
  shortLabel: string;
  badge: string;
  description: string;
}

export const CHESS_VARIANTS: ChessVariantMeta[] = [
  {
    id: 'standard',
    label: 'Standard Chess',
    shortLabel: 'Standard',
    badge: 'STD',
    description: 'Classic FIDE rules and starting setup.',
  },
  {
    id: 'chess960',
    label: 'Chess960 (Fischer Random)',
    shortLabel: 'Chess960',
    badge: '960',
    description: 'Mirrored randomized back rank (960 setups) with Chess960 castling.',
  },
  {
    id: 'koth',
    label: 'King of the Hill (KOTH)',
    shortLabel: 'KOTH',
    badge: 'KOTH',
    description: 'Win immediately by bringing your King to d4, e4, d5, or e5.',
  },
  {
    id: 'three-check',
    label: 'Three-Check',
    shortLabel: '3-Check',
    badge: '3+',
    description: 'Win immediately by delivering 3 checks to the opponent King.',
  },
  {
    id: 'atomic',
    label: 'Atomic Chess',
    shortLabel: 'Atomic',
    badge: 'ATOM',
    description: 'Captures detonate a 3x3 blast wiping non-pawn pieces. Blow up enemy King to win!',
  },
];

export function isValidChessVariant(val: unknown): val is ChessVariantId {
  return (
    val === 'standard' ||
    val === 'chess960' ||
    val === 'koth' ||
    val === 'three-check' ||
    val === 'atomic'
  );
}

export function getVariantMeta(variant: ChessVariantId): ChessVariantMeta {
  return CHESS_VARIANTS.find((v) => v.id === variant) || CHESS_VARIANTS[0];
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;
const KOTH_CENTER_SQUARES = new Set(['d4', 'e4', 'd5', 'e5']);

export type PieceColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export interface BoardPiece {
  color: PieceColor;
  type: PieceType;
}

export interface ParsedFenState {
  board: Record<string, BoardPiece>;
  turn: PieceColor;
  castling: string;
  ep: string;
  halfmove: number;
  fullmove: number;
}

export function parseFenState(fen: string): ParsedFenState {
  const parts = (fen || '').trim().split(/\s+/);
  const placement = parts[0] || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
  const turn: PieceColor = parts[1] === 'b' ? 'b' : 'w';
  const castling = parts[2] || '-';
  const ep = parts[3] || '-';
  const halfmove = Math.max(0, parseInt(parts[4] || '0', 10) || 0);
  const fullmove = Math.max(1, parseInt(parts[5] || '1', 10) || 1);

  const board: Record<string, BoardPiece> = {};
  const rows = placement.split('/');
  for (let rIdx = 0; rIdx < 8; rIdx++) {
    const rowStr = rows[rIdx] || '8';
    const rankNum = 8 - rIdx;
    let fileIdx = 0;
    for (const ch of rowStr) {
      if (fileIdx >= 8) break;
      const emptyCount = parseInt(ch, 10);
      if (!Number.isNaN(emptyCount)) {
        fileIdx += emptyCount;
      } else {
        const lower = ch.toLowerCase();
        if ('pnbrqk'.includes(lower)) {
          const color: PieceColor = ch === ch.toUpperCase() ? 'w' : 'b';
          board[`${FILES[fileIdx]}${rankNum}`] = {
            color,
            type: lower as PieceType,
          };
        }
        fileIdx += 1;
      }
    }
  }

  return { board, turn, castling, ep, halfmove, fullmove };
}

export function serializeFenState(state: ParsedFenState): string {
  const rows: string[] = [];
  for (let rank = 8; rank >= 1; rank--) {
    let row = '';
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const piece = state.board[`${FILES[f]}${rank}`];
      if (!piece) {
        empty += 1;
      } else {
        if (empty > 0) {
          row += String(empty);
          empty = 0;
        }
        row += piece.color === 'w' ? piece.type.toUpperCase() : piece.type.toLowerCase();
      }
    }
    if (empty > 0) row += String(empty);
    rows.push(row);
  }
  return `${rows.join('/')} ${state.turn} ${state.castling || '-'} ${state.ep || '-'} ${state.halfmove} ${state.fullmove}`;
}

export function getSquareCoords(sq: string): { f: number; r: number } | null {
  if (!sq || sq.length < 2) return null;
  const f = FILES.indexOf(sq[0] as (typeof FILES)[number]);
  const r = RANKS.indexOf(sq[1] as (typeof RANKS)[number]);
  if (f < 0 || r < 0) return null;
  return { f, r };
}

export function coordsToSquare(f: number, r: number): string | null {
  if (f < 0 || f > 7 || r < 0 || r > 7) return null;
  return `${FILES[f]}${RANKS[r]}`;
}

export function findKingSquareFromBoard(
  board: Record<string, BoardPiece>,
  color: PieceColor
): string | null {
  for (const [sq, p] of Object.entries(board)) {
    if (p.color === color && p.type === 'k') return sq;
  }
  return null;
}

/**
 * Generates an official Chess960 (Fischer Random) starting FEN via Scharnagl numbering (0..959).
 */
export function generateChess960Fen(seedId?: number): string {
  const id =
    typeof seedId === 'number' && Number.isFinite(seedId)
      ? Math.abs(Math.floor(seedId)) % 960
      : Math.floor(Math.random() * 960);

  const rankArr: Array<string | null> = Array(8).fill(null);

  // 1. Light-squared bishop (b, d, f, h -> indices 1, 3, 5, 7)
  const n2 = id % 4;
  rankArr[1 + n2 * 2] = 'B';

  // 2. Dark-squared bishop (a, c, e, g -> indices 0, 2, 4, 6)
  const q1 = Math.floor(id / 4);
  const n3 = q1 % 4;
  rankArr[n3 * 2] = 'B';

  // Helper to place piece in n-th empty slot
  const placeInEmptySlot = (slotIdx: number, piece: string) => {
    let seen = 0;
    for (let i = 0; i < 8; i++) {
      if (rankArr[i] === null) {
        if (seen === slotIdx) {
          rankArr[i] = piece;
          return;
        }
        seen += 1;
      }
    }
  };

  // 3. Queen in one of remaining 6 squares
  const q2 = Math.floor(q1 / 4);
  const qSlot = q2 % 6;
  placeInEmptySlot(qSlot, 'Q');

  // 4. Two Knights in one of C(5,2)=10 pairings
  const knightTable: Array<[number, number]> = [
    [0, 1],
    [0, 2],
    [0, 3],
    [0, 4],
    [1, 2],
    [1, 3],
    [1, 4],
    [2, 3],
    [2, 4],
    [3, 4],
  ];
  const n4 = Math.floor(q2 / 6) % 10;
  const [kn1, kn2] = knightTable[n4];
  placeInEmptySlot(kn2, 'N');
  placeInEmptySlot(kn1, 'N');

  // 5. Remaining 3 empty slots strictly R - K - R
  placeInEmptySlot(0, 'R');
  placeInEmptySlot(0, 'K');
  placeInEmptySlot(0, 'R');

  const whiteBack = rankArr.join('');
  const blackBack = whiteBack.toLowerCase();
  return `${blackBack}/pppppppp/8/8/8/8/PPPPPPPP/${whiteBack} w KQkq - 0 1`;
}

export function isSquareAttackedOnBoard(
  board: Record<string, BoardPiece>,
  targetSq: string,
  byColor: PieceColor,
  ignoreEnemyKingAttack = false
): boolean {
  const coords = getSquareCoords(targetSq);
  if (!coords) return false;
  const { f, r } = coords;

  // Pawns
  const pawnDir = byColor === 'w' ? -1 : 1;
  for (const df of [-1, 1]) {
    const sq = coordsToSquare(f + df, r + pawnDir);
    if (sq && board[sq]?.color === byColor && board[sq]?.type === 'p') return true;
  }

  // Knights
  const knightSteps = [
    [1, 2],
    [2, 1],
    [2, -1],
    [1, -2],
    [-1, -2],
    [-2, -1],
    [-2, 1],
    [-1, 2],
  ];
  for (const [df, dr] of knightSteps) {
    const sq = coordsToSquare(f + df, r + dr);
    if (sq && board[sq]?.color === byColor && board[sq]?.type === 'n') return true;
  }

  // Orthogonal sliders (Rook / Queen)
  const orthoDirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (const [df, dr] of orthoDirs) {
    for (let step = 1; step < 8; step++) {
      const sq = coordsToSquare(f + df * step, r + dr * step);
      if (!sq) break;
      const p = board[sq];
      if (!p) continue;
      if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
      break;
    }
  }

  // Diagonal sliders (Bishop / Queen)
  const diagDirs = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  for (const [df, dr] of diagDirs) {
    for (let step = 1; step < 8; step++) {
      const sq = coordsToSquare(f + df * step, r + dr * step);
      if (!sq) break;
      const p = board[sq];
      if (!p) continue;
      if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
      break;
    }
  }

  // King
  if (!ignoreEnemyKingAttack) {
    for (let df = -1; df <= 1; df++) {
      for (let dr = -1; dr <= 1; dr++) {
        if (df === 0 && dr === 0) continue;
        const sq = coordsToSquare(f + df, r + dr);
        if (sq && board[sq]?.color === byColor && board[sq]?.type === 'k') return true;
      }
    }
  }

  return false;
}

export function isKingInCheckVariant(
  board: Record<string, BoardPiece>,
  color: PieceColor,
  variant: ChessVariantId
): boolean {
  const kSq = findKingSquareFromBoard(board, color);
  if (!kSq) return false;
  const enemy: PieceColor = color === 'w' ? 'b' : 'w';
  return isSquareAttackedOnBoard(board, kSq, enemy, variant === 'atomic');
}

export interface VariantLegalMove {
  from: string;
  to: string;
  promotion?: PieceType;
  san: string;
  captured?: PieceType;
  flags: string;
  castleSide?: 'k' | 'q';
  castleRookFrom?: string;
  castleRookTo?: string;
  castleKingTo?: string;
  isAliasTarget?: boolean;
}

function resolveChess960CastlingRooks(
  board: Record<string, BoardPiece>,
  color: PieceColor,
  startFen?: string
): { qRookSq: string | null; kRookSq: string | null; kingSq: string | null } {
  const homeRank = color === 'w' ? '1' : '8';
  const refBoard = startFen ? parseFenState(startFen).board : board;

  let kingFile = -1;
  for (let f = 0; f < 8; f++) {
    const p = board[`${FILES[f]}${homeRank}`];
    if (p && p.color === color && p.type === 'k') {
      kingFile = f;
      break;
    }
  }
  if (kingFile < 0) return { qRookSq: null, kRookSq: null, kingSq: null };
  const kingSq = `${FILES[kingFile]}${homeRank}`;

  // Determine start rook positions from startFen if available, otherwise current rank rooks
  let qRookFile = -1;
  let kRookFile = -1;
  let refKingFile = kingFile;
  for (let f = 0; f < 8; f++) {
    const p = refBoard[`${FILES[f]}${homeRank}`];
    if (p && p.color === color && p.type === 'k') refKingFile = f;
  }

  for (let f = 0; f < 8; f++) {
    const p = refBoard[`${FILES[f]}${homeRank}`];
    if (p && p.color === color && p.type === 'r') {
      if (f < refKingFile && qRookFile === -1) qRookFile = f;
      if (f > refKingFile) kRookFile = f;
    }
  }

  const qCandidate = qRookFile >= 0 ? `${FILES[qRookFile]}${homeRank}` : null;
  const kCandidate = kRookFile >= 0 ? `${FILES[kRookFile]}${homeRank}` : null;

  return {
    kingSq,
    qRookSq:
      qCandidate && board[qCandidate]?.color === color && board[qCandidate]?.type === 'r'
        ? qCandidate
        : null,
    kRookSq:
      kCandidate && board[kCandidate]?.color === color && board[kCandidate]?.type === 'r'
        ? kCandidate
        : null,
  };
}

function getChess960CastlingMoves(
  state: ParsedFenState,
  startFen?: string
): VariantLegalMove[] {
  const color = state.turn;
  const enemy: PieceColor = color === 'w' ? 'b' : 'w';
  const homeRank = color === 'w' ? '1' : '8';
  const kFlag = color === 'w' ? 'K' : 'k';
  const qFlag = color === 'w' ? 'Q' : 'q';

  const { kingSq, kRookSq, qRookSq } = resolveChess960CastlingRooks(state.board, color, startFen);
  if (!kingSq) return [];
  if (isSquareAttackedOnBoard(state.board, kingSq, enemy, false)) return [];

  const kingCoords = getSquareCoords(kingSq)!;
  const results: VariantLegalMove[] = [];

  const trySide = (side: 'k' | 'q', rookSq: string | null) => {
    if (!rookSq) return;
    const rookCoords = getSquareCoords(rookSq)!;
    const kingDestFile = side === 'k' ? 6 : 2; // g or c
    const rookDestFile = side === 'k' ? 5 : 3; // f or d
    const kingDestSq = `${FILES[kingDestFile]}${homeRank}`;
    const rookDestSq = `${FILES[rookDestFile]}${homeRank}`;

    // All squares between king & kingDest and between rook & rookDest (excluding kingSq and rookSq) must be empty
    const minK = Math.min(kingCoords.f, kingDestFile);
    const maxK = Math.max(kingCoords.f, kingDestFile);
    for (let f = minK; f <= maxK; f++) {
      const sq = `${FILES[f]}${homeRank}`;
      if (sq === kingSq || sq === rookSq) continue;
      if (state.board[sq]) return;
    }

    const minR = Math.min(rookCoords.f, rookDestFile);
    const maxR = Math.max(rookCoords.f, rookDestFile);
    for (let f = minR; f <= maxR; f++) {
      const sq = `${FILES[f]}${homeRank}`;
      if (sq === kingSq || sq === rookSq) continue;
      if (state.board[sq]) return;
    }

    // No square traversed by King (from kingSq to kingDestFile inclusive) may be attacked
    // Temporarily lift King from board so x-ray checks don't treat King as blocker
    const testBoard = { ...state.board };
    delete testBoard[kingSq];
    for (let f = minK; f <= maxK; f++) {
      const sq = `${FILES[f]}${homeRank}`;
      if (isSquareAttackedOnBoard(testBoard, sq, enemy, false)) return;
    }

    const san = side === 'k' ? 'O-O' : 'O-O-O';
    // Primary move target: rook square (Chess960 canonical), plus alias kingDestSq if different (e.g. e1->g1)
    results.push({
      from: kingSq,
      to: rookSq,
      san,
      flags: side,
      castleSide: side,
      castleRookFrom: rookSq,
      castleRookTo: rookDestSq,
      castleKingTo: kingDestSq,
      isAliasTarget: false,
    });
    if (kingDestSq !== rookSq && kingDestSq !== kingSq) {
      results.push({
        from: kingSq,
        to: kingDestSq,
        san,
        flags: side,
        castleSide: side,
        castleRookFrom: rookSq,
        castleRookTo: rookDestSq,
        castleKingTo: kingDestSq,
        isAliasTarget: true,
      });
    }
  };

  if (state.castling.includes(kFlag)) trySide('k', kRookSq);
  if (state.castling.includes(qFlag)) trySide('q', qRookSq);

  return results;
}

function getExplodedSquares(board: Record<string, BoardPiece>, centerSq: string): string[] {
  const c = getSquareCoords(centerSq);
  if (!c) return [];
  const exploded: string[] = [centerSq];
  for (let df = -1; df <= 1; df++) {
    for (let dr = -1; dr <= 1; dr++) {
      if (df === 0 && dr === 0) continue;
      const sq = coordsToSquare(c.f + df, c.r + dr);
      if (!sq) continue;
      const p = board[sq];
      if (p && p.type !== 'p') {
        exploded.push(sq);
      }
    }
  }
  return exploded;
}

function getAtomicLegalMoves(state: ParsedFenState): VariantLegalMove[] {
  const color = state.turn;
  const enemy: PieceColor = color === 'w' ? 'b' : 'w';
  const ownKingExists = Boolean(findKingSquareFromBoard(state.board, color));
  const enemyKingExists = Boolean(findKingSquareFromBoard(state.board, enemy));
  if (!ownKingExists || !enemyKingExists) return [];

  const pseudo: Array<{
    from: string;
    to: string;
    promotion?: PieceType;
    captured?: PieceType;
    flags: string;
    epCapturedSq?: string;
    castleSide?: 'k' | 'q';
  }> = [];

  for (const [fromSq, piece] of Object.entries(state.board)) {
    if (piece.color !== color) continue;
    const coords = getSquareCoords(fromSq)!;
    const { f, r } = coords;

    if (piece.type === 'p') {
      const dir = color === 'w' ? 1 : -1;
      const startRankIdx = color === 'w' ? 1 : 6;
      const promoRankIdx = color === 'w' ? 7 : 0;

      const oneSq = coordsToSquare(f, r + dir);
      if (oneSq && !state.board[oneSq]) {
        if (r + dir === promoRankIdx) {
          for (const pr of ['q', 'r', 'b', 'n'] as PieceType[]) {
            pseudo.push({ from: fromSq, to: oneSq, promotion: pr, flags: 'p' });
          }
        } else {
          pseudo.push({ from: fromSq, to: oneSq, flags: 'n' });
          if (r === startRankIdx) {
            const twoSq = coordsToSquare(f, r + dir * 2);
            if (twoSq && !state.board[twoSq]) {
              pseudo.push({ from: fromSq, to: twoSq, flags: 'b' });
            }
          }
        }
      }

      for (const df of [-1, 1]) {
        const capSq = coordsToSquare(f + df, r + dir);
        if (!capSq) continue;
        const target = state.board[capSq];
        if (target && target.color === enemy) {
          if (r + dir === promoRankIdx) {
            for (const pr of ['q', 'r', 'b', 'n'] as PieceType[]) {
              pseudo.push({
                from: fromSq,
                to: capSq,
                promotion: pr,
                captured: target.type,
                flags: 'cp',
              });
            }
          } else {
            pseudo.push({ from: fromSq, to: capSq, captured: target.type, flags: 'c' });
          }
        } else if (state.ep !== '-' && capSq === state.ep) {
          const epVictimSq = coordsToSquare(f + df, r);
          if (epVictimSq && state.board[epVictimSq]?.color === enemy && state.board[epVictimSq]?.type === 'p') {
            pseudo.push({
              from: fromSq,
              to: capSq,
              captured: 'p',
              flags: 'e',
              epCapturedSq: epVictimSq,
            });
          }
        }
      }
    } else if (piece.type === 'n') {
      const steps = [
        [1, 2],
        [2, 1],
        [2, -1],
        [1, -2],
        [-1, -2],
        [-2, -1],
        [-2, 1],
        [-1, 2],
      ];
      for (const [df, dr] of steps) {
        const toSq = coordsToSquare(f + df, r + dr);
        if (!toSq) continue;
        const t = state.board[toSq];
        if (!t) pseudo.push({ from: fromSq, to: toSq, flags: 'n' });
        else if (t.color === enemy) pseudo.push({ from: fromSq, to: toSq, captured: t.type, flags: 'c' });
      }
    } else if (piece.type === 'k') {
      // Atomic Kings CANNOT capture!
      for (let df = -1; df <= 1; df++) {
        for (let dr = -1; dr <= 1; dr++) {
          if (df === 0 && dr === 0) continue;
          const toSq = coordsToSquare(f + df, r + dr);
          if (!toSq) continue;
          if (!state.board[toSq]) {
            pseudo.push({ from: fromSq, to: toSq, flags: 'n' });
          }
        }
      }
      // Standard Atomic castling
      const homeRank = color === 'w' ? '1' : '8';
      const kRight = color === 'w' ? 'K' : 'k';
      const qRight = color === 'w' ? 'Q' : 'q';
      if (fromSq === `e${homeRank}` && !isSquareAttackedOnBoard(state.board, fromSq, enemy, true)) {
        if (
          state.castling.includes(kRight) &&
          state.board[`h${homeRank}`]?.color === color &&
          state.board[`h${homeRank}`]?.type === 'r' &&
          !state.board[`f${homeRank}`] &&
          !state.board[`g${homeRank}`] &&
          !isSquareAttackedOnBoard(state.board, `f${homeRank}`, enemy, true) &&
          !isSquareAttackedOnBoard(state.board, `g${homeRank}`, enemy, true)
        ) {
          pseudo.push({ from: fromSq, to: `g${homeRank}`, flags: 'k', castleSide: 'k' });
        }
        if (
          state.castling.includes(qRight) &&
          state.board[`a${homeRank}`]?.color === color &&
          state.board[`a${homeRank}`]?.type === 'r' &&
          !state.board[`d${homeRank}`] &&
          !state.board[`c${homeRank}`] &&
          !state.board[`b${homeRank}`] &&
          !isSquareAttackedOnBoard(state.board, `d${homeRank}`, enemy, true) &&
          !isSquareAttackedOnBoard(state.board, `c${homeRank}`, enemy, true)
        ) {
          pseudo.push({ from: fromSq, to: `c${homeRank}`, flags: 'q', castleSide: 'q' });
        }
      }
    } else {
      const dirs: Array<[number, number]> = [];
      if (piece.type === 'b' || piece.type === 'q') {
        dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
      }
      if (piece.type === 'r' || piece.type === 'q') {
        dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);
      }
      for (const [df, dr] of dirs) {
        for (let step = 1; step < 8; step++) {
          const toSq = coordsToSquare(f + df * step, r + dr * step);
          if (!toSq) break;
          const t = state.board[toSq];
          if (!t) {
            pseudo.push({ from: fromSq, to: toSq, flags: 'n' });
          } else {
            if (t.color === enemy) {
              pseudo.push({ from: fromSq, to: toSq, captured: t.type, flags: 'c' });
            }
            break;
          }
        }
      }
    }
  }

  const legalMoves: VariantLegalMove[] = [];
  for (const cand of pseudo) {
    const nextBoard: Record<string, BoardPiece> = { ...state.board };
    const movingPiece = nextBoard[cand.from];
    if (!movingPiece) continue;
    delete nextBoard[cand.from];

    if (cand.captured) {
      if (cand.epCapturedSq) delete nextBoard[cand.epCapturedSq];
      // Atomic 3x3 blast wipes center + all adjacent non-pawn pieces
      const exploded = getExplodedSquares(nextBoard, cand.to);
      for (const exSq of exploded) {
        delete nextBoard[exSq];
      }
    } else if (cand.castleSide) {
      const homeRank = color === 'w' ? '1' : '8';
      nextBoard[cand.to] = movingPiece;
      if (cand.castleSide === 'k') {
        const rook = nextBoard[`h${homeRank}`];
        delete nextBoard[`h${homeRank}`];
        if (rook) nextBoard[`f${homeRank}`] = rook;
      } else {
        const rook = nextBoard[`a${homeRank}`];
        delete nextBoard[`a${homeRank}`];
        if (rook) nextBoard[`d${homeRank}`] = rook;
      }
    } else {
      nextBoard[cand.to] = cand.promotion
        ? { color, type: cand.promotion }
        : movingPiece;
    }

    const ownKingAfter = findKingSquareFromBoard(nextBoard, color);
    if (!ownKingAfter) continue; // Cannot blow up your own King!

    const enemyKingAfter = findKingSquareFromBoard(nextBoard, enemy);
    const enemyExploded = !enemyKingAfter;

    if (!enemyExploded && isSquareAttackedOnBoard(nextBoard, ownKingAfter, enemy, true)) {
      continue; // Cannot leave own King in check unless enemy King exploded
    }

    const sanPiece =
      movingPiece.type === 'p' ? '' : movingPiece.type.toUpperCase();
    const san = cand.castleSide
      ? cand.castleSide === 'k'
        ? 'O-O'
        : 'O-O-O'
      : cand.captured
        ? `${movingPiece.type === 'p' ? cand.from[0] : sanPiece}x${cand.to}${
            cand.promotion ? `=${cand.promotion.toUpperCase()}` : ''
          }`
        : `${sanPiece}${cand.to}${cand.promotion ? `=${cand.promotion.toUpperCase()}` : ''}`;

    legalMoves.push({
      from: cand.from,
      to: cand.to,
      promotion: cand.promotion,
      san: enemyExploded ? `${san}#` : san,
      captured: cand.captured,
      flags: cand.flags,
      castleSide: cand.castleSide,
    });
  }

  return legalMoves;
}

export function getVariantLegalMoves(
  fen: string,
  variant: ChessVariantId,
  options?: { startFen?: string }
): VariantLegalMove[] {
  if (variant === 'atomic') {
    return getAtomicLegalMoves(parseFenState(fen));
  }

  if (variant === 'chess960') {
    const state = parseFenState(fen);
    const noCastleFen = serializeFenState({ ...state, castling: '-' });
    const list: VariantLegalMove[] = [];
    try {
      const c = new Chess(noCastleFen);
      const standardMoves = c.moves({ verbose: true });
      for (const m of standardMoves) {
        list.push({
          from: m.from,
          to: m.to,
          promotion: m.promotion as PieceType | undefined,
          san: m.san,
          captured: m.captured as PieceType | undefined,
          flags: m.flags,
        });
      }
    } catch {
      // fallback empty
    }
    const castlingMoves = getChess960CastlingMoves(state, options?.startFen);
    return [...list, ...castlingMoves];
  }

  // standard, koth, three-check
  try {
    const c = new Chess(fen);
    return c.moves({ verbose: true }).map((m) => ({
      from: m.from,
      to: m.to,
      promotion: m.promotion as PieceType | undefined,
      san: m.san,
      captured: m.captured as PieceType | undefined,
      flags: m.flags,
    }));
  } catch {
    return [];
  }
}

export interface VariantMoveOutcome {
  fen: string;
  san: string;
  uci: string;
  from: string;
  to: string;
  promotion?: string;
  captured?: string;
  flags: string;
  inCheck: boolean;
  checksCount: { w: number; b: number };
  explodedSquares: string[];
  gameOver: boolean;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  resultReason: string;
}

export function applyVariantMove(
  fen: string,
  move: { from: string; to: string; promotion?: string },
  variant: ChessVariantId,
  options?: {
    startFen?: string;
    checksCount?: { w: number; b: number };
  }
): VariantMoveOutcome | null {
  const prevChecks = options?.checksCount
    ? { w: options.checksCount.w, b: options.checksCount.b }
    : { w: 0, b: 0 };

  if (variant === 'atomic') {
    const state = parseFenState(fen);
    const color = state.turn;
    const enemy: PieceColor = color === 'w' ? 'b' : 'w';
    const legal = getAtomicLegalMoves(state);
    const matched = legal.find(
      (m) =>
        m.from === move.from &&
        m.to === move.to &&
        (!m.promotion || m.promotion === (move.promotion || 'q'))
    );
    if (!matched) return null;

    const nextBoard = { ...state.board };
    const movingPiece = nextBoard[matched.from];
    if (!movingPiece) return null;
    delete nextBoard[matched.from];

    let explodedSquares: string[] = [];
    if (matched.captured) {
      if (matched.flags === 'e') {
        const epTargetCoords = getSquareCoords(matched.to)!;
        const victimSq = coordsToSquare(epTargetCoords.f, epTargetCoords.r + (color === 'w' ? -1 : 1));
        if (victimSq) delete nextBoard[victimSq];
      }
      explodedSquares = getExplodedSquares(nextBoard, matched.to);
      for (const ex of explodedSquares) {
        delete nextBoard[ex];
      }
    } else if (matched.castleSide) {
      const homeRank = color === 'w' ? '1' : '8';
      nextBoard[matched.to] = movingPiece;
      if (matched.castleSide === 'k') {
        const rook = nextBoard[`h${homeRank}`];
        delete nextBoard[`h${homeRank}`];
        if (rook) nextBoard[`f${homeRank}`] = rook;
      } else {
        const rook = nextBoard[`a${homeRank}`];
        delete nextBoard[`a${homeRank}`];
        if (rook) nextBoard[`d${homeRank}`] = rook;
      }
    } else {
      nextBoard[matched.to] = matched.promotion
        ? { color, type: matched.promotion }
        : movingPiece;
    }

    // Update castling flags
    let nextCastling = state.castling === '-' ? '' : state.castling;
    const stripFlag = (ch: string) => {
      nextCastling = nextCastling.replace(ch, '');
    };
    if (movingPiece.type === 'k') {
      stripFlag(color === 'w' ? 'K' : 'k');
      stripFlag(color === 'w' ? 'Q' : 'q');
    }
    if (!nextBoard['h1'] || nextBoard['h1'].type !== 'r' || nextBoard['h1'].color !== 'w') stripFlag('K');
    if (!nextBoard['a1'] || nextBoard['a1'].type !== 'r' || nextBoard['a1'].color !== 'w') stripFlag('Q');
    if (!nextBoard['h8'] || nextBoard['h8'].type !== 'r' || nextBoard['h8'].color !== 'b') stripFlag('k');
    if (!nextBoard['a8'] || nextBoard['a8'].type !== 'r' || nextBoard['a8'].color !== 'b') stripFlag('q');

    let nextEp = '-';
    if (movingPiece.type === 'p' && matched.flags === 'b') {
      const fromC = getSquareCoords(matched.from)!;
      const toC = getSquareCoords(matched.to)!;
      nextEp = coordsToSquare(fromC.f, (fromC.r + toC.r) / 2) || '-';
    }

    const nextHalfmove = movingPiece.type === 'p' || matched.captured ? 0 : state.halfmove + 1;
    const nextFullmove = color === 'b' ? state.fullmove + 1 : state.fullmove;

    const nextState: ParsedFenState = {
      board: nextBoard,
      turn: enemy,
      castling: nextCastling || '-',
      ep: nextEp,
      halfmove: nextHalfmove,
      fullmove: nextFullmove,
    };
    const nextFen = serializeFenState(nextState);
    const enemyKingAlive = Boolean(findKingSquareFromBoard(nextBoard, enemy));
    const inCheck = enemyKingAlive && isKingInCheckVariant(nextBoard, enemy, 'atomic');

    let gameOver = false;
    let result: '1-0' | '0-1' | '1/2-1/2' | '*' = '*';
    let resultReason = '';
    if (!enemyKingAlive) {
      gameOver = true;
      result = color === 'w' ? '1-0' : '0-1';
      resultReason = color === 'w' ? 'White blew up the Black King (Atomic)' : 'Black blew up the White King (Atomic)';
    } else {
      const enemyReplies = getAtomicLegalMoves(nextState);
      if (enemyReplies.length === 0) {
        gameOver = true;
        if (inCheck) {
          result = color === 'w' ? '1-0' : '0-1';
          resultReason = color === 'w' ? 'White wins by Atomic checkmate' : 'Black wins by Atomic checkmate';
        } else {
          result = '1/2-1/2';
          resultReason = 'Draw by stalemate';
        }
      } else if (nextHalfmove >= 100) {
        gameOver = true;
        result = '1/2-1/2';
        resultReason = 'Draw by 50-move rule';
      }
    }

    return {
      fen: nextFen,
      san: matched.san,
      uci: `${matched.from}${matched.to}${matched.promotion ?? ''}`,
      from: matched.from,
      to: matched.to,
      promotion: matched.promotion,
      captured: matched.captured,
      flags: matched.flags,
      inCheck,
      checksCount: prevChecks,
      explodedSquares,
      gameOver,
      result,
      resultReason,
    };
  }

  if (variant === 'chess960') {
    const state = parseFenState(fen);
    const color = state.turn;
    const enemy: PieceColor = color === 'w' ? 'b' : 'w';
    const castlingMoves = getChess960CastlingMoves(state, options?.startFen);
    const castleMatch = castlingMoves.find(
      (m) => m.from === move.from && m.to === move.to
    );

    if (castleMatch && castleMatch.castleRookFrom && castleMatch.castleRookTo && castleMatch.castleKingTo) {
      const nextBoard = { ...state.board };
      const kingPiece = nextBoard[castleMatch.from];
      const rookPiece = nextBoard[castleMatch.castleRookFrom];
      if (!kingPiece || !rookPiece) return null;
      delete nextBoard[castleMatch.from];
      delete nextBoard[castleMatch.castleRookFrom];
      nextBoard[castleMatch.castleKingTo] = kingPiece;
      nextBoard[castleMatch.castleRookTo] = rookPiece;

      let nextCastling = state.castling === '-' ? '' : state.castling;
      nextCastling = nextCastling
        .replace(color === 'w' ? 'K' : 'k', '')
        .replace(color === 'w' ? 'Q' : 'q', '');

      const nextState: ParsedFenState = {
        board: nextBoard,
        turn: enemy,
        castling: nextCastling || '-',
        ep: '-',
        halfmove: state.halfmove + 1,
        fullmove: color === 'b' ? state.fullmove + 1 : state.fullmove,
      };
      const nextFen = serializeFenState(nextState);
      const inCheck = isKingInCheckVariant(nextBoard, enemy, 'chess960');
      const replies = getVariantLegalMoves(nextFen, 'chess960', options);
      let gameOver = false;
      let result: '1-0' | '0-1' | '1/2-1/2' | '*' = '*';
      let resultReason = '';
      if (replies.length === 0) {
        gameOver = true;
        if (inCheck) {
          result = color === 'w' ? '1-0' : '0-1';
          resultReason = color === 'w' ? 'White wins by checkmate' : 'Black wins by checkmate';
        } else {
          result = '1/2-1/2';
          resultReason = 'Draw by stalemate';
        }
      }
      return {
        fen: nextFen,
        san: `${castleMatch.san}${inCheck ? (gameOver ? '#' : '+') : ''}`,
        uci: `${castleMatch.from}${castleMatch.castleKingTo}`,
        from: castleMatch.from,
        to: castleMatch.castleKingTo,
        flags: castleMatch.flags,
        inCheck,
        checksCount: prevChecks,
        explodedSquares: [],
        gameOver,
        result,
        resultReason,
      };
    }

    // Non-castling Chess960 move via chess.js with '-' castling, then re-attach updated castling rights
    const rooksBefore = resolveChess960CastlingRooks(state.board, color, options?.startFen);
    const enemyRooksBefore = resolveChess960CastlingRooks(state.board, enemy, options?.startFen);
    const noCastleFen = serializeFenState({ ...state, castling: '-' });
    let played;
    let c: Chess;
    try {
      c = new Chess(noCastleFen);
      played = c.move(move);
    } catch {
      return null;
    }
    if (!played) return null;

    let nextCastling = state.castling === '-' ? '' : state.castling;
    const strip = (ch: string) => {
      nextCastling = nextCastling.replace(ch, '');
    };
    if (played.piece === 'k') {
      strip(color === 'w' ? 'K' : 'k');
      strip(color === 'w' ? 'Q' : 'q');
    }
    if (played.piece === 'r') {
      if (played.from === rooksBefore.kRookSq) strip(color === 'w' ? 'K' : 'k');
      if (played.from === rooksBefore.qRookSq) strip(color === 'w' ? 'Q' : 'q');
    }
    if (played.to === enemyRooksBefore.kRookSq) strip(enemy === 'w' ? 'K' : 'k');
    if (played.to === enemyRooksBefore.qRookSq) strip(enemy === 'w' ? 'Q' : 'q');

    const postNoCastle = parseFenState(c.fen());
    const nextFen = serializeFenState({ ...postNoCastle, castling: nextCastling || '-' });
    const inCheck = c.inCheck();
    const replies = getVariantLegalMoves(nextFen, 'chess960', options);

    let gameOver = false;
    let result: '1-0' | '0-1' | '1/2-1/2' | '*' = '*';
    let resultReason = '';
    if (replies.length === 0) {
      gameOver = true;
      if (inCheck) {
        result = color === 'w' ? '1-0' : '0-1';
        resultReason = color === 'w' ? 'White wins by checkmate' : 'Black wins by checkmate';
      } else {
        result = '1/2-1/2';
        resultReason = 'Draw by stalemate';
      }
    } else if (postNoCastle.halfmove >= 100) {
      gameOver = true;
      result = '1/2-1/2';
      resultReason = 'Draw by 50-move rule';
    }

    return {
      fen: nextFen,
      san: played.san,
      uci: `${played.from}${played.to}${played.promotion ?? ''}`,
      from: played.from,
      to: played.to,
      promotion: played.promotion,
      captured: played.captured,
      flags: played.flags,
      inCheck,
      checksCount: prevChecks,
      explodedSquares: [],
      gameOver,
      result,
      resultReason,
    };
  }

  // Standard, King of the Hill, Three-Check
  let c: Chess;
  let played;
  try {
    c = new Chess(fen);
    played = c.move(move);
  } catch {
    return null;
  }
  if (!played) return null;

  const movingColor = played.color;
  const nextChecks = { ...prevChecks };
  const inCheck = c.inCheck();
  if (variant === 'three-check' && inCheck) {
    nextChecks[movingColor] += 1;
  }

  let gameOver = false;
  let result: '1-0' | '0-1' | '1/2-1/2' | '*' = '*';
  let resultReason = '';

  if (variant === 'koth' && played.piece === 'k' && KOTH_CENTER_SQUARES.has(played.to)) {
    gameOver = true;
    result = movingColor === 'w' ? '1-0' : '0-1';
    resultReason =
      movingColor === 'w'
        ? `White reached the Hill (${played.to})!`
        : `Black reached the Hill (${played.to})!`;
  } else if (variant === 'three-check' && nextChecks[movingColor] >= 3) {
    gameOver = true;
    result = movingColor === 'w' ? '1-0' : '0-1';
    resultReason =
      movingColor === 'w'
        ? 'White delivered 3 checks (Three-Check win)!'
        : 'Black delivered 3 checks (Three-Check win)!';
  } else if (c.isGameOver()) {
    gameOver = true;
    if (c.isCheckmate()) {
      result = c.turn() === 'b' ? '1-0' : '0-1';
      resultReason = c.turn() === 'b' ? 'White wins by checkmate' : 'Black wins by checkmate';
    } else if (c.isStalemate()) {
      result = '1/2-1/2';
      resultReason = 'Draw by stalemate';
    } else if (c.isThreefoldRepetition()) {
      result = '1/2-1/2';
      resultReason = 'Draw by threefold repetition';
    } else if (c.isInsufficientMaterial()) {
      result = '1/2-1/2';
      resultReason = 'Draw by insufficient material';
    } else {
      result = '1/2-1/2';
      resultReason = 'Draw by 50-move rule';
    }
  }

  return {
    fen: c.fen(),
    san: played.san,
    uci: `${played.from}${played.to}${played.promotion ?? ''}`,
    from: played.from,
    to: played.to,
    promotion: played.promotion,
    captured: played.captured,
    flags: played.flags,
    inCheck,
    checksCount: nextChecks,
    explodedSquares: [],
    gameOver,
    result,
    resultReason,
  };
}

/**
 * Heuristic + shallow tactical AI picker for any Chess Variant (used by bots and online AI backfill).
 */
export function pickVariantBotMove(
  fen: string,
  variant: ChessVariantId,
  botElo: number = 1200,
  options?: { startFen?: string; checksCount?: { w: number; b: number } }
): { from: string; to: string; promotion?: string } | null {
  const legal = getVariantLegalMoves(fen, variant, options).filter((m) => !m.isAliasTarget);
  if (legal.length === 0) return null;

  let randomProb = 0.36;
  if (botElo >= 2000) randomProb = 0.04;
  else if (botElo >= 1600) randomProb = 0.1;
  else if (botElo >= 1200) randomProb = 0.2;
  else if (botElo >= 850) randomProb = 0.3;

  const pieceVals: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };
  const preBoard = parseFenState(fen).board;
  const botColor = parseFenState(fen).turn;

  let bestScore = -1_000_000;
  let bestMove = legal[0];

  for (const cand of legal) {
    const outcome = applyVariantMove(
      fen,
      { from: cand.from, to: cand.to, promotion: cand.promotion },
      variant,
      options
    );
    if (!outcome) continue;

    // Always grab an immediate win!
    if (
      outcome.gameOver &&
      ((botColor === 'w' && outcome.result === '1-0') || (botColor === 'b' && outcome.result === '0-1'))
    ) {
      return { from: cand.from, to: cand.to, promotion: cand.promotion };
    }

    let score = 0;
    if (cand.captured) {
      const mover = preBoard[cand.from];
      if (variant === 'atomic') {
        // Count enemy material destroyed vs friendly material destroyed in 3x3 blast
        let netGain = (pieceVals[cand.captured] || 100) - (mover ? pieceVals[mover.type] || 100 : 0);
        for (const sq of outcome.explodedSquares) {
          const p = preBoard[sq];
          if (!p || sq === cand.to) continue;
          if (p.color === botColor) netGain -= pieceVals[p.type] || 0;
          else netGain += pieceVals[p.type] || 0;
        }
        score += netGain;
      } else {
        score += (pieceVals[cand.captured] || 100) * 5 - (mover ? pieceVals[mover.type] || 100 : 0);
      }
    }

    if (cand.promotion) score += 750;
    if (cand.castleSide) score += 55;
    if (outcome.inCheck) {
      score += variant === 'three-check' ? 950 : 40;
    }

    if (variant === 'koth') {
      const mover = preBoard[cand.from];
      if (mover?.type === 'k') {
        const toC = getSquareCoords(cand.to);
        if (toC) {
          const distCenter = Math.abs(toC.f - 3.5) + Math.abs(toC.r - 3.5);
          score += Math.round((7 - distCenter) * 45);
        }
      }
    }

    if (['d4', 'e4', 'd5', 'e5'].includes(cand.to)) score += 28;
    else if (['c4', 'c5', 'f4', 'f5'].includes(cand.to)) score += 16;

    score += Math.floor(Math.random() * 18);
    if (score > bestScore) {
      bestScore = score;
      bestMove = cand;
    }
  }

  if (Math.random() < randomProb) {
    const pick = legal[Math.floor(Math.random() * legal.length)];
    return { from: pick.from, to: pick.to, promotion: pick.promotion };
  }

  return { from: bestMove.from, to: bestMove.to, promotion: bestMove.promotion };
}
