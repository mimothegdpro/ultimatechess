import { Chess } from 'chess.js';
import type { EngineConfig, EngineLine } from '../types/chess';
import { isLegalFen, uciLineToSan } from '../utils/chessTree';
import { formatScoreText } from '../utils/moveClassifier';

export type EngineBackendMode = 'uninitialized' | 'wasm' | 'asmjs' | 'js-fallback';

export const DEFAULT_ENGINE_CONFIG: EngineConfig = {
  id: 'stockfish-19-wasm',
  name: 'Stockfish 19 Web Worker',
  hashMb: 32,
  multiPv: 3,
  depthLimit: 18,
  limitStrength: false,
  uciElo: 2000,
  skillLevel: 20,
  showBestMoveArrow: true,
  showThreatArrow: false,
  autoAnalyze: true,
};

export interface PlayMoveOptions {
  elo: number | 'max';
  timeMode: 'clock' | 'movetime' | 'depth' | 'unlimited';
  wtimeMs?: number;
  btimeMs?: number;
  wincMs?: number;
  bincMs?: number;
  moveTimeMs?: number;
  depth?: number;
  moveOverheadMs?: number;
  hashMb?: number;
}

export interface PlayMoveResult {
  bestMoveUci: string;
  lines: EngineLine[];
  depth: number;
  scoreCp: number | null;
  scoreMate: number | null;
  scoreText: string;
}

interface ParsedUciInfo {
  multipv: number;
  depth: number;
  seldepth: number;
  nodes: number;
  nps: number;
  scoreCp: number | null;
  scoreMate: number | null;
  pvUci: string[];
  bound?: 'upperbound' | 'lowerbound';
}

const PIECE_VALUES: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

function evaluatePositionHeuristic(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -9999 : 9999;
  }
  if (chess.isDraw()) return 0;
  const board = chess.board();
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq) continue;
      const base = PIECE_VALUES[sq.type] ?? 0;
      const centerBonus = (r >= 2 && r <= 5 && c >= 2 && c <= 5 ? 12 : 0);
      const val = base + centerBonus;
      score += sq.color === 'w' ? val : -val;
    }
  }
  return score;
}

function searchEmergencyMinimax(chess: Chess, depth: number): { bestUci: string; scoreCp: number } {
  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) {
    return { bestUci: '', scoreCp: evaluatePositionHeuristic(chess) };
  }
  const maximizing = chess.turn() === 'w';
  let bestMove = moves[0];
  let bestScore = maximizing ? -Infinity : Infinity;

  const alphaBeta = (d: number, alpha: number, beta: number, isMax: boolean): number => {
    if (d <= 0 || chess.isGameOver()) {
      return evaluatePositionHeuristic(chess);
    }
    const legal = chess.moves({ verbose: true });
    if (isMax) {
      let val = -Infinity;
      for (const mv of legal) {
        chess.move(mv);
        val = Math.max(val, alphaBeta(d - 1, alpha, beta, false));
        chess.undo();
        alpha = Math.max(alpha, val);
        if (alpha >= beta) break;
      }
      return val;
    } else {
      let val = Infinity;
      for (const mv of legal) {
        chess.move(mv);
        val = Math.min(val, alphaBeta(d - 1, alpha, beta, true));
        chess.undo();
        beta = Math.min(beta, val);
        if (alpha >= beta) break;
      }
      return val;
    }
  };

  for (const mv of moves) {
    chess.move(mv);
    const val = alphaBeta(Math.max(0, depth - 1), -Infinity, Infinity, !maximizing);
    chess.undo();
    if (maximizing ? val > bestScore : val < bestScore) {
      bestScore = val;
      bestMove = mv;
    }
  }

  return {
    bestUci: `${bestMove.from}${bestMove.to}${bestMove.promotion ?? ''}`,
    scoreCp: Math.round(bestScore),
  };
}

