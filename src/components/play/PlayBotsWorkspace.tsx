import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Bot,
  Check,
  CheckCircle2,
  Crown,
  Flame,
  FlipVertical2,
  Lightbulb,
  Lock,
  Microscope,
  Play,
  PlaySquare,
  RotateCcw,
  Save,
  Sparkles,
  Swords,
  Undo2,
} from 'lucide-react';
import type {
  BotProfile,
  ChessVariantId,
  MatchHistoryEntry,
  MoveTree,
  StudioSettings,
} from '../../types/chess';
import { CHESS_BOTS } from '../../data/bots';
import { BOSS_GAUNTLET_STAGES, type BossStageProfile } from '../../data/bossGauntlet';
import { identifyOpeningByMoves } from '../../data/openings';
import { playEngine } from '../../services/stockfishService';
import { addMoveToTree, createTreeFromFen, exportTreeToPgn, INITIAL_FEN } from '../../utils/chessTree';
import { getMaterialSummary } from '../../utils/material';
import { playChessSound } from '../../utils/sound';
import {
  CHESS_VARIANTS,
  applyVariantMove,
  generateChess960Fen,
  getVariantMeta,
  parseFenState,
  pickVariantBotMove,
} from '../../utils/variants';
import { useAuth } from '../../context/AuthContext';
import { ChessBoardStage } from '../board/ChessBoardStage';
import { ChessPieceSvg } from '../board/ChessPieceSvg';
import { FittedBoardFrame } from '../board/FittedBoardFrame';
import { BoardThemeQuickButton } from '../board/BoardThemePopover';
import { PlayerIdentityBadge } from '../auth/PlayerIdentityBadge';
import { MatchReplayModal } from '../replay/MatchReplayModal';

interface PlayBotsWorkspaceProps {
  settings: StudioSettings;
  onUpdateSettings: (updates: Partial<StudioSettings>) => void;
  onOpenInAnalysis: (pgn: string, title: string) => void;
  onOpenInReview: (pgn: string) => void;
  onSaveToLibrary: (tree: MoveTree) => Promise<void>;
  onOpenLocker: () => void;
}

interface BotMoveRecord {
  san: string;
  uci: string;
  from: string;
  to: string;
  promotion?: string;
  captured?: string;
  flags?: string;
  fen: string;
}

function buildSafePgnString(
  startFen: string,
  whiteName: string,
  blackName: string,
  result: string,
  eventName: string,
  variant: ChessVariantId,
  moves: BotMoveRecord[]
): string {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
  const headers = [
    `[Event "${eventName.replace(/"/g, '')}"]`,
    `[Site "Chess Studio"]`,
    `[Date "${dateStr}"]`,
    `[White "${whiteName.replace(/"/g, '')}"]`,
    `[Black "${blackName.replace(/"/g, '')}"]`,
    `[Result "${result}"]`,
  ];
  if (variant !== 'standard') {
    headers.push(`[Variant "${getVariantMeta(variant).label}"]`);
  }
  if (startFen !== INITIAL_FEN) {
    headers.push(`[SetUp "1"]`);
    headers.push(`[FEN "${startFen}"]`);
  }
  const tokens: string[] = [];
  let num = 1;
  for (let i = 0; i < moves.length; i++) {
    if (i % 2 === 0) tokens.push(`${num}. ${moves[i].san}`);
    else {
      tokens.push(moves[i].san);
      num += 1;
    }
  }
  tokens.push(result);
  return `${headers.join('\n')}\n\n${tokens.join(' ')}`;
}

