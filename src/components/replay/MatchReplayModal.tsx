import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  Download,
  FlipVertical2,
  Loader2,
  Microscope,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import type { MatchHistoryEntry, StudioSettings } from '../../types/chess';
import { reviewEngine } from '../../services/stockfishService';
import { isLegalFen } from '../../utils/chessTree';
import { getVariantMeta } from '../../utils/variants';
import { playChessSound } from '../../utils/sound';
import { ChessBoardStage } from '../board/ChessBoardStage';
import { FittedBoardFrame } from '../board/FittedBoardFrame';

interface MatchReplayModalProps {
  match: MatchHistoryEntry;
  settings: StudioSettings;
  onClose: () => void;
  onOpenInAnalysis?: (pgn: string, title: string, targetPly?: number) => void;
}

interface BlunderAnalysisResult {
  ply: number;
  playedSan: string;
  bestMoveUci?: string;
  cpDrop: number;
  evalBeforeText: string;
  evalAfterText: string;
  explanation: string;
  modelUsed?: string;
}

function evalToPlayerCp(
  scoreCp: number | null,
  scoreMate: number | null,
  playerColor: 'w' | 'b'
): number {
  const sign = playerColor === 'w' ? 1 : -1;
  if (scoreMate !== null) {
    const m = scoreMate * sign;
    return m > 0 ? 10000 - Math.min(99, m) * 20 : -10000 + Math.min(99, Math.abs(m)) * 20;
  }
  return (scoreCp ?? 0) * sign;
}