function parseUciInfoLine(line: string, turn: 'w' | 'b'): ParsedUciInfo | null {
  if (!line.startsWith('info ')) return null;
  if (!line.includes(' score ')) return null;
  const tokens = line.split(/\s+/);

  let depth = 0;
  let seldepth = 0;
  let multipv = 1;
  let nodes = 0;
  let nps = 0;
  let scoreCp: number | null = null;
  let scoreMate: number | null = null;
  let pvUci: string[] = [];
  let bound: 'upperbound' | 'lowerbound' | undefined;

  for (let i = 1; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === 'depth' && tokens[i + 1]) {
      depth = Number(tokens[++i]) || 0;
    } else if (t === 'seldepth' && tokens[i + 1]) {
      seldepth = Number(tokens[++i]) || 0;
    } else if (t === 'multipv' && tokens[i + 1]) {
      multipv = Number(tokens[++i]) || 1;
    } else if (t === 'nodes' && tokens[i + 1]) {
      nodes = Number(tokens[++i]) || 0;
    } else if (t === 'nps' && tokens[i + 1]) {
      nps = Number(tokens[++i]) || 0;
    } else if (t === 'score') {
      const kind = tokens[++i];
      const rawVal = Number(tokens[++i]);
      const sign = turn === 'w' ? 1 : -1;
      if (kind === 'cp' && !Number.isNaN(rawVal)) {
        scoreCp = rawVal * sign;
      } else if (kind === 'mate' && !Number.isNaN(rawVal)) {
        scoreMate = rawVal * sign;
      }
      if (tokens[i + 1] === 'upperbound' || tokens[i + 1] === 'lowerbound') {
        bound = tokens[++i] as 'upperbound' | 'lowerbound';
      }
    } else if (t === 'pv') {
      pvUci = tokens.slice(i + 1).filter(Boolean);
      break;
    }
  }

  if (depth === 0 || pvUci.length === 0) return null;
  return { multipv, depth, seldepth, nodes, nps, scoreCp, scoreMate, pvUci, bound };
}

function pickSubOptimalMoveForLowElo(
  lines: EngineLine[],
  fallbackMove: string,
  elo: number,
  turn: 'w' | 'b',
  fen: string
): string {
  // Blunder / random move probability:
  // For bots under 1000 ELO (e.g. 250, 800), pick random legal move ~45% of the time.
  // For 1200 ELO (Sofia), pick random/suboptimal move ~25% of the time.
  const randomMoveProb = elo <= 350 ? 0.45 : elo <= 950 ? 0.42 : elo <= 1300 ? 0.25 : 0.12;

  if (Math.random() < randomMoveProb) {
    try {
      const legal = new Chess(fen).moves({ verbose: true });
      if (legal.length > 0) {
        const pick = legal[Math.floor(Math.random() * legal.length)];
        return `${pick.from}${pick.to}${pick.promotion ?? ''}`;
      }
    } catch {
      // fall through
    }
  }

  if (lines.length === 0) return fallbackMove;
  const top = lines[0];
  if (lines.length === 1) return top.pvUci[0] || fallbackMove;

  const sideEval = (line: EngineLine): number => {
    const sign = turn === 'w' ? 1 : -1;
    if (line.scoreMate !== null) {
      const m = line.scoreMate * sign;
      return m > 0 ? 10000 - m * 20 : -10000 - m * 20;
    }
    return (line.scoreCp ?? 0) * sign;
  };

  const bestScore = sideEval(top);
  const clamped = Math.max(250, Math.min(1319, elo));
  const weakness = (1320 - clamped) / 1070; // 1.0 at 250 Elo, 0.0 at 1320 Elo
  const blunderChance = 0.08 + weakness * 0.58;

  if (Math.random() > blunderChance) {
    return top.pvUci[0] || fallbackMove;
  }

  const maxDrop = 130 + weakness * 620;
  const candidates = lines.filter((l) => {
    const drop = bestScore - sideEval(l);
    return l.pvUci[0] && drop <= maxDrop;
  });

  if (candidates.length <= 1) {
    return top.pvUci[0] || fallbackMove;
  }

  const idx = Math.min(
    candidates.length - 1,
    Math.floor(Math.pow(Math.random(), Math.max(0.45, 1.65 - weakness * 1.1)) * candidates.length)
  );
  return candidates[idx].pvUci[0] || fallbackMove;
}