export const BotAvatarSvg: React.FC<{ variant: BotProfile['avatarVariant']; accent: string; className?: string }> = ({
  variant,
  accent,
  className = 'h-11 w-11',
}) => {
  return (
    <svg viewBox="0 0 48 48" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="48" height="48" rx="12" fill="#161B26" />
      <rect x="1" y="1" width="46" height="46" rx="11" stroke={accent} strokeOpacity="0.45" strokeWidth="1.5" />
      {variant === 'martin' && (
        <>
          <circle cx="24" cy="19" r="8" fill="#E2B996" />
          <path d="M13 40C13 33.9 17.9 29 24 29C30.1 29 35 33.9 35 40" fill="#4ADE80" fillOpacity="0.85" />
          <circle cx="21" cy="18.5" r="1.2" fill="#1E293B" />
          <circle cx="27" cy="18.5" r="1.2" fill="#1E293B" />
          <path d="M20.5 22.5C22 24 26 24 27.5 22.5" stroke="#78350F" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M16 15C17.5 11.5 21 10 24 10C28 10 31 12 32 15" stroke="#78350F" strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}
      {variant === 'emir' && (
        <>
          <circle cx="24" cy="19.5" r="7.8" fill="#D4A373" />
          <path d="M13 40C13 34 18 29.5 24 29.5C30 29.5 35 34 35 40" fill="#0284C7" />
          <path d="M16 16C17.5 11 21 9.5 25 10.5C29 11 31.5 13 32 16.5L24 14L16 16Z" fill="#0F172A" />
          <path d="M19 18L22.5 19M29 18L25.5 19" stroke="#0F172A" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M21 23H27" stroke="#0F172A" strokeWidth="1.4" strokeLinecap="round" />
        </>
      )}
      {variant === 'sofia' && (
        <>
          <path d="M14 23C14 14.5 18 10.5 24 10.5C30 10.5 34 14.5 34 23V28H14V23Z" fill="#334155" />
          <circle cx="24" cy="19.5" r="7.5" fill="#F1C9A5" />
          <path d="M13 40C13 34 18 29.5 24 29.5C30 29.5 35 34 35 40" fill="#14B8A6" />
          <circle cx="21" cy="19" r="1.1" fill="#0F172A" />
          <circle cx="27" cy="19" r="1.1" fill="#0F172A" />
          <path d="M21.5 22.5C23 23.5 25 23.5 26.5 22.5" stroke="#9A3412" strokeWidth="1.3" strokeLinecap="round" />
        </>
      )}
      {variant === 'nelson' && (
        <>
          <circle cx="24" cy="19.5" r="7.8" fill="#EAC096" />
          <path d="M13 40C13 34 18 29.5 24 29.5C30 29.5 35 34 35 40" fill="#EA580C" />
          <rect x="17" y="16.5" width="5.5" height="4" rx="1.2" stroke="#0F172A" strokeWidth="1.5" fill="#0F172A" fillOpacity="0.2" />
          <rect x="25.5" y="16.5" width="5.5" height="4" rx="1.2" stroke="#0F172A" strokeWidth="1.5" fill="#0F172A" fillOpacity="0.2" />
          <path d="M22.5 18.5H25.5" stroke="#0F172A" strokeWidth="1.4" />
          <path d="M18 13L24 9.5L30 13" stroke="#FBBF24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {variant === 'danny' && (
        <>
          <circle cx="24" cy="19.5" r="7.8" fill="#E8C2A0" />
          <path d="M13 40C13 34 18 29.5 24 29.5C30 29.5 35 34 35 40" fill="#6D28D9" />
          <path d="M17 15C18.5 12 22 11 24 11C27 11 29.5 12 31 15" stroke="#1E1B4B" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="21.2" cy="19" r="1.2" fill="#0F172A" />
          <circle cx="26.8" cy="19" r="1.2" fill="#0F172A" />
          <path d="M21 22.8C22.5 23.8 25.5 23.8 27 22.8" stroke="#78350F" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M21 31L24 35L27 31" stroke="#EDE9FE" strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
      {variant === 'elena' && (
        <>
          <path d="M14.5 24C14.5 14 18 10 24 10C30 10 33.5 14 33.5 24V29H14.5V24Z" fill="#831843" />
          <circle cx="24" cy="19.5" r="7.4" fill="#F2D0B6" />
          <path d="M13 40C13 34 18 29.5 24 29.5C30 29.5 35 34 35 40" fill="#DB2777" />
          <circle cx="21.2" cy="19" r="1.1" fill="#0F172A" />
          <circle cx="26.8" cy="19" r="1.1" fill="#0F172A" />
          <path d="M22 22.5H26" stroke="#9D174D" strokeWidth="1.3" strokeLinecap="round" />
        </>
      )}
      {variant === 'master' && (
        <>
          <polygon points="24,8 34,15 32,27 24,31 16,27 14,15" fill="#1F2430" stroke="#FBBF24" strokeWidth="1.8" />
          <path d="M18 18L21.5 19.5M30 18L26.5 19.5" stroke="#FBBF24" strokeWidth="2" strokeLinecap="round" />
          <path d="M13 40C13 34.5 18 30.5 24 30.5C30 30.5 35 34.5 35 40" fill="#B45309" />
          <path d="M21 25H27" stroke="#FBBF24" strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
};

export const PlayBotsWorkspace: React.FC<PlayBotsWorkspaceProps> = ({
  settings,
  onUpdateSettings,
  onOpenInAnalysis,
  onOpenInReview,
  onSaveToLibrary,
  onOpenLocker,
}) => {
  const { user, authToken, openAuthModal, recordBotResult, refreshAccount } = useAuth();
  const [rosterMode, setRosterMode] = useState<'classic' | 'boss'>('classic');
  const [selectedVariant, setSelectedVariant] = useState<ChessVariantId>('standard');
  const [selectedBot, setSelectedBot] = useState<BotProfile>(CHESS_BOTS[1]); // Emir 800 default
  const [selectedBoss, setSelectedBoss] = useState<BossStageProfile>(BOSS_GAUNTLET_STAGES[0]);
  const [sideChoice, setSideChoice] = useState<'white' | 'black' | 'random'>('white');

  // Active match tracking
  const [matchMode, setMatchMode] = useState<'classic' | 'boss'>('classic');
  const [matchBot, setMatchBot] = useState<BotProfile>(CHESS_BOTS[1]);
  const [matchBoss, setMatchBoss] = useState<BossStageProfile | null>(null);
  const [matchVariant, setMatchVariant] = useState<ChessVariantId>('standard');
  const [matchStartFen, setMatchStartFen] = useState<string>(INITIAL_FEN);

  const [playerColor, setPlayerColor] = useState<'w' | 'b'>('w');
  const [orientation, setOrientation] = useState<'white' | 'black'>('white');

  const [currentFen, setCurrentFen] = useState<string>(INITIAL_FEN);
  const [moves, setMoves] = useState<BotMoveRecord[]>([]);
  const [checksCount, setChecksCount] = useState<{ w: number; b: number }>({ w: 0, b: 0 });
  const [explosionSquares, setExplosionSquares] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<[string, string] | null>(null);
  const [lastMoveMeta, setLastMoveMeta] = useState<{
    isCapture?: boolean;
    isPromotion?: boolean;
    isCastle?: boolean;
  }>({});
  const [gameStatus, setGameStatus] = useState<'idle' | 'playing' | 'ended'>('idle');
  const [gameResult, setGameResult] = useState<'1-0' | '0-1' | '1/2-1/2' | '*'>('*');
  const [resultReason, setResultReason] = useState<string>('');
  const [botQuote, setBotQuote] = useState<string>(CHESS_BOTS[1].description);
  const [botThinking, setBotThinking] = useState(false);
  const [hintMoveUci, setHintMoveUci] = useState<string | undefined>(undefined);
  const [hintLoading, setHintLoading] = useState(false);
  const [rewardBanner, setRewardBanner] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [previewIdx, setPreviewIdx] = useState<number | null>(null);
  const [premoveResetKey, setPremoveResetKey] = useState(0);
  const [completedReplay, setCompletedReplay] = useState<MatchHistoryEntry | null>(null);
  const [replayOpen, setReplayOpen] = useState(false);

  const epochRef = useRef(0);
  const resultSubmittedRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const botColor: 'w' | 'b' = playerColor === 'w' ? 'b' : 'w';
  const displayedOpponent: BotProfile = gameStatus === 'idle' ? (rosterMode === 'boss' ? selectedBoss : selectedBot) : matchBot;
  const displayedVariant: ChessVariantId =
    gameStatus === 'idle' ? (rosterMode === 'boss' ? selectedBoss.variant : selectedVariant) : matchVariant;
  const bossCleared = user?.bossStageCleared ?? 0;

  const currentTurn = useMemo<'w' | 'b'>(() => {
    try {
      return parseFenState(currentFen).turn;
    } catch {
      return 'w';
    }
  }, [currentFen]);

  const displayFen = useMemo(() => {
    if (previewIdx === null) return currentFen;
    if (previewIdx < 0) return matchStartFen;
    return moves[previewIdx]?.fen || currentFen;
  }, [previewIdx, moves, currentFen, matchStartFen]);

  const material = useMemo(() => getMaterialSummary(displayFen), [displayFen]);
  const opening = useMemo(() => identifyOpeningByMoves(moves.map((m) => m.san)), [moves]);

  const submitOutcome = useCallback(
    async (
      res: '1-0' | '0-1' | '1/2-1/2',
      finalMoves: BotMoveRecord[],
      reasonText: string
    ) => {
      if (resultSubmittedRef.current) return;
      resultSubmittedRef.current = true;
      const didWin = (res === '1-0' && playerColor === 'w') || (res === '0-1' && playerColor === 'b');
      const outcome: 'win' | 'loss' | 'draw' = res === '1/2-1/2' ? 'draw' : didWin ? 'win' : 'loss';
      setBotQuote(didWin ? matchBot.loseQuote : matchBot.winQuote);

      const whiteName =
        playerColor === 'w'
          ? user?.username || 'Player'
          : matchBoss
            ? `${matchBoss.name} (Boss ${matchBoss.stage})`
            : `${matchBot.name} (${matchBot.elo})`;
      const blackName =
        playerColor === 'b'
          ? user?.username || 'Player'
          : matchBoss
            ? `${matchBoss.name} (Boss ${matchBoss.stage})`
            : `${matchBot.name} (${matchBot.elo})`;

      const pgnText = buildSafePgnString(
        matchStartFen,
        whiteName,
        blackName,
        res,
        matchBoss ? `Boss Gauntlet Stage ${matchBoss.stage}` : `Play Bots vs ${matchBot.name}`,
        matchVariant,
        finalMoves
      );

      setCompletedReplay({
        id: `local_replay_${Date.now().toString(36)}`,
        playedAt: Date.now(),
        mode: matchMode === 'boss' ? 'boss' : 'bot',
        variant: matchVariant,
        variantLabel: matchBoss ? `Boss ${matchBoss.stage}: ${matchBoss.name}` : getVariantMeta(matchVariant).label,
        whiteName,
        blackName,
        whiteRating: playerColor === 'w' ? user?.rating ?? null : matchBot.elo,
        blackRating: playerColor === 'b' ? user?.rating ?? null : matchBot.elo,
        playerColor,
        result: res,
        resultReason: reasonText,
        startFen: matchStartFen,
        pgn: pgnText,
        moves: finalMoves,
      });

      if (!user || !authToken) return;

      if (matchMode === 'boss' && matchBoss) {
        try {
          const resp = await fetch('/api/boss/result', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify({
              stageId: matchBoss.id,
              outcome,
              playerColor,
              resultReason: reasonText,
              startFen: matchStartFen,
              pgn: pgnText,
              moves: finalMoves,
            }),
          });
          const data = (await resp.json()) as {
            sparksAwarded?: number;
            unlockedReward?: string | null;
          };
          if (resp.ok) {
            const sparks = data.sparksAwarded ?? (outcome === 'win' ? matchBoss.rewardSparks : 8);
            setRewardBanner(
              data.unlockedReward
                ? `+${sparks} Sparks · Unlocked ${matchBoss.rewardLabel || data.unlockedReward}!`
                : `+${sparks} Gauntlet Sparks earned!`
            );
            await refreshAccount();
          }
        } catch {
          // ignore network errors
        }
        return;
      }

      await recordBotResult(matchBot.id, outcome);
      if (finalMoves.length > 0) {
        try {
          await fetch('/api/match-history', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify({
              mode: 'bot',
              variant: matchVariant,
              variantLabel: `${getVariantMeta(matchVariant).shortLabel} vs ${matchBot.name}`,
              whiteName,
              blackName,
              whiteRating: playerColor === 'w' ? user.rating : matchBot.elo,
              blackRating: playerColor === 'b' ? user.rating : matchBot.elo,
              playerColor,
              result: res,
              resultReason: reasonText,
              startFen: matchStartFen,
              pgn: pgnText,
              moves: finalMoves,
            }),
          });
          await refreshAccount();
        } catch {
          // ignore history sync error
        }
      }
      const awarded = outcome === 'win' ? 15 : outcome === 'draw' ? 8 : 3;
      setRewardBanner(`+${awarded} Launch Sparks earned!`);
    },
    [
      playerColor,
      matchBot,
      matchBoss,
      matchMode,
      matchVariant,
      matchStartFen,
      user,
      authToken,
      recordBotResult,
      refreshAccount,
    ]
  );

  const startMatchWithBot = useCallback(
    (bot: BotProfile, chosenSide?: 'white' | 'black' | 'random', bossStage?: BossStageProfile | null) => {
      epochRef.current += 1;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      playEngine.stop();

      const side = chosenSide || sideChoice;
      const color: 'w' | 'b' =
        side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : side === 'white' ? 'w' : 'b';

      const targetBoss = bossStage ?? null;
      const targetMode: 'classic' | 'boss' = targetBoss ? 'boss' : 'classic';
      const targetVariant: ChessVariantId = targetBoss ? targetBoss.variant : selectedVariant;
      const initFen = targetVariant === 'chess960' ? generateChess960Fen() : INITIAL_FEN;

      if (targetBoss) {
        setSelectedBoss(targetBoss);
      } else {
        setSelectedBot(bot);
      }
      setMatchMode(targetMode);
      setMatchBot(bot);
      setMatchBoss(targetBoss);
      setMatchVariant(targetVariant);
      setMatchStartFen(initFen);

      setPlayerColor(color);
      setOrientation(color === 'w' ? 'white' : 'black');
      setCurrentFen(initFen);
      setMoves([]);
      setChecksCount({ w: 0, b: 0 });
      setExplosionSquares([]);
      setLastMove(null);
      setLastMoveMeta({});
      setGameStatus('playing');
      setGameResult('*');
      setResultReason('');
      setBotQuote(
        targetBoss
          ? `Stage ${targetBoss.stage} Boss (${getVariantMeta(targetVariant).shortLabel}): ${targetBoss.tagline}`
          : `${getVariantMeta(targetVariant).shortLabel} Match started! ${bot.tagline} is ready.`
      );
      setBotThinking(false);
      setHintMoveUci(undefined);
      setRewardBanner(null);
      setSaveNotice(null);
      setPreviewIdx(null);
      setCompletedReplay(null);
      setReplayOpen(false);
      setPremoveResetKey((k) => k + 1);
      resultSubmittedRef.current = false;
    },
    [sideChoice, selectedVariant]
  );

  useEffect(() => {
    return () => {
      epochRef.current += 1;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      playEngine.stop();
    };
  }, []);

  // Bot turn execution (Stockfish WASM for Standard Chess, Variant Engine for Chess960/KOTH/3-Check/Atomic)
  useEffect(() => {
    if (gameStatus !== 'playing' || currentTurn !== botColor) return;
    const myEpoch = epochRef.current;
    setBotThinking(true);

    const runBotTurn = async () => {
      await new Promise<void>((resolve) => {
        timerRef.current = window.setTimeout(resolve, matchBot.moveDelayMs);
      });
      if (myEpoch !== epochRef.current) return;

      let chosenMove: { from: string; to: string; promotion?: string } | null = null;

      if (matchVariant === 'standard') {
        let chosenUci: string | null = null;
        if (moves.length === 0 && matchBot.openingLines.length > 0) {
          chosenUci =
            matchBot.openingLines[Math.floor(Math.random() * matchBot.openingLines.length)];
        } else {
          try {
            const depthCap =
              matchBot.elo <= 400
                ? 4
                : matchBot.elo <= 900
                  ? 6
                  : matchBot.elo <= 1300
                    ? 9
                    : matchBot.elo <= 1700
                      ? 11
                      : matchBot.elo <= 2000
                        ? 13
                        : 15;
            const res = await playEngine.getBestMoveForPlay(currentFen, {
              elo: matchBot.elo,
              timeMode: 'depth',
              depth: depthCap,
            });
            chosenUci = res?.bestMoveUci ?? null;
          } catch {
            chosenUci = null;
          }
        }
        if (chosenUci && chosenUci.length >= 4) {
          chosenMove = {
            from: chosenUci.slice(0, 2),
            to: chosenUci.slice(2, 4),
            promotion: chosenUci[4] || undefined,
          };
        }
      }

      if (myEpoch !== epochRef.current) return;

      let applied = chosenMove
        ? applyVariantMove(currentFen, chosenMove, matchVariant, {
            startFen: matchStartFen,
            checksCount,
          })
        : null;

      if (!applied) {
        const fallbackMove = pickVariantBotMove(currentFen, matchVariant, matchBot.elo, {
          startFen: matchStartFen,
          checksCount,
        });
        if (fallbackMove) {
          applied = applyVariantMove(currentFen, fallbackMove, matchVariant, {
            startFen: matchStartFen,
            checksCount,
          });
        }
      }

      setBotThinking(false);
      if (!applied || myEpoch !== epochRef.current) return;

      const isCastle = Boolean(applied.flags?.includes('k') || applied.flags?.includes('q'));
      playChessSound(
        applied.inCheck
          ? 'check'
          : isCastle
            ? 'castle'
            : applied.promotion
              ? 'promote'
              : applied.captured
                ? 'capture'
                : 'move',
        settings.soundEnabled,
        settings.soundVolume
      );

      if (applied.explodedSquares.length > 0) {
        setBotQuote('Boom! Atomic blast cleared adjacent pieces!');
      } else if (applied.inCheck) {
        setBotQuote('Check! Keep your king safe.');
      } else if (applied.captured) {
        setBotQuote('Nice exchange—let us see how the board opens up.');
      }

      const rec: BotMoveRecord = {
        san: applied.san,
        uci: applied.uci,
        from: applied.from,
        to: applied.to,
        promotion: applied.promotion,
        captured: applied.captured,
        flags: applied.flags,
        fen: applied.fen,
      };
      const nextMoves = [...moves, rec];
      setMoves(nextMoves);
      setCurrentFen(applied.fen);
      setChecksCount(applied.checksCount);
      setExplosionSquares(applied.explodedSquares);
      setLastMove([applied.from, applied.to]);
      setLastMoveMeta({
        isCapture: Boolean(applied.captured),
        isPromotion: Boolean(applied.promotion),
        isCastle,
      });
      setPreviewIdx(null);

      if (applied.gameOver && applied.result !== '*') {
        setGameStatus('ended');
        setGameResult(applied.result);
        setResultReason(applied.resultReason || 'Game over');
        void submitOutcome(applied.result, nextMoves, applied.resultReason || 'Game over');
      }
    };

    void runBotTurn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameStatus, currentTurn, botColor, currentFen, matchVariant]);

  const handlePlayerMove = (move: { from: string; to: string; promotion?: string }) => {
    if (gameStatus !== 'playing' || botThinking || currentTurn !== playerColor || previewIdx !== null) {
      return;
    }

    const applied = applyVariantMove(currentFen, move, matchVariant, {
      startFen: matchStartFen,
      checksCount,
    });
    if (!applied) return;

    const isCastle = Boolean(applied.flags?.includes('k') || applied.flags?.includes('q'));
    playChessSound(
      applied.inCheck
        ? 'check'
        : isCastle
          ? 'castle'
          : applied.promotion
            ? 'promote'
            : applied.captured
              ? 'capture'
              : 'move',
      settings.soundEnabled,
      settings.soundVolume
    );

    const rec: BotMoveRecord = {
      san: applied.san,
      uci: applied.uci,
      from: applied.from,
      to: applied.to,
      promotion: applied.promotion,
      captured: applied.captured,
      flags: applied.flags,
      fen: applied.fen,
    };
    const nextMoves = [...moves, rec];
    setMoves(nextMoves);
    setCurrentFen(applied.fen);
    setChecksCount(applied.checksCount);
    setExplosionSquares(applied.explodedSquares);
    setLastMove([applied.from, applied.to]);
    setLastMoveMeta({
      isCapture: Boolean(applied.captured),
      isPromotion: Boolean(applied.promotion),
      isCastle,
    });
    setHintMoveUci(undefined);
    setPreviewIdx(null);

    if (applied.gameOver && applied.result !== '*') {
      setGameStatus('ended');
      setGameResult(applied.result);
      setResultReason(applied.resultReason || 'Game over');
      setBotThinking(false);
      void submitOutcome(applied.result, nextMoves, applied.resultReason || 'Game over');
    }
  };

  const handleTakeback = () => {
    if (moves.length === 0) return;
    epochRef.current += 1;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setBotThinking(false);
    setGameStatus('playing');
    setGameResult('*');
    setResultReason('');
    setHintMoveUci(undefined);
    setExplosionSquares([]);
    setPremoveResetKey((k) => k + 1);

    let targetLen = moves.length - 1;
    while (targetLen > 0) {
      const fenAt = moves[targetLen - 1]?.fen || matchStartFen;
      if (parseFenState(fenAt).turn === playerColor) break;
      targetLen -= 1;
    }
    const checkFen = targetLen > 0 ? moves[targetLen - 1].fen : matchStartFen;
    if (parseFenState(checkFen).turn !== playerColor) return;
    const nextMoves = moves.slice(0, targetLen);
    const last = nextMoves[nextMoves.length - 1];
    setMoves(nextMoves);
    setCurrentFen(last ? last.fen : matchStartFen);
    setChecksCount({
      w: nextMoves.filter((m, idx) => idx % 2 === 0 && (m.san.includes('+') || m.san.includes('#'))).length,
      b: nextMoves.filter((m, idx) => idx % 2 === 1 && (m.san.includes('+') || m.san.includes('#'))).length,
    });
    setLastMove(last ? [last.from, last.to] : null);
    setLastMoveMeta({});
  };

  const handleHint = async () => {
    if (gameStatus !== 'playing' || botThinking || hintLoading) return;
    setHintLoading(true);
    try {
      if (matchVariant === 'standard') {
        const lines = await playEngine.evaluateOnce(currentFen, 11, 1);
        if (lines[0]?.pvUci[0]) {
          setHintMoveUci(lines[0].pvUci[0]);
          return;
        }
      }
      const fallback = pickVariantBotMove(currentFen, matchVariant, 2200, {
        startFen: matchStartFen,
        checksCount,
      });
      if (fallback) {
        setHintMoveUci(`${fallback.from}${fallback.to}${fallback.promotion ?? ''}`);
      }
    } finally {
      setHintLoading(false);
    }
  };

  const handleResign = () => {
    if (gameStatus !== 'playing') return;
    epochRef.current += 1;
    setBotThinking(false);
    const res: '1-0' | '0-1' = playerColor === 'w' ? '0-1' : '1-0';
    const reasonText = playerColor === 'w' ? 'White resigned' : 'Black resigned';
    setGameStatus('ended');
    setGameResult(res);
    setResultReason(reasonText);
    void submitOutcome(res, moves, reasonText);
  };

  const buildTree = (): MoveTree | null => {
    try {
      const whiteName = playerColor === 'w' ? user?.username || 'Player' : `${matchBot.name} (${matchBot.elo})`;
      const blackName = playerColor === 'b' ? user?.username || 'Player' : `${matchBot.name} (${matchBot.elo})`;
      let tree = createTreeFromFen(matchStartFen, {
        Event: matchBoss ? `Boss Gauntlet Stage ${matchBoss.stage}` : `Play Bots vs ${matchBot.name}`,
        Site: 'Chess Studio',
        White: whiteName,
        Black: blackName,
        Result: gameResult,
        ECO: opening.eco,
        Opening: opening.name,
      });
      let cursor = tree.rootId;
      for (const m of moves) {
        const added = addMoveToTree(tree, cursor, m.san);
        if (!added) break;
        tree = added.tree;
        cursor = added.node.id;
      }
      return tree;
    } catch {
      return null;
    }
  };

  const getCurrentPgn = (): string => {
    const t = buildTree();
    if (t) return exportTreeToPgn(t);
    const whiteName = playerColor === 'w' ? user?.username || 'Player' : `${matchBot.name} (${matchBot.elo})`;
    const blackName = playerColor === 'b' ? user?.username || 'Player' : `${matchBot.name} (${matchBot.elo})`;
    return buildSafePgnString(
      matchStartFen,
      whiteName,
      blackName,
      gameResult,
      matchBoss ? `Boss Gauntlet Stage ${matchBoss.stage}` : `Play Bots vs ${matchBot.name}`,
      matchVariant,
      moves
    );
  };

  const topIsBot = (orientation === 'white' && botColor === 'b') || (orientation === 'black' && botColor === 'w');

  const renderSeatBar = (isBotSeat: boolean, seatColor: 'w' | 'b') => {
    const isTurn = gameStatus === 'playing' && currentTurn === seatColor && previewIdx === null;
    const capturedList = seatColor === 'w' ? material.capturedByWhite : material.capturedByBlack;
    const adv =
      seatColor === 'w'
        ? material.whiteAdvantage > 0
          ? material.whiteAdvantage
          : 0
        : material.whiteAdvantage < 0
          ? Math.abs(material.whiteAdvantage)
          : 0;

    return (
      <div className="flex items-center justify-between gap-2 rounded-md border border-white/[0.08] bg-[#14171F] px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          {isBotSeat ? (
            <>
              <BotAvatarSvg variant={displayedOpponent.avatarVariant} accent={displayedOpponent.accentColor} className="h-6 w-6 shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate font-display text-xs font-bold text-zinc-100">{displayedOpponent.name}</span>
                  <span className="rounded bg-white/[0.07] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-300 tabular-nums">
                    {displayedOpponent.elo}
                  </span>
                  {botThinking && (
                    <span className="font-mono text-[10px] text-emerald-400 animate-pulse">thinking...</span>
                  )}
                </div>
              </div>
            </>
          ) : (
            <PlayerIdentityBadge
              username={user ? user.username : 'Guest Player'}
              role={user?.role}
              title={user?.title}
              flair={user?.flair}
              clanTag={user?.clanTag}
              rating={user ? user.rating : undefined}
              compact
            />
          )}

          {displayedVariant === 'three-check' && (
            <span className="rounded border border-rose-400/30 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-200 tabular-nums">
              Checks: {checksCount[seatColor]}/3
            </span>
          )}

          {capturedList.length > 0 && (
            <span className="hidden sm:inline-flex items-center gap-1 font-mono text-[11px] text-zinc-400">
              <span className="inline-flex items-center -space-x-1">
                {capturedList.map((p, idx) => (
                  <ChessPieceSvg
                    key={`${p.type}_${idx}`}
                    color={seatColor === 'w' ? 'b' : 'w'}
                    type={p.type}
                    className="h-3.5 w-3.5"
                  />
                ))}
              </span>
              {adv > 0 && <span className="font-semibold text-emerald-300">+{adv}</span>}
            </span>
          )}
        </div>
        {isTurn && (
          <span className="rounded bg-emerald-500/15 border border-emerald-400/30 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
            Turn
          </span>
        )}
      </div>
    );
  };

  const defeatedSet = new Set(user?.defeatedBots || []);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden bg-[#0D0F14]">
      {/* Left/Center Stage: Board + Bot Speech Bubble */}
      <div className="flex w-full shrink-0 flex-col p-2.5 sm:p-4 lg:min-h-0 lg:flex-1 lg:overflow-hidden">
        <div className="mx-auto flex w-full max-w-[880px] flex-col lg:min-h-0 lg:flex-1">
          {/* Bot Quote Strip */}
          <div className="mb-2 flex flex-wrap items-center gap-2.5 rounded-lg border border-white/[0.08] bg-[#14171F] px-3 py-2">
            <BotAvatarSvg variant={displayedOpponent.avatarVariant} accent={displayedOpponent.accentColor} className="h-9 w-9 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-display text-xs font-bold text-zinc-100">{displayedOpponent.name}</span>
                <span className="text-[11px] text-zinc-400">{displayedOpponent.title}</span>
                {displayedVariant !== 'standard' && (
                  <span className="rounded border border-teal-400/30 bg-teal-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-teal-200">
                    {getVariantMeta(displayedVariant).shortLabel}
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-300 leading-snug line-clamp-2">&ldquo;{botQuote}&rdquo;</p>
            </div>
            {rewardBanner && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-400/35 bg-amber-500/15 px-2 py-1 text-[11px] font-semibold text-amber-200">
                <Sparkles className="h-3 w-3" />
                {rewardBanner}
              </span>
            )}
          </div>

          <div className="w-full shrink-0 lg:min-h-0 lg:flex-1">
            <FittedBoardFrame
              topSlot={renderSeatBar(topIsBot, orientation === 'white' ? 'b' : 'w')}
              bottomSlot={
                <div className="space-y-1.5">
                  {renderSeatBar(!topIsBot, orientation === 'white' ? 'w' : 'b')}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-white/[0.08] bg-[#14171F] px-2.5 py-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          rosterMode === 'boss'
                            ? startMatchWithBot(selectedBoss, undefined, selectedBoss)
                            : startMatchWithBot(selectedBot)
                        }
                        className="flex h-7 items-center gap-1 rounded bg-emerald-500 px-2.5 text-xs font-semibold text-[#09120D] hover:bg-emerald-400"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>{gameStatus === 'idle' ? 'Start Match' : 'Rematch'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={moves.length === 0}
                        onClick={handleTakeback}
                        className="flex h-7 items-center gap-1 rounded border border-white/10 bg-[#1B1F2A] px-2 text-xs text-zinc-200 hover:bg-[#232836] disabled:opacity-40"
                      >
                        <Undo2 className="h-3.5 w-3.5" />
                        <span>Takeback</span>
                      </button>
                      <button
                        type="button"
                        disabled={gameStatus !== 'playing' || botThinking || hintLoading}
                        onClick={() => void handleHint()}
                        className="flex h-7 items-center gap-1 rounded border border-white/10 bg-[#1B1F2A] px-2 text-xs text-zinc-200 hover:bg-[#232836] disabled:opacity-40"
                      >
                        <Lightbulb className="h-3.5 w-3.5 text-amber-400" />
                        <span>{hintLoading ? 'Thinking...' : 'Hint'}</span>
                      </button>
                      {gameStatus === 'playing' && (
                        <button
                          type="button"
                          onClick={handleResign}
                          className="flex h-7 items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 px-2 text-xs text-rose-200 hover:bg-rose-500/20"
                        >
                          <span>Resign</span>
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
                        className="flex h-7 items-center gap-1 rounded border border-white/10 bg-[#1B1F2A] px-2 text-xs text-zinc-300 hover:bg-[#232836]"
                      >
                        <FlipVertical2 className="h-3.5 w-3.5" />
                      </button>
                      <BoardThemeQuickButton settings={settings} onUpdateSettings={onUpdateSettings} compact />
                    </div>
                  </div>
                </div>
              }
              boardSlot={
                <ChessBoardStage
                  fen={displayFen}
                  orientation={orientation}
                  variant={displayedVariant}
                  startFen={matchStartFen}
                  explosionSquares={previewIdx === null ? explosionSquares : undefined}
                  lastMove={previewIdx === null ? lastMove : previewIdx >= 0 ? [moves[previewIdx].from, moves[previewIdx].to] : null}
                  lastMoveMeta={previewIdx === null ? lastMoveMeta : undefined}
                  bestMoveUci={hintMoveUci}
                  showBestMoveArrow={Boolean(hintMoveUci)}
                  boardTheme={settings.boardTheme}
                  pieceTheme={settings.pieceTheme}
                  waterRippleEnabled={settings.waterRippleEnabled}
                  rippleAccent={settings.rippleAccent}
                  showCoordinates={settings.showCoordinates}
                  interactive={gameStatus === 'playing' && previewIdx === null}
                  allowedTurnColor={playerColor === 'w' ? 'white' : 'black'}
                  premovesEnabled={settings.premovesEnabled}
                  allowPremove={gameStatus === 'playing' && previewIdx === null}
                  autoQueen={settings.autoQueen}
                  animationSpeed={settings.animationSpeed}
                  moveInputMode={settings.moveInputMode}
                  showLegalMoves={settings.showLegalMoves}
                  highlightLastMove={settings.highlightLastMove}
                  premoveResetKey={premoveResetKey}
                  onMove={handlePlayerMove}
                />
              }
            />
          </div>
        </div>
      </div>

      {/* Right Panel: Classic Bots (with Variants) & 10-Stage Boss Gauntlet */}
      <aside className="flex w-full shrink-0 flex-col border-t lg:h-full lg:w-[400px] xl:w-[430px] lg:border-t-0 lg:border-l border-white/[0.08] bg-[#12151C] lg:overflow-hidden">
        <div className="border-b border-white/[0.08] px-4 py-3 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-emerald-400" />
              <h2 className="font-display text-sm font-bold text-zinc-100">Bots &amp; Boss Gauntlet</h2>
            </div>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              {rosterMode === 'boss'
                ? `Boss Gauntlet · ${bossCleared}/${BOSS_GAUNTLET_STAGES.length} stages cleared`
                : `Stockfish & Variants · ${defeatedSet.size}/${CHESS_BOTS.length} bots defeated`}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenLocker}
            className="rounded border border-white/10 bg-[#1B1F2A] px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:border-emerald-400/40"
          >
            Locker
          </button>
        </div>

        {/* Mode Switcher: Classic Bots vs 10-Stage Boss Gauntlet */}
        <div className="grid grid-cols-2 gap-1 border-b border-white/[0.08] bg-[#0D0F14] p-2">
          <button
            type="button"
            onClick={() => {
              setRosterMode('classic');
              if (gameStatus === 'idle') setBotQuote(selectedBot.description);
            }}
            className={`flex h-8 items-center justify-center gap-1.5 rounded text-xs font-semibold transition-colors ${
              rosterMode === 'classic'
                ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-400/35'
                : 'text-zinc-400 hover:bg-white/[0.04]'
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            <span>Classic Bots</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRosterMode('boss');
              if (gameStatus === 'idle') setBotQuote(selectedBoss.description);
            }}
            className={`flex h-8 items-center justify-center gap-1.5 rounded text-xs font-semibold transition-colors ${
              rosterMode === 'boss'
                ? 'bg-amber-500/15 text-amber-200 border border-amber-400/35'
                : 'text-zinc-400 hover:bg-white/[0.04]'
            }`}
          >
            <Crown className="h-3.5 w-3.5" />
            <span>Boss Gauntlet (10)</span>
          </button>
        </div>

        {/* Game Over Card */}
        {gameStatus === 'ended' && (
          <div className="mx-3 mt-3 rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="font-display text-sm font-bold text-zinc-100">{resultReason}</div>
              <span className="font-mono text-xs font-bold text-emerald-300">{gameResult}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  matchBoss
                    ? startMatchWithBot(matchBoss, undefined, matchBoss)
                    : startMatchWithBot(matchBot)
                }
                className="flex items-center gap-1 rounded bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-[#09120D] hover:bg-emerald-400"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Play Again</span>
              </button>
              {completedReplay && (
                <button
                  type="button"
                  onClick={() => setReplayOpen(true)}
                  className="flex items-center gap-1 rounded border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
                >
                  <PlaySquare className="h-3 w-3" />
                  <span>Replay &amp; AI Blunder</span>
                </button>
              )}
              {matchVariant === 'standard' && (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenInReview(getCurrentPgn())}
                    className="flex items-center gap-1 rounded border border-white/15 bg-[#191D26] px-2.5 py-1 text-xs text-zinc-200 hover:bg-[#222836]"
                  >
                    <Award className="h-3 w-3 text-emerald-400" />
                    <span>Game Review</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenInAnalysis(getCurrentPgn(), `vs ${matchBot.name}`)}
                    className="flex items-center gap-1 rounded border border-white/15 bg-[#191D26] px-2.5 py-1 text-xs text-zinc-200 hover:bg-[#222836]"
                  >
                    <Microscope className="h-3 w-3 text-sky-400" />
                    <span>Analyze</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const t = buildTree();
                      if (t) void onSaveToLibrary(t).then(() => setSaveNotice('Saved to Library!'));
                    }}
                    className="flex items-center gap-1 rounded border border-white/15 bg-[#191D26] px-2.5 py-1 text-xs text-zinc-200 hover:bg-[#222836]"
                  >
                    <Save className="h-3 w-3" />
                    <span>{saveNotice ? 'Saved' : 'Save'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Guest prompt for bot badges & sparks */}
        {!user && (
          <div className="mx-3 mt-3 flex items-center justify-between gap-2 rounded-md border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-[11px]">
            <span className="text-emerald-100">Sign up free to unlock Boss rewards &amp; Event Sparks</span>
            <button
              type="button"
              onClick={() => openAuthModal('register')}
              className="shrink-0 rounded bg-emerald-500 px-2 py-1 font-semibold text-[#09120D] hover:bg-emerald-400"
            >
              Sign Up
            </button>
          </div>
        )}

        {/* Color + Variant + Start CTA */}
        <div className="border-b border-white/[0.08] p-3 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-400">Your Color</span>
            <div className="grid grid-cols-3 gap-1 rounded bg-[#0A0B0E] p-1">
              {(['white', 'random', 'black'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSideChoice(s)}
                  className={`rounded px-2.5 py-1 text-[11px] font-semibold capitalize transition-colors ${
                    sideChoice === s ? 'bg-emerald-500 text-[#09120D]' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {rosterMode === 'classic' && (
            <div className="space-y-1">
              <span className="block text-[11px] text-zinc-400">Game Rules / Variant</span>
              <div className="grid grid-cols-5 gap-1">
                {CHESS_VARIANTS.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVariant(v.id)}
                    title={v.description}
                    className={`rounded border px-1.5 py-1 text-[10px] font-semibold transition-colors ${
                      selectedVariant === v.id
                        ? 'border-teal-400/50 bg-teal-500/15 text-teal-200'
                        : 'border-white/10 bg-[#0A0B0E] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {v.shortLabel}
                  </button>
                ))}
              </div>
            </div>
          )}

          {rosterMode === 'classic' ? (
            <button
              type="button"
              onClick={() => startMatchWithBot(selectedBot)}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 text-xs font-bold text-[#09120D] shadow-lg shadow-emerald-500/15 hover:bg-emerald-400"
            >
              <Swords className="h-4 w-4" />
              <span>
                Play {selectedBot.name} ({selectedBot.elo}) · {getVariantMeta(selectedVariant).shortLabel}
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={user?.role !== 'owner' && selectedBoss.stage > bossCleared + 1}
              onClick={() => startMatchWithBot(selectedBoss, undefined, selectedBoss)}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-amber-500 text-xs font-bold text-[#140E04] shadow-lg shadow-amber-500/15 hover:bg-amber-400 disabled:opacity-40"
            >
              <Flame className="h-4 w-4" />
              <span>
                {user?.role !== 'owner' && selectedBoss.stage > bossCleared + 1
                  ? `Clear Stage ${bossCleared + 1} First`
                  : `Challenge Boss ${selectedBoss.stage}: ${selectedBoss.name}`}
              </span>
            </button>
          )}
        </div>

        {/* Progression Track Header */}
        <div className="p-3 border-b border-white/[0.08] bg-black/20">
          {rosterMode === 'boss' ? (
            <>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-display font-bold text-amber-200 flex items-center gap-1.5">
                  <Crown className="h-4 w-4 text-amber-400" />
                  10-Stage Boss Gauntlet
                </span>
                <span className="font-mono text-[11px] font-bold text-amber-300">
                  {bossCleared} / {BOSS_GAUNTLET_STAGES.length} Cleared
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 via-orange-500 to-rose-400 transition-all duration-500"
                  style={{ width: `${Math.round((bossCleared / BOSS_GAUNTLET_STAGES.length) * 100)}%` }}
                />
              </div>
              <p className="text-[10px] text-zinc-400 mt-1.5">
                Clear stages in order (400–2400 ELO) across Variants to unlock exclusive Boss Flairs &amp; Boards!
              </p>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-display font-bold text-zinc-200 flex items-center gap-1.5">
                  <Award className="h-4 w-4 text-amber-400" />
                  Bot Roster (250 – 2600 ELO)
                </span>
                <span className="font-mono text-[11px] font-bold text-amber-300">
                  {defeatedSet.size} / {CHESS_BOTS.length} Defeated
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 via-amber-500 to-amber-400 transition-all duration-500"
                  style={{ width: `${Math.round((defeatedSet.size / CHESS_BOTS.length) * 100)}%` }}
                />
              </div>
              <p className="text-[10px] text-zinc-400 mt-1.5">
                Defeat bots in Standard or any Variant to earn Event Sparks &amp; save Replays!
              </p>
            </>
          )}
        </div>

        {/* List: Classic Bots or 10 Boss Stages */}
        <div className="p-3 space-y-2 lg:flex-1 lg:overflow-y-auto">
          {rosterMode === 'boss'
            ? BOSS_GAUNTLET_STAGES.map((stage) => {
                const active = selectedBoss.id === stage.id;
                const cleared = stage.stage <= bossCleared;
                const unlocked = user?.role === 'owner' || stage.stage <= bossCleared + 1;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => {
                      setSelectedBoss(stage);
                      if (gameStatus === 'idle') {
                        setBotQuote(stage.description);
                      }
                    }}
                    className={`flex w-full items-start gap-3 rounded-lg border p-2.5 text-left transition-all ${
                      active
                        ? 'border-amber-400/55 bg-amber-500/10'
                        : unlocked
                          ? 'border-white/[0.08] bg-[#0E1118] hover:border-white/20'
                          : 'border-white/[0.04] bg-[#0A0C10] opacity-60'
                    }`}
                  >
                    <BotAvatarSvg variant={stage.avatarVariant} accent={stage.accentColor} className="h-11 w-11 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                            S{stage.stage}
                          </span>
                          <span className="truncate font-display text-xs font-bold text-zinc-100">{stage.name}</span>
                          {cleared ? (
                            <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                              <CheckCircle2 className="h-2.5 w-2.5" />
                              Cleared
                            </span>
                          ) : !unlocked ? (
                            <Lock className="h-3 w-3 shrink-0 text-zinc-500" />
                          ) : null}
                        </div>
                        <span className="rounded bg-[#1B1F2A] px-1.5 py-0.5 font-mono text-[11px] font-bold text-zinc-200 tabular-nums">
                          {stage.elo}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className="rounded border border-teal-400/25 bg-teal-500/10 px-1.5 py-0.5 font-semibold text-teal-200">
                          {getVariantMeta(stage.variant).shortLabel}
                        </span>
                        <span className="text-amber-300 font-semibold">+{stage.rewardSparks} Sparks</span>
                        {stage.rewardLabel && (
                          <span className="text-purple-300 font-semibold">· {stage.rewardLabel}</span>
                        )}
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-zinc-500">{stage.description}</p>
                    </div>
                    {active && <Check className="h-4 w-4 shrink-0 text-amber-400 mt-1" />}
                  </button>
                );
              })
            : CHESS_BOTS.map((bot) => {
                const active = selectedBot.id === bot.id;
                const defeated = defeatedSet.has(bot.id);
                return (
                  <button
                    key={bot.id}
                    type="button"
                    onClick={() => {
                      setSelectedBot(bot);
                      if (gameStatus === 'idle') {
                        setBotQuote(bot.description);
                      }
                    }}
                    className={`flex w-full items-start gap-3 rounded-lg border p-2.5 text-left transition-all ${
                      active
                        ? 'border-emerald-400/50 bg-emerald-500/10'
                        : 'border-white/[0.07] bg-[#0E1118] hover:border-white/20'
                    }`}
                  >
                    <BotAvatarSvg variant={bot.avatarVariant} accent={bot.accentColor} className="h-11 w-11 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="truncate font-display text-xs font-bold text-zinc-100">{bot.name}</span>
                          {defeated && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                              <CheckCircle2 className="h-2.5 w-2.5" />
                              Defeated
                            </span>
                          )}
                        </div>
                        <span className="rounded bg-[#1B1F2A] px-1.5 py-0.5 font-mono text-[11px] font-bold text-zinc-200 tabular-nums">
                          {bot.elo}
                        </span>
                      </div>
                      <div className="text-[11px] font-medium text-zinc-400">{bot.title} · {bot.playStyle}</div>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-zinc-500">{bot.description}</p>
                    </div>
                    {active && <Check className="h-4 w-4 shrink-0 text-emerald-400 mt-1" />}
                  </button>
                );
              })}

          {moves.length > 0 && (
            <div className="mt-3 rounded-lg border border-white/[0.08] bg-[#0D0F14] p-2.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span className="font-semibold text-zinc-200">Move History</span>
                <span className="truncate max-w-[180px]">{opening.eco} · {opening.name}</span>
              </div>
              <div className="flex flex-wrap gap-1 font-mono text-[11px]">
                {moves.map((m, idx) => (
                  <button
                    key={`${m.uci}_${idx}`}
                    type="button"
                    onClick={() => setPreviewIdx(idx === moves.length - 1 ? null : idx)}
                    className={`rounded px-1.5 py-0.5 ${
                      (previewIdx === null && idx === moves.length - 1) || previewIdx === idx
                        ? 'bg-emerald-500/20 text-emerald-200'
                        : 'text-zinc-300 hover:bg-white/[0.06]'
                    }`}
                  >
                    {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
                    {m.san}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>

      {replayOpen && completedReplay && (
        <MatchReplayModal
          match={completedReplay}
          settings={settings}
          onClose={() => setReplayOpen(false)}
          onOpenInAnalysis={onOpenInAnalysis}
        />
      )}
    </div>
  );
};