export const MatchReplayModal: React.FC<MatchReplayModalProps> = ({
  match,
  settings,
  onClose,
  onOpenInAnalysis,
}) => {
  const [ply, setPly] = useState<number>(match.moves.length);
  const [orientation, setOrientation] = useState<'white' | 'black'>(
    match.playerColor === 'b' ? 'black' : 'white'
  );
  const [copiedPgn, setCopiedPgn] = useState(false);
  const [explaining, setExplaining] = useState(false);
  const [blunderError, setBlunderError] = useState<string | null>(null);
  const [blunderReport, setBlunderReport] = useState<BlunderAnalysisResult | null>(null);

  const variantMeta = useMemo(() => getVariantMeta(match.variant || 'standard'), [match.variant]);

  const currentFen = useMemo(() => {
    if (ply <= 0) return match.startFen;
    return match.moves[ply - 1]?.fen || match.startFen;
  }, [match.moves, match.startFen, ply]);

  const lastMove = useMemo<[string, string] | null>(() => {
    if (ply <= 0) return null;
    const mv = match.moves[ply - 1];
    return mv ? [mv.from, mv.to] : null;
  }, [match.moves, ply]);

  const lastMoveMeta = useMemo(() => {
    if (ply <= 0) return undefined;
    const mv = match.moves[ply - 1];
    if (!mv) return undefined;
    return {
      isCapture: Boolean(mv.captured),
      isPromotion: Boolean(mv.promotion),
      isCastle: Boolean(mv.flags?.includes('k') || mv.flags?.includes('q')),
    };
  }, [match.moves, ply]);

  const movePairs = useMemo(() => {
    const pairs: Array<{
      moveNumber: number;
      white?: { san: string; ply: number };
      black?: { san: string; ply: number };
    }> = [];
    for (let i = 0; i < match.moves.length; i += 2) {
      pairs.push({
        moveNumber: Math.floor(i / 2) + 1,
        white: match.moves[i] ? { san: match.moves[i].san, ply: i + 1 } : undefined,
        black: match.moves[i + 1] ? { san: match.moves[i + 1].san, ply: i + 2 } : undefined,
      });
    }
    return pairs;
  }, [match.moves]);

  const jumpToPly = (nextPly: number) => {
    const clamped = Math.max(0, Math.min(match.moves.length, nextPly));
    if (clamped !== ply && clamped > 0) {
      const mv = match.moves[clamped - 1];
      playChessSound(mv?.captured ? 'capture' : 'move', settings.soundEnabled, settings.soundVolume);
    }
    setPly(clamped);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPly((p) => Math.max(0, p - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setPly((p) => Math.min(match.moves.length, p + 1));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setPly(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setPly(match.moves.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [match.moves.length, onClose]);

  const handleCopyPgn = async () => {
    try {
      await navigator.clipboard.writeText(match.pgn);
      setCopiedPgn(true);
      window.setTimeout(() => setCopiedPgn(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadPgn = () => {
    const blob = new Blob([match.pgn], { type: 'application/x-chess-pgn;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${match.whiteName}_vs_${match.blackName}_${match.id}.pgn`.replace(/\s+/g, '_');
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExplainMyBlunder = async () => {
    if (match.moves.length === 0) {
      setBlunderError('No moves were played in this match.');
      return;
    }

    setExplaining(true);
    setBlunderError(null);

    try {
      let worstPly = -1;
      let worstDrop = -Infinity;
      let worstBestUci: string | undefined;
      let worstBeforeFen = match.startFen;
      let worstAfterFen = match.moves[0].fen;
      let worstSan = match.moves[0].san;
      let evalBeforeText = '0.0';
      let evalAfterText = '0.0';

      // Use Stockfish WASM for standard-compatible positions, sampling cleanly across player's moves
      const canStockfish =
        match.variant !== 'atomic' &&
        match.variant !== 'chess960' &&
        isLegalFen(match.startFen).valid;

      if (canStockfish) {
        const playerTurnParity = match.playerColor === 'w' ? 0 : 1;
        const candidatePlies: number[] = [];
        for (let i = 0; i < match.moves.length; i++) {
          if (i % 2 === playerTurnParity) {
            candidatePlies.push(i + 1);
          }
        }
        // Cap scans at 22 plies evenly if game is very long to stay snappy (< 3.5s)
        const sampled =
          candidatePlies.length > 22
            ? candidatePlies.filter((_, idx) => idx % Math.ceil(candidatePlies.length / 22) === 0)
            : candidatePlies;

        for (const pNum of sampled) {
          const bFen = pNum === 1 ? match.startFen : match.moves[pNum - 2].fen;
          const aFen = match.moves[pNum - 1].fen;
          if (!isLegalFen(bFen).valid || !isLegalFen(aFen).valid) continue;

          const beforeLines = await reviewEngine.evaluateOnce(bFen, 8, 1);
          const afterLines = await reviewEngine.evaluateOnce(aFen, 8, 1);
          const bLine = beforeLines[0];
          const aLine = afterLines[0];
          if (!bLine || !aLine) continue;

          const bCp = evalToPlayerCp(bLine.scoreCp, bLine.scoreMate, match.playerColor);
          const aCp = evalToPlayerCp(aLine.scoreCp, aLine.scoreMate, match.playerColor);
          const drop = bCp - aCp;
          if (drop > worstDrop) {
            worstDrop = drop;
            worstPly = pNum;
            worstBestUci = bLine.pvUci[0];
            worstBeforeFen = bFen;
            worstAfterFen = aFen;
            worstSan = match.moves[pNum - 1].san;
            evalBeforeText = bLine.scoreText;
            evalAfterText = aLine.scoreText;
          }
        }
      }

      // Fallback to currently inspected move or last player move if engine didn't scan (e.g. Atomic / Chess960)
      if (worstPly === -1) {
        const targetPly =
          ply > 0
            ? ply
            : Math.max(1, match.moves.length);
        worstPly = targetPly;
        worstBeforeFen = targetPly === 1 ? match.startFen : match.moves[targetPly - 2].fen;
        worstAfterFen = match.moves[targetPly - 1].fen;
        worstSan = match.moves[targetPly - 1].san;
        worstDrop = 0;
        evalBeforeText = 'N/A';
        evalAfterText = 'N/A';
      }

      setPly(worstPly);

      const res = await fetch('/api/ai-coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fen: worstBeforeFen,
          pgn: match.pgn,
          variant: match.variant,
          skillLevel: settings.aiSkillLevel,
          lastMoveSan: worstSan,
          blunderContext: {
            ply: worstPly,
            playedSan: worstSan,
            bestMoveUci: worstBestUci,
            evalBeforeText,
            evalAfterText,
            cpDrop: Math.max(0, Math.round(worstDrop)),
            fenAfter: worstAfterFen,
          },
          message: `Analyze move ${Math.ceil(worstPly / 2)}. (${worstSan}) in this ${variantMeta.label} game (${match.whiteName} vs ${match.blackName}). Explain in clear actionable terms what went wrong or what tactical/positional detail was missed, and why the better continuation works.`,
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        modelUsed?: string;
        error?: string;
      };
      if (!res.ok || !data.reply) {
        throw new Error(data.error || `AI Coach request failed (${res.status})`);
      }

      setBlunderReport({
        ply: worstPly,
        playedSan: worstSan,
        bestMoveUci: worstBestUci,
        cpDrop: Math.max(0, Math.round(worstDrop)),
        evalBeforeText,
        evalAfterText,
        explanation: data.reply,
        modelUsed: data.modelUsed,
      });
    } catch (err: unknown) {
      setBlunderError(
        err instanceof Error ? err.message : 'Unable to analyze blunder right now.'
      );
    } finally {
      setExplaining(false);
    }
  };

  const bestArrowToShow =
    blunderReport && ply === blunderReport.ply ? blunderReport.bestMoveUci : undefined;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5 backdrop-blur-sm">
      <div className="flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#12151D] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#171B24] px-4 py-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-emerald-400/35 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                {variantMeta.badge}
              </span>
              <h3 className="truncate font-display text-sm sm:text-base font-bold text-zinc-100">
                {match.whiteName} vs {match.blackName}
              </h3>
              <span className="rounded bg-white/[0.07] px-2 py-0.5 font-mono text-xs font-semibold text-amber-200">
                {match.result}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-zinc-400">
              {match.resultReason} • {match.moves.length} plies •{' '}
              {new Date(match.playedAt).toLocaleString()}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyPgn}
              className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#111319] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.06]"
            >
              {copiedPgn ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedPgn ? 'Copied PGN' : 'Copy PGN'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPgn}
              className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#111319] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.06]"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">.PGN</span>
            </button>
            {onOpenInAnalysis && match.variant !== 'atomic' && (
              <button
                type="button"
                onClick={() => {
                  onOpenInAnalysis(match.pgn, `${match.whiteName} vs ${match.blackName}`, ply);
                  onClose();
                }}
                className="flex items-center gap-1 rounded-lg border border-[#81B64C]/40 bg-[#81B64C]/15 px-2.5 py-1.5 text-xs font-semibold text-[#A7DF6E] hover:bg-[#81B64C]/25"
              >
                <Microscope className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Analysis</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close replay"
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main Split */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] overflow-y-auto lg:overflow-hidden">
          {/* Board + Scrubber */}
          <div className="flex flex-col items-center justify-center gap-3 p-3 sm:p-4 bg-[#0D1016]">
            <div className="w-[90vw] max-w-[440px] aspect-square">
              <FittedBoardFrame
                boardSlot={
                  <ChessBoardStage
                    fen={currentFen}
                    orientation={orientation}
                    lastMove={lastMove}
                    lastMoveMeta={lastMoveMeta}
                    bestMoveUci={bestArrowToShow}
                    showBestMoveArrow={Boolean(bestArrowToShow)}
                    boardTheme={settings.boardTheme}
                    pieceTheme={settings.pieceTheme}
                    waterRippleEnabled={settings.waterRippleEnabled}
                    rippleAccent={settings.rippleAccent}
                    showCoordinates={settings.showCoordinates}
                    animationSpeed={settings.animationSpeed}
                    interactive={false}
                    variant={match.variant || 'standard'}
                    startFen={match.startFen}
                    onMove={() => {}}
                  />
                }
              />
            </div>

            {/* Scrubber Controls */}
            <div className="flex w-full max-w-[440px] items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#151923] px-3 py-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => jumpToPly(0)}
                  disabled={ply === 0}
                  title="Start position"
                  className="rounded-md p-1.5 text-zinc-300 hover:bg-white/10 disabled:opacity-35"
                >
                  <ChevronsLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => jumpToPly(ply - 1)}
                  disabled={ply === 0}
                  title="Previous move"
                  className="rounded-md p-1.5 text-zinc-300 hover:bg-white/10 disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => jumpToPly(ply + 1)}
                  disabled={ply >= match.moves.length}
                  title="Next move"
                  className="rounded-md p-1.5 text-zinc-300 hover:bg-white/10 disabled:opacity-35"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => jumpToPly(match.moves.length)}
                  disabled={ply >= match.moves.length}
                  title="Final position"
                  className="rounded-md p-1.5 text-zinc-300 hover:bg-white/10 disabled:opacity-35"
                >
                  <ChevronsRight className="h-4 w-4" />
                </button>
              </div>

              <span className="font-mono text-xs text-zinc-400">
                Move {ply}/{match.moves.length}
              </span>

              <button
                type="button"
                onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
                title="Flip board"
                className="flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-zinc-300 hover:bg-white/10"
              >
                <FlipVertical2 className="h-3.5 w-3.5" />
                <span>Flip</span>
              </button>
            </div>
          </div>

          {/* Move List + Explain My Blunder */}
          <div className="flex min-h-0 flex-col border-t lg:border-t-0 lg:border-l border-white/[0.08] bg-[#141821]">
            <div className="border-b border-white/[0.08] p-3">
              <button
                type="button"
                onClick={() => void handleExplainMyBlunder()}
                disabled={explaining || match.moves.length === 0}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-teal-400/40 bg-gradient-to-r from-teal-500/20 to-emerald-500/20 px-3 py-2.5 text-xs font-bold text-teal-100 hover:from-teal-500/30 hover:to-emerald-500/30 disabled:opacity-50"
              >
                {explaining ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Scanning moves & asking AI Coach...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4 text-teal-300" />
                    <span>Explain My Blunder (AI Coach)</span>
                  </>
                )}
              </button>

              {blunderError && (
                <div className="mt-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-2 text-xs text-rose-200">
                  {blunderError}
                </div>
              )}

              {blunderReport && (
                <div className="mt-2.5 rounded-xl border border-teal-400/30 bg-[#0D1318] p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-teal-300 flex items-center gap-1.5">
                      <Swords className="h-3.5 w-3.5" />
                      Critical Moment: Ply {blunderReport.ply} ({blunderReport.playedSan})
                    </span>
                    {blunderReport.cpDrop > 0 && (
                      <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-300">
                        -{(blunderReport.cpDrop / 100).toFixed(2)} eval
                      </span>
                    )}
                  </div>
                  {blunderReport.bestMoveUci && (
                    <div className="font-mono text-[11px] text-emerald-300">
                      Best move highlighted: {blunderReport.bestMoveUci} ({blunderReport.evalBeforeText} {'->'} {blunderReport.evalAfterText})
                    </div>
                  )}
                  <p className="whitespace-pre-wrap leading-relaxed text-zinc-200 max-h-44 overflow-y-auto pr-1">
                    {blunderReport.explanation}
                  </p>
                  {blunderReport.modelUsed && (
                    <div className="text-[10px] text-zinc-500 font-mono">
                      Coach engine: {blunderReport.modelUsed}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Move History
              </div>
              {movePairs.length === 0 ? (
                <div className="text-xs text-zinc-500">No moves recorded.</div>
              ) : (
                <div className="grid grid-cols-1 gap-1 font-mono text-xs">
                  {movePairs.map((pair) => (
                    <div
                      key={pair.moveNumber}
                      className="grid grid-cols-[36px_1fr_1fr] items-center gap-1 rounded px-1.5 py-0.5 hover:bg-white/[0.03]"
                    >
                      <span className="text-zinc-500">{pair.moveNumber}.</span>
                      {pair.white ? (
                        <button
                          type="button"
                          onClick={() => jumpToPly(pair.white!.ply)}
                          className={`rounded px-2 py-1 text-left transition-colors ${
                            ply === pair.white.ply
                              ? 'bg-[#81B64C]/25 font-bold text-[#A7DF6E]'
                              : 'text-zinc-200 hover:bg-white/[0.06]'
                          }`}
                        >
                          {pair.white.san}
                        </button>
                      ) : (
                        <span />
                      )}
                      {pair.black ? (
                        <button
                          type="button"
                          onClick={() => jumpToPly(pair.black!.ply)}
                          className={`rounded px-2 py-1 text-left transition-colors ${
                            ply === pair.black.ply
                              ? 'bg-[#81B64C]/25 font-bold text-[#A7DF6E]'
                              : 'text-zinc-200 hover:bg-white/[0.06]'
                          }`}
                        >
                          {pair.black.san}
                        </button>
                      ) : (
                        <span />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