export class StockfishWorkerClient {
  private worker: Worker | null = null;
  private readyPromise: Promise<void> | null = null;
  private engineName = 'Stockfish 19';
  private backendMode: EngineBackendMode = 'uninitialized';
  private preferAsm = false;
  private activeFen = '';
  private activeTurn: 'w' | 'b' = 'w';
  private lineMap = new Map<number, EngineLine>();
  private searchSerial = 0;
  private onUpdateCallback: ((lines: EngineLine[], bestMove?: string) => void) | null = null;
  private onBestMoveResolve: ((result: { lines: EngineLine[]; bestMove?: string }) => void) | null = null;
  private isSearching = false;
  private stopSent = false;
  private pendingStart: (() => void) | null = null;
  private stopWatchdogTimer: number | null = null;
  private lastConfigSignature = '';

  public getBackendMode(): EngineBackendMode {
    return this.backendMode;
  }

  public getEngineName(): string {
    return this.engineName;
  }

  public setPreferAsm(prefer: boolean): void {
    if (this.preferAsm === prefer) return;
    this.preferAsm = prefer;
    this.destroy();
  }

  private clearStopWatchdog(): void {
    if (this.stopWatchdogTimer !== null) {
      window.clearTimeout(this.stopWatchdogTimer);
      this.stopWatchdogTimer = null;
    }
  }

  private spawnWorkerAttempt(
    scriptUrl: string,
    mode: 'wasm' | 'asmjs',
    timeoutMs: number,
    viaBlobWrapper = false
  ): Promise<Worker> {
    return new Promise<Worker>((resolve, reject) => {
      let worker: Worker | null = null;
      let blobUrl: string | null = null;
      let settled = false;
      let uciOk = false;

      const cleanupFailure = (err: Error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        if (blobUrl) URL.revokeObjectURL(blobUrl);
        if (worker) {
          worker.onmessage = null;
          worker.onerror = null;
          try {
            worker.terminate();
          } catch {
            // ignore
          }
        }
        reject(err);
      };

      const timer = window.setTimeout(() => {
        cleanupFailure(new Error(`${mode.toUpperCase()} worker timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      try {
        if (viaBlobWrapper) {
          const absUrl = new URL(scriptUrl, window.location.origin).toString();
          const blob = new Blob([`importScripts(${JSON.stringify(absUrl)});`], {
            type: 'application/javascript',
          });
          blobUrl = URL.createObjectURL(blob);
          worker = new Worker(blobUrl);
        } else {
          worker = new Worker(scriptUrl);
        }

        worker.onmessage = (event: MessageEvent<unknown>) => {
          const msg = typeof event.data === 'string' ? event.data.trim() : '';
          if (!msg) return;

          if (msg.startsWith('id name ')) {
            this.engineName = msg.slice('id name '.length).trim();
          } else if (msg === 'uciok') {
            uciOk = true;
            worker?.postMessage('isready');
          } else if (msg === 'readyok') {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            if (blobUrl) URL.revokeObjectURL(blobUrl);
            this.backendMode = mode;
            resolve(worker!);
          }
        };

        worker.onerror = (err) => {
          cleanupFailure(new Error(err.message || `${mode.toUpperCase()} worker error`));
        };

        worker.postMessage('uci');
      } catch (err) {
        cleanupFailure(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  private attachRuntimeHandlers(worker: Worker): void {
    worker.onmessage = (event: MessageEvent<unknown>) => {
      const msg = typeof event.data === 'string' ? event.data.trim() : '';
      if (!msg) return;

      if (msg.startsWith('id name ')) {
        this.engineName = msg.slice('id name '.length).trim();
      } else if (msg.startsWith('info ')) {
        this.handleInfo(msg);
      } else if (msg.startsWith('bestmove ')) {
        this.handleBestMove(msg);
      }
    };

    worker.onerror = (err) => {
      console.warn('Stockfish worker runtime error:', err.message || err);
      // Force clean restart on next call
      this.isSearching = false;
      this.stopSent = false;
      this.clearStopWatchdog();
      if (this.onBestMoveResolve) {
        const resolver = this.onBestMoveResolve;
        this.onBestMoveResolve = null;
        resolver({ lines: Array.from(this.lineMap.values()) });
      }
      this.destroy();
    };
  }

  public async init(): Promise<string> {
    if (this.worker && (this.backendMode === 'wasm' || this.backendMode === 'asmjs')) {
      return this.engineName;
    }

    if (this.readyPromise) {
      await this.readyPromise;
      return this.engineName;
    }

    this.readyPromise = (async () => {
      const wasmHash = encodeURIComponent(
        typeof window !== 'undefined'
          ? `${window.location.origin}/stockfish/stockfish-19-lite-single.wasm`
          : '/stockfish/stockfish-19-lite-single.wasm'
      );

      const attempts: Array<{ url: string; mode: 'wasm' | 'asmjs'; timeout: number; blob: boolean }> =
        this.preferAsm
          ? [
              { url: '/stockfish/stockfish-19-asm.js', mode: 'asmjs', timeout: 10000, blob: false },
              { url: '/stockfish/stockfish-19-asm.js', mode: 'asmjs', timeout: 10000, blob: true },
              {
                url: `/stockfish/stockfish-19-lite-single.js#${wasmHash}`,
                mode: 'wasm',
                timeout: 6500,
                blob: false,
              },
            ]
          : [
              {
                url: `/stockfish/stockfish-19-lite-single.js#${wasmHash}`,
                mode: 'wasm',
                timeout: 6000,
                blob: false,
              },
              { url: '/stockfish/stockfish-19-asm.js', mode: 'asmjs', timeout: 10000, blob: false },
              { url: '/stockfish/stockfish-19-asm.js', mode: 'asmjs', timeout: 10000, blob: true },
            ];

      let lastErr: unknown = null;
      for (const attempt of attempts) {
        try {
          const worker = await this.spawnWorkerAttempt(
            attempt.url,
            attempt.mode,
            attempt.timeout,
            attempt.blob
          );
          this.worker = worker;
          this.lastConfigSignature = '';
          this.attachRuntimeHandlers(worker);
          return;
        } catch (err) {
          lastErr = err;
        }
      }

      // Neither WASM nor ASM.js Web Worker could boot -> fall back gracefully to in-thread JS minimax
      this.backendMode = 'js-fallback';
      this.engineName = 'Stockfish Fallback Engine';
      console.warn('Web Worker Stockfish unavailable, using JS fallback:', lastErr);
    })().catch((err) => {
      this.readyPromise = null;
      throw err;
    });

    await this.readyPromise;
    return this.engineName;
  }

  private handleInfo(line: string): void {
    if (!this.activeFen) return;
    const parsed = parseUciInfoLine(line, this.activeTurn);
    if (!parsed) return;

    const existing = this.lineMap.get(parsed.multipv);
    if (parsed.bound && existing && existing.depth >= parsed.depth) {
      return;
    }

    const pvSan = uciLineToSan(this.activeFen, parsed.pvUci.slice(0, 12));
    const scoreText = formatScoreText(parsed.scoreCp, parsed.scoreMate);

    this.lineMap.set(parsed.multipv, {
      multipv: parsed.multipv,
      depth: parsed.depth,
      seldepth: parsed.seldepth,
      nodes: parsed.nodes,
      nps: parsed.nps,
      scoreCp: parsed.scoreCp,
      scoreMate: parsed.scoreMate,
      scoreText,
      pvUci: parsed.pvUci,
      pvSan,
    });

    const sorted = Array.from(this.lineMap.values()).sort((a, b) => a.multipv - b.multipv);
    if (this.onUpdateCallback) {
      this.onUpdateCallback(sorted);
    }
  }

  private handleBestMove(line: string): void {
    this.isSearching = false;
    this.stopSent = false;
    this.clearStopWatchdog();
    const parts = line.split(/\s+/);
    const bestMove = parts[1] && parts[1] !== '(none)' ? parts[1] : undefined;
    const sorted = Array.from(this.lineMap.values()).sort((a, b) => a.multipv - b.multipv);

    if (this.pendingStart) {
      const next = this.pendingStart;
      this.pendingStart = null;
      next();
      return;
    }

    if (this.onUpdateCallback) {
      this.onUpdateCallback(sorted, bestMove);
    }

    if (this.onBestMoveResolve) {
      const resolver = this.onBestMoveResolve;
      this.onBestMoveResolve = null;
      resolver({ lines: sorted, bestMove });
    }
  }

  private applyOptions(config: EngineConfig, moveOverheadMs = 10): void {
    if (!this.worker) return;
    const clampedOverhead = Math.max(0, Math.min(5000, moveOverheadMs));
    const sig = `${config.hashMb}|${config.multiPv}|${config.skillLevel}|${config.limitStrength}|${config.uciElo}|${clampedOverhead}`;
    if (sig === this.lastConfigSignature) return;
    this.lastConfigSignature = sig;

    this.worker.postMessage(`setoption name Hash value ${Math.max(8, Math.min(256, config.hashMb))}`);
    this.worker.postMessage(`setoption name MultiPV value ${Math.max(1, Math.min(5, config.multiPv))}`);
    this.worker.postMessage(`setoption name Move Overhead value ${clampedOverhead}`);
    this.worker.postMessage(`setoption name Skill Level value ${Math.max(0, Math.min(20, config.skillLevel))}`);
    this.worker.postMessage(`setoption name UCI_LimitStrength value ${config.limitStrength ? 'true' : 'false'}`);
    if (config.limitStrength) {
      this.worker.postMessage(`setoption name UCI_Elo value ${Math.max(1320, Math.min(3190, config.uciElo))}`);
    }
  }

  private scheduleSearchStart(startFn: () => void): void {
    if (this.isSearching) {
      this.pendingStart = startFn;
      if (this.worker && !this.stopSent) {
        this.stopSent = true;
        this.worker.postMessage('stop');
      }
      this.clearStopWatchdog();
      this.stopWatchdogTimer = window.setTimeout(() => {
        if (this.pendingStart === startFn) {
          this.isSearching = false;
          this.stopSent = false;
          this.pendingStart = null;
          startFn();
        }
      }, 650);
    } else {
      startFn();
    }
  }

  private runFallbackEvaluation(fen: string, depth: number): EngineLine[] {
    try {
      const chess = new Chess(fen);
      if (chess.isGameOver()) return [];
      const res = searchEmergencyMinimax(chess, Math.min(2, Math.max(1, depth)));
      if (!res.bestUci) return [];
      return [
        {
          multipv: 1,
          depth: Math.min(2, depth),
          seldepth: Math.min(2, depth),
          nodes: 400,
          nps: 8000,
          scoreCp: res.scoreCp,
          scoreMate: null,
          scoreText: formatScoreText(res.scoreCp, null),
          pvUci: [res.bestUci],
          pvSan: uciLineToSan(fen, [res.bestUci]),
        },
      ];
    } catch {
      return [];
    }
  }

  public async analyzePosition(
    fen: string,
    config: EngineConfig,
    onUpdate: (lines: EngineLine[], bestMove?: string) => void
  ): Promise<void> {
    await this.init();

    const leg = isLegalFen(fen);
    if (!leg.valid) {
      this.stop();
      onUpdate([]);
      return;
    }

    const chess = new Chess(fen);
    if (chess.isGameOver()) {
      this.stop();
      if (chess.isCheckmate()) {
        const mateForWhite = chess.turn() === 'b' ? 1 : -1;
        onUpdate([
          {
            multipv: 1,
            depth: 0,
            seldepth: 0,
            nodes: 0,
            nps: 0,
            scoreCp: null,
            scoreMate: mateForWhite,
            scoreText: chess.turn() === 'b' ? '1-0' : '0-1',
            pvUci: [],
            pvSan: [],
          },
        ]);
      } else {
        onUpdate([
          {
            multipv: 1,
            depth: 0,
            seldepth: 0,
            nodes: 0,
            nps: 0,
            scoreCp: 0,
            scoreMate: null,
            scoreText: '0.0',
            pvUci: [],
            pvSan: [],
          },
        ]);
      }
      return;
    }

    if (!this.worker || this.backendMode === 'js-fallback') {
      const lines = this.runFallbackEvaluation(fen, 2);
      onUpdate(lines, lines[0]?.pvUci[0]);
      return;
    }

    const serial = ++this.searchSerial;

    const startSearch = () => {
      if (!this.worker || serial !== this.searchSerial) return;
      this.activeFen = fen;
      this.activeTurn = chess.turn();
      this.lineMap.clear();
      this.onUpdateCallback = onUpdate;
      this.onBestMoveResolve = null;
      this.applyOptions(config);
      this.isSearching = true;
      this.stopSent = false;
      this.worker.postMessage(`position fen ${fen}`);
      const depthCmd = config.depthLimit > 0 ? `go depth ${config.depthLimit}` : 'go infinite';
      this.worker.postMessage(depthCmd);
    };

    this.scheduleSearchStart(startSearch);
  }

  public async evaluateOnce(fen: string, depth: number, multiPv: number = 2): Promise<EngineLine[]> {
    await this.init();

    const leg = isLegalFen(fen);
    if (!leg.valid) return [];

    const chess = new Chess(fen);
    if (chess.isGameOver()) {
      if (chess.isCheckmate()) {
        const winnerIsWhite = chess.turn() === 'b';
        return [
          {
            multipv: 1,
            depth: 0,
            seldepth: 0,
            nodes: 0,
            nps: 0,
            scoreCp: winnerIsWhite ? 10000 : -10000,
            scoreMate: winnerIsWhite ? 1 : -1,
            scoreText: winnerIsWhite ? '1-0' : '0-1',
            pvUci: [],
            pvSan: [],
          },
        ];
      }
      return [
        {
          multipv: 1,
          depth: 0,
          seldepth: 0,
          nodes: 0,
          nps: 0,
          scoreCp: 0,
          scoreMate: null,
          scoreText: '0.0',
          pvUci: [],
          pvSan: [],
        },
      ];
    }

    if (!this.worker || this.backendMode === 'js-fallback') {
      return this.runFallbackEvaluation(fen, Math.min(2, depth));
    }

    const serial = ++this.searchSerial;

    return new Promise<EngineLine[]>((resolve) => {
      let finished = false;
      const finish = (lines: EngineLine[]) => {
        if (finished) return;
        finished = true;
        window.clearTimeout(guardTimer);
        resolve(lines);
      };

      const guardTimer = window.setTimeout(() => {
        if (serial === this.searchSerial) {
          this.stop();
        }
        finish(Array.from(this.lineMap.values()).sort((a, b) => a.multipv - b.multipv));
      }, 22000);

      const start = () => {
        const worker = this.worker;
        if (!worker || serial !== this.searchSerial) {
          finish([]);
          return;
        }
        this.activeFen = fen;
        this.activeTurn = chess.turn();
        this.lineMap.clear();
        this.onUpdateCallback = null;
        this.onBestMoveResolve = ({ lines }) => finish(lines);
        this.applyOptions({
          ...DEFAULT_ENGINE_CONFIG,
          multiPv,
          depthLimit: depth,
        });
        this.isSearching = true;
        this.stopSent = false;
        worker.postMessage(`position fen ${fen}`);
        worker.postMessage(`go depth ${depth}`);
      };

      this.scheduleSearchStart(start);
    });
  }

  public async getBestMoveForPlay(fen: string, options: PlayMoveOptions): Promise<PlayMoveResult | null> {
    await this.init();

    const leg = isLegalFen(fen);
    if (!leg.valid) return null;

    const chess = new Chess(fen);
    if (chess.isGameOver()) return null;

    const isLowElo = options.elo !== 'max' && options.elo < 1320;
    const isLimitedUci = options.elo !== 'max' && options.elo >= 1320;
    const lowEloDepth =
      options.elo === 'max'
        ? 16
        : options.elo <= 350
          ? 1
          : options.elo <= 900
            ? 2
            : options.elo <= 1300
              ? 3
              : options.elo <= 1650
                ? 6
                : 9;

    const lowSkill =
      options.elo === 'max'
        ? 20
        : options.elo <= 350
          ? 0
          : options.elo <= 900
            ? 2
            : options.elo <= 1300
              ? 5
              : options.elo <= 1650
                ? 10
                : 15;

    if (!this.worker || this.backendMode === 'js-fallback') {
      const lines = this.runFallbackEvaluation(fen, isLowElo ? 1 : 2);
      const topMove = lines[0]?.pvUci[0] || '';
      if (!topMove) return null;
      const chosen =
        isLowElo && typeof options.elo === 'number'
          ? pickSubOptimalMoveForLowElo(lines, topMove, options.elo, chess.turn(), fen)
          : topMove;
      return {
        bestMoveUci: chosen,
        lines,
        depth: lines[0]?.depth ?? 1,
        scoreCp: lines[0]?.scoreCp ?? 0,
        scoreMate: null,
        scoreText: lines[0]?.scoreText ?? '0.0',
      };
    }

    const engineConfig: EngineConfig = {
      ...DEFAULT_ENGINE_CONFIG,
      hashMb: options.hashMb ?? 32,
      multiPv: isLowElo ? 4 : 1,
      depthLimit: options.depth ?? (isLowElo ? lowEloDepth : 16),
      limitStrength: isLimitedUci,
      uciElo: isLimitedUci && typeof options.elo === 'number' ? Math.max(1320, Math.min(3190, options.elo)) : 2000,
      skillLevel: isLowElo ? lowSkill : 20,
    };

    const serial = ++this.searchSerial;

    return new Promise<PlayMoveResult | null>((resolve) => {
      let finished = false;
      const finish = (res: PlayMoveResult | null) => {
        if (finished) return;
        finished = true;
        window.clearTimeout(guardTimer);
        resolve(res);
      };

      const guardTimer = window.setTimeout(() => {
        const legalFallback = chess.moves({ verbose: true })[0];
        const fallbackUci = legalFallback
          ? `${legalFallback.from}${legalFallback.to}${legalFallback.promotion ?? ''}`
          : '';
        if (serial === this.searchSerial) {
          this.stop();
        }
        const collected = Array.from(this.lineMap.values()).sort((a, b) => a.multipv - b.multipv);
        const raw = collected[0]?.pvUci[0] || fallbackUci;
        if (!raw) {
          finish(null);
          return;
        }
        finish({
          bestMoveUci: raw,
          lines: collected,
          depth: collected[0]?.depth ?? 1,
          scoreCp: collected[0]?.scoreCp ?? null,
          scoreMate: collected[0]?.scoreMate ?? null,
          scoreText: collected[0]?.scoreText ?? '0.0',
        });
      }, 20000);

      const start = () => {
        const worker = this.worker;
        if (!worker || serial !== this.searchSerial) {
          finish(null);
          return;
        }
        this.activeFen = fen;
        this.activeTurn = chess.turn();
        this.lineMap.clear();
        this.onUpdateCallback = null;
        this.onBestMoveResolve = ({ lines, bestMove }) => {
          if (serial !== this.searchSerial) {
            finish(null);
            return;
          }
          const legalFallback = chess.moves({ verbose: true })[0];
          const fallbackUci = legalFallback
            ? `${legalFallback.from}${legalFallback.to}${legalFallback.promotion ?? ''}`
            : '';
          const rawMove = bestMove || lines[0]?.pvUci[0] || fallbackUci;
          if (!rawMove) {
            finish(null);
            return;
          }

          const chosenMove =
            isLowElo && typeof options.elo === 'number'
              ? pickSubOptimalMoveForLowElo(lines, rawMove, options.elo, chess.turn(), fen)
              : rawMove;

          const top = lines[0];
          finish({
            bestMoveUci: chosenMove,
            lines,
            depth: top?.depth ?? 0,
            scoreCp: top?.scoreCp ?? null,
            scoreMate: top?.scoreMate ?? null,
            scoreText: top?.scoreText ?? '0.0',
          });
        };

        this.applyOptions(engineConfig, options.moveOverheadMs ?? 20);
        this.isSearching = true;
        this.stopSent = false;
        worker.postMessage(`position fen ${fen}`);

        if (isLowElo) {
          const capDepth = options.depth ? Math.min(options.depth, lowEloDepth) : lowEloDepth;
          worker.postMessage(`go depth ${capDepth}`);
          return;
        }

        if (options.timeMode === 'depth') {
          worker.postMessage(`go depth ${Math.max(1, Math.min(24, options.depth ?? 14))}`);
        } else if (options.timeMode === 'movetime') {
          const mt = Math.max(100, Math.min(30000, options.moveTimeMs ?? 1200));
          worker.postMessage(`go movetime ${mt}`);
        } else if (options.timeMode === 'clock') {
          const wt = Math.max(100, Math.round(options.wtimeMs ?? 60000));
          const bt = Math.max(100, Math.round(options.btimeMs ?? 60000));
          const wi = Math.max(0, Math.round(options.wincMs ?? 0));
          const bi = Math.max(0, Math.round(options.bincMs ?? 0));
          worker.postMessage(`go wtime ${wt} btime ${bt} winc ${wi} binc ${bi}`);
        } else {
          worker.postMessage(options.depth ? `go depth ${options.depth}` : 'go movetime 1400');
        }
      };

      this.scheduleSearchStart(start);
    });
  }

  public stop(): void {
    this.searchSerial++;
    this.pendingStart = null;
    this.onUpdateCallback = null;
    this.clearStopWatchdog();
    if (this.onBestMoveResolve) {
      const r = this.onBestMoveResolve;
      this.onBestMoveResolve = null;
      r({ lines: Array.from(this.lineMap.values()) });
    }
    if (this.worker && this.isSearching && !this.stopSent) {
      this.stopSent = true;
      this.worker.postMessage('stop');
    }
  }

  public destroy(): void {
    this.stop();
    if (this.worker) {
      try {
        this.worker.postMessage('quit');
      } catch {
        // ignore
      }
      this.worker.terminate();
      this.worker = null;
    }
    this.readyPromise = null;
    this.backendMode = 'uninitialized';
    this.lastConfigSignature = '';
  }
}

export const analysisEngine = new StockfishWorkerClient();
export const reviewEngine = new StockfishWorkerClient();
export const playEngine = new StockfishWorkerClient();
export const threatEngine = new StockfishWorkerClient();

export async function evaluateThreatMove(fen: string): Promise<string | undefined> {
  try {
    const parts = fen.trim().split(/\s+/);
    if (parts.length < 4) return undefined;
    parts[1] = parts[1] === 'w' ? 'b' : 'w';
    parts[3] = '-';
    const flippedFen = parts.join(' ');
    const leg = isLegalFen(flippedFen);
    if (!leg.valid) return undefined;
    const lines = await threatEngine.evaluateOnce(flippedFen, 8, 1);
    return lines[0]?.pvUci[0];
  } catch {
    return undefined;
  }
}
