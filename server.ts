import 'dotenv/config';
import http from 'node:http';
import crypto from 'node:crypto';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { Chess } from 'chess.js';
import { WebSocketServer, WebSocket } from 'ws';
import bcrypt from 'bcryptjs';
import type {
  ActivityFeedItem,
  AdminServerStats,
  AnimationSpeedId,
  ArenaTournament,
  BoardThemeId,
  ChessVariantId,
  ClanProfile,
  DailyQuestItem,
  DirectChallengeInvite,
  FlairId,
  FriendSummary,
  GlobalAnnouncement,
  LeaderboardEntry,
  MatchHistoryEntry,
  MoveInputMode,
  PieceThemeId,
  PromoCodeRecord,
  PublicUserAccount,
  RippleAccentId,
  StarterSkillTier,
  TournamentGameResult,
  TournamentPairing,
  TournamentPlayer,
  UserPreferences,
  UserRole,
  WeeklyClanLeaderboardEntry,
} from './src/types/chess.ts';
import {
  ALL_CATALOG_ITEM_KEYS,
  COSMETIC_CATALOG,
  FREE_DEFAULT_ITEM_KEYS,
  STARTER_SKILL_TIERS,
  THE_BEGINNING_EVENT,
  findCosmeticByKey,
  isValidBoardTheme,
  isValidFlair,
  isValidHighlight,
  isValidPieceTheme,
} from './src/data/cosmetics.ts';
import { BOSS_GAUNTLET_STAGES, findBossStageById } from './src/data/bossGauntlet.ts';
import {
  applyVariantMove,
  generateChess960Fen,
  getVariantMeta,
  isValidChessVariant,
  parseFenState,
  pickVariantBotMove,
} from './src/utils/variants.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const distPath = path.resolve(__dirname, 'dist');
const distIndexPath = path.join(distPath, 'index.html');
const isTsxRuntime = process.execArgv.some((arg) => arg.includes('tsx'));
const isDevCommand = process.execArgv.length > 0 ? isTsxRuntime : process.env.npm_lifecycle_event === 'dev';
const serveBuiltFrontend =
  process.env.NODE_ENV === 'production' ||
  (!isDevCommand && fs.existsSync(distIndexPath));

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface HelperHistoryItem {
  role: 'user' | 'model';
  text: string;
}

interface HelperRequestBody {
  message: string;
  fen?: string;
  pgn?: string;
  lastMoveSan?: string;
  classification?: string;
  classificationReason?: string;
  skillLevel?: string;
  mode?: string;
  engineEval?: string;
  engineDepth?: number;
  engineLines?: Array<{
    multipv: number;
    scoreText: string;
    pvSan: string[];
  }>;
  puzzleContext?: {
    themes: string[];
    rating: number;
    hintStep: number;
  };
  playContext?: {
    stockfishElo: number | 'max';
    engineColor: 'w' | 'b';
    openingName?: string;
    openingEco?: string;
    timeControlLabel?: string;
    userClockMs?: number;
    engineClockMs?: number;
    personaStyle?: 'friendly' | 'competitive' | 'analyst';
    gameStatus?: string;
    movesCount?: number;
  };
  blunderContext?: {
    ply?: number;
    fenBefore?: string;
    playedSan?: string;
    bestMoveSan?: string;
    evalDropText?: string;
  };
  variant?: string;
  history?: HelperHistoryItem[];
}

function sanitizeShortString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.slice(0, maxLen).trim();
}

function sanitizePlayerRating(val: unknown): number | null {
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  const rounded = Math.round(n);
  if (rounded < 100 || rounded > 4000) return null;
  return rounded;
}

// ============================================================================
// SERVER-SIDE USER ACCOUNTS, COSMETICS, CLANS, QUESTS & ADMIN (users.json)
// ============================================================================
interface StoredUserAccount {
  id: string;
  username: string;
  usernameLower: string;
  passwordHash: string;
  role: UserRole;
  banned: boolean;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  title: string;
  flair: FlairId;
  equippedBoard: BoardThemeId;
  equippedPiece: PieceThemeId;
  equippedHighlight: RippleAccentId;
  preferences: UserPreferences;
  unlockedItems: string[];
  eventCurrency: number;
  infiniteUnlock: boolean;
  defeatedBots: string[];
  bossStageCleared: number;
  matchHistory: MatchHistoryEntry[];
  dailyQuestsDate: string;
  dailyQuests: DailyQuestItem[];
  friends: string[];
  friendRequestsIn: string[];
  friendRequestsOut: string[];
  clanId: string | null;
  redeemedCodes: string[];
  createdAt: number;
  updatedAt: number;
}

const DEFAULT_USER_PREFERENCES: UserPreferences = {
  soundEnabled: true,
  soundVolume: 80,
  showCoordinates: true,
  animationSpeed: 'normal',
  autoQueen: false,
  showLegalMoves: true,
  highlightLastMove: true,
  moveInputMode: 'both',
  premovesEnabled: true,
  showEvalBar: true,
  showClassificationBadges: true,
  waterRippleEnabled: true,
};

function normalizeUserPreferences(raw?: Partial<UserPreferences> | null): UserPreferences {
  const validSpeed = (v: unknown): v is AnimationSpeedId =>
    v === 'none' || v === 'fast' || v === 'normal' || v === 'smooth';
  const validInput = (v: unknown): v is MoveInputMode =>
    v === 'both' || v === 'drag' || v === 'click';

  return {
    soundEnabled: typeof raw?.soundEnabled === 'boolean' ? raw.soundEnabled : DEFAULT_USER_PREFERENCES.soundEnabled,
    soundVolume:
      typeof raw?.soundVolume === 'number' && Number.isFinite(raw.soundVolume)
        ? Math.min(100, Math.max(0, Math.round(raw.soundVolume)))
        : DEFAULT_USER_PREFERENCES.soundVolume,
    showCoordinates:
      typeof raw?.showCoordinates === 'boolean' ? raw.showCoordinates : DEFAULT_USER_PREFERENCES.showCoordinates,
    animationSpeed: validSpeed(raw?.animationSpeed)
      ? raw.animationSpeed
      : DEFAULT_USER_PREFERENCES.animationSpeed,
    autoQueen: typeof raw?.autoQueen === 'boolean' ? raw.autoQueen : DEFAULT_USER_PREFERENCES.autoQueen,
    showLegalMoves:
      typeof raw?.showLegalMoves === 'boolean' ? raw.showLegalMoves : DEFAULT_USER_PREFERENCES.showLegalMoves,
    highlightLastMove:
      typeof raw?.highlightLastMove === 'boolean'
        ? raw.highlightLastMove
        : DEFAULT_USER_PREFERENCES.highlightLastMove,
    moveInputMode: validInput(raw?.moveInputMode) ? raw.moveInputMode : DEFAULT_USER_PREFERENCES.moveInputMode,
    premovesEnabled:
      typeof raw?.premovesEnabled === 'boolean' ? raw.premovesEnabled : DEFAULT_USER_PREFERENCES.premovesEnabled,
    showEvalBar: typeof raw?.showEvalBar === 'boolean' ? raw.showEvalBar : DEFAULT_USER_PREFERENCES.showEvalBar,
    showClassificationBadges:
      typeof raw?.showClassificationBadges === 'boolean'
        ? raw.showClassificationBadges
        : DEFAULT_USER_PREFERENCES.showClassificationBadges,
    waterRippleEnabled:
      typeof raw?.waterRippleEnabled === 'boolean'
        ? raw.waterRippleEnabled
        : DEFAULT_USER_PREFERENCES.waterRippleEnabled,
  };
}

const USERS_FILE_PATH = path.resolve(__dirname, 'users.json');
const CLANS_FILE_PATH = path.resolve(__dirname, 'clans.json');
const SERVER_STATE_FILE_PATH = path.resolve(__dirname, 'server_state.json');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const USERNAME_PATTERN = /^[a-zA-Z0-9 _\-.]{2,24}$/;

const usersById = new Map<string, StoredUserAccount>();
const usersByLower = new Map<string, StoredUserAccount>();
const clansById = new Map<string, ClanProfile>();
const promoCodesByCode = new Map<string, PromoCodeRecord>();
const pendingChallenges = new Map<string, DirectChallengeInvite>();

let usersWriteChain: Promise<void> = Promise.resolve();
let clansWriteChain: Promise<void> = Promise.resolve();
let serverStateWriteChain: Promise<void> = Promise.resolve();
let activeAnnouncement: GlobalAnnouncement | null = null;

function getUtcDateKey(ms = Date.now()): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function getUtcWeekKey(ms = Date.now()): string {
  const d = new Date(ms);
  const utcDay = d.getUTCDay();
  const sunday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - utcDay));
  return `${sunday.getUTCFullYear()}-W${getUtcDateKey(sunday.getTime())}`;
}

let serverMeta = {
  doubleXpUntilMs: 0,
  totalGamesPlayed: 0,
  lastWeekKey: getUtcWeekKey(),
};

function getDoubleXpMultiplier(): number {
  return Date.now() < serverMeta.doubleXpUntilMs ? 2 : 1;
}

function buildDefaultDailyQuests(dateKey: string): DailyQuestItem[] {
  return [
    {
      id: `q_puzzles_${dateKey}`,
      kind: 'puzzles',
      title: 'Tactical Warmup',
      description: 'Solve 5 tactical puzzles in Puzzle Center',
      target: 5,
      progress: 0,
      rewardSparks: 60,
      rewardElo: 6,
      claimed: false,
    },
    {
      id: `q_bots_${dateKey}`,
      kind: 'bots',
      title: 'Gauntlet Hunter',
      description: 'Defeat 2 Classic or Boss Bots',
      target: 2,
      progress: 0,
      rewardSparks: 85,
      rewardElo: 10,
      claimed: false,
    },
    {
      id: `q_online_${dateKey}`,
      kind: 'variant_or_online',
      title: 'Arena & Variant Explorer',
      description: 'Finish 1 Online 1v1, Variant, or Arena match',
      target: 1,
      progress: 0,
      rewardSparks: 75,
      rewardElo: 12,
      claimed: false,
    },
  ];
}

function ensureDailyQuestsForUser(user: StoredUserAccount): boolean {
  const today = getUtcDateKey();
  if (user.dailyQuestsDate !== today || !Array.isArray(user.dailyQuests) || user.dailyQuests.length === 0) {
    user.dailyQuestsDate = today;
    user.dailyQuests = buildDefaultDailyQuests(today);
    return true;
  }
  return false;
}

function advanceDailyQuest(user: StoredUserAccount, questKind: DailyQuestItem['kind'], delta = 1): void {
  ensureDailyQuestsForUser(user);
  for (const q of user.dailyQuests) {
    if (q.kind === questKind && !q.claimed && q.progress < q.target) {
      q.progress = Math.min(q.target, q.progress + delta);
    }
  }
}

function appendUserMatchHistory(user: StoredUserAccount, entry: MatchHistoryEntry): void {
  if (!Array.isArray(user.matchHistory)) user.matchHistory = [];
  user.matchHistory.unshift(entry);
  if (user.matchHistory.length > 40) {
    user.matchHistory = user.matchHistory.slice(0, 40);
  }
}

function getUserClanTag(user: StoredUserAccount | null | undefined): string | null {
  if (!user || !user.clanId) return null;
  const clan = clansById.get(user.clanId);
  return clan ? clan.tag : null;
}

function awardEventSparks(user: StoredUserAccount, baseAmount: number): number {
  const mult = getDoubleXpMultiplier();
  const awarded = Math.max(0, Math.round(baseAmount * mult));
  const eventActive = Date.now() < THE_BEGINNING_EVENT.endsAtMs || mult > 1;
  if (eventActive && awarded > 0) {
    user.eventCurrency = Math.min(9999999, user.eventCurrency + awarded);
    return awarded;
  }
  return 0;
}

function mergeUniqueStrings(base: string[], extra: string[]): string[] {
  return Array.from(new Set([...base, ...extra]));
}

function toPublicUser(u: StoredUserAccount): PublicUserAccount {
  return {
    id: u.id,
    username: u.username,
    role: u.role,
    banned: u.banned,
    rating: u.rating,
    wins: u.wins,
    losses: u.losses,
    draws: u.draws,
    title: u.title,
    flair: u.flair,
    equippedBoard: u.equippedBoard,
    equippedPiece: u.equippedPiece,
    equippedHighlight: u.equippedHighlight,
    preferences: normalizeUserPreferences(u.preferences),
    unlockedItems: u.unlockedItems,
    eventCurrency: u.eventCurrency,
    infiniteUnlock: u.infiniteUnlock,
    defeatedBots: u.defeatedBots,
    bossStageCleared: u.bossStageCleared ?? 0,
    clanId: u.clanId ?? null,
    clanTag: getUserClanTag(u),
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

function loadClansFromDisk(): void {
  try {
    if (!fs.existsSync(CLANS_FILE_PATH)) return;
    const raw = fs.readFileSync(CLANS_FILE_PATH, 'utf8').trim();
    if (!raw) return;
    const parsed = JSON.parse(raw) as { clans?: ClanProfile[] };
    if (!parsed || !Array.isArray(parsed.clans)) return;
    for (const c of parsed.clans) {
      if (!c || typeof c.id !== 'string' || typeof c.tag !== 'string' || typeof c.name !== 'string') continue;
      const validEmblem: ClanProfile['emblem'] =
        c.emblem === 'crown' || c.emblem === 'flame' || c.emblem === 'swords' ? c.emblem : 'shield';
      clansById.set(c.id, {
        id: c.id,
        tag: c.tag.toUpperCase().slice(0, 4),
        name: c.name.slice(0, 32),
        description: typeof c.description === 'string' ? c.description.slice(0, 140) : '',
        emblem: validEmblem,
        leaderId: typeof c.leaderId === 'string' ? c.leaderId : '',
        leaderName: typeof c.leaderName === 'string' ? c.leaderName : 'Founder',
        memberIds: Array.isArray(c.memberIds) ? c.memberIds.filter((m): m is string => typeof m === 'string') : [],
        weeklyPoints: typeof c.weeklyPoints === 'number' && Number.isFinite(c.weeklyPoints) ? Math.max(0, c.weeklyPoints) : 0,
        weeklyWins: typeof c.weeklyWins === 'number' && Number.isFinite(c.weeklyWins) ? Math.max(0, c.weeklyWins) : 0,
        totalGames: typeof c.totalGames === 'number' && Number.isFinite(c.totalGames) ? Math.max(0, c.totalGames) : 0,
        weekKey: typeof c.weekKey === 'string' && c.weekKey ? c.weekKey : getUtcWeekKey(),
        createdAt: typeof c.createdAt === 'number' ? c.createdAt : Date.now(),
      });
    }
  } catch (err) {
    console.error('Failed to load clans.json:', err instanceof Error ? err.message : err);
  }
}

function persistClansToDisk(): Promise<void> {
  const snapshot = JSON.stringify({ clans: Array.from(clansById.values()) }, null, 2);
  const tmpPath = `${CLANS_FILE_PATH}.tmp`;
  clansWriteChain = clansWriteChain
    .then(async () => {
      await fs.promises.writeFile(tmpPath, snapshot, 'utf8');
      await fs.promises.rename(tmpPath, CLANS_FILE_PATH);
    })
    .catch((err) => {
      console.error('Failed to write clans.json:', err instanceof Error ? err.message : err);
    });
  return clansWriteChain;
}

function loadServerStateFromDisk(): void {
  try {
    if (!fs.existsSync(SERVER_STATE_FILE_PATH)) return;
    const raw = fs.readFileSync(SERVER_STATE_FILE_PATH, 'utf8').trim();
    if (!raw) return;
    const parsed = JSON.parse(raw) as {
      doubleXpUntilMs?: number;
      totalGamesPlayed?: number;
      lastWeekKey?: string;
      promoCodes?: PromoCodeRecord[];
    };
    if (typeof parsed.doubleXpUntilMs === 'number' && Number.isFinite(parsed.doubleXpUntilMs)) {
      serverMeta.doubleXpUntilMs = parsed.doubleXpUntilMs;
    }
    if (typeof parsed.totalGamesPlayed === 'number' && Number.isFinite(parsed.totalGamesPlayed)) {
      serverMeta.totalGamesPlayed = Math.max(0, parsed.totalGamesPlayed);
    }
    if (typeof parsed.lastWeekKey === 'string' && parsed.lastWeekKey) {
      serverMeta.lastWeekKey = parsed.lastWeekKey;
    }
    if (Array.isArray(parsed.promoCodes)) {
      for (const p of parsed.promoCodes) {
        if (!p || typeof p.code !== 'string') continue;
        promoCodesByCode.set(p.code.toUpperCase(), {
          code: p.code.toUpperCase(),
          sparks: typeof p.sparks === 'number' ? Math.max(0, p.sparks) : 0,
          catalogKey: typeof p.catalogKey === 'string' ? p.catalogKey : null,
          maxUses: typeof p.maxUses === 'number' ? Math.max(1, p.maxUses) : 100,
          uses: typeof p.uses === 'number' ? Math.max(0, p.uses) : 0,
          createdAt: typeof p.createdAt === 'number' ? p.createdAt : Date.now(),
          createdBy: typeof p.createdBy === 'string' ? p.createdBy : 'hp12lolol',
        });
      }
    }
  } catch (err) {
    console.error('Failed to load server_state.json:', err instanceof Error ? err.message : err);
  }
}

function persistServerStateToDisk(): Promise<void> {
  const snapshot = JSON.stringify(
    {
      doubleXpUntilMs: serverMeta.doubleXpUntilMs,
      totalGamesPlayed: serverMeta.totalGamesPlayed,
      lastWeekKey: serverMeta.lastWeekKey,
      promoCodes: Array.from(promoCodesByCode.values()),
    },
    null,
    2
  );
  const tmpPath = `${SERVER_STATE_FILE_PATH}.tmp`;
  serverStateWriteChain = serverStateWriteChain
    .then(async () => {
      await fs.promises.writeFile(tmpPath, snapshot, 'utf8');
      await fs.promises.rename(tmpPath, SERVER_STATE_FILE_PATH);
    })
    .catch((err) => {
      console.error('Failed to write server_state.json:', err instanceof Error ? err.message : err);
    });
  return serverStateWriteChain;
}

function ensureClanWeekCurrent(): void {
  const currentWeek = getUtcWeekKey();
  if (serverMeta.lastWeekKey !== currentWeek) {
    serverMeta.lastWeekKey = currentWeek;
    for (const clan of clansById.values()) {
      clan.weeklyPoints = 0;
      clan.weeklyWins = 0;
    }
    void persistClansToDisk();
    void persistServerStateToDisk();
  }
}

function loadUsersFromDisk(): void {
  try {
    if (!fs.existsSync(USERS_FILE_PATH)) return;
    const raw = fs.readFileSync(USERS_FILE_PATH, 'utf8').trim();
    if (!raw) return;
    const parsed = JSON.parse(raw) as unknown;
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { users?: unknown }).users)
        ? (parsed as { users: unknown[] }).users
        : [];
    const todayKey = getUtcDateKey();
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const u = item as Partial<StoredUserAccount>;
      if (
        typeof u.id !== 'string' ||
        typeof u.username !== 'string' ||
        typeof u.passwordHash !== 'string'
      ) {
        continue;
      }
      const role: UserRole = u.role === 'owner' ? 'owner' : 'user';
      const unlocked = Array.isArray(u.unlockedItems)
        ? u.unlockedItems.filter((k): k is string => typeof k === 'string')
        : [];
      const mergedUnlocked =
        role === 'owner'
          ? mergeUniqueStrings(unlocked, ALL_CATALOG_ITEM_KEYS)
          : mergeUniqueStrings(unlocked, FREE_DEFAULT_ITEM_KEYS);

      const clanExists = typeof u.clanId === 'string' && clansById.has(u.clanId) ? u.clanId : null;

      const normalized: StoredUserAccount = {
        id: u.id,
        username: u.username.slice(0, 24),
        usernameLower: u.username.toLowerCase(),
        passwordHash: u.passwordHash,
        role,
        banned: Boolean(u.banned),
        rating: typeof u.rating === 'number' && Number.isFinite(u.rating) ? u.rating : 1200,
        wins: typeof u.wins === 'number' && Number.isFinite(u.wins) ? Math.max(0, u.wins) : 0,
        losses: typeof u.losses === 'number' && Number.isFinite(u.losses) ? Math.max(0, u.losses) : 0,
        draws: typeof u.draws === 'number' && Number.isFinite(u.draws) ? Math.max(0, u.draws) : 0,
        title: typeof u.title === 'string' ? u.title.slice(0, 32) : '',
        flair: isValidFlair(u.flair) ? u.flair : 'pawn-spark',
        equippedBoard: isValidBoardTheme(u.equippedBoard) ? u.equippedBoard : 'classic-green',
        equippedPiece: isValidPieceTheme(u.equippedPiece) ? u.equippedPiece : 'cburnett',
        equippedHighlight: isValidHighlight(u.equippedHighlight) ? u.equippedHighlight : 'teal',
        preferences: normalizeUserPreferences(u.preferences),
        unlockedItems: mergedUnlocked,
        eventCurrency:
          typeof u.eventCurrency === 'number' && Number.isFinite(u.eventCurrency)
            ? Math.max(0, u.eventCurrency)
            : 100,
        infiniteUnlock: typeof u.infiniteUnlock === 'boolean' ? u.infiniteUnlock : role === 'owner',
        defeatedBots: Array.isArray(u.defeatedBots)
          ? u.defeatedBots.filter((b): b is string => typeof b === 'string')
          : [],
        bossStageCleared:
          typeof u.bossStageCleared === 'number' && Number.isFinite(u.bossStageCleared)
            ? Math.max(0, Math.min(10, Math.round(u.bossStageCleared)))
            : 0,
        matchHistory: Array.isArray(u.matchHistory) ? u.matchHistory.slice(0, 40) : [],
        dailyQuestsDate: typeof u.dailyQuestsDate === 'string' && u.dailyQuestsDate === todayKey ? todayKey : todayKey,
        dailyQuests:
          typeof u.dailyQuestsDate === 'string' &&
          u.dailyQuestsDate === todayKey &&
          Array.isArray(u.dailyQuests) &&
          u.dailyQuests.length > 0
            ? u.dailyQuests
            : buildDefaultDailyQuests(todayKey),
        friends: Array.isArray(u.friends) ? u.friends.filter((f): f is string => typeof f === 'string') : [],
        friendRequestsIn: Array.isArray(u.friendRequestsIn)
          ? u.friendRequestsIn.filter((f): f is string => typeof f === 'string')
          : [],
        friendRequestsOut: Array.isArray(u.friendRequestsOut)
          ? u.friendRequestsOut.filter((f): f is string => typeof f === 'string')
          : [],
        clanId: clanExists,
        redeemedCodes: Array.isArray(u.redeemedCodes)
          ? u.redeemedCodes.filter((c): c is string => typeof c === 'string')
          : [],
        createdAt: typeof u.createdAt === 'number' ? u.createdAt : Date.now(),
        updatedAt: typeof u.updatedAt === 'number' ? u.updatedAt : Date.now(),
      };
      usersById.set(normalized.id, normalized);
      usersByLower.set(normalized.usernameLower, normalized);
    }
  } catch (err) {
    console.error('Failed to load users.json:', err instanceof Error ? err.message : err);
  }
}

function persistUsersToDisk(): Promise<void> {
  const snapshot = JSON.stringify({ users: Array.from(usersById.values()) }, null, 2);
  const tmpPath = `${USERS_FILE_PATH}.tmp`;
  usersWriteChain = usersWriteChain
    .then(async () => {
      await fs.promises.writeFile(tmpPath, snapshot, 'utf8');
      await fs.promises.rename(tmpPath, USERS_FILE_PATH);
    })
    .catch((err) => {
      console.error('Failed to write users.json:', err instanceof Error ? err.message : err);
    });
  return usersWriteChain;
}

async function seedOwnerAccount(): Promise<void> {
  const ownerLower = 'hp12lolol';
  const existing = usersByLower.get(ownerLower);
  const now = Date.now();
  const todayKey = getUtcDateKey(now);

  if (existing) {
    existing.role = 'owner';
    existing.banned = false;
    existing.unlockedItems = mergeUniqueStrings(existing.unlockedItems, ALL_CATALOG_ITEM_KEYS);
    if (typeof existing.title !== 'string') existing.title = 'The Creator';
    if (!isValidFlair(existing.flair)) {
      existing.flair = 'supreme-architect';
    }
    if (typeof existing.infiniteUnlock !== 'boolean') {
      existing.infiniteUnlock = true;
    }
    if (existing.eventCurrency < 999999 && existing.infiniteUnlock) {
      existing.eventCurrency = 999999;
    }
    existing.preferences = normalizeUserPreferences(existing.preferences);
    ensureDailyQuestsForUser(existing);
    await persistUsersToDisk();
    return;
  }

  const passwordHash = await bcrypt.hash('mimoiio1#', 10);
  const ownerUser: StoredUserAccount = {
    id: 'usr_owner_hp12lolol',
    username: 'hp12lolol',
    usernameLower: ownerLower,
    passwordHash,
    role: 'owner',
    banned: false,
    rating: 2000,
    wins: 0,
    losses: 0,
    draws: 0,
    title: 'The Creator',
    flair: 'supreme-architect',
    equippedBoard: 'celestial-gold',
    equippedPiece: 'neo-gold',
    equippedHighlight: 'genesis-trail',
    preferences: { ...DEFAULT_USER_PREFERENCES },
    unlockedItems: [...ALL_CATALOG_ITEM_KEYS],
    eventCurrency: 999999,
    infiniteUnlock: true,
    defeatedBots: [],
    bossStageCleared: 10,
    matchHistory: [],
    dailyQuestsDate: todayKey,
    dailyQuests: buildDefaultDailyQuests(todayKey),
    friends: [],
    friendRequestsIn: [],
    friendRequestsOut: [],
    clanId: null,
    redeemedCodes: [],
    createdAt: now,
    updatedAt: now,
  };

  usersById.set(ownerUser.id, ownerUser);
  usersByLower.set(ownerUser.usernameLower, ownerUser);
  await persistUsersToDisk();
}

function signSessionToken(user: StoredUserAccount): string {
  const payloadObj = {
    uid: user.id,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

function verifySessionToken(rawToken: unknown): StoredUserAccount | null {
  if (typeof rawToken !== 'string') return null;
  const parts = rawToken.trim().split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      uid?: unknown;
      exp?: unknown;
    };
    if (typeof decoded.uid !== 'string' || typeof decoded.exp !== 'number') return null;
    if (decoded.exp < Date.now()) return null;
    const found = usersById.get(decoded.uid) || null;
    if (!found || found.banned) return null;
    return found;
  } catch {
    return null;
  }
}

function getAuthenticatedUser(req: Request): StoredUserAccount | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  return verifySessionToken(authHeader.slice(7));
}

function requireOwner(req: Request, res: Response): StoredUserAccount | null {
  const user = getAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }
  if (user.role !== 'owner') {
    res.status(403).json({ error: 'Owner authorization required.' });
    return null;
  }
  return user;
}

function computeNewElo(playerRating: number, opponentRating: number, score: 1 | 0.5 | 0): number {
  const expected = 1 / (1 + Math.pow(10, (opponentRating - playerRating) / 400));
  const rawDelta = Math.round(32 * (score - expected));
  const clampedDelta = Math.max(-64, Math.min(64, rawDelta));
  return Math.max(100, Math.min(4000, playerRating + clampedDelta));
}

loadClansFromDisk();
loadServerStateFromDisk();
loadUsersFromDisk();

// ============================================================================
// SERVER-AUTHORITATIVE 1v1 ONLINE CHESS ROOMS (WebSocket + REST)
// ============================================================================
type SeatColor = 'w' | 'b';

interface OnlineMoveRecord {
  san: string;
  uci: string;
  from: string;
  to: string;
  promotion?: string;
  captured?: string;
  flags?: string;
  fen: string;
}

interface OnlineChatEntry {
  id: string;
  senderColor: SeatColor | 'system' | 'spectator';
  senderName: string;
  text: string;
  timestamp: number;
}

interface OnlineRoom {
  code: string;
  createdAt: number;
  updatedAt: number;
  isPublic: boolean;
  variant: ChessVariantId;
  variantLabel: string;
  checksCount: { w: number; b: number };
  lastExplodedSquares: string[];
  allowTakebacks: boolean;
  startFen: string;
  fen: string;
  moves: OnlineMoveRecord[];
  status: 'waiting' | 'playing' | 'ended';
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  resultReason: string;
  timeControl: {
    mode: 'clock' | 'unlimited';
    baseMs: number;
    incMs: number;
  };
  whiteMs: number | null;
  blackMs: number | null;
  clockActive: boolean;
  lastTickAt: number;
  whiteName: string;
  blackName: string;
  whiteUserId: string | null;
  blackUserId: string | null;
  whiteRating: number | null;
  blackRating: number | null;
  whiteToken: string | null;
  blackToken: string | null;
  hostToken: string | null;
  hostScore: number;
  guestScore: number;
  seriesRecorded: boolean;
  whiteConnected: boolean;
  blackConnected: boolean;
  drawOfferBy: SeatColor | null;
  takebackOfferBy: SeatColor | null;
  rematchVotes: { w: boolean; b: boolean };
  chat: OnlineChatEntry[];
  subscribers: Map<WebSocket, { token: string; name: string }>;
  isBotRoom?: boolean;
  isExhibition?: boolean;
  botColor?: SeatColor | null;
  botRating?: number | null;
  botName?: string;
  tournamentId?: string | null;
  botTimer?: NodeJS.Timeout | null;
}

function getVariantStartFen(variant: ChessVariantId, customStartFen?: string): string {
  if (customStartFen) return customStartFen;
  if (variant === 'chess960') return generateChess960Fen();
  return new Chess().fen();
}

function buildMatchPgn(opts: {
  whiteName: string;
  blackName: string;
  result: string;
  variant: ChessVariantId;
  startFen: string;
  moves: OnlineMoveRecord[];
  eventLabel?: string;
}): string {
  const lines = [
    `[Event "${opts.eventLabel || 'Chess Studio Match'}"]`,
    `[Site "Chess Studio"]`,
    `[Date "${getUtcDateKey().replace(/-/g, '.')}"]`,
    `[White "${opts.whiteName.replace(/"/g, "'")}"]`,
    `[Black "${opts.blackName.replace(/"/g, "'")}"]`,
    `[Result "${opts.result}"]`,
  ];
  if (opts.variant !== 'standard') {
    lines.push(`[Variant "${getVariantMeta(opts.variant).label}"]`);
  }
  const defaultFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  if (opts.startFen && opts.startFen !== defaultFen) {
    lines.push(`[SetUp "1"]`);
    lines.push(`[FEN "${opts.startFen}"]`);
  }
  const tokens: string[] = [];
  for (let i = 0; i < opts.moves.length; i++) {
    if (i % 2 === 0) tokens.push(`${Math.floor(i / 2) + 1}.`);
    tokens.push(opts.moves[i].san);
  }
  tokens.push(opts.result);
  return `${lines.join('\n')}\n\n${tokens.join(' ')}`;
}

function resolveSeatForToken(room: OnlineRoom, token: string): SeatColor | 'spectator' {
  if (token && token === room.whiteToken) return 'w';
  if (token && token === room.blackToken) return 'b';
  return 'spectator';
}

function recomputePresence(room: OnlineRoom): void {
  let wConn = false;
  let bConn = false;
  for (const [sock, meta] of room.subscribers.entries()) {
    if (sock.readyState !== WebSocket.OPEN) continue;
    if (meta.token && meta.token === room.whiteToken) wConn = true;
    else if (meta.token && meta.token === room.blackToken) bConn = true;
  }
  if (room.isExhibition) {
    wConn = true;
    bConn = true;
  } else if (room.isBotRoom) {
    if (room.botColor === 'w') wConn = true;
    if (room.botColor === 'b') bConn = true;
  }
  room.whiteConnected = wConn;
  room.blackConnected = bConn;
}

function recordRoomSeriesOutcome(room: OnlineRoom): void {
  if (room.seriesRecorded || room.status !== 'ended' || room.result === '*') return;
  room.seriesRecorded = true;
  const whiteIsHost = Boolean(room.whiteToken && room.whiteToken === room.hostToken);
  if (room.result === '1-0') {
    if (whiteIsHost) room.hostScore += 1;
    else room.guestScore += 1;
  } else if (room.result === '0-1') {
    if (whiteIsHost) room.guestScore += 1;
    else room.hostScore += 1;
  } else if (room.result === '1/2-1/2') {
    room.hostScore += 0.5;
    room.guestScore += 0.5;
  }

  serverMeta.totalGamesPlayed += 1;
  void persistServerStateToDisk();

  const whiteUser = room.whiteUserId ? usersById.get(room.whiteUserId) || null : null;
  const blackUser = room.blackUserId ? usersById.get(room.blackUserId) || null : null;
  const sameAccount = Boolean(whiteUser && blackUser && whiteUser.id === blackUser.id);
  const now = Date.now();

  if (!sameAccount && (whiteUser || blackUser)) {
    const wPreRating = whiteUser ? whiteUser.rating : room.blackRating || 1200;
    const bPreRating = blackUser ? blackUser.rating : room.whiteRating || 1200;
    const pgn = buildMatchPgn({
      whiteName: room.whiteName,
      blackName: room.blackName,
      result: room.result,
      variant: room.variant,
      startFen: room.startFen,
      moves: room.moves,
      eventLabel: room.tournamentId ? 'Arena Match' : room.variantLabel || 'Online 1v1',
    });

    ensureClanWeekCurrent();
    let clanChanged = false;

    if (whiteUser) {
      const score: 1 | 0.5 | 0 = room.result === '1-0' ? 1 : room.result === '1/2-1/2' ? 0.5 : 0;
      whiteUser.rating = computeNewElo(wPreRating, bPreRating, score);
      if (score === 1) whiteUser.wins += 1;
      else if (score === 0) whiteUser.losses += 1;
      else whiteUser.draws += 1;
      awardEventSparks(whiteUser, score === 1 ? 30 : score === 0.5 ? 15 : 10);
      advanceDailyQuest(whiteUser, 'variant_or_online', 1);
      if (room.moves.length >= 2) {
        appendUserMatchHistory(whiteUser, {
          id: `mh_${room.code}_${now.toString(36)}_w`,
          playedAt: now,
          mode: room.tournamentId ? 'tournament' : 'online',
          variant: room.variant,
          variantLabel: room.variantLabel,
          whiteName: room.whiteName,
          blackName: room.blackName,
          whiteRating: room.whiteRating,
          blackRating: room.blackRating,
          playerColor: 'w',
          result: room.result as '1-0' | '0-1' | '1/2-1/2',
          resultReason: room.resultReason || 'Match ended',
          startFen: room.startFen,
          pgn,
          moves: room.moves.slice(0, 300),
        });
      }
      if (whiteUser.clanId && clansById.has(whiteUser.clanId)) {
        const clan = clansById.get(whiteUser.clanId)!;
        clan.totalGames += 1;
        clan.weeklyPoints += score === 1 ? 25 : score === 0.5 ? 10 : 5;
        if (score === 1) clan.weeklyWins += 1;
        clanChanged = true;
      }
      whiteUser.updatedAt = now;
      room.whiteRating = whiteUser.rating;
    }

    if (blackUser) {
      const score: 1 | 0.5 | 0 = room.result === '0-1' ? 1 : room.result === '1/2-1/2' ? 0.5 : 0;
      blackUser.rating = computeNewElo(bPreRating, wPreRating, score);
      if (score === 1) blackUser.wins += 1;
      else if (score === 0) blackUser.losses += 1;
      else blackUser.draws += 1;
      awardEventSparks(blackUser, score === 1 ? 30 : score === 0.5 ? 15 : 10);
      advanceDailyQuest(blackUser, 'variant_or_online', 1);
      if (room.moves.length >= 2) {
        appendUserMatchHistory(blackUser, {
          id: `mh_${room.code}_${now.toString(36)}_b`,
          playedAt: now,
          mode: room.tournamentId ? 'tournament' : 'online',
          variant: room.variant,
          variantLabel: room.variantLabel,
          whiteName: room.whiteName,
          blackName: room.blackName,
          whiteRating: room.whiteRating,
          blackRating: room.blackRating,
          playerColor: 'b',
          result: room.result as '1-0' | '0-1' | '1/2-1/2',
          resultReason: room.resultReason || 'Match ended',
          startFen: room.startFen,
          pgn,
          moves: room.moves.slice(0, 300),
        });
      }
      if (blackUser.clanId && clansById.has(blackUser.clanId)) {
        const clan = clansById.get(blackUser.clanId)!;
        clan.totalGames += 1;
        clan.weeklyPoints += score === 1 ? 25 : score === 0.5 ? 10 : 5;
        if (score === 1) clan.weeklyWins += 1;
        clanChanged = true;
      }
      blackUser.updatedAt = now;
      room.blackRating = blackUser.rating;
    }

    if (clanChanged) {
      void persistClansToDisk();
    }
    void persistUsersToDisk();
  }

  if (room.tournamentId) {
    handleTournamentGameEnded(room.tournamentId, room);
  }

  pushActivityFeedItem({
    type: 'match_ended',
    title: `${room.whiteName} vs ${room.blackName}`,
    description: `Match concluded (${room.result}): ${room.resultReason || 'Standard finish'}`,
    badge: room.variant !== 'standard' ? getVariantMeta(room.variant).shortLabel : room.variantLabel || '1v1',
  });
}

// ============================================================================
// REALISTIC AI BOT BACKFILL PROFILES & SERVER ENGINE MOVE LOOP
// ============================================================================
const BOT_OPPONENT_PROFILES: Array<{ name: string; ratingOffset: number; flair: FlairId; title: string }> = [
  { name: 'Alex_Chess92', ratingOffset: 5, flair: 'knight-crest', title: 'Tactician' },
  { name: 'Sophia_Tactics', ratingOffset: -10, flair: 'tactician-flame', title: 'Sharp Attacker' },
  { name: 'Viktor_G', ratingOffset: 25, flair: 'knight-crest', title: 'Candidate Master' },
  { name: 'Elena_Knight', ratingOffset: -5, flair: 'pawn-spark', title: 'Positional Contender' },
  { name: 'BlitzDragon', ratingOffset: 35, flair: 'tactician-flame', title: 'Speed Demon' },
  { name: 'PawnStormer', ratingOffset: -20, flair: 'pawn-spark', title: 'Pawn Hero' },
  { name: 'GrandGambit', ratingOffset: 15, flair: 'knight-crest', title: 'Gambit Specialist' },
  { name: 'NordicRook', ratingOffset: -15, flair: 'knight-crest', title: 'Solid Defender' },
  { name: 'KnightVision', ratingOffset: 30, flair: 'tactician-flame', title: 'Tactical Hunter' },
  { name: 'Mikhail_Attack', ratingOffset: 40, flair: 'tactician-flame', title: 'Wild Striker' },
];

function computeBotMove(
  fen: string,
  botElo: number = 1200,
  variant: ChessVariantId = 'standard',
  checksCount: { w: number; b: number } = { w: 0, b: 0 },
  startFen?: string
): { from: string; to: string; promotion?: string } | null {
  return pickVariantBotMove(fen, variant, botElo, { startFen, checksCount });
}

function createShowcaseExhibitionRoom(): OnlineRoom {
  const idxA = crypto.randomInt(0, BOT_OPPONENT_PROFILES.length);
  let idxB = crypto.randomInt(0, BOT_OPPONENT_PROFILES.length);
  if (idxB === idxA) idxB = (idxA + 1) % BOT_OPPONENT_PROFILES.length;
  const pA = BOT_OPPONENT_PROFILES[idxA];
  const pB = BOT_OPPONENT_PROFILES[idxB];
  const baseElo = 1350 + crypto.randomInt(0, 450);
  const whiteRating = Math.max(800, Math.min(2400, baseElo + pA.ratingOffset));
  const blackRating = Math.max(800, Math.min(2400, baseElo + pB.ratingOffset));
  const code = generateRoomCode();
  const now = Date.now();
  const startFen = new Chess().fen();
  const wToken = generateSeatToken();
  const bToken = generateSeatToken();

  const room: OnlineRoom = {
    code,
    createdAt: now,
    updatedAt: now,
    isPublic: true,
    variant: 'standard',
    variantLabel: 'Featured Blitz 3+2',
    checksCount: { w: 0, b: 0 },
    lastExplodedSquares: [],
    allowTakebacks: false,
    startFen,
    fen: startFen,
    moves: [],
    status: 'playing',
    result: '*',
    resultReason: '',
    timeControl: { mode: 'clock', baseMs: 3 * 60_000, incMs: 2000 },
    whiteMs: 3 * 60_000,
    blackMs: 3 * 60_000,
    clockActive: false,
    lastTickAt: now,
    whiteName: pA.name,
    blackName: pB.name,
    whiteUserId: null,
    blackUserId: null,
    whiteRating,
    blackRating,
    whiteToken: wToken,
    blackToken: bToken,
    hostToken: wToken,
    hostScore: 0,
    guestScore: 0,
    seriesRecorded: false,
    whiteConnected: true,
    blackConnected: true,
    drawOfferBy: null,
    takebackOfferBy: null,
    rematchVotes: { w: false, b: false },
    chat: [],
    subscribers: new Map(),
    isExhibition: true,
    botRating: Math.round((whiteRating + blackRating) / 2),
  };

  const seedChess = new Chess();
  for (let i = 0; i < 6; i++) {
    const mv = computeBotMove(seedChess.fen(), room.botRating || 1400, 'standard');
    if (!mv) break;
    const played = seedChess.move(mv);
    if (!played) break;
    room.moves.push({
      san: played.san,
      uci: `${played.from}${played.to}${played.promotion ?? ''}`,
      from: played.from,
      to: played.to,
      promotion: played.promotion,
      captured: played.captured,
      flags: played.flags,
      fen: seedChess.fen(),
    });
    room.fen = seedChess.fen();
  }
  appendSystemChat(room, `Live Featured Match: ${room.whiteName} (${whiteRating}) vs ${room.blackName} (${blackRating})`);
  onlineRooms.set(code, room);
  scheduleBotMoveIfNeeded(room);
  return room;
}

function createOpenChallengeRoom(): OnlineRoom {
  const bot = BOT_OPPONENT_PROFILES[crypto.randomInt(0, BOT_OPPONENT_PROFILES.length)];
  const rating = 1150 + bot.ratingOffset + crypto.randomInt(0, 250);
  const code = generateRoomCode();
  const now = Date.now();
  const startFen = new Chess().fen();
  const wToken = generateSeatToken();

  const room: OnlineRoom = {
    code,
    createdAt: now,
    updatedAt: now,
    isPublic: true,
    variant: 'standard',
    variantLabel: 'Open Club Challenge',
    checksCount: { w: 0, b: 0 },
    lastExplodedSquares: [],
    allowTakebacks: true,
    startFen,
    fen: startFen,
    moves: [],
    status: 'waiting',
    result: '*',
    resultReason: '',
    timeControl: { mode: 'clock', baseMs: 5 * 60_000, incMs: 0 },
    whiteMs: 5 * 60_000,
    blackMs: 5 * 60_000,
    clockActive: false,
    lastTickAt: now,
    whiteName: bot.name,
    blackName: 'Open Black Seat',
    whiteUserId: null,
    blackUserId: null,
    whiteRating: rating,
    blackRating: null,
    whiteToken: wToken,
    blackToken: null,
    hostToken: wToken,
    hostScore: 0,
    guestScore: 0,
    seriesRecorded: false,
    whiteConnected: true,
    blackConnected: false,
    drawOfferBy: null,
    takebackOfferBy: null,
    rematchVotes: { w: false, b: false },
    chat: [],
    subscribers: new Map(),
    isBotRoom: true,
    botColor: 'w',
    botRating: rating,
    botName: bot.name,
  };
  appendSystemChat(room, `${bot.name} (${rating}) opened a 5+0 challenge table.`);
  onlineRooms.set(code, room);
  return room;
}

function seedInitialLobbyShowcase(): void {
  let exhibitionCount = 0;
  let waitingChallengeCount = 0;
  for (const r of onlineRooms.values()) {
    if (r.isExhibition && r.status === 'playing') exhibitionCount++;
    if (r.isBotRoom && r.status === 'waiting' && r.isPublic) waitingChallengeCount++;
  }
  while (exhibitionCount < 2) {
    createShowcaseExhibitionRoom();
    exhibitionCount++;
  }
  if (waitingChallengeCount < 1) {
    createOpenChallengeRoom();
  }
}

function scheduleBotMoveIfNeeded(room: OnlineRoom): void {
  if (room.status !== 'playing') return;
  const turn = parseFenState(room.fen).turn;
  if (!room.isExhibition && (!room.isBotRoom || turn !== room.botColor)) return;

  if (room.botTimer) {
    clearTimeout(room.botTimer);
    room.botTimer = null;
  }

  const delayMs = room.isExhibition
    ? Math.floor(Math.random() * 1400) + 1800
    : Math.floor(Math.random() * 500) + 700;

  room.botTimer = setTimeout(() => {
    room.botTimer = null;
    if (room.status !== 'playing') return;
    const activeTurn = parseFenState(room.fen).turn;
    if (!room.isExhibition && activeTurn !== room.botColor) return;

    if (syncRoomClockAndCheckTimeout(room)) {
      broadcastRoomState(room, 'room:state');
      broadcastLobbyState();
      return;
    }

    const moveElo = room.isExhibition
      ? (activeTurn === 'w' ? room.whiteRating : room.blackRating) || 1400
      : room.botRating || 1200;
    const botMove = computeBotMove(room.fen, moveElo, room.variant, room.checksCount, room.startFen);
    if (!botMove) return;

    const applied = applyVariantMove(room.fen, botMove, room.variant, {
      startFen: room.startFen,
      checksCount: room.checksCount,
    });
    if (!applied) return;

    if (room.timeControl.mode === 'clock') {
      if (room.clockActive && room.timeControl.incMs > 0) {
        if (activeTurn === 'w' && room.whiteMs !== null) room.whiteMs += room.timeControl.incMs;
        if (activeTurn === 'b' && room.blackMs !== null) room.blackMs += room.timeControl.incMs;
      }
      room.clockActive = true;
      room.lastTickAt = Date.now();
    }

    room.checksCount = applied.checksCount;
    room.lastExplodedSquares = applied.explodedSquares;
    room.moves.push({
      san: applied.san,
      uci: applied.uci,
      from: applied.from,
      to: applied.to,
      promotion: applied.promotion,
      captured: applied.captured,
      flags: applied.flags,
      fen: applied.fen,
    });
    room.fen = applied.fen;
    room.updatedAt = Date.now();

    if (applied.gameOver) {
      room.status = 'ended';
      room.clockActive = false;
      room.result = applied.result;
      room.resultReason = applied.resultReason || 'Game over';
      recordRoomSeriesOutcome(room);
      appendSystemChat(room, `Game over (${room.result}): ${room.resultReason}`);
      broadcastLobbyState();

      if (room.isExhibition) {
        setTimeout(() => {
          onlineRooms.delete(room.code);
          seedInitialLobbyShowcase();
          broadcastLobbyState();
        }, 12_000);
      }
    } else if (room.isExhibition) {
      if (room.moves.length >= 120) {
        room.status = 'ended';
        room.clockActive = false;
        room.result = '1/2-1/2';
        room.resultReason = 'Draw by adjudication';
        recordRoomSeriesOutcome(room);
        appendSystemChat(room, 'Game over (1/2-1/2): Draw by adjudication');
        broadcastLobbyState();
        setTimeout(() => {
          onlineRooms.delete(room.code);
          seedInitialLobbyShowcase();
          broadcastLobbyState();
        }, 10_000);
      } else {
        scheduleBotMoveIfNeeded(room);
      }
    }

    broadcastRoomState(room, 'room:state');
  }, delayMs);
}

// ============================================================================
// ARENA TOURNAMENTS & ACTIVITY FEED STATE
// ============================================================================
const arenaTournaments = new Map<string, ArenaTournament>();
const activityFeed: ActivityFeedItem[] = [
  {
    id: 'act_seed_1',
    type: 'tournament_win',
    title: 'Blitz Arena Concluded',
    description: 'Viktor_G took 1st place with 16 points and earned the Tournament Champion trophy!',
    timestamp: Date.now() - 34 * 60_000,
    badge: 'ARENA',
  },
  {
    id: 'act_seed_2',
    type: 'bot_defeated',
    title: 'Bot Gauntlet Cleared',
    description: 'Sophia_Tactics defeated Nelson (1500 ELO) in 32 moves!',
    timestamp: Date.now() - 21 * 60_000,
    badge: 'GAUNTLET',
  },
  {
    id: 'act_seed_3',
    type: 'puzzle_streak',
    title: 'Daily Puzzle Master',
    description: 'Alex_Chess92 solved 10 tactical puzzles in a row (+100 Event Sparks)!',
    timestamp: Date.now() - 12 * 60_000,
    badge: 'PUZZLES',
  },
  {
    id: 'act_seed_4',
    type: 'match_ended',
    title: 'Quick Match Blitz 3+2',
    description: 'Elena_Knight won against BlitzDragon by checkmate in 38 moves.',
    timestamp: Date.now() - 5 * 60_000,
    badge: 'BLITZ',
  },
];

function pushActivityFeedItem(item: Omit<ActivityFeedItem, 'id' | 'timestamp'> & { id?: string; timestamp?: number }): void {
  const feedItem: ActivityFeedItem = {
    id: item.id || `act_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    type: item.type,
    title: item.title,
    description: item.description,
    timestamp: item.timestamp || Date.now(),
    badge: item.badge,
  };
  activityFeed.unshift(feedItem);
  if (activityFeed.length > 30) activityFeed.pop();
}

function getHourlyTournamentId(): string {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const day = String(now.getUTCDate()).padStart(2, '0');
  const hour = String(now.getUTCHours()).padStart(2, '0');
  const slotMin = now.getUTCMinutes() < 30 ? '00' : '30';
  return `hourly_${year}${month}${day}_${hour}${slotMin}`;
}

function ensureHourlyTournament(): ArenaTournament {
  const now = Date.now();
  const currentHourlyId = getHourlyTournamentId();
  let hourly = arenaTournaments.get(currentHourlyId);

  if (!hourly) {
    const nowDate = new Date();
    const slotMin = nowDate.getUTCMinutes() < 30 ? 0 : 30;
    const slotStart = new Date(Date.UTC(
      nowDate.getUTCFullYear(),
      nowDate.getUTCMonth(),
      nowDate.getUTCDate(),
      nowDate.getUTCHours(),
      slotMin, 0, 0
    )).getTime();

    const startsAt = slotStart;
    const durationMin = 30;
    const endsAt = startsAt + durationMin * 60_000;
    const status: 'active' | 'completed' = now < endsAt ? 'active' : 'completed';

    hourly = {
      id: currentHourlyId,
      name: `Hourly Blitz Arena (${String(nowDate.getUTCHours()).padStart(2, '0')}:${String(slotMin).padStart(2, '0')} UTC)`,
      type: 'hourly',
      timeControlId: '3_2',
      timeControl: { mode: 'clock', baseMs: 3 * 60_000, incMs: 2000 },
      durationMin: 30,
      startsAt,
      endsAt,
      status,
      players: {},
      activePairings: [],
      recentResults: [
        {
          whiteName: 'Viktor_G',
          blackName: 'Alex_Chess92',
          result: '1-0',
          reason: 'Checkmate in 29 moves',
          timestamp: now - 4 * 60_000,
        },
        {
          whiteName: 'Sophia_Tactics',
          blackName: 'Elena_Knight',
          result: '1/2-1/2',
          reason: 'Perpetual check',
          timestamp: now - 2 * 60_000,
        },
      ],
    };

    const initialBots = [
      BOT_OPPONENT_PROFILES[0],
      BOT_OPPONENT_PROFILES[1],
      BOT_OPPONENT_PROFILES[2],
      BOT_OPPONENT_PROFILES[3],
    ];
    for (const b of initialBots) {
      hourly.players[`bot_${b.name.toLowerCase()}`] = {
        id: `bot_${b.name.toLowerCase()}`,
        username: b.name,
        rating: 1320 + b.ratingOffset,
        flair: b.flair,
        title: b.title,
        score: Math.floor(Math.random() * 5) + 1,
        streak: Math.random() > 0.6 ? 2 : 0,
        wins: Math.floor(Math.random() * 2) + 1,
        losses: Math.floor(Math.random() * 2),
        draws: 0,
        status: 'waiting',
        isBot: true,
      };
    }

    arenaTournaments.set(currentHourlyId, hourly);
  } else {
    if (hourly.status === 'active' && now >= hourly.endsAt) {
      concludeTournament(hourly);
    }
  }

  return hourly;
}

function getUpcomingHourlyTournament(): ArenaTournament {
  const nowDate = new Date();
  const currentSlotMin = nowDate.getUTCMinutes() < 30 ? 0 : 30;
  const nextSlotStartMs =
    Date.UTC(
      nowDate.getUTCFullYear(),
      nowDate.getUTCMonth(),
      nowDate.getUTCDate(),
      nowDate.getUTCHours(),
      currentSlotMin,
      0,
      0
    ) +
    30 * 60_000;
  const nextDate = new Date(nextSlotStartMs);
  const startsAt = nextSlotStartMs;
  const id = `hourly_${nextDate.getUTCFullYear()}${String(nextDate.getUTCMonth() + 1).padStart(2, '0')}${String(nextDate.getUTCDate()).padStart(2, '0')}_${String(nextDate.getUTCHours()).padStart(2, '0')}${String(nextDate.getUTCMinutes()).padStart(2, '0')}`;

  let tourney = arenaTournaments.get(id);
  if (!tourney) {
    tourney = {
      id,
      name: `Hourly Blitz Arena (${String(nextDate.getUTCHours()).padStart(2, '0')}:${String(nextDate.getUTCMinutes()).padStart(2, '0')} UTC)`,
      type: 'hourly',
      timeControlId: '3_2',
      timeControl: { mode: 'clock', baseMs: 3 * 60_000, incMs: 2000 },
      durationMin: 30,
      startsAt,
      endsAt: startsAt + 30 * 60_000,
      status: 'upcoming',
      players: {},
      activePairings: [],
      recentResults: [],
    };
    arenaTournaments.set(id, tourney);
  }
  return tourney;
}

function concludeTournament(tourney: ArenaTournament): void {
  if (tourney.status === 'completed') return;
  tourney.status = 'completed';
  const playerList = Object.values(tourney.players).sort((a, b) => b.score - a.score);
  if (playerList.length > 0 && playerList[0].score > 0) {
    const winner = playerList[0];
    tourney.winner = {
      username: winner.username,
      score: winner.score,
      flair: 'tournament-champion',
      title: 'Tournament Champion',
    };
    const user = usersById.get(winner.id) || usersByLower.get(winner.username.toLowerCase());
    if (user) {
      if (!user.unlockedItems.includes('flair:tournament-champion')) {
        user.unlockedItems.push('flair:tournament-champion');
      }
      user.eventCurrency += 50;
      user.flair = 'tournament-champion';
      user.updatedAt = Date.now();
      void persistUsersToDisk();
    }
    pushActivityFeedItem({
      type: 'tournament_win',
      title: `${tourney.name} Finished!`,
      description: `${winner.username} claimed 1st place with ${winner.score} pts! Awarded 'Tournament Champion' flair & +50 Event Sparks.`,
      badge: 'CHAMPION',
    });
  }
}

function handleTournamentGameEnded(tournamentId: string, room: OnlineRoom): void {
  const tourney = arenaTournaments.get(tournamentId);
  if (!tourney) return;

  const whitePlayer =
    (room.whiteUserId ? tourney.players[room.whiteUserId] : null) ||
    tourney.players[`bot_${room.whiteName.toLowerCase()}`] ||
    Object.values(tourney.players).find((p) => p.username === room.whiteName);
  const blackPlayer =
    (room.blackUserId ? tourney.players[room.blackUserId] : null) ||
    tourney.players[`bot_${room.blackName.toLowerCase()}`] ||
    Object.values(tourney.players).find((p) => p.username === room.blackName);

  if (room.result === '1-0') {
    if (whitePlayer) {
      whitePlayer.wins += 1;
      const pts = whitePlayer.streak >= 2 ? 4 : 2;
      whitePlayer.score += pts;
      whitePlayer.streak += 1;
    }
    if (blackPlayer) {
      blackPlayer.losses += 1;
      blackPlayer.streak = 0;
    }
  } else if (room.result === '0-1') {
    if (blackPlayer) {
      blackPlayer.wins += 1;
      const pts = blackPlayer.streak >= 2 ? 4 : 2;
      blackPlayer.score += pts;
      blackPlayer.streak += 1;
    }
    if (whitePlayer) {
      whitePlayer.losses += 1;
      whitePlayer.streak = 0;
    }
  } else if (room.result === '1/2-1/2') {
    if (whitePlayer) {
      whitePlayer.draws += 1;
      const pts = whitePlayer.streak >= 2 ? 2 : 1;
      whitePlayer.score += pts;
    }
    if (blackPlayer) {
      blackPlayer.draws += 1;
      const pts = blackPlayer.streak >= 2 ? 2 : 1;
      blackPlayer.score += pts;
    }
  }

  tourney.activePairings = tourney.activePairings.filter((p) => p.roomCode !== room.code);
  tourney.recentResults.unshift({
    whiteName: room.whiteName,
    blackName: room.blackName,
    result: room.result as '1-0' | '0-1' | '1/2-1/2',
    reason: room.resultReason,
    timestamp: Date.now(),
  });
  if (tourney.recentResults.length > 25) tourney.recentResults.pop();

  setTimeout(() => {
    if (whitePlayer) {
      whitePlayer.status = 'waiting';
      whitePlayer.currentRoomCode = undefined;
    }
    if (blackPlayer) {
      blackPlayer.status = 'waiting';
      blackPlayer.currentRoomCode = undefined;
    }
  }, 1200);
}

function pairTournamentMatch(tourney: ArenaTournament, p1: TournamentPlayer, p2: TournamentPlayer): void {
  const code = generateRoomCode();
  const hostWhite = crypto.randomInt(0, 2) === 0;
  const p1Token = generateSeatToken();
  const p2Token = generateSeatToken();
  const startFen = new Chess().fen();
  const now = Date.now();

  const whitePlayer = hostWhite ? p1 : p2;
  const blackPlayer = hostWhite ? p2 : p1;
  const whiteToken = hostWhite ? p1Token : p2Token;
  const blackToken = hostWhite ? p2Token : p1Token;

  const isBotRoom = Boolean(p1.isBot || p2.isBot);
  const botColor = p1.isBot ? (hostWhite ? 'w' : 'b') : p2.isBot ? (hostWhite ? 'b' : 'w') : null;
  const botRating = p1.isBot ? p1.rating : p2.isBot ? p2.rating : null;
  const botName = p1.isBot ? p1.username : p2.isBot ? p2.username : undefined;

  const room: OnlineRoom = {
    code,
    createdAt: now,
    updatedAt: now,
    isPublic: false,
    variant: 'standard',
    variantLabel: `Arena: ${tourney.name}`,
    checksCount: { w: 0, b: 0 },
    lastExplodedSquares: [],
    allowTakebacks: false,
    startFen,
    fen: startFen,
    moves: [],
    status: 'playing',
    result: '*',
    resultReason: '',
    timeControl: tourney.timeControl,
    whiteMs: tourney.timeControl.baseMs,
    blackMs: tourney.timeControl.baseMs,
    clockActive: false,
    lastTickAt: now,
    whiteName: whitePlayer.username,
    blackName: blackPlayer.username,
    whiteUserId: whitePlayer.isBot ? null : whitePlayer.id,
    blackUserId: blackPlayer.isBot ? null : blackPlayer.id,
    whiteRating: whitePlayer.rating,
    blackRating: blackPlayer.rating,
    whiteToken,
    blackToken,
    hostToken: whiteToken,
    hostScore: 0,
    guestScore: 0,
    seriesRecorded: false,
    whiteConnected: true,
    blackConnected: true,
    drawOfferBy: null,
    takebackOfferBy: null,
    rematchVotes: { w: false, b: false },
    chat: [],
    subscribers: new Map(),
    isBotRoom,
    botColor,
    botRating,
    botName,
    tournamentId: tourney.id,
  };

  appendSystemChat(room, `Arena Match: ${room.whiteName} vs ${room.blackName}`);
  onlineRooms.set(code, room);

  p1.status = 'playing';
  p1.currentRoomCode = code;
  p2.status = 'playing';
  p2.currentRoomCode = code;

  tourney.activePairings.push({
    roomCode: code,
    whiteId: whitePlayer.id,
    whiteName: whitePlayer.username,
    whiteRating: whitePlayer.rating,
    blackId: blackPlayer.id,
    blackName: blackPlayer.username,
    blackRating: blackPlayer.rating,
    startedAt: now,
  });

  if (isBotRoom && botColor === 'w') {
    scheduleBotMoveIfNeeded(room);
  }
}

function runTournamentPairings(tourney: ArenaTournament): void {
  const now = Date.now();
  if (now >= tourney.endsAt) {
    concludeTournament(tourney);
    return;
  }

  const waitingHumans = Object.values(tourney.players).filter((p) => p.status === 'waiting' && !p.isBot);

  while (waitingHumans.length >= 2) {
    const p1 = waitingHumans.shift()!;
    const p2 = waitingHumans.shift()!;
    pairTournamentMatch(tourney, p1, p2);
  }

  for (const human of waitingHumans) {
    const botTemplate = BOT_OPPONENT_PROFILES[Math.floor(Math.random() * BOT_OPPONENT_PROFILES.length)];
    const botId = `bot_${botTemplate.name.toLowerCase()}`;
    let botPlayer = tourney.players[botId];
    if (!botPlayer) {
      botPlayer = {
        id: botId,
        username: botTemplate.name,
        rating: Math.max(400, Math.min(2600, human.rating + botTemplate.ratingOffset)),
        flair: botTemplate.flair,
        title: botTemplate.title,
        score: Math.max(0, human.score - 1 + Math.floor(Math.random() * 3)),
        streak: 0,
        wins: Math.floor(human.wins * 0.8),
        losses: Math.floor(human.losses * 0.8),
        draws: 0,
        status: 'waiting',
        isBot: true,
      };
      tourney.players[botId] = botPlayer;
    }
    if (botPlayer.status === 'waiting') {
      pairTournamentMatch(tourney, human, botPlayer);
    }
  }
}

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const onlineRooms = new Map<string, OnlineRoom>();
const MAX_ROOMS = 400;

interface LobbySubscriber {
  ws: WebSocket;
  passive: boolean;
  queueTcId: string | null;
  playerName: string;
  userId: string | null;
  playerRating: number | null;
  joinedQueueAt: number;
}
const lobbyClients = new Map<WebSocket, LobbySubscriber>();

const QUICK_MATCH_PRESETS: Record<string, { mode: 'clock' | 'unlimited'; baseMin: number; incSec: number }> = {
  '1_0': { mode: 'clock', baseMin: 1, incSec: 0 },
  '3_0': { mode: 'clock', baseMin: 3, incSec: 0 },
  '3_2': { mode: 'clock', baseMin: 3, incSec: 2 },
  '5_0': { mode: 'clock', baseMin: 5, incSec: 0 },
  '10_0': { mode: 'clock', baseMin: 10, incSec: 0 },
  '15_10': { mode: 'clock', baseMin: 15, incSec: 10 },
};

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += ROOM_ALPHABET[crypto.randomInt(0, ROOM_ALPHABET.length)];
    }
    if (!onlineRooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function generateSeatToken(): string {
  return crypto.randomBytes(18).toString('hex');
}

function normalizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
}

function getLiveClocks(room: OnlineRoom): { whiteMs: number | null; blackMs: number | null } {
  if (room.timeControl.mode !== 'clock') {
    return { whiteMs: null, blackMs: null };
  }
  if (!room.clockActive || room.status !== 'playing') {
    return { whiteMs: room.whiteMs, blackMs: room.blackMs };
  }
  const elapsed = Math.max(0, Date.now() - room.lastTickAt);
  const turn = parseFenState(room.fen).turn;
  return {
    whiteMs: turn === 'w' && room.whiteMs !== null ? Math.max(0, room.whiteMs - elapsed) : room.whiteMs,
    blackMs: turn === 'b' && room.blackMs !== null ? Math.max(0, room.blackMs - elapsed) : room.blackMs,
  };
}

function syncRoomClockAndCheckTimeout(room: OnlineRoom): boolean {
  if (room.timeControl.mode !== 'clock' || !room.clockActive || room.status !== 'playing') {
    return false;
  }
  const now = Date.now();
  const elapsed = Math.max(0, now - room.lastTickAt);
  room.lastTickAt = now;
  const turn = parseFenState(room.fen).turn;

  if (turn === 'w' && room.whiteMs !== null) {
    room.whiteMs = Math.max(0, room.whiteMs - elapsed);
    if (room.whiteMs <= 0) {
      room.status = 'ended';
      room.result = '0-1';
      room.resultReason = 'Black wins on time';
      room.clockActive = false;
      room.updatedAt = now;
      recordRoomSeriesOutcome(room);
      return true;
    }
  } else if (turn === 'b' && room.blackMs !== null) {
    room.blackMs = Math.max(0, room.blackMs - elapsed);
    if (room.blackMs <= 0) {
      room.status = 'ended';
      room.result = '1-0';
      room.resultReason = 'White wins on time';
      room.clockActive = false;
      room.updatedAt = now;
      recordRoomSeriesOutcome(room);
      return true;
    }
  }
  return false;
}

function getSeatCosmetics(userId: string | null): {
  role: UserRole | null;
  title: string;
  flair: FlairId;
  clanTag: string | null;
} {
  if (!userId) return { role: null, title: '', flair: 'none', clanTag: null };
  const acc = usersById.get(userId);
  if (!acc) return { role: null, title: '', flair: 'none', clanTag: null };
  return {
    role: acc.role,
    title: acc.title,
    flair: acc.flair,
    clanTag: getUserClanTag(acc),
  };
}

function serializeRoomSnapshot(room: OnlineRoom) {
  const clocks = getLiveClocks(room);
  const whiteIsHost = Boolean(room.whiteToken && room.whiteToken === room.hostToken);
  const whiteScore = whiteIsHost ? room.hostScore : room.guestScore;
  const blackScore = whiteIsHost ? room.guestScore : room.hostScore;
  const whiteCos = getSeatCosmetics(room.whiteUserId);
  const blackCos = getSeatCosmetics(room.blackUserId);

  return {
    code: room.code,
    isPublic: room.isPublic,
    variant: room.variant,
    variantLabel: room.variantLabel,
    checksCount: room.checksCount,
    lastExplodedSquares: room.lastExplodedSquares,
    allowTakebacks: room.allowTakebacks,
    startFen: room.startFen,
    fen: room.fen,
    moves: room.moves,
    status: room.status,
    result: room.result,
    resultReason: room.resultReason,
    timeControl: room.timeControl,
    whiteMs: clocks.whiteMs,
    blackMs: clocks.blackMs,
    clockActive: room.clockActive,
    serverNow: Date.now(),
    white: {
      name: room.whiteName,
      rating: room.whiteRating,
      role: whiteCos.role,
      title: whiteCos.title,
      flair: whiteCos.flair,
      clanTag: whiteCos.clanTag,
      joined: Boolean(room.whiteToken),
      connected: room.whiteConnected,
      score: whiteScore,
    },
    black: {
      name: room.blackName,
      rating: room.blackRating,
      role: blackCos.role,
      title: blackCos.title,
      flair: blackCos.flair,
      clanTag: blackCos.clanTag,
      joined: Boolean(room.blackToken),
      connected: room.blackConnected,
      score: blackScore,
    },
    drawOfferBy: room.drawOfferBy,
    takebackOfferBy: room.takebackOfferBy,
    rematchVotes: room.rematchVotes,
    chat: room.chat.slice(-60),
    spectators: Math.max(0, room.subscribers.size - (room.whiteConnected ? 1 : 0) - (room.blackConnected ? 1 : 0)),
  };
}

function getUserPresenceStatus(userId: string): { presence: 'online' | 'in-game' | 'offline'; currentRoomCode: string | null } {
  for (const room of onlineRooms.values()) {
    if (room.status === 'playing' && (room.whiteUserId === userId || room.blackUserId === userId)) {
      recomputePresence(room);
      const isWhiteConn = room.whiteUserId === userId && room.whiteConnected;
      const isBlackConn = room.blackUserId === userId && room.blackConnected;
      if (isWhiteConn || isBlackConn) {
        return { presence: 'in-game', currentRoomCode: room.code };
      }
    }
  }
  for (const sub of lobbyClients.values()) {
    if (sub.ws.readyState === WebSocket.OPEN && sub.userId === userId) {
      return { presence: 'online', currentRoomCode: null };
    }
  }
  return { presence: 'offline', currentRoomCode: null };
}

function pushToUserSockets(userId: string, payload: unknown): number {
  const encoded = JSON.stringify(payload);
  let delivered = 0;
  for (const [sock, sub] of lobbyClients.entries()) {
    if (sock.readyState === WebSocket.OPEN && sub.userId === userId) {
      sock.send(encoded);
      delivered++;
    }
  }
  return delivered;
}

function broadcastDoubleXp(): void {
  const payload = JSON.stringify({
    type: 'doublexp:update',
    doubleXpUntilMs: serverMeta.doubleXpUntilMs,
  });
  for (const [sock] of lobbyClients.entries()) {
    if (sock.readyState === WebSocket.OPEN) {
      sock.send(payload);
    }
  }
}

function serializeLobbySnapshot() {
  const rooms: Array<{
    code: string;
    variant: ChessVariantId;
    variantLabel: string;
    allowTakebacks: boolean;
    status: 'waiting' | 'playing' | 'ended';
    timeControl: OnlineRoom['timeControl'];
    whiteName: string;
    blackName: string;
    whiteRating: number | null;
    blackRating: number | null;
    whiteRole: UserRole | null;
    blackRole: UserRole | null;
    whiteTitle: string;
    blackTitle: string;
    whiteFlair: FlairId;
    blackFlair: FlairId;
    whiteClanTag: string | null;
    blackClanTag: string | null;
    isOwnerMatch: boolean;
    whiteJoined: boolean;
    blackJoined: boolean;
    movesCount: number;
    spectators: number;
    createdAt: number;
  }> = [];

  for (const room of onlineRooms.values()) {
    const isOwnerMatch =
      room.whiteUserId === 'usr_owner_hp12lolol' || room.blackUserId === 'usr_owner_hp12lolol';
    if ((!room.isPublic && !(isOwnerMatch && room.status === 'playing')) || room.status === 'ended') continue;
    recomputePresence(room);
    const wCos = getSeatCosmetics(room.whiteUserId);
    const bCos = getSeatCosmetics(room.blackUserId);
    rooms.push({
      code: room.code,
      variant: room.variant,
      variantLabel: room.variantLabel,
      allowTakebacks: room.allowTakebacks,
      status: room.status,
      timeControl: room.timeControl,
      whiteName: room.whiteName,
      blackName: room.blackName,
      whiteRating: room.whiteRating,
      blackRating: room.blackRating,
      whiteRole: wCos.role,
      blackRole: bCos.role,
      whiteTitle: wCos.title,
      blackTitle: bCos.title,
      whiteFlair: wCos.flair,
      blackFlair: bCos.flair,
      whiteClanTag: wCos.clanTag,
      blackClanTag: bCos.clanTag,
      isOwnerMatch,
      whiteJoined: Boolean(room.whiteToken),
      blackJoined: Boolean(room.blackToken),
      movesCount: room.moves.length,
      spectators: Math.max(0, room.subscribers.size - (room.whiteConnected ? 1 : 0) - (room.blackConnected ? 1 : 0)),
      createdAt: room.createdAt,
    });
  }

  rooms.sort((a, b) => {
    if (a.isOwnerMatch !== b.isOwnerMatch) return a.isOwnerMatch ? -1 : 1;
    if (a.status !== b.status) return a.status === 'waiting' ? -1 : 1;
    return b.createdAt - a.createdAt;
  });

  const queueCounts: Record<string, number> = {};
  let totalQueued = 0;
  let activeLobbyCount = 0;
  for (const sub of lobbyClients.values()) {
    if (sub.ws.readyState !== WebSocket.OPEN) continue;
    if (!sub.passive) activeLobbyCount++;
    if (!sub.passive && sub.queueTcId) {
      queueCounts[sub.queueTcId] = (queueCounts[sub.queueTcId] || 0) + 1;
      totalQueued++;
    }
  }
  const simulatedBase = 42 + Math.floor(Math.sin(Date.now() / 90000) * 7);
  return {
    rooms: rooms.slice(0, 35),
    queueCounts,
    totalQueued,
    lobbyOnline: Math.max(simulatedBase, activeLobbyCount + 38),
    activityFeed: activityFeed.slice(0, 15),
    doubleXpUntilMs: serverMeta.doubleXpUntilMs,
  };
}

function broadcastLobbyState() {
  if (lobbyClients.size === 0) return;
  const payload = JSON.stringify({
    type: 'lobby:state',
    ...serializeLobbySnapshot(),
  });
  for (const [sock, sub] of lobbyClients.entries()) {
    if (!sub.passive && sock.readyState === WebSocket.OPEN) {
      sock.send(payload);
    }
  }
}

function broadcastAnnouncement() {
  const payload = JSON.stringify({
    type: 'announcement:update',
    announcement: activeAnnouncement,
  });
  for (const [sock] of lobbyClients.entries()) {
    if (sock.readyState === WebSocket.OPEN) {
      sock.send(payload);
    }
  }
  for (const room of onlineRooms.values()) {
    for (const [client] of room.subscribers.entries()) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  }
}

function broadcastRoomState(room: OnlineRoom, type: string = 'room:state') {
  recomputePresence(room);
  const snapshot = serializeRoomSnapshot(room);
  for (const [client, meta] of room.subscribers.entries()) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(
        JSON.stringify({
          type,
          room: snapshot,
          yourSeat: resolveSeatForToken(room, meta.token),
        })
      );
    }
  }
}

function appendSystemChat(room: OnlineRoom, text: string) {
  room.chat.push({
    id: `sys_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    senderColor: 'system',
    senderName: 'Match Arbiter',
    text,
    timestamp: Date.now(),
  });
  if (room.chat.length > 80) {
    room.chat = room.chat.slice(-80);
  }
}

async function startServer() {
  await seedOwnerAccount();
  ensureHourlyTournament();
  seedInitialLobbyShowcase();

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const key = process.env.GEMINI_API_KEY;
    res.json({
      ok: true,
      geminiConfigured: Boolean(key && key !== 'MY_GEMINI_API_KEY'),
      eventActive: Date.now() < THE_BEGINNING_EVENT.endsAtMs,
    });
  });

  app.get('/api/announcement', (_req: Request, res: Response) => {
    res.json({
      announcement: activeAnnouncement,
      eventActive: Date.now() < THE_BEGINNING_EVENT.endsAtMs,
      eventEndsAtMs: THE_BEGINNING_EVENT.endsAtMs,
    });
  });

  // ============================================================================
  // USER AUTHENTICATION, COSMETICS & LAUNCH EVENT ROUTES
  // ============================================================================
  app.post('/api/auth/register', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      username?: unknown;
      password?: unknown;
      skillTier?: unknown;
    };
    const username = sanitizeShortString(body.username, 24).replace(/\s+/g, ' ');
    const password = typeof body.password === 'string' ? body.password : '';

    if (!USERNAME_PATTERN.test(username)) {
      res.status(400).json({
        error: 'Username must be 2-24 characters using letters, numbers, spaces, ., _, or -.',
      });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }

    const lower = username.toLowerCase();
    if (usersByLower.has(lower)) {
      res.status(409).json({ error: 'That username is already taken.' });
      return;
    }

    const tierKey =
      typeof body.skillTier === 'string' &&
      (body.skillTier === 'beginner' ||
        body.skillTier === 'casual' ||
        body.skillTier === 'intermediate' ||
        body.skillTier === 'advanced')
        ? (body.skillTier as StarterSkillTier)
        : 'intermediate';
    const starterElo = STARTER_SKILL_TIERS[tierKey].elo;

    const passwordHash = await bcrypt.hash(password, 10);
    if (usersByLower.has(lower)) {
      res.status(409).json({ error: 'That username is already taken.' });
      return;
    }

    const now = Date.now();
    const todayKey = getUtcDateKey(now);
    const user: StoredUserAccount = {
      id: `usr_${crypto.randomBytes(12).toString('hex')}`,
      username,
      usernameLower: lower,
      passwordHash,
      role: 'user',
      banned: false,
      rating: starterElo,
      wins: 0,
      losses: 0,
      draws: 0,
      title: '',
      flair: 'pawn-spark',
      equippedBoard: 'classic-green',
      equippedPiece: 'cburnett',
      equippedHighlight: 'teal',
      preferences: { ...DEFAULT_USER_PREFERENCES },
      unlockedItems: [...FREE_DEFAULT_ITEM_KEYS],
      eventCurrency: 100,
      infiniteUnlock: false,
      defeatedBots: [],
      bossStageCleared: 0,
      matchHistory: [],
      dailyQuestsDate: todayKey,
      dailyQuests: buildDefaultDailyQuests(todayKey),
      friends: [],
      friendRequestsIn: [],
      friendRequestsOut: [],
      clanId: null,
      redeemedCodes: [],
      createdAt: now,
      updatedAt: now,
    };

    usersById.set(user.id, user);
    usersByLower.set(user.usernameLower, user);
    await persistUsersToDisk();

    res.status(201).json({
      token: signSessionToken(user),
      user: toPublicUser(user),
    });
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { username?: unknown; password?: unknown };
    const username = sanitizeShortString(body.username, 24).replace(/\s+/g, ' ');
    const password = typeof body.password === 'string' ? body.password : '';

    if (!username || !password || password.length > 128) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const user = usersByLower.get(username.toLowerCase());
    if (!user) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    if (user.banned) {
      res.status(403).json({ error: 'This account has been suspended by the site owner.' });
      return;
    }

    res.json({
      token: signSessionToken(user),
      user: toPublicUser(user),
    });
  });

  app.get('/api/auth/me', (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }
    res.json({ user: toPublicUser(user) });
  });

  app.patch('/api/auth/username', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const body = (req.body ?? {}) as { username?: unknown };
    const nextUsername = sanitizeShortString(body.username, 24).replace(/\s+/g, ' ');
    if (!USERNAME_PATTERN.test(nextUsername)) {
      res.status(400).json({
        error: 'Username must be 2-24 characters using letters, numbers, spaces, ., _, or -.',
      });
      return;
    }

    const nextLower = nextUsername.toLowerCase();
    const existingOwner = usersByLower.get(nextLower);
    if (existingOwner && existingOwner.id !== user.id) {
      res.status(409).json({ error: 'That username is already taken.' });
      return;
    }

    usersByLower.delete(user.usernameLower);
    user.username = nextUsername;
    user.usernameLower = nextLower;
    user.updatedAt = Date.now();
    usersByLower.set(user.usernameLower, user);
    await persistUsersToDisk();

    res.json({
      token: signSessionToken(user),
      user: toPublicUser(user),
    });
  });

  app.patch('/api/auth/cosmetics', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const body = (req.body ?? {}) as {
      equippedBoard?: unknown;
      equippedPiece?: unknown;
      equippedHighlight?: unknown;
      flair?: unknown;
      title?: unknown;
    };
    const isOwnerCheat = user.role === 'owner' && user.infiniteUnlock;

    const canUse = (catalogKey: string) => isOwnerCheat || user.unlockedItems.includes(catalogKey);

    if (body.equippedBoard !== undefined) {
      if (!isValidBoardTheme(body.equippedBoard)) {
        res.status(400).json({ error: 'Invalid board theme.' });
        return;
      }
      if (!canUse(`board:${body.equippedBoard}`)) {
        res.status(403).json({ error: 'Board theme is locked.' });
        return;
      }
      user.equippedBoard = body.equippedBoard;
    }

    if (body.equippedPiece !== undefined) {
      if (!isValidPieceTheme(body.equippedPiece)) {
        res.status(400).json({ error: 'Invalid piece style.' });
        return;
      }
      if (!canUse(`piece:${body.equippedPiece}`)) {
        res.status(403).json({ error: 'Piece style is locked.' });
        return;
      }
      user.equippedPiece = body.equippedPiece;
    }

    if (body.equippedHighlight !== undefined) {
      if (!isValidHighlight(body.equippedHighlight)) {
        res.status(400).json({ error: 'Invalid highlight style.' });
        return;
      }
      if (!canUse(`highlight:${body.equippedHighlight}`)) {
        res.status(403).json({ error: 'Highlight style is locked.' });
        return;
      }
      user.equippedHighlight = body.equippedHighlight;
    }

    if (body.flair !== undefined) {
      if (!isValidFlair(body.flair)) {
        res.status(400).json({ error: 'Invalid flair selection.' });
        return;
      }
      if (!canUse(`flair:${body.flair}`)) {
        res.status(403).json({ error: 'Flair is locked.' });
        return;
      }
      user.flair = body.flair;
    }

    if (body.title !== undefined) {
      const cleanTitle = sanitizeShortString(body.title, 32);
      const titleKey = cleanTitle === '' ? 'title:none' : `title:${cleanTitle}`;
      if (!canUse(titleKey)) {
        res.status(403).json({ error: 'Title is locked.' });
        return;
      }
      user.title = cleanTitle;
    }

    user.updatedAt = Date.now();
    await persistUsersToDisk();
    res.json({ user: toPublicUser(user) });
  });

  app.patch('/api/auth/preferences', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const body = (req.body ?? {}) as Partial<Record<keyof UserPreferences, unknown>>;
    const current = normalizeUserPreferences(user.preferences);

    const next: UserPreferences = {
      ...current,
      ...(typeof body.soundEnabled === 'boolean' ? { soundEnabled: body.soundEnabled } : {}),
      ...(typeof body.soundVolume === 'number' && Number.isFinite(body.soundVolume)
        ? { soundVolume: Math.min(100, Math.max(0, Math.round(body.soundVolume))) }
        : {}),
      ...(typeof body.showCoordinates === 'boolean' ? { showCoordinates: body.showCoordinates } : {}),
      ...(body.animationSpeed === 'none' ||
      body.animationSpeed === 'fast' ||
      body.animationSpeed === 'normal' ||
      body.animationSpeed === 'smooth'
        ? { animationSpeed: body.animationSpeed }
        : {}),
      ...(typeof body.autoQueen === 'boolean' ? { autoQueen: body.autoQueen } : {}),
      ...(typeof body.showLegalMoves === 'boolean' ? { showLegalMoves: body.showLegalMoves } : {}),
      ...(typeof body.highlightLastMove === 'boolean'
        ? { highlightLastMove: body.highlightLastMove }
        : {}),
      ...(body.moveInputMode === 'both' || body.moveInputMode === 'drag' || body.moveInputMode === 'click'
        ? { moveInputMode: body.moveInputMode }
        : {}),
      ...(typeof body.premovesEnabled === 'boolean' ? { premovesEnabled: body.premovesEnabled } : {}),
      ...(typeof body.showEvalBar === 'boolean' ? { showEvalBar: body.showEvalBar } : {}),
      ...(typeof body.showClassificationBadges === 'boolean'
        ? { showClassificationBadges: body.showClassificationBadges }
        : {}),
      ...(typeof body.waterRippleEnabled === 'boolean'
        ? { waterRippleEnabled: body.waterRippleEnabled }
        : {}),
    };

    user.preferences = next;
    user.updatedAt = Date.now();
    await persistUsersToDisk();
    res.json({ user: toPublicUser(user) });
  });

  app.post('/api/auth/bot-result', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const body = (req.body ?? {}) as { botId?: unknown; outcome?: unknown };
    const botId = sanitizeShortString(body.botId, 48);
    const outcome = body.outcome;
    if (!botId || (outcome !== 'win' && outcome !== 'loss' && outcome !== 'draw')) {
      res.status(400).json({ error: 'Valid botId and outcome are required.' });
      return;
    }

    if (outcome === 'win' && !user.defeatedBots.includes(botId)) {
      user.defeatedBots.push(botId);
    }

    awardEventSparks(user, outcome === 'win' ? 25 : outcome === 'draw' ? 12 : 8);
    if (outcome === 'win') {
      advanceDailyQuest(user, 'bots', 1);
    }
    user.updatedAt = Date.now();
    await persistUsersToDisk();

    res.json({ user: toPublicUser(user), dailyQuests: user.dailyQuests });
  });

  app.post('/api/boss/result', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const body = (req.body ?? {}) as {
      stageId?: unknown;
      outcome?: unknown;
      playerColor?: unknown;
      resultReason?: unknown;
      startFen?: unknown;
      pgn?: unknown;
      moves?: unknown;
    };
    const stageId = sanitizeShortString(body.stageId, 48);
    const stage = findBossStageById(stageId);
    const outcome = body.outcome;
    if (!stage || (outcome !== 'win' && outcome !== 'loss' && outcome !== 'draw')) {
      res.status(400).json({ error: 'Valid boss stageId and outcome are required.' });
      return;
    }

    const unlockedBefore = user.bossStageCleared ?? 0;
    if (user.role !== 'owner' && stage.stage > unlockedBefore + 1) {
      res.status(403).json({ error: `Clear Stage ${unlockedBefore + 1} before challenging ${stage.name}.` });
      return;
    }

    const score: 1 | 0.5 | 0 = outcome === 'win' ? 1 : outcome === 'draw' ? 0.5 : 0;
    user.rating = computeNewElo(user.rating, stage.elo, score);
    if (outcome === 'win') user.wins += 1;
    else if (outcome === 'loss') user.losses += 1;
    else user.draws += 1;

    let unlockedReward: string | null = null;
    let sparksAwarded = 0;

    if (outcome === 'win') {
      if (stage.stage > unlockedBefore) {
        user.bossStageCleared = stage.stage;
      }
      if (!user.defeatedBots.includes(stage.id)) {
        user.defeatedBots.push(stage.id);
      }
      sparksAwarded = awardEventSparks(user, stage.rewardSparks);
      if (stage.rewardCatalogKey && !user.unlockedItems.includes(stage.rewardCatalogKey)) {
        user.unlockedItems.push(stage.rewardCatalogKey);
        unlockedReward = stage.rewardCatalogKey;
      }
      advanceDailyQuest(user, 'bots', 1);
      pushActivityFeedItem({
        type: 'boss_defeated',
        title: `Boss Stage ${stage.stage} Cleared`,
        description: `${user.username} defeated ${stage.name} (${stage.elo} ELO) and earned +${sparksAwarded} Sparks!`,
        badge: `BOSS ${stage.stage}`,
      });
    } else {
      sparksAwarded = awardEventSparks(user, outcome === 'draw' ? 15 : 8);
    }

    const rawMoves = Array.isArray(body.moves) ? body.moves.slice(0, 300) : [];
    const safeMoves: OnlineMoveRecord[] = rawMoves
      .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
      .map((m) => ({
        san: sanitizeShortString(m.san, 16),
        uci: sanitizeShortString(m.uci, 10),
        from: sanitizeShortString(m.from, 4),
        to: sanitizeShortString(m.to, 4),
        ...(typeof m.promotion === 'string' ? { promotion: m.promotion.slice(0, 1) } : {}),
        ...(typeof m.captured === 'string' ? { captured: m.captured.slice(0, 2) } : {}),
        ...(typeof m.flags === 'string' ? { flags: m.flags.slice(0, 6) } : {}),
        fen: sanitizeShortString(m.fen, 140),
      }))
      .filter((m) => m.san && m.fen);

    if (safeMoves.length > 0) {
      const pColor: SeatColor = body.playerColor === 'b' ? 'b' : 'w';
      const resultStr: '1-0' | '0-1' | '1/2-1/2' =
        outcome === 'draw' ? '1/2-1/2' : (outcome === 'win' && pColor === 'w') || (outcome === 'loss' && pColor === 'b') ? '1-0' : '0-1';
      const startFen = sanitizeShortString(body.startFen, 140) || new Chess().fen();
      const whiteName = pColor === 'w' ? user.username : `${stage.name} (Boss ${stage.stage})`;
      const blackName = pColor === 'b' ? user.username : `${stage.name} (Boss ${stage.stage})`;
      appendUserMatchHistory(user, {
        id: `mh_boss_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
        playedAt: Date.now(),
        mode: 'boss',
        variant: stage.variant,
        variantLabel: `Boss ${stage.stage}: ${stage.name}`,
        whiteName,
        blackName,
        whiteRating: pColor === 'w' ? user.rating : stage.elo,
        blackRating: pColor === 'b' ? user.rating : stage.elo,
        playerColor: pColor,
        result: resultStr,
        resultReason: sanitizeShortString(body.resultReason, 80) || (outcome === 'win' ? 'Boss defeated' : outcome === 'draw' ? 'Draw' : 'Boss victory'),
        startFen,
        pgn: sanitizeShortString(body.pgn, 8000) || buildMatchPgn({
          whiteName,
          blackName,
          result: resultStr,
          variant: stage.variant,
          startFen,
          moves: safeMoves,
          eventLabel: `Boss Gauntlet Stage ${stage.stage}`,
        }),
        moves: safeMoves,
      });
    }

    user.updatedAt = Date.now();
    await persistUsersToDisk();
    res.json({
      user: toPublicUser(user),
      sparksAwarded,
      unlockedReward,
      dailyQuests: user.dailyQuests,
    });
  });

  app.post('/api/event/claim', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in to claim event rewards.' });
      return;
    }

    const body = (req.body ?? {}) as { catalogKey?: unknown };
    const key = sanitizeShortString(body.catalogKey, 64);
    const item = findCosmeticByKey(key);
    if (!item) {
      res.status(404).json({ error: 'Reward item not found.' });
      return;
    }

    const isOwnerBypass = user.role === 'owner' && user.infiniteUnlock;
    if (item.availability === 'owner-only' && !isOwnerBypass) {
      res.status(403).json({ error: 'This item is exclusive to the Owner.' });
      return;
    }
    if (item.availability === 'boss-reward' && !isOwnerBypass) {
      res.status(403).json({ error: 'Defeat the corresponding Boss Gauntlet stage to unlock this reward.' });
      return;
    }
    if (item.availability === 'clan-reward' && !isOwnerBypass) {
      res.status(403).json({ error: 'Join or found a Clan in the Clans tab to unlock this reward.' });
      return;
    }

    const eventActive = Date.now() < THE_BEGINNING_EVENT.endsAtMs;
    if (item.availability === 'event-beginning' && !eventActive && !isOwnerBypass) {
      res.status(410).json({
        error: 'The Beginning 30-day event has ended. This item is now a locked legacy reward.',
      });
      return;
    }

    if (user.unlockedItems.includes(item.catalogKey)) {
      res.json({ user: toPublicUser(user) });
      return;
    }

    if (!isOwnerBypass) {
      if (user.eventCurrency < item.eventCost) {
        res.status(400).json({
          error: `Requires ${item.eventCost} Event Sparks (you have ${user.eventCurrency}). Play games or defeat bots to earn more!`,
        });
        return;
      }
      user.eventCurrency -= item.eventCost;
    }

    user.unlockedItems.push(item.catalogKey);
    user.updatedAt = Date.now();
    await persistUsersToDisk();
    res.json({ user: toPublicUser(user) });
  });

  app.post('/api/auth/record-game', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const body = (req.body ?? {}) as { outcome?: unknown; opponentRating?: unknown };
    const outcome = body.outcome;
    if (outcome !== 'win' && outcome !== 'loss' && outcome !== 'draw') {
      res.status(400).json({ error: 'Invalid game outcome.' });
      return;
    }

    const oppRating = sanitizePlayerRating(body.opponentRating) ?? 1500;
    const score: 1 | 0.5 | 0 = outcome === 'win' ? 1 : outcome === 'draw' ? 0.5 : 0;
    user.rating = computeNewElo(user.rating, oppRating, score);
    if (outcome === 'win') user.wins += 1;
    else if (outcome === 'loss') user.losses += 1;
    else user.draws += 1;
    awardEventSparks(user, outcome === 'win' ? 20 : outcome === 'draw' ? 10 : 6);
    user.updatedAt = Date.now();
    await persistUsersToDisk();

    res.json({ user: toPublicUser(user) });
  });

  app.post('/api/auth/puzzle-reward', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const body = (req.body ?? {}) as { puzzleId?: unknown };
    const puzzleId = sanitizeShortString(body.puzzleId, 64);
    if (!puzzleId) {
      res.status(400).json({ error: 'Valid puzzleId required.' });
      return;
    }

    const awarded = awardEventSparks(user, 10) || 10;
    advanceDailyQuest(user, 'puzzles', 1);
    user.updatedAt = Date.now();
    await persistUsersToDisk();

    pushActivityFeedItem({
      type: 'puzzle_streak',
      title: 'Tactical Puzzle Solved',
      description: `${user.username} earned +${awarded} Event Sparks from a tactical puzzle!`,
      badge: 'PUZZLES',
    });

    res.json({ ok: true, user: toPublicUser(user), awarded, currency: user.eventCurrency, dailyQuests: user.dailyQuests });
  });

  // ============================================================================
  // MATCH HISTORY, DAILY QUESTS, LOCKER PROMO CODES, FRIENDS & CLANS ROUTES
  // ============================================================================
  app.get('/api/match-history', (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    res.json({ history: Array.isArray(user.matchHistory) ? user.matchHistory : [] });
  });

  app.post('/api/match-history', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const body = (req.body ?? {}) as {
      mode?: unknown;
      variant?: unknown;
      variantLabel?: unknown;
      whiteName?: unknown;
      blackName?: unknown;
      whiteRating?: unknown;
      blackRating?: unknown;
      playerColor?: unknown;
      result?: unknown;
      resultReason?: unknown;
      startFen?: unknown;
      pgn?: unknown;
      moves?: unknown;
    };

    const variant: ChessVariantId = isValidChessVariant(body.variant) ? body.variant : 'standard';
    const resultStr: '1-0' | '0-1' | '1/2-1/2' =
      body.result === '1-0' || body.result === '0-1' || body.result === '1/2-1/2' ? body.result : '1/2-1/2';
    const rawMoves = Array.isArray(body.moves) ? body.moves.slice(0, 300) : [];
    const safeMoves: OnlineMoveRecord[] = rawMoves
      .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
      .map((m) => ({
        san: sanitizeShortString(m.san, 16),
        uci: sanitizeShortString(m.uci, 10),
        from: sanitizeShortString(m.from, 4),
        to: sanitizeShortString(m.to, 4),
        ...(typeof m.promotion === 'string' ? { promotion: m.promotion.slice(0, 1) } : {}),
        ...(typeof m.captured === 'string' ? { captured: m.captured.slice(0, 2) } : {}),
        ...(typeof m.flags === 'string' ? { flags: m.flags.slice(0, 6) } : {}),
        fen: sanitizeShortString(m.fen, 140),
      }))
      .filter((m) => m.san && m.fen);

    if (safeMoves.length === 0) {
      res.status(400).json({ error: 'Match must contain at least one move.' });
      return;
    }

    const startFen = sanitizeShortString(body.startFen, 140) || new Chess().fen();
    const whiteName = sanitizeShortString(body.whiteName, 32) || 'White';
    const blackName = sanitizeShortString(body.blackName, 32) || 'Black';
    const mode: MatchHistoryEntry['mode'] =
      body.mode === 'boss' || body.mode === 'online' || body.mode === 'tournament' ? body.mode : 'bot';

    const entry: MatchHistoryEntry = {
      id: `mh_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      playedAt: Date.now(),
      mode,
      variant,
      variantLabel: sanitizeShortString(body.variantLabel, 40) || getVariantMeta(variant).label,
      whiteName,
      blackName,
      whiteRating: sanitizePlayerRating(body.whiteRating),
      blackRating: sanitizePlayerRating(body.blackRating),
      playerColor: body.playerColor === 'b' ? 'b' : 'w',
      result: resultStr,
      resultReason: sanitizeShortString(body.resultReason, 80) || 'Match completed',
      startFen,
      pgn:
        sanitizeShortString(body.pgn, 8000) ||
        buildMatchPgn({
          whiteName,
          blackName,
          result: resultStr,
          variant,
          startFen,
          moves: safeMoves,
        }),
      moves: safeMoves,
    };

    appendUserMatchHistory(user, entry);
    if (variant !== 'standard') {
      advanceDailyQuest(user, 'variant_or_online', 1);
    }
    user.updatedAt = Date.now();
    await persistUsersToDisk();
    res.json({ ok: true, entry });
  });

  app.get('/api/quests', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const reset = ensureDailyQuestsForUser(user);
    if (reset) {
      user.updatedAt = Date.now();
      await persistUsersToDisk();
    }
    res.json({
      quests: user.dailyQuests,
      dateKey: user.dailyQuestsDate,
      doubleXpUntilMs: serverMeta.doubleXpUntilMs,
    });
  });

  app.post('/api/quests/claim', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    ensureDailyQuestsForUser(user);
    const questId = sanitizeShortString((req.body ?? {}).questId, 64);
    const quest = user.dailyQuests.find((q) => q.id === questId);
    if (!quest) {
      res.status(404).json({ error: 'Quest not found.' });
      return;
    }
    if (quest.claimed) {
      res.status(400).json({ error: 'Quest reward already claimed.' });
      return;
    }
    if (quest.progress < quest.target) {
      res.status(400).json({ error: `Complete progress (${quest.progress}/${quest.target}) before claiming.` });
      return;
    }

    quest.claimed = true;
    const sparksAwarded = awardEventSparks(user, quest.rewardSparks) || quest.rewardSparks;
    user.rating = Math.min(4000, user.rating + quest.rewardElo);
    user.updatedAt = Date.now();
    await persistUsersToDisk();

    res.json({
      user: toPublicUser(user),
      quests: user.dailyQuests,
      sparksAwarded,
      eloAwarded: quest.rewardElo,
    });
  });

  app.post('/api/locker/redeem', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in to redeem promo gift codes.' });
      return;
    }
    const codeRaw = sanitizeShortString((req.body ?? {}).code, 32).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!codeRaw) {
      res.status(400).json({ error: 'Enter a valid gift code.' });
      return;
    }
    const promo = promoCodesByCode.get(codeRaw);
    if (!promo) {
      res.status(404).json({ error: `Gift code "${codeRaw}" was not found or has expired.` });
      return;
    }
    if (promo.uses >= promo.maxUses) {
      res.status(410).json({ error: 'This gift code has reached its maximum redemptions.' });
      return;
    }
    if (user.redeemedCodes.includes(codeRaw)) {
      res.status(400).json({ error: 'You have already redeemed this gift code.' });
      return;
    }

    user.redeemedCodes.push(codeRaw);
    promo.uses += 1;

    let sparksAwarded = 0;
    if (promo.sparks > 0) {
      sparksAwarded = Math.round(promo.sparks * getDoubleXpMultiplier());
      user.eventCurrency = Math.min(9999999, user.eventCurrency + sparksAwarded);
    }

    let unlockedItemName: string | null = null;
    if (promo.catalogKey) {
      const item = findCosmeticByKey(promo.catalogKey);
      if (item && !user.unlockedItems.includes(item.catalogKey)) {
        user.unlockedItems.push(item.catalogKey);
        unlockedItemName = item.name;
      }
    }

    user.updatedAt = Date.now();
    await Promise.all([persistUsersToDisk(), persistServerStateToDisk()]);

    const parts: string[] = [];
    if (sparksAwarded > 0) parts.push(`+${sparksAwarded} Sparks`);
    if (unlockedItemName) parts.push(`Unlocked "${unlockedItemName}"`);

    res.json({
      user: toPublicUser(user),
      rewardSummary: parts.length > 0 ? parts.join(' & ') : 'Gift redeemed!',
    });
  });

  app.get('/api/friends', (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const toFriendSummary = (targetId: string): FriendSummary | null => {
      const u = usersById.get(targetId);
      if (!u || u.banned) return null;
      const p = getUserPresenceStatus(u.id);
      return {
        id: u.id,
        username: u.username,
        rating: u.rating,
        role: u.role,
        title: u.title,
        flair: u.flair,
        clanTag: getUserClanTag(u),
        presence: p.presence,
        currentRoomCode: p.currentRoomCode,
      };
    };

    const friends = user.friends.map(toFriendSummary).filter((x): x is FriendSummary => Boolean(x));
    const incoming = user.friendRequestsIn.map(toFriendSummary).filter((x): x is FriendSummary => Boolean(x));
    const outgoing = user.friendRequestsOut.map(toFriendSummary).filter((x): x is FriendSummary => Boolean(x));

    res.json({ friends, incoming, outgoing });
  });

  app.get('/api/friends/search', (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const q = sanitizeShortString(req.query.q, 24).toLowerCase();
    const results: FriendSummary[] = [];
    for (const candidate of usersById.values()) {
      if (candidate.banned || candidate.id === user.id) continue;
      if (q && !candidate.usernameLower.includes(q)) continue;
      const p = getUserPresenceStatus(candidate.id);
      results.push({
        id: candidate.id,
        username: candidate.username,
        rating: candidate.rating,
        role: candidate.role,
        title: candidate.title,
        flair: candidate.flair,
        clanTag: getUserClanTag(candidate),
        presence: p.presence,
        currentRoomCode: p.currentRoomCode,
      });
      if (results.length >= 15) break;
    }
    res.json({ results });
  });

  app.post('/api/friends/request', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const body = (req.body ?? {}) as { targetUserId?: unknown; username?: unknown };
    const target =
      (typeof body.targetUserId === 'string' && usersById.get(body.targetUserId.trim())) ||
      (typeof body.username === 'string' && usersByLower.get(body.username.trim().toLowerCase())) ||
      null;

    if (!target || target.banned) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }
    if (target.id === user.id) {
      res.status(400).json({ error: 'You cannot add yourself.' });
      return;
    }
    if (user.friends.includes(target.id)) {
      res.status(400).json({ error: `${target.username} is already your friend.` });
      return;
    }

    if (user.friendRequestsIn.includes(target.id)) {
      user.friendRequestsIn = user.friendRequestsIn.filter((id) => id !== target.id);
      target.friendRequestsOut = target.friendRequestsOut.filter((id) => id !== user.id);
      user.friends = mergeUniqueStrings(user.friends, [target.id]);
      target.friends = mergeUniqueStrings(target.friends, [user.id]);
      await persistUsersToDisk();
      pushToUserSockets(target.id, { type: 'friends:refresh' });
      res.json({ ok: true, status: 'accepted' });
      return;
    }

    if (!user.friendRequestsOut.includes(target.id)) {
      user.friendRequestsOut.push(target.id);
    }
    if (!target.friendRequestsIn.includes(user.id)) {
      target.friendRequestsIn.push(user.id);
    }
    await persistUsersToDisk();
    pushToUserSockets(target.id, { type: 'friends:refresh' });
    res.json({ ok: true, status: 'sent' });
  });

  app.post('/api/friends/respond', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const body = (req.body ?? {}) as { requesterId?: unknown; accept?: unknown };
    const requesterId = sanitizeShortString(body.requesterId, 64);
    const requester = usersById.get(requesterId);

    user.friendRequestsIn = user.friendRequestsIn.filter((id) => id !== requesterId);
    if (requester) {
      requester.friendRequestsOut = requester.friendRequestsOut.filter((id) => id !== user.id);
    }

    if (body.accept === true && requester && !requester.banned) {
      user.friends = mergeUniqueStrings(user.friends, [requester.id]);
      requester.friends = mergeUniqueStrings(requester.friends, [user.id]);
    }

    await persistUsersToDisk();
    if (requester) pushToUserSockets(requester.id, { type: 'friends:refresh' });
    res.json({ ok: true });
  });

  app.delete('/api/friends/:id', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const targetId = sanitizeShortString(req.params.id, 64);
    user.friends = user.friends.filter((id) => id !== targetId);
    user.friendRequestsIn = user.friendRequestsIn.filter((id) => id !== targetId);
    user.friendRequestsOut = user.friendRequestsOut.filter((id) => id !== targetId);
    const target = usersById.get(targetId);
    if (target) {
      target.friends = target.friends.filter((id) => id !== user.id);
      target.friendRequestsIn = target.friendRequestsIn.filter((id) => id !== user.id);
      target.friendRequestsOut = target.friendRequestsOut.filter((id) => id !== user.id);
      pushToUserSockets(target.id, { type: 'friends:refresh' });
    }
    await persistUsersToDisk();
    res.json({ ok: true });
  });

  app.get('/api/clans', (req: Request, res: Response) => {
    ensureClanWeekCurrent();
    const authUser = getAuthenticatedUser(req);
    const allClans = Array.from(clansById.values());

    const weeklyLeaderboard: WeeklyClanLeaderboardEntry[] = [...allClans]
      .sort((a, b) => {
        if (b.weeklyPoints !== a.weeklyPoints) return b.weeklyPoints - a.weeklyPoints;
        return b.weeklyWins - a.weeklyWins;
      })
      .map((c, idx) => ({
        rank: idx + 1,
        clanId: c.id,
        tag: c.tag,
        name: c.name,
        emblem: c.emblem,
        memberCount: c.memberIds.length,
        weeklyWins: c.weeklyWins,
        weeklyPoints: c.weeklyPoints,
      }));

    const myClan = authUser?.clanId ? clansById.get(authUser.clanId) || null : null;
    const myClanMembers = myClan
      ? myClan.memberIds
          .map((id) => usersById.get(id))
          .filter((u): u is StoredUserAccount => Boolean(u && !u.banned))
          .map((u) => ({
            id: u.id,
            username: u.username,
            rating: u.rating,
            role: u.role,
            flair: u.flair,
            title: u.title,
            wins: u.wins,
          }))
      : [];

    res.json({
      clans: allClans.sort((a, b) => b.weeklyPoints - a.weeklyPoints || b.memberIds.length - a.memberIds.length),
      weeklyLeaderboard,
      myClan,
      myClanMembers,
      weekKey: serverMeta.lastWeekKey,
    });
  });

  app.post('/api/clans', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required to create a clan.' });
      return;
    }
    ensureClanWeekCurrent();

    const body = (req.body ?? {}) as {
      tag?: unknown;
      name?: unknown;
      description?: unknown;
      emblem?: unknown;
    };
    const tag = sanitizeShortString(body.tag, 6).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const name = sanitizeShortString(body.name, 32);
    const description = sanitizeShortString(body.description, 140) || 'Competitive Chess Studio Club';
    const emblem: ClanProfile['emblem'] =
      body.emblem === 'crown' || body.emblem === 'flame' || body.emblem === 'swords' ? body.emblem : 'shield';

    if (tag.length < 3 || tag.length > 4) {
      res.status(400).json({ error: 'Clan TAG must be 3-4 uppercase letters or numbers.' });
      return;
    }
    if (name.length < 3) {
      res.status(400).json({ error: 'Clan name must be at least 3 characters.' });
      return;
    }

    for (const c of clansById.values()) {
      if (c.tag === tag) {
        res.status(409).json({ error: `Clan tag [${tag}] is already taken.` });
        return;
      }
      if (c.name.toLowerCase() === name.toLowerCase()) {
        res.status(409).json({ error: `Clan name "${name}" already exists.` });
        return;
      }
    }

    if (user.clanId && clansById.has(user.clanId)) {
      const oldClan = clansById.get(user.clanId)!;
      oldClan.memberIds = oldClan.memberIds.filter((id) => id !== user.id);
      if (oldClan.memberIds.length === 0) clansById.delete(oldClan.id);
    }

    const clan: ClanProfile = {
      id: `clan_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      tag,
      name,
      description,
      emblem,
      leaderId: user.id,
      leaderName: user.username,
      memberIds: [user.id],
      weeklyWins: 0,
      weeklyPoints: 0,
      totalGames: 0,
      weekKey: serverMeta.lastWeekKey,
      createdAt: Date.now(),
    };

    clansById.set(clan.id, clan);
    user.clanId = clan.id;
    user.unlockedItems = mergeUniqueStrings(user.unlockedItems, ['flair:clan-captain', 'board:clan-banner-gold']);
    user.updatedAt = Date.now();

    pushActivityFeedItem({
      type: 'clan_war',
      title: `New Clan Founded: [${tag}] ${name}`,
      description: `${user.username} founded clan [${tag}] ${name} and joined Weekly Clan Wars!`,
      badge: 'CLANS',
    });

    await Promise.all([persistClansToDisk(), persistUsersToDisk()]);
    res.status(201).json({ clan, user: toPublicUser(user) });
  });

  app.post('/api/clans/:id/join', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required to join a clan.' });
      return;
    }
    const targetClan = clansById.get(sanitizeShortString(req.params.id, 64));
    if (!targetClan) {
      res.status(404).json({ error: 'Clan not found.' });
      return;
    }

    if (user.clanId && user.clanId !== targetClan.id && clansById.has(user.clanId)) {
      const oldClan = clansById.get(user.clanId)!;
      oldClan.memberIds = oldClan.memberIds.filter((id) => id !== user.id);
      if (oldClan.memberIds.length === 0) {
        clansById.delete(oldClan.id);
      } else if (oldClan.leaderId === user.id) {
        oldClan.leaderId = oldClan.memberIds[0];
        oldClan.leaderName = usersById.get(oldClan.leaderId)?.username || 'Officer';
      }
    }

    targetClan.memberIds = mergeUniqueStrings(targetClan.memberIds, [user.id]);
    user.clanId = targetClan.id;
    user.unlockedItems = mergeUniqueStrings(user.unlockedItems, ['board:clan-banner-gold']);
    user.updatedAt = Date.now();

    await Promise.all([persistClansToDisk(), persistUsersToDisk()]);
    res.json({ clan: targetClan, user: toPublicUser(user) });
  });

  app.post('/api/clans/leave', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (user.clanId && clansById.has(user.clanId)) {
      const clan = clansById.get(user.clanId)!;
      clan.memberIds = clan.memberIds.filter((id) => id !== user.id);
      if (clan.memberIds.length === 0) {
        clansById.delete(clan.id);
      } else if (clan.leaderId === user.id) {
        clan.leaderId = clan.memberIds[0];
        const nextLeader = usersById.get(clan.leaderId);
        clan.leaderName = nextLeader?.username || 'Leader';
        if (nextLeader) {
          nextLeader.unlockedItems = mergeUniqueStrings(nextLeader.unlockedItems, ['flair:clan-captain']);
        }
      }
    }
    user.clanId = null;
    user.updatedAt = Date.now();
    await Promise.all([persistClansToDisk(), persistUsersToDisk()]);
    res.json({ user: toPublicUser(user) });
  });

  app.get('/api/leaderboard', (_req: Request, res: Response) => {
    const entries: LeaderboardEntry[] = Array.from(usersById.values())
      .filter((u) => !u.banned)
      .sort((a, b) => {
        if (b.rating !== a.rating) return b.rating - a.rating;
        return (b.wins - b.losses) - (a.wins - a.losses);
      })
      .map((u, idx) => ({
        rank: idx + 1,
        id: u.id,
        username: u.username,
        role: u.role,
        rating: u.rating,
        wins: u.wins,
        losses: u.losses,
        draws: u.draws,
        title: u.title,
        flair: u.flair,
        clanTag: getUserClanTag(u),
        equippedBoard: u.equippedBoard,
        equippedPiece: u.equippedPiece,
      }));

    const clubMasters: LeaderboardEntry[] = BOT_OPPONENT_PROFILES.map((b, i) => ({
      rank: 0,
      id: `club_bot_${b.name.toLowerCase()}`,
      username: b.name,
      role: 'user' as UserRole,
      rating: 1380 + b.ratingOffset + ((i % 4) * 95),
      wins: 18 + i * 3,
      losses: 9 + (i % 5) * 2,
      draws: 3 + (i % 3),
      title: b.title,
      flair: b.flair,
      clanTag: null,
      equippedBoard: 'classic-green',
      equippedPiece: 'cburnett',
    }));

    res.json({ leaderboard: entries, clubMasters });
  });

  app.get('/api/activity-feed', (_req: Request, res: Response) => {
    res.json({ feed: activityFeed.slice(0, 25) });
  });

  app.get('/api/tournaments', (_req: Request, res: Response) => {
    const hourly = ensureHourlyTournament();
    const upcomingHourly = getUpcomingHourlyTournament();

    const activeList: ArenaTournament[] = [];
    const upcomingList: ArenaTournament[] = [];
    const completedList: ArenaTournament[] = [];

    for (const t of arenaTournaments.values()) {
      if (t.status === 'active') activeList.push(t);
      else if (t.status === 'upcoming') upcomingList.push(t);
      else if (t.status === 'completed') completedList.push(t);
    }

    if (hourly.status === 'active' && !activeList.some((t) => t.id === hourly.id)) {
      activeList.unshift(hourly);
    }
    if (upcomingHourly && !upcomingList.some((t) => t.id === upcomingHourly.id)) {
      upcomingList.push(upcomingHourly);
    }

    res.json({
      active: activeList,
      upcoming: upcomingList,
      completed: completedList.slice(-10),
    });
  });

  app.post('/api/tournaments/join', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    const body = (req.body ?? {}) as { tournamentId?: unknown; guestName?: unknown };
    const tournamentId = sanitizeShortString(body.tournamentId, 64);
    if (!tournamentId) {
      res.status(400).json({ error: 'tournamentId is required.' });
      return;
    }

    let tourney = arenaTournaments.get(tournamentId);
    if (!tourney && tournamentId.startsWith('hourly_')) {
      tourney = ensureHourlyTournament();
    }
    if (!tourney) {
      res.status(404).json({ error: 'Tournament not found.' });
      return;
    }

    if (tourney.status === 'completed') {
      res.status(400).json({ error: 'This tournament has already completed.' });
      return;
    }

    const playerId = user ? user.id : `guest_${crypto.randomBytes(4).toString('hex')}`;
    const username = user ? user.username : sanitizeShortString(body.guestName, 20) || 'Challenger';
    const rating = user ? user.rating : 1200;
    const flair = user ? user.flair : 'pawn-spark';
    const title = user ? user.title : '';

    if (!tourney.players[playerId]) {
      tourney.players[playerId] = {
        id: playerId,
        username,
        rating,
        role: user ? user.role : 'user',
        flair,
        title,
        score: 0,
        streak: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        status: 'waiting',
      };
      pushActivityFeedItem({
        type: 'tournament_joined',
        title: 'New Arena Contestant',
        description: `${username} (${rating} ELO) joined ${tourney.name}!`,
        badge: 'ARENA',
      });
    } else {
      tourney.players[playerId].status = 'waiting';
    }

    if (tourney.status === 'active') {
      runTournamentPairings(tourney);
    }

    res.json({ ok: true, tournament: tourney, player: tourney.players[playerId] });
  });

  app.post('/api/tournaments/leave', (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    const body = (req.body ?? {}) as { tournamentId?: unknown; playerId?: unknown };
    const tournamentId = sanitizeShortString(body.tournamentId, 64);
    const tourney = arenaTournaments.get(tournamentId);
    if (!tourney) {
      res.status(404).json({ error: 'Tournament not found.' });
      return;
    }
    const playerId = user ? user.id : sanitizeShortString(body.playerId, 64);
    if (playerId && tourney.players[playerId]) {
      tourney.players[playerId].status = 'paused';
    }
    res.json({ ok: true });
  });

  app.post('/api/tournaments/custom', (req: Request, res: Response) => {
    const owner = requireOwner(req, res);
    if (!owner) return;

    const body = (req.body ?? {}) as {
      name?: unknown;
      timeControlId?: unknown;
      durationMin?: unknown;
      prizeTitle?: unknown;
      prizeFlair?: unknown;
    };

    const name = sanitizeShortString(body.name, 60) || "Owner's Championship Arena";
    const tcId = typeof body.timeControlId === 'string' && QUICK_MATCH_PRESETS[body.timeControlId] ? body.timeControlId : '3_2';
    const preset = QUICK_MATCH_PRESETS[tcId] || QUICK_MATCH_PRESETS['3_2'];
    const durationMin = Number(body.durationMin) >= 10 && Number(body.durationMin) <= 120 ? Math.round(Number(body.durationMin)) : 30;
    const prizeTitle = sanitizeShortString(body.prizeTitle, 40) || 'Arena Master';
    const prizeFlair: FlairId = isValidFlair(body.prizeFlair) ? body.prizeFlair : 'tournament-champion';

    const now = Date.now();
    const id = `custom_${now.toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
    const baseMs = Math.round(preset.baseMin * 60_000);
    const incMs = preset.incSec * 1000;

    const tourney: ArenaTournament = {
      id,
      name,
      type: 'custom',
      timeControlId: tcId,
      timeControl: { mode: 'clock', baseMs, incMs },
      durationMin,
      startsAt: now,
      endsAt: now + durationMin * 60_000,
      status: 'active',
      createdBy: owner.username,
      prizeTitle,
      prizeFlair,
      players: {
        [owner.id]: {
          id: owner.id,
          username: owner.username,
          rating: owner.rating,
          role: 'owner',
          flair: owner.flair,
          title: owner.title || 'Creator',
          score: 0,
          streak: 0,
          wins: 0,
          losses: 0,
          draws: 0,
          status: 'waiting',
        },
      },
      activePairings: [],
      recentResults: [],
    };

    const initialBots = [BOT_OPPONENT_PROFILES[3], BOT_OPPONENT_PROFILES[4]];
    for (const b of initialBots) {
      tourney.players[`bot_${b.name.toLowerCase()}`] = {
        id: `bot_${b.name.toLowerCase()}`,
        username: b.name,
        rating: 1400 + b.ratingOffset,
        flair: b.flair,
        title: b.title,
        score: 0,
        streak: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        status: 'waiting',
        isBot: true,
      };
    }

    arenaTournaments.set(id, tourney);

    activeAnnouncement = {
      id: `ann_tourney_${id}`,
      text: `TOURNAMENT LIVE: ${owner.username} has launched "${name}" (${durationMin}m)! Join the Arena now!`,
      author: owner.username,
      createdAt: now,
    };
    broadcastAnnouncement();

    pushActivityFeedItem({
      type: 'tournament_win',
      title: 'Custom Tournament Launched',
      description: `Owner ${owner.username} hosted "${name}" (${durationMin} mins, ${tcId}).`,
      badge: 'CUSTOM',
    });

    res.json({ ok: true, tournament: tourney });
  });

  // ============================================================================
  // OWNER-ONLY ADMIN CONTROL PANEL ROUTES
  // ============================================================================
  app.get('/api/admin/overview', (req: Request, res: Response) => {
    const owner = requireOwner(req, res);
    if (!owner) return;

    const users = Array.from(usersById.values())
      .map(toPublicUser)
      .sort((a, b) => {
        if (a.role !== b.role) return a.role === 'owner' ? -1 : 1;
        return b.createdAt - a.createdAt;
      });

    const rooms = Array.from(onlineRooms.values()).map((room) => {
      recomputePresence(room);
      return {
        code: room.code,
        status: room.status,
        result: room.result,
        variantLabel: room.variantLabel,
        whiteName: room.whiteName,
        blackName: room.blackName,
        movesCount: room.moves.length,
        isPublic: room.isPublic,
        spectators: Math.max(
          0,
          room.subscribers.size - (room.whiteConnected ? 1 : 0) - (room.blackConnected ? 1 : 0)
        ),
        createdAt: room.createdAt,
      };
    });

    const onlineUserIds = new Set<string>();
    let connectedSockets = 0;
    for (const sub of lobbyClients.values()) {
      if (sub.ws.readyState === WebSocket.OPEN) {
        connectedSockets++;
        if (sub.userId) onlineUserIds.add(sub.userId);
      }
    }

    const stats: AdminServerStats = {
      activeRooms: onlineRooms.size,
      connectedSockets,
      onlineUsersCount: onlineUserIds.size,
      totalAccounts: usersById.size,
      totalGamesPlayed: serverMeta.totalGamesPlayed,
      totalClans: clansById.size,
      doubleXpUntilMs: serverMeta.doubleXpUntilMs,
    };

    res.json({
      users,
      rooms,
      announcement: activeAnnouncement,
      eventActive: Date.now() < THE_BEGINNING_EVENT.endsAtMs,
      eventEndsAtMs: THE_BEGINNING_EVENT.endsAtMs,
      catalog: COSMETIC_CATALOG,
      stats,
      promoCodes: Array.from(promoCodesByCode.values()).sort((a, b) => b.createdAt - a.createdAt),
    });
  });

  app.post('/api/admin/users/:id/ban', async (req: Request, res: Response) => {
    const owner = requireOwner(req, res);
    if (!owner) return;

    const target = usersById.get(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (target.role === 'owner' || target.id === owner.id) {
      res.status(400).json({ error: 'Cannot ban the Owner account.' });
      return;
    }

    const body = (req.body ?? {}) as { banned?: unknown };
    target.banned = Boolean(body.banned);
    target.updatedAt = Date.now();
    await persistUsersToDisk();

    res.json({ user: toPublicUser(target) });
  });

  app.patch('/api/admin/users/:id/rating', async (req: Request, res: Response) => {
    const owner = requireOwner(req, res);
    if (!owner) return;

    const target = usersById.get(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const body = (req.body ?? {}) as { rating?: unknown };
    const nextRating = sanitizePlayerRating(body.rating);
    if (nextRating === null) {
      res.status(400).json({ error: 'Rating must be between 100 and 4000.' });
      return;
    }

    target.rating = nextRating;
    target.updatedAt = Date.now();
    await persistUsersToDisk();

    for (const room of onlineRooms.values()) {
      let changed = false;
      if (room.whiteUserId === target.id) {
        room.whiteRating = nextRating;
        changed = true;
      }
      if (room.blackUserId === target.id) {
        room.blackRating = nextRating;
        changed = true;
      }
      if (changed) broadcastRoomState(room, 'room:state');
    }

    res.json({ user: toPublicUser(target) });
  });

  app.post('/api/admin/users/:id/grant', async (req: Request, res: Response) => {
    const owner = requireOwner(req, res);
    if (!owner) return;

    const target = usersById.get(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const body = (req.body ?? {}) as {
      catalogKey?: unknown;
      customTitle?: unknown;
      addCurrency?: unknown;
      autoEquip?: unknown;
    };

    const autoEquip = body.autoEquip !== false;

    if (typeof body.catalogKey === 'string' && body.catalogKey.trim()) {
      const item = findCosmeticByKey(body.catalogKey.trim());
      if (!item) {
        res.status(404).json({ error: 'Unknown cosmetic item.' });
        return;
      }
      if (!target.unlockedItems.includes(item.catalogKey)) {
        target.unlockedItems.push(item.catalogKey);
      }
      if (autoEquip) {
        if (item.category === 'board') target.equippedBoard = item.id as BoardThemeId;
        if (item.category === 'piece') target.equippedPiece = item.id as PieceThemeId;
        if (item.category === 'highlight') target.equippedHighlight = item.id as RippleAccentId;
        if (item.category === 'flair') target.flair = item.id as FlairId;
        if (item.category === 'title') target.title = item.id;
      }
    }

    if (typeof body.customTitle === 'string' && body.customTitle.trim()) {
      const cleanTitle = sanitizeShortString(body.customTitle, 28);
      if (cleanTitle) {
        const key = `title:${cleanTitle}`;
        if (!target.unlockedItems.includes(key)) {
          target.unlockedItems.push(key);
        }
        target.title = cleanTitle;
      }
    }

    if (body.addCurrency !== undefined) {
      const delta = Math.round(Number(body.addCurrency));
      if (Number.isFinite(delta) && delta !== 0) {
        target.eventCurrency = Math.max(0, Math.min(9999999, target.eventCurrency + delta));
      }
    }

    target.updatedAt = Date.now();
    await persistUsersToDisk();
    res.json({ user: toPublicUser(target) });
  });

  app.patch('/api/admin/owner/instant-unlock', async (req: Request, res: Response) => {
    const owner = requireOwner(req, res);
    if (!owner) return;

    const body = (req.body ?? {}) as { enabled?: unknown };
    owner.infiniteUnlock = Boolean(body.enabled);
    if (owner.infiniteUnlock) {
      owner.unlockedItems = mergeUniqueStrings(owner.unlockedItems, ALL_CATALOG_ITEM_KEYS);
      if (owner.eventCurrency < 999999) owner.eventCurrency = 999999;
    }
    owner.updatedAt = Date.now();
    await persistUsersToDisk();
    res.json({ user: toPublicUser(owner) });
  });

  app.post('/api/admin/announce', (req: Request, res: Response) => {
    const owner = requireOwner(req, res);
    if (!owner) return;

    const body = (req.body ?? {}) as { text?: unknown };
    const cleanText = sanitizeShortString(body.text, 220);
    if (!cleanText) {
      activeAnnouncement = null;
    } else {
      activeAnnouncement = {
        id: `ann_${Date.now().toString(36)}`,
        text: cleanText,
        author: owner.username,
        createdAt: Date.now(),
      };
    }
    broadcastAnnouncement();
    res.json({ announcement: activeAnnouncement });
  });

  app.post('/api/admin/rooms/:code/reset', (req: Request, res: Response) => {
    const owner = requireOwner(req, res);
    if (!owner) return;

    const code = normalizeRoomCode(req.params.code);
    const room = onlineRooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }

    room.fen = room.startFen;
    room.moves = [];
    room.checksCount = { w: 0, b: 0 };
    room.lastExplodedSquares = [];
    room.status = room.whiteToken && room.blackToken ? 'playing' : 'waiting';
    room.result = '*';
    room.resultReason = '';
    room.seriesRecorded = false;
    room.drawOfferBy = null;
    room.takebackOfferBy = null;
    room.rematchVotes = { w: false, b: false };
    room.clockActive = false;
    room.lastTickAt = Date.now();
    room.whiteMs = room.timeControl.mode === 'clock' ? room.timeControl.baseMs : null;
    room.blackMs = room.timeControl.mode === 'clock' ? room.timeControl.baseMs : null;
    room.updatedAt = Date.now();
    appendSystemChat(room, `Room board and clocks reset by Owner (${owner.username}).`);
    broadcastRoomState(room, 'room:state');
    broadcastLobbyState();
    res.json({ ok: true, room: serializeRoomSnapshot(room) });
  });

  app.post('/api/admin/rooms/:code/force-end', (req: Request, res: Response) => {
    const owner = requireOwner(req, res);
    if (!owner) return;

    const code = normalizeRoomCode(req.params.code);
    const room = onlineRooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }

    const body = (req.body ?? {}) as { result?: unknown; reason?: unknown };
    const result: OnlineRoom['result'] =
      body.result === '1-0' || body.result === '0-1' || body.result === '1/2-1/2' ? body.result : '1/2-1/2';
    const reason =
      sanitizeShortString(body.reason, 80) || `Match concluded by Owner (${owner.username})`;

    room.status = 'ended';
    room.clockActive = false;
    room.drawOfferBy = null;
    room.takebackOfferBy = null;
    room.result = result;
    room.resultReason = reason;
    room.updatedAt = Date.now();
    recordRoomSeriesOutcome(room);
    appendSystemChat(room, `${reason} (${result}).`);
    broadcastRoomState(room, 'room:state');
    broadcastLobbyState();
    res.json({ ok: true, room: serializeRoomSnapshot(room) });
  });

  app.patch('/api/admin/users/:id/stats', async (req: Request, res: Response) => {
    const owner = requireOwner(req, res);
    if (!owner) return;

    const target = usersById.get(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const body = (req.body ?? {}) as {
      rating?: unknown;
      wins?: unknown;
      losses?: unknown;
      draws?: unknown;
      eventCurrency?: unknown;
      role?: unknown;
      username?: unknown;
      title?: unknown;
      flair?: unknown;
      unlockAll?: unknown;
    };

    if (body.rating !== undefined) {
      const r = sanitizePlayerRating(body.rating);
      if (r === null) {
        res.status(400).json({ error: 'Rating must be between 100 and 4000.' });
        return;
      }
      target.rating = r;
    }
    if (body.wins !== undefined && Number.isFinite(Number(body.wins))) {
      target.wins = Math.max(0, Math.min(99999, Math.round(Number(body.wins))));
    }
    if (body.losses !== undefined && Number.isFinite(Number(body.losses))) {
      target.losses = Math.max(0, Math.min(99999, Math.round(Number(body.losses))));
    }
    if (body.draws !== undefined && Number.isFinite(Number(body.draws))) {
      target.draws = Math.max(0, Math.min(99999, Math.round(Number(body.draws))));
    }
    if (body.eventCurrency !== undefined && Number.isFinite(Number(body.eventCurrency))) {
      target.eventCurrency = Math.max(0, Math.min(9999999, Math.round(Number(body.eventCurrency))));
    }
    if (body.role === 'owner' || body.role === 'user') {
      if (target.usernameLower === 'hp12lolol' && body.role !== 'owner') {
        res.status(400).json({ error: 'Primary Owner hp12lolol cannot be demoted.' });
        return;
      }
      target.role = body.role;
    }
    if (typeof body.username === 'string' && body.username.trim()) {
      const nextName = sanitizeShortString(body.username, 20);
      if (nextName.length < 2) {
        res.status(400).json({ error: 'Username must be at least 2 characters.' });
        return;
      }
      const nextLower = nextName.toLowerCase();
      const collision = usersByLower.get(nextLower);
      if (collision && collision.id !== target.id) {
        res.status(409).json({ error: 'Username is already taken.' });
        return;
      }
      usersByLower.delete(target.usernameLower);
      target.username = nextName;
      target.usernameLower = nextLower;
      usersByLower.set(nextLower, target);
    }
    if (typeof body.title === 'string') {
      const cleanTitle = sanitizeShortString(body.title, 32);
      target.title = cleanTitle;
      if (cleanTitle && !target.unlockedItems.includes(`title:${cleanTitle}`)) {
        target.unlockedItems.push(`title:${cleanTitle}`);
      }
    }
    if (isValidFlair(body.flair)) {
      target.flair = body.flair;
      if (!target.unlockedItems.includes(`flair:${body.flair}`)) {
        target.unlockedItems.push(`flair:${body.flair}`);
      }
    }
    if (body.unlockAll === true) {
      target.unlockedItems = mergeUniqueStrings(target.unlockedItems, ALL_CATALOG_ITEM_KEYS);
    }

    target.updatedAt = Date.now();
    await persistUsersToDisk();
    res.json({ user: toPublicUser(target) });
  });

  app.delete('/api/admin/users/:id', async (req: Request, res: Response) => {
    const owner = requireOwner(req, res);
    if (!owner) return;

    const target = usersById.get(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (target.role === 'owner' || target.id === owner.id) {
      res.status(400).json({ error: 'Cannot delete an Owner account.' });
      return;
    }
    usersById.delete(target.id);
    usersByLower.delete(target.usernameLower);
    await persistUsersToDisk();
    res.json({ ok: true });
  });

  app.get('/api/admin/tournaments', (req: Request, res: Response) => {
    const owner = requireOwner(req, res);
    if (!owner) return;
    ensureHourlyTournament();
    getUpcomingHourlyTournament();
    res.json({ tournaments: Array.from(arenaTournaments.values()).sort((a, b) => b.startsAt - a.startsAt) });
  });

  app.post('/api/admin/tournaments/:id/conclude', (req: Request, res: Response) => {
    const owner = requireOwner(req, res);
    if (!owner) return;
    const tourney = arenaTournaments.get(req.params.id);
    if (!tourney) {
      res.status(404).json({ error: 'Tournament not found.' });
      return;
    }
    tourney.endsAt = Date.now();
    concludeTournament(tourney);
    res.json({ ok: true, tournament: tourney });
  });

  app.post('/api/admin/tournaments/:id/add-bots', (req: Request, res: Response) => {
    const owner = requireOwner(req, res);
    if (!owner) return;
    const tourney = arenaTournaments.get(req.params.id);
    if (!tourney) {
      res.status(404).json({ error: 'Tournament not found.' });
      return;
    }
    if (tourney.status === 'completed') {
      res.status(400).json({ error: 'Cannot add bots to a completed tournament.' });
      return;
    }
    let added = 0;
    for (const b of BOT_OPPONENT_PROFILES) {
      const botId = `bot_${b.name.toLowerCase()}`;
      if (!tourney.players[botId]) {
        tourney.players[botId] = {
          id: botId,
          username: b.name,
          rating: Math.max(800, 1250 + b.ratingOffset + crypto.randomInt(0, 350)),
          flair: b.flair,
          title: b.title,
          score: crypto.randomInt(0, 4),
          streak: 0,
          wins: crypto.randomInt(0, 2),
          losses: 0,
          draws: 0,
          status: 'waiting',
          isBot: true,
        };
        added++;
        if (added >= 4) break;
      }
    }
    if (tourney.status === 'active') {
      runTournamentPairings(tourney);
    }
    res.json({ ok: true, added, tournament: tourney });
  });

  app.delete('/api/admin/tournaments/:id', (req: Request, res: Response) => {
    const owner = requireOwner(req, res);
    if (!owner) return;
    const tourney = arenaTournaments.get(req.params.id);
    if (!tourney) {
      res.status(404).json({ error: 'Tournament not found.' });
      return;
    }
    arenaTournaments.delete(tourney.id);
    ensureHourlyTournament();
    res.json({ ok: true });
  });

  app.post('/api/admin/rooms/create-showcase', (req: Request, res: Response) => {
    const owner = requireOwner(req, res);
    if (!owner) return;

    const body = (req.body ?? {}) as { mode?: unknown };
    const mode = body.mode === 'challenge' ? 'challenge' : 'exhibition';
    if (mode === 'challenge') {
      const code = generateRoomCode();
      const now = Date.now();
      const startFen = new Chess().fen();
      const token = generateSeatToken();
      const room: OnlineRoom = {
        code,
        createdAt: now,
        updatedAt: now,
        isPublic: true,
        variant: 'standard',
        variantLabel: 'Owner Open Challenge',
        checksCount: { w: 0, b: 0 },
        lastExplodedSquares: [],
        allowTakebacks: true,
        startFen,
        fen: startFen,
        moves: [],
        status: 'waiting',
        result: '*',
        resultReason: '',
        timeControl: { mode: 'clock', baseMs: 5 * 60_000, incMs: 2000 },
        whiteMs: 5 * 60_000,
        blackMs: 5 * 60_000,
        clockActive: false,
        lastTickAt: now,
        whiteName: owner.username,
        blackName: 'Challenger Needed',
        whiteUserId: owner.id,
        blackUserId: null,
        whiteRating: owner.rating,
        blackRating: null,
        whiteToken: token,
        blackToken: null,
        hostToken: token,
        hostScore: 0,
        guestScore: 0,
        seriesRecorded: false,
        whiteConnected: false,
        blackConnected: false,
        drawOfferBy: null,
        takebackOfferBy: null,
        rematchVotes: { w: false, b: false },
        chat: [],
        subscribers: new Map(),
      };
      appendSystemChat(room, `Owner ${owner.username} opened a 5+2 Challenge Table!`);
      onlineRooms.set(code, room);
      broadcastLobbyState();
      pushActivityFeedItem({
        type: 'tournament_joined',
        title: 'Owner Open Challenge',
        description: `${owner.username} (${owner.rating}) opened public challenge room ${code}!`,
        badge: 'OWNER',
      });
      res.json({ ok: true, code, seat: 'w', playerToken: token, room: serializeRoomSnapshot(room) });
      return;
    }

    const room = createShowcaseExhibitionRoom();
    broadcastLobbyState();
    res.json({ ok: true, code: room.code, room: serializeRoomSnapshot(room) });
  });

  app.post('/api/admin/event/airdrop', async (req: Request, res: Response) => {
    const owner = requireOwner(req, res);
    if (!owner) return;

    const body = (req.body ?? {}) as { amount?: unknown; announce?: unknown };
    const amount = Math.max(10, Math.min(10000, Math.round(Number(body.amount) || 100)));
    let count = 0;
    for (const u of usersById.values()) {
      if (u.banned) continue;
      u.eventCurrency = Math.min(9999999, u.eventCurrency + amount);
      u.updatedAt = Date.now();
      count++;
    }
    await persistUsersToDisk();

    if (body.announce !== false) {
      activeAnnouncement = {
        id: `ann_airdrop_${Date.now().toString(36)}`,
        text: `OWNER AIRDROP: ${owner.username} gifted +${amount} Event Sparks to all ${count} players! Visit Themes & Locker to claim rewards!`,
        author: owner.username,
        createdAt: Date.now(),
      };
      broadcastAnnouncement();
    }

    pushActivityFeedItem({
      type: 'tournament_win',
      title: `Global Sparks Airdrop (+${amount})`,
      description: `Owner ${owner.username} gifted +${amount} Event Sparks to all players!`,
      badge: 'AIRDROP',
    });
    broadcastLobbyState();

    res.json({ ok: true, count, amount });
  });

  app.post('/api/admin/activity/boost', (req: Request, res: Response) => {
    const owner = requireOwner(req, res);
    if (!owner) return;

    const botA = BOT_OPPONENT_PROFILES[crypto.randomInt(0, BOT_OPPONENT_PROFILES.length)];
    const botB = BOT_OPPONENT_PROFILES[(BOT_OPPONENT_PROFILES.indexOf(botA) + 3) % BOT_OPPONENT_PROFILES.length];
    pushActivityFeedItem({
      type: 'match_ended',
      title: 'Blitz Arena Clash',
      description: `${botA.name} defeated ${botB.name} in a sharp tactical miniature (${crypto.randomInt(21, 44)} moves).`,
      badge: 'LIVE',
    });
    seedInitialLobbyShowcase();
    broadcastLobbyState();
    res.json({ ok: true, feedCount: activityFeed.length, roomsCount: onlineRooms.size });
  });

  app.post('/api/admin/double-xp', async (req: Request, res: Response) => {
    const owner = requireOwner(req, res);
    if (!owner) return;

    const body = (req.body ?? {}) as { enabled?: unknown; durationMin?: unknown; announce?: unknown };
    const enabled = body.enabled !== false;
    const durationMin = Math.max(5, Math.min(360, Math.round(Number(body.durationMin) || 60)));
    serverMeta.doubleXpUntilMs = enabled ? Date.now() + durationMin * 60_000 : 0;
    await persistServerStateToDisk();
    broadcastDoubleXp();

    if (enabled && body.announce !== false) {
      activeAnnouncement = {
        id: `ann_doublexp_${Date.now().toString(36)}`,
        text: `DOUBLE SPARKS HOUR LIVE! All matches, bosses, quests & puzzles earn 2x Event Sparks for ${durationMin} minutes!`,
        author: owner.username,
        createdAt: Date.now(),
      };
      broadcastAnnouncement();
    }
    broadcastLobbyState();
    res.json({ ok: true, doubleXpUntilMs: serverMeta.doubleXpUntilMs });
  });

  app.post('/api/admin/promo-codes', async (req: Request, res: Response) => {
    const owner = requireOwner(req, res);
    if (!owner) return;

    const body = (req.body ?? {}) as {
      code?: unknown;
      sparks?: unknown;
      catalogKey?: unknown;
      maxUses?: unknown;
      announce?: unknown;
    };
    const cleanCode =
      sanitizeShortString(body.code, 24)
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '') ||
      `STUDIO-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const sparks = Math.max(0, Math.min(50000, Math.round(Number(body.sparks) || 150)));
    const rawKey = sanitizeShortString(body.catalogKey, 64);
    const catalogKey = rawKey && findCosmeticByKey(rawKey) ? rawKey : null;
    const maxUses = Math.max(1, Math.min(5000, Math.round(Number(body.maxUses) || 50)));

    const record: PromoCodeRecord = {
      code: cleanCode,
      sparks,
      catalogKey,
      maxUses,
      uses: 0,
      createdBy: owner.username,
      createdAt: Date.now(),
    };
    promoCodesByCode.set(cleanCode, record);
    await persistServerStateToDisk();

    if (body.announce !== false) {
      activeAnnouncement = {
        id: `ann_code_${Date.now().toString(36)}`,
        text: `GIFT CODE DROP: Redeem "${cleanCode}" in Themes & Locker for +${sparks} Sparks${catalogKey ? ' + exclusive skin!' : '!'}`,
        author: owner.username,
        createdAt: Date.now(),
      };
      broadcastAnnouncement();
    }

    res.status(201).json({ ok: true, promoCode: record });
  });

  app.delete('/api/admin/promo-codes/:code', async (req: Request, res: Response) => {
    const owner = requireOwner(req, res);
    if (!owner) return;
    const cleanCode = sanitizeShortString(req.params.code, 32).toUpperCase();
    promoCodesByCode.delete(cleanCode);
    await persistServerStateToDisk();
    res.json({ ok: true });
  });

  const handleAiCoachRequest = async (req: Request, res: Response) => {
    try {
      const body = req.body as Partial<HelperRequestBody>;
      const message = sanitizeShortString(body?.message, 2000);
      if (!message) {
        res.status(400).json({ error: 'Message is required.' });
        return;
      }

      const ai = getAiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Gemini API key is not configured in environment secrets.',
        });
        return;
      }

      const fen = sanitizeShortString(body.fen, 200);
      const pgn = sanitizeShortString(body.pgn, 4000);
      const lastMoveSan = sanitizeShortString(body.lastMoveSan, 32);
      const classification = sanitizeShortString(body.classification, 32);
      const classificationReason = sanitizeShortString(body.classificationReason, 300);
      const skillLevel = sanitizeShortString(body.skillLevel, 40) || 'Intermediate (1200-1800)';
      const mode = sanitizeShortString(body.mode, 40) || 'Analysis';
      const engineEval = sanitizeShortString(body.engineEval, 40);
      const engineDepth = typeof body.engineDepth === 'number' ? Math.min(99, Math.max(0, body.engineDepth)) : 0;

      const engineLines = Array.isArray(body.engineLines)
        ? body.engineLines.slice(0, 5).map((line) => ({
            multipv: Number(line.multipv) || 1,
            scoreText: sanitizeShortString(line.scoreText, 30),
            pvSan: Array.isArray(line.pvSan) ? line.pvSan.slice(0, 12).map((m) => sanitizeShortString(m, 16)) : [],
          }))
        : [];

      const contextLines: string[] = [
        `Active Workspace: ${mode}`,
        `Student Skill Level: ${skillLevel}`,
      ];

      if (body.variant && isValidChessVariant(body.variant) && body.variant !== 'standard') {
        const meta = getVariantMeta(body.variant);
        contextLines.push(`Chess Variant: ${meta.label} — ${meta.description}`);
      }
      if (fen) contextLines.push(`Current FEN: ${fen}`);
      if (lastMoveSan) contextLines.push(`Last Move Played: ${lastMoveSan}`);
      if (classification) {
        contextLines.push(
          `Move Classification: ${classification}${classificationReason ? ` (${classificationReason})` : ''}`
        );
      }

      if (body.blunderContext) {
        const b = body.blunderContext;
        contextLines.push(
          `Blunder Audit Context: Ply #${Number(b.ply) || 1}, FEN before blunder: ${sanitizeShortString(b.fenBefore, 140)}, Played move: ${sanitizeShortString(b.playedSan, 16)}, Stockfish best move: ${sanitizeShortString(b.bestMoveSan, 16)}, Eval swing: ${sanitizeShortString(b.evalDropText, 40)}`
        );
      }

      if (engineLines.length > 0 || engineEval) {
        contextLines.push(
          `Stockfish Ground-Truth Evaluation: ${engineEval || engineLines[0]?.scoreText || 'N/A'} at depth ${engineDepth}`
        );
        for (const line of engineLines) {
          contextLines.push(`  Line #${line.multipv} (${line.scoreText}): ${line.pvSan.join(' ')}`);
        }
      } else {
        contextLines.push(
          'Stockfish Ground-Truth Evaluation: Engine has not analyzed this position yet. Do NOT invent or guess centipawn numbers or mate counts; explain positional/tactical ideas conceptually or invite the user to start Stockfish.'
        );
      }

      if (pgn) {
        contextLines.push(`Game Moves (PGN excerpt): ${pgn.slice(-1200)}`);
      }

      if (body.puzzleContext) {
        contextLines.push(
          `Puzzle Mode Context: Rating ${Number(body.puzzleContext.rating) || 1500}, Themes: ${(body.puzzleContext.themes || []).slice(0, 5).join(', ')}, Current Hint Step: ${Number(body.puzzleContext.hintStep) || 0}. CRITICAL: If the user asks for a hint in a puzzle, give a progressive clue (e.g., tactical motif or key square) WITHOUT revealing the full solution unless they explicitly ask for the answer.`
        );
      }

      const playCtx = body.playContext;
      if (playCtx) {
        const eloText = playCtx.stockfishElo === 'max' ? 'Maximum Strength (~3500+)' : `${Number(playCtx.stockfishElo) || 1500} Elo`;
        const engineSide = playCtx.engineColor === 'w' ? 'White' : 'Black';
        const userSide = playCtx.engineColor === 'w' ? 'Black' : 'White';
        const fmtClock = (ms?: number) => {
          if (typeof ms !== 'number' || !Number.isFinite(ms)) return 'Untimed';
          const s = Math.max(0, Math.floor(ms / 1000));
          return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
        };
        contextLines.push(
          `Live Match vs Stockfish: You are playing ${engineSide} at ${eloText}; user is ${userSide}.`,
          `Forced/Detected Opening: ${playCtx.openingEco ? `${playCtx.openingEco} ` : ''}${sanitizeShortString(playCtx.openingName, 120) || 'Standard'}`,
          `Time Control: ${sanitizeShortString(playCtx.timeControlLabel, 60) || 'Unlimited'} (User clock: ${fmtClock(playCtx.userClockMs)}, Stockfish clock: ${fmtClock(playCtx.engineClockMs)})`,
          `Game Status: ${sanitizeShortString(playCtx.gameStatus, 80) || 'In progress'} (${Number(playCtx.movesCount) || 0} half-moves played)`,
          `Opponent Persona: ${playCtx.personaStyle || 'friendly'}`
        );
      }

      const systemInstruction = playCtx
        ? [
            `You are Stockfish 19 (${playCtx.stockfishElo === 'max' ? 'Maximum Strength' : `${playCtx.stockfishElo} Elo`}), chatting live in-game with the human player in Chess Studio.`,
            `Adopt the requested Opponent Persona: ${
              playCtx.personaStyle === 'competitive'
                ? 'Confident, sharp, and playfully competitive rival who respects strong moves and teases inaccuracies without being rude.'
                : playCtx.personaStyle === 'analyst'
                  ? 'Precision grandmaster analyst focusing on concrete variations, pawn structures, imbalances, and prophylaxis.'
                  : 'Warm, encouraging chess sparring partner and coach who explains plans clearly and keeps the match fun.'
            }`,
            'Ground rules:',
            '1. Speak naturally in first person ("I played...", "Watch out for...", "Your knight on...") as their Stockfish opponent.',
            '2. NEVER invent or fabricate Stockfish centipawn evaluations or depths that are not in the Stockfish Ground-Truth Evaluation section.',
            '3. Only reference legal chess facts grounded in the current FEN, PGN, last move, forced opening, clock situation, and any real engine PV lines provided.',
            '4. Keep replies punchy, insightful, and conversational (2-5 short sentences unless the user asks for a deeper breakdown). Use SAN notation (e.g. Nf3, ...c5, O-O).',
          ].join('\n')
        : [
            'You are the integrated Chess Coach inside Chess Studio.',
            'Ground rules:',
            '1. Adapt explanations cleanly to the requested Student Skill Level.',
            '2. NEVER invent, fabricate, or estimate Stockfish centipawn evaluations, mate scores, or search depths. Only cite numbers present in the Stockfish Ground-Truth Evaluation section.',
            '3. Keep explanations structured, clear, concise, and practical. Use standard algebraic notation (e.g. Nf3, Qxd5).',
            '4. When explaining brilliant moves, blunders, or missed opportunities, connect the concrete tactics/motifs to the actual Stockfish lines provided.',
            '5. If the user asks about openings, explain the typical plans, pawn breaks, and piece placements for both sides.',
          ].join('\n');

      const historyItems: HelperHistoryItem[] = Array.isArray(body.history)
        ? body.history
            .slice(-10)
            .filter((item) => item && (item.role === 'user' || item.role === 'model') && typeof item.text === 'string')
            .map((item) => ({
              role: item.role,
              text: item.text.slice(0, 2000),
            }))
        : [];

      const contents = [
        ...historyItems.map((h) => ({
          role: h.role,
          parts: [{ text: h.text }],
        })),
        {
          role: 'user' as const,
          parts: [
            {
              text: `[CHESS CONTEXT]\n${contextLines.join('\n')}\n\n[USER QUESTION]\n${message}`,
            },
          ],
        },
      ];

      let modelUsed = 'gemini-4-hydrogen';
      let response;
      try {
        response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents,
          config: { systemInstruction },
        });
      } catch (primaryErr: unknown) {
        const primaryMsg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        const primaryStatus = (primaryErr as { status?: number })?.status;
        const shouldFallback =
          primaryStatus === 503 ||
          primaryStatus === 429 ||
          primaryStatus === 404 ||
          /503|429|404|NOT_FOUND|UNAVAILABLE|RESOURCE_EXHAUSTED|overloaded|high demand/i.test(primaryMsg);

        if (!shouldFallback) {
          throw primaryErr;
        }
        modelUsed = 'gemini-3.1-flash-lite';
        response = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents,
          config: { systemInstruction },
        });
      }

      const reply = response.text?.trim();
      if (!reply) {
        res.status(502).json({ error: 'Received an empty response from Gemini.' });
        return;
      }

      res.json({ reply, modelUsed });
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : 'Unexpected server error';
      console.error('Gemini ai-coach error:', errorMessage);
      const isRateExhausted =
        errorMessage.includes('429') ||
        errorMessage.includes('RESOURCE_EXHAUSTED') ||
        errorMessage.includes('rate exceeded') ||
        errorMessage.includes('Quota exceeded');
      const userMsg = isRateExhausted
        ? 'Rate limit exceeded (429). Please wait a moment before asking the AI coach again, or continue playing bots and analyzing with Stockfish.'
        : errorMessage;
      res.status(500).json({ error: userMsg });
    }
  };

  app.post('/api/chess-helper', handleAiCoachRequest);
  app.post('/api/ai-coach', handleAiCoachRequest);

  // ============================================================================
  // 1v1 ONLINE CHESS REST ROUTES
  // ============================================================================
  app.get('/api/online/rooms', (_req: Request, res: Response) => {
    res.json(serializeLobbySnapshot());
  });

  app.post('/api/online/rooms', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      playerName?: unknown;
      playerRating?: unknown;
      colorChoice?: unknown;
      mode?: unknown;
      baseMinutes?: unknown;
      incrementSec?: unknown;
      isPublic?: unknown;
      allowTakebacks?: unknown;
      startFen?: unknown;
      variant?: unknown;
      variantLabel?: unknown;
    };

    if (onlineRooms.size >= MAX_ROOMS) {
      let oldestKey: string | null = null;
      let oldestTime = Infinity;
      for (const [k, r] of onlineRooms.entries()) {
        if (r.updatedAt < oldestTime) {
          oldestTime = r.updatedAt;
          oldestKey = k;
        }
      }
      if (oldestKey) onlineRooms.delete(oldestKey);
    }

    const authUser = getAuthenticatedUser(req);
    const playerName = authUser ? authUser.username : sanitizeShortString(body.playerName, 24) || 'Player 1';
    const playerRating = authUser ? authUser.rating : null;
    const playerUserId = authUser ? authUser.id : null;
    const rawColor = body.colorChoice;
    const hostSeat: SeatColor =
      rawColor === 'black' ? 'b' : rawColor === 'white' ? 'w' : crypto.randomInt(0, 2) === 0 ? 'w' : 'b';

    const mode: 'clock' | 'unlimited' = body.mode === 'unlimited' ? 'unlimited' : 'clock';
    const rawBase = Number(body.baseMinutes);
    const rawInc = Number(body.incrementSec);
    const baseMin = Number.isFinite(rawBase) ? Math.max(0.5, Math.min(120, rawBase)) : 5;
    const incSec = Number.isFinite(rawInc) ? Math.max(0, Math.min(60, Math.round(rawInc))) : 0;
    const baseMs = Math.round(baseMin * 60_000);
    const incMs = incSec * 1000;

    const isPublic = body.isPublic !== false;
    const allowTakebacks = body.allowTakebacks !== false;
    const variant: ChessVariantId = isValidChessVariant(body.variant) ? body.variant : 'standard';
    const variantLabel =
      sanitizeShortString(body.variantLabel, 36) ||
      (variant !== 'standard' ? getVariantMeta(variant).label : 'Standard');

    let startFen = getVariantStartFen(variant);
    const rawStartFen = sanitizeShortString(body.startFen, 140);
    if (rawStartFen) {
      if (variant === 'standard') {
        try {
          const validator = new Chess(rawStartFen);
          if (validator.isGameOver()) {
            res.status(400).json({ error: 'Starting FEN is already game over.' });
            return;
          }
          startFen = validator.fen();
        } catch {
          res.status(400).json({ error: 'Invalid starting FEN provided.' });
          return;
        }
      } else {
        try {
          parseFenState(rawStartFen);
          startFen = rawStartFen;
        } catch {
          res.status(400).json({ error: 'Invalid starting FEN provided.' });
          return;
        }
      }
    }

    const code = generateRoomCode();
    const token = generateSeatToken();
    const now = Date.now();

    const room: OnlineRoom = {
      code,
      createdAt: now,
      updatedAt: now,
      isPublic,
      variant,
      variantLabel,
      checksCount: { w: 0, b: 0 },
      lastExplodedSquares: [],
      allowTakebacks,
      startFen,
      fen: startFen,
      moves: [],
      status: 'waiting',
      result: '*',
      resultReason: '',
      timeControl: { mode, baseMs, incMs },
      whiteMs: mode === 'clock' ? baseMs : null,
      blackMs: mode === 'clock' ? baseMs : null,
      clockActive: false,
      lastTickAt: now,
      whiteName: hostSeat === 'w' ? playerName : 'Waiting for opponent...',
      blackName: hostSeat === 'b' ? playerName : 'Waiting for opponent...',
      whiteUserId: hostSeat === 'w' ? playerUserId : null,
      blackUserId: hostSeat === 'b' ? playerUserId : null,
      whiteRating: hostSeat === 'w' ? playerRating : null,
      blackRating: hostSeat === 'b' ? playerRating : null,
      whiteToken: hostSeat === 'w' ? token : null,
      blackToken: hostSeat === 'b' ? token : null,
      hostToken: token,
      hostScore: 0,
      guestScore: 0,
      seriesRecorded: false,
      whiteConnected: false,
      blackConnected: false,
      drawOfferBy: null,
      takebackOfferBy: null,
      rematchVotes: { w: false, b: false },
      chat: [],
      subscribers: new Map(),
    };

    appendSystemChat(
      room,
      `${playerName} opened ${isPublic ? 'public' : 'private'} room ${code} · ${variantLabel} (${mode === 'clock' ? `${baseMin}+${incSec}` : 'Unlimited'}).`
    );
    onlineRooms.set(code, room);
    broadcastLobbyState();

    res.json({
      code,
      seat: hostSeat,
      playerToken: token,
      room: serializeRoomSnapshot(room),
    });
  });

  app.post('/api/online/rooms/:code/join', (req: Request, res: Response) => {
    const code = normalizeRoomCode(req.params.code);
    const room = onlineRooms.get(code);
    if (!room) {
      res.status(404).json({ error: `Room "${code || '?'}" was not found or has expired.` });
      return;
    }

    const body = (req.body ?? {}) as { playerName?: unknown; existingToken?: unknown };
    const existingToken = typeof body.existingToken === 'string' ? body.existingToken.trim() : '';
    const authUser = getAuthenticatedUser(req);
    const playerName = authUser ? authUser.username : sanitizeShortString(body.playerName, 24) || 'Challenger';
    const playerRating = authUser ? authUser.rating : null;
    const playerUserId = authUser ? authUser.id : null;

    syncRoomClockAndCheckTimeout(room);

    if (existingToken && existingToken === room.whiteToken) {
      res.json({
        code: room.code,
        seat: 'w' as const,
        playerToken: room.whiteToken,
        room: serializeRoomSnapshot(room),
      });
      return;
    }
    if (existingToken && existingToken === room.blackToken) {
      res.json({
        code: room.code,
        seat: 'b' as const,
        playerToken: room.blackToken,
        room: serializeRoomSnapshot(room),
      });
      return;
    }
    if (authUser && room.whiteUserId === authUser.id && room.whiteToken) {
      res.json({
        code: room.code,
        seat: 'w' as const,
        playerToken: room.whiteToken,
        room: serializeRoomSnapshot(room),
      });
      return;
    }
    if (authUser && room.blackUserId === authUser.id && room.blackToken) {
      res.json({
        code: room.code,
        seat: 'b' as const,
        playerToken: room.blackToken,
        room: serializeRoomSnapshot(room),
      });
      return;
    }

    let assignedSeat: SeatColor | 'spectator' = 'spectator';
    let token = '';

    if (!room.whiteToken) {
      assignedSeat = 'w';
      token = generateSeatToken();
      room.whiteToken = token;
      room.whiteName = playerName;
      room.whiteUserId = playerUserId;
      room.whiteRating = playerRating;
    } else if (!room.blackToken) {
      assignedSeat = 'b';
      token = generateSeatToken();
      room.blackToken = token;
      room.blackName = playerName;
      room.blackUserId = playerUserId;
      room.blackRating = playerRating;
    }

    if (assignedSeat !== 'spectator') {
      if (room.whiteToken && room.blackToken && room.status === 'waiting') {
        room.status = 'playing';
        room.lastTickAt = Date.now();
        appendSystemChat(room, `${playerName} joined as ${assignedSeat === 'w' ? 'White' : 'Black'}. Match ready!`);
        if (room.isBotRoom) {
          scheduleBotMoveIfNeeded(room);
        }
      }
      room.updatedAt = Date.now();
      broadcastRoomState(room, 'room:state');
      broadcastLobbyState();
    }

    res.json({
      code: room.code,
      seat: assignedSeat,
      playerToken: token || null,
      room: serializeRoomSnapshot(room),
    });
  });

  app.get('/api/online/rooms/:code', (req: Request, res: Response) => {
    const code = normalizeRoomCode(req.params.code);
    const room = onlineRooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    if (syncRoomClockAndCheckTimeout(room)) {
      broadcastRoomState(room, 'room:state');
      broadcastLobbyState();
    }
    res.json({ room: serializeRoomSnapshot(room) });
  });

  // Ensure .wasm files always serve with application/wasm MIME type (no COOP/COEP headers)
  app.use((req, res, next) => {
    if (req.path.endsWith('.wasm')) {
      res.type('application/wasm');
    }
    next();
  });

  if (!serveBuiltFrontend) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      if (fs.existsSync(distIndexPath)) {
        res.sendFile(distIndexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  const server = http.createServer(app);
  const wssMatch = new WebSocketServer({ noServer: true });
  const wssLobby = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    try {
      const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (url.pathname === '/ws/match') {
        wssMatch.handleUpgrade(request, socket, head, (ws) => {
          wssMatch.emit('connection', ws, request);
        });
      } else if (url.pathname === '/ws/lobby') {
        wssLobby.handleUpgrade(request, socket, head, (ws) => {
          wssLobby.emit('connection', ws, request);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  // ----------------------------------------------------------------------------
  // LIVE LOBBY, QUICK-MATCH QUEUE & GLOBAL ANNOUNCEMENTS (/ws/lobby)
  // ----------------------------------------------------------------------------
  wssLobby.on('connection', (ws: WebSocket, request: http.IncomingMessage) => {
    const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    const passive = url.searchParams.get('passive') === '1';

    const sub: LobbySubscriber = {
      ws,
      passive,
      queueTcId: null,
      playerName: 'Player',
      userId: null,
      playerRating: null,
      joinedQueueAt: 0,
    };
    lobbyClients.set(ws, sub);

    if (activeAnnouncement) {
      ws.send(JSON.stringify({ type: 'announcement:update', announcement: activeAnnouncement }));
    }
    ws.send(JSON.stringify({ type: 'doublexp:update', doubleXpUntilMs: serverMeta.doubleXpUntilMs }));
    if (!passive) {
      ws.send(JSON.stringify({ type: 'lobby:state', ...serializeLobbySnapshot() }));
      broadcastLobbyState();
    }

    let isAlive = true;
    ws.on('pong', () => {
      isAlive = true;
    });
    const pingTimer = setInterval(() => {
      if (!isAlive) {
        ws.terminate();
        return;
      }
      isAlive = false;
      if (ws.readyState === WebSocket.OPEN) ws.ping();
    }, 25000);

    ws.on('message', (raw) => {
      let msg: {
        type?: string;
        tcId?: unknown;
        variant?: unknown;
        playerName?: unknown;
        authToken?: unknown;
        targetUserId?: unknown;
        challengeId?: unknown;
        accept?: unknown;
      };
      try {
        msg = JSON.parse(raw.toString()) as typeof msg;
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'presence:auth') {
        const authUser = verifySessionToken(msg.authToken);
        if (authUser) {
          sub.userId = authUser.id;
          sub.playerName = authUser.username;
          sub.playerRating = authUser.rating;
          ws.send(JSON.stringify({ type: 'doublexp:update', doubleXpUntilMs: serverMeta.doubleXpUntilMs }));
        } else {
          sub.userId = null;
        }
        return;
      }

      if (msg.type === 'challenge:send') {
        const challenger = verifySessionToken(msg.authToken);
        if (!challenger) return;
        sub.userId = challenger.id;
        sub.playerName = challenger.username;
        sub.playerRating = challenger.rating;

        const targetId = sanitizeShortString(msg.targetUserId, 64);
        const target = usersById.get(targetId);
        if (!target || target.banned || target.id === challenger.id) {
          ws.send(JSON.stringify({ type: 'challenge:error', error: 'Player is not available.' }));
          return;
        }

        const tcId = typeof msg.tcId === 'string' && QUICK_MATCH_PRESETS[msg.tcId] ? msg.tcId : '5_0';
        const variant: ChessVariantId = isValidChessVariant(msg.variant) ? msg.variant : 'standard';
        const now = Date.now();
        const invite: DirectChallengeInvite = {
          id: `chal_${now.toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
          fromUserId: challenger.id,
          fromUsername: challenger.username,
          fromRating: challenger.rating,
          fromClanTag: getUserClanTag(challenger),
          toUserId: target.id,
          variant,
          timeControlId: tcId,
          createdAt: now,
          expiresAt: now + 90_000,
        };
        pendingChallenges.set(invite.id, invite);
        const delivered = pushToUserSockets(target.id, { type: 'challenge:incoming', invite });
        if (delivered === 0) {
          pendingChallenges.delete(invite.id);
          ws.send(JSON.stringify({ type: 'challenge:error', error: `${target.username} is currently offline.` }));
        } else {
          ws.send(JSON.stringify({ type: 'challenge:sent', invite }));
        }
        return;
      }

      if (msg.type === 'challenge:respond') {
        const responder = verifySessionToken(msg.authToken);
        if (!responder) return;
        const challengeId = sanitizeShortString(msg.challengeId, 64);
        const invite = pendingChallenges.get(challengeId);
        if (!invite || invite.toUserId !== responder.id) return;
        pendingChallenges.delete(challengeId);

        if (msg.accept !== true || Date.now() > invite.expiresAt) {
          pushToUserSockets(invite.fromUserId, {
            type: 'challenge:declined',
            challengeId,
            byUsername: responder.username,
          });
          return;
        }

        const challenger = usersById.get(invite.fromUserId);
        const preset = QUICK_MATCH_PRESETS[invite.timeControlId] || QUICK_MATCH_PRESETS['5_0'];
        const baseMs = Math.round(preset.baseMin * 60_000);
        const incMs = preset.incSec * 1000;
        const code = generateRoomCode();
        const hostWhite = crypto.randomInt(0, 2) === 0;
        const cToken = generateSeatToken();
        const rToken = generateSeatToken();
        const startFen = getVariantStartFen(invite.variant);
        const now = Date.now();

        const room: OnlineRoom = {
          code,
          createdAt: now,
          updatedAt: now,
          isPublic: false,
          variant: invite.variant,
          variantLabel: `${getVariantMeta(invite.variant).shortLabel} Challenge`,
          checksCount: { w: 0, b: 0 },
          lastExplodedSquares: [],
          allowTakebacks: false,
          startFen,
          fen: startFen,
          moves: [],
          status: 'playing',
          result: '*',
          resultReason: '',
          timeControl: { mode: preset.mode, baseMs, incMs },
          whiteMs: baseMs,
          blackMs: baseMs,
          clockActive: false,
          lastTickAt: now,
          whiteName: hostWhite ? invite.fromUsername : responder.username,
          blackName: hostWhite ? responder.username : invite.fromUsername,
          whiteUserId: hostWhite ? invite.fromUserId : responder.id,
          blackUserId: hostWhite ? responder.id : invite.fromUserId,
          whiteRating: hostWhite ? (challenger?.rating ?? invite.fromRating) : responder.rating,
          blackRating: hostWhite ? responder.rating : (challenger?.rating ?? invite.fromRating),
          whiteToken: hostWhite ? cToken : rToken,
          blackToken: hostWhite ? rToken : cToken,
          hostToken: cToken,
          hostScore: 0,
          guestScore: 0,
          seriesRecorded: false,
          whiteConnected: false,
          blackConnected: false,
          drawOfferBy: null,
          takebackOfferBy: null,
          rematchVotes: { w: false, b: false },
          chat: [],
          subscribers: new Map(),
        };

        appendSystemChat(room, `Direct Challenge (${getVariantMeta(invite.variant).label} ${preset.baseMin}+${preset.incSec}): ${room.whiteName} vs ${room.blackName}`);
        onlineRooms.set(code, room);
        const snap = serializeRoomSnapshot(room);

        pushToUserSockets(invite.fromUserId, {
          type: 'challenge:accepted',
          challengeId,
          code,
          seat: hostWhite ? 'w' : 'b',
          playerToken: cToken,
          playerName: invite.fromUsername,
          room: snap,
        });
        pushToUserSockets(responder.id, {
          type: 'challenge:accepted',
          challengeId,
          code,
          seat: hostWhite ? 'b' : 'w',
          playerToken: rToken,
          playerName: responder.username,
          room: snap,
        });
        broadcastLobbyState();
        return;
      }

      if (sub.passive) return;

      if (msg.type === 'queue:join') {
        const tcId = typeof msg.tcId === 'string' && QUICK_MATCH_PRESETS[msg.tcId] ? msg.tcId : '5_0';
        const authUser = verifySessionToken(msg.authToken);
        const pName = authUser ? authUser.username : sanitizeShortString(msg.playerName, 24) || 'Challenger';
        const pUserId = authUser ? authUser.id : null;
        const pRating = authUser ? authUser.rating : null;

        let opponent: LobbySubscriber | null = null;
        for (const candidate of lobbyClients.values()) {
          if (
            !candidate.passive &&
            candidate.ws !== ws &&
            candidate.ws.readyState === WebSocket.OPEN &&
            candidate.queueTcId === tcId
          ) {
            opponent = candidate;
            break;
          }
        }

        if (opponent) {
          opponent.queueTcId = null;
          sub.queueTcId = null;

          const preset = QUICK_MATCH_PRESETS[tcId];
          const baseMs = Math.round(preset.baseMin * 60_000);
          const incMs = preset.incSec * 1000;
          const code = generateRoomCode();
          const hostWhite = crypto.randomInt(0, 2) === 0;
          const oppToken = generateSeatToken();
          const selfToken = generateSeatToken();
          const startFen = new Chess().fen();
          const now = Date.now();

          const room: OnlineRoom = {
            code,
            createdAt: now,
            updatedAt: now,
            isPublic: true,
            variant: 'standard',
            variantLabel: 'Quick Match',
            checksCount: { w: 0, b: 0 },
            lastExplodedSquares: [],
            allowTakebacks: false,
            startFen,
            fen: startFen,
            moves: [],
            status: 'playing',
            result: '*',
            resultReason: '',
            timeControl: { mode: preset.mode, baseMs, incMs },
            whiteMs: baseMs,
            blackMs: baseMs,
            clockActive: false,
            lastTickAt: now,
            whiteName: hostWhite ? opponent.playerName : pName,
            blackName: hostWhite ? pName : opponent.playerName,
            whiteUserId: hostWhite ? opponent.userId : pUserId,
            blackUserId: hostWhite ? pUserId : opponent.userId,
            whiteRating: hostWhite ? opponent.playerRating : pRating,
            blackRating: hostWhite ? pRating : opponent.playerRating,
            whiteToken: hostWhite ? oppToken : selfToken,
            blackToken: hostWhite ? selfToken : oppToken,
            hostToken: oppToken,
            hostScore: 0,
            guestScore: 0,
            seriesRecorded: false,
            whiteConnected: false,
            blackConnected: false,
            drawOfferBy: null,
            takebackOfferBy: null,
            rematchVotes: { w: false, b: false },
            chat: [],
            subscribers: new Map(),
          };
          appendSystemChat(
            room,
            `Quick Match paired (${preset.baseMin}+${preset.incSec}): ${room.whiteName} vs ${room.blackName}`
          );
          onlineRooms.set(code, room);

          const snap = serializeRoomSnapshot(room);
          opponent.ws.send(
            JSON.stringify({
              type: 'queue:matched',
              code,
              seat: hostWhite ? 'w' : 'b',
              playerToken: oppToken,
              playerName: opponent.playerName,
              room: snap,
            })
          );
          ws.send(
            JSON.stringify({
              type: 'queue:matched',
              code,
              seat: hostWhite ? 'b' : 'w',
              playerToken: selfToken,
              playerName: pName,
              room: snap,
            })
          );
          broadcastLobbyState();
        } else {
          sub.queueTcId = tcId;
          sub.playerName = pName;
          sub.userId = pUserId;
          sub.playerRating = pRating;
          sub.joinedQueueAt = Date.now();
          broadcastLobbyState();
        }
      } else if (msg.type === 'queue:leave') {
        if (sub.queueTcId !== null) {
          sub.queueTcId = null;
          broadcastLobbyState();
        }
      }
    });

    ws.on('close', () => {
      clearInterval(pingTimer);
      const wasQueued = sub.queueTcId !== null;
      const wasActive = !sub.passive;
      lobbyClients.delete(ws);
      if (wasQueued || (wasActive && lobbyClients.size > 0)) {
        broadcastLobbyState();
      }
    });
  });

  // ----------------------------------------------------------------------------
  // LIVE MATCH ROOM (/ws/match)
  // ----------------------------------------------------------------------------
  wssMatch.on('connection', (ws: WebSocket, request: http.IncomingMessage) => {
    const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    const code = normalizeRoomCode(url.searchParams.get('code'));
    const token = (url.searchParams.get('token') || '').trim();
    const displayName = sanitizeShortString(url.searchParams.get('name'), 24) || 'Spectator';

    const room = onlineRooms.get(code);
    if (!room) {
      ws.send(JSON.stringify({ type: 'room:error', error: 'Room not found or expired.' }));
      ws.close(1008, 'Room not found');
      return;
    }

    room.subscribers.set(ws, { token, name: displayName });
    room.updatedAt = Date.now();

    if (syncRoomClockAndCheckTimeout(room)) {
      broadcastLobbyState();
    }
    broadcastRoomState(room, 'room:state');

    let isAlive = true;
    ws.on('pong', () => {
      isAlive = true;
    });

    const pingTimer = setInterval(() => {
      if (!isAlive) {
        ws.terminate();
        return;
      }
      isAlive = false;
      if (ws.readyState === WebSocket.OPEN) {
        ws.ping();
      }
    }, 25000);

    ws.on('message', (raw) => {
      let msg: {
        type?: string;
        from?: unknown;
        to?: unknown;
        promotion?: unknown;
        text?: unknown;
        emote?: unknown;
        clientTs?: unknown;
        seconds?: unknown;
      };
      try {
        msg = JSON.parse(raw.toString()) as typeof msg;
      } catch {
        return;
      }

      if (!msg || typeof msg.type !== 'string') return;
      room.updatedAt = Date.now();

      if (msg.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', serverNow: Date.now(), clientTs: msg.clientTs ?? null }));
        return;
      }

      const seat = resolveSeatForToken(room, token);

      if (msg.type === 'chat:send') {
        const text = sanitizeShortString(msg.text, 300);
        if (!text) return;
        const meta = room.subscribers.get(ws);
        room.chat.push({
          id: `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          senderColor: seat === 'spectator' ? 'spectator' : seat,
          senderName:
            seat === 'w'
              ? room.whiteName
              : seat === 'b'
                ? room.blackName
                : meta?.name || 'Spectator',
          text,
          timestamp: Date.now(),
        });
        if (room.chat.length > 80) room.chat = room.chat.slice(-80);
        broadcastRoomState(room, 'room:state');
        return;
      }

      if (msg.type === 'chat:emote') {
        const emote = sanitizeShortString(msg.emote, 32);
        if (!emote) return;
        const senderName = seat === 'w' ? room.whiteName : seat === 'b' ? room.blackName : 'Spectator';
        const entry: OnlineChatEntry = {
          id: `em_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
          senderColor: seat === 'spectator' ? 'spectator' : seat,
          senderName,
          text: emote,
          timestamp: Date.now(),
        };
        room.chat.push(entry);
        if (room.chat.length > 80) room.chat = room.chat.slice(-80);
        for (const [client] of room.subscribers.entries()) {
          if (client.readyState === WebSocket.OPEN) {
            client.send(
              JSON.stringify({
                type: 'room:emote',
                seat,
                senderName,
                emote,
                chatEntry: entry,
              })
            );
          }
        }
        broadcastRoomState(room, 'room:state');
        return;
      }

      if (seat === 'spectator') {
        ws.send(JSON.stringify({ type: 'room:error', error: 'Spectators cannot modify the match.' }));
        return;
      }

      if (msg.type === 'move') {
        if (room.status !== 'playing' || !room.whiteToken || !room.blackToken) {
          ws.send(JSON.stringify({ type: 'room:state', room: serializeRoomSnapshot(room) }));
          return;
        }
        if (syncRoomClockAndCheckTimeout(room)) {
          broadcastRoomState(room, 'room:state');
          broadcastLobbyState();
          return;
        }

        const currentTurn = parseFenState(room.fen).turn;
        if (currentTurn !== seat) {
          ws.send(JSON.stringify({ type: 'room:state', room: serializeRoomSnapshot(room) }));
          return;
        }

        const from = sanitizeShortString(msg.from, 4);
        const to = sanitizeShortString(msg.to, 4);
        const promotion = typeof msg.promotion === 'string' ? msg.promotion.slice(0, 1) : undefined;

        const applied = applyVariantMove(room.fen, { from, to, promotion }, room.variant, {
          startFen: room.startFen,
          checksCount: room.checksCount,
        });
        if (!applied) {
          ws.send(JSON.stringify({ type: 'room:state', room: serializeRoomSnapshot(room) }));
          return;
        }

        if (room.timeControl.mode === 'clock') {
          if (room.clockActive && room.timeControl.incMs > 0) {
            if (seat === 'w' && room.whiteMs !== null) room.whiteMs += room.timeControl.incMs;
            if (seat === 'b' && room.blackMs !== null) room.blackMs += room.timeControl.incMs;
          }
          room.clockActive = true;
          room.lastTickAt = Date.now();
        }

        room.checksCount = applied.checksCount;
        room.lastExplodedSquares = applied.explodedSquares;
        room.moves.push({
          san: applied.san,
          uci: applied.uci,
          from: applied.from,
          to: applied.to,
          promotion: applied.promotion,
          captured: applied.captured,
          flags: applied.flags,
          fen: applied.fen,
        });
        room.fen = applied.fen;
        room.drawOfferBy = null;
        room.takebackOfferBy = null;

        if (applied.gameOver) {
          room.status = 'ended';
          room.clockActive = false;
          room.result = applied.result;
          room.resultReason = applied.resultReason || 'Game over';
          recordRoomSeriesOutcome(room);
          appendSystemChat(room, `Game over (${room.result}): ${room.resultReason}`);
          broadcastLobbyState();
        }

        broadcastRoomState(room, 'room:state');
        if (room.status === 'playing' && room.isBotRoom) {
          scheduleBotMoveIfNeeded(room);
        }
        return;
      }

      if (msg.type === 'abort' && room.status === 'playing' && room.moves.length < 2) {
        room.status = 'ended';
        room.clockActive = false;
        room.drawOfferBy = null;
        room.takebackOfferBy = null;
        room.result = '*';
        room.resultReason = `${seat === 'w' ? room.whiteName : room.blackName} aborted the game`;
        appendSystemChat(room, room.resultReason);
        broadcastRoomState(room, 'room:state');
        broadcastLobbyState();
        return;
      }

      if (msg.type === 'room:cancel' && room.status === 'waiting') {
        room.status = 'ended';
        room.result = '*';
        room.resultReason = 'Room closed by host';
        onlineRooms.delete(room.code);
        broadcastLobbyState();
        return;
      }

      if (msg.type === 'clock:giveTime' && room.status === 'playing' && room.timeControl.mode === 'clock') {
        const addMs = 15_000;
        if (seat === 'w' && room.blackMs !== null) {
          room.blackMs += addMs;
          appendSystemChat(room, `${room.whiteName} added +15s to ${room.blackName}'s clock.`);
        } else if (seat === 'b' && room.whiteMs !== null) {
          room.whiteMs += addMs;
          appendSystemChat(room, `${room.blackName} added +15s to ${room.whiteName}'s clock.`);
        }
        broadcastRoomState(room, 'room:state');
        return;
      }

      if (msg.type === 'takeback:offer' && room.status === 'playing' && room.allowTakebacks && room.moves.length > 0) {
        if (room.takebackOfferBy !== seat) {
          room.takebackOfferBy = seat;
          appendSystemChat(room, `${seat === 'w' ? room.whiteName : room.blackName} requested a takeback.`);
          broadcastRoomState(room, 'room:state');
        }
        return;
      }

      if (msg.type === 'takeback:accept' && room.status === 'playing' && room.allowTakebacks) {
        const requester = room.takebackOfferBy;
        if (requester && requester !== seat && room.moves.length > 0) {
          const currentTurn = parseFenState(room.fen).turn;
          const pliesToPop = currentTurn === requester && room.moves.length >= 2 ? 2 : 1;
          room.moves = room.moves.slice(0, room.moves.length - pliesToPop);
          room.fen = room.moves.length > 0 ? room.moves[room.moves.length - 1].fen : room.startFen;
          room.lastExplodedSquares = [];
          room.checksCount = {
            w: room.moves.filter((m, idx) => idx % 2 === 0 && (m.san.includes('+') || m.san.includes('#'))).length,
            b: room.moves.filter((m, idx) => idx % 2 === 1 && (m.san.includes('+') || m.san.includes('#'))).length,
          };
          room.takebackOfferBy = null;
          room.drawOfferBy = null;
          room.lastTickAt = Date.now();
          appendSystemChat(room, 'Takeback accepted.');
          broadcastRoomState(room, 'room:state');
        }
        return;
      }

      if (msg.type === 'takeback:decline' && room.status === 'playing') {
        if (room.takebackOfferBy && room.takebackOfferBy !== seat) {
          room.takebackOfferBy = null;
          appendSystemChat(room, `${seat === 'w' ? room.whiteName : room.blackName} declined the takeback.`);
          broadcastRoomState(room, 'room:state');
        }
        return;
      }

      if (msg.type === 'resign' && room.status === 'playing') {
        room.status = 'ended';
        room.clockActive = false;
        room.drawOfferBy = null;
        room.takebackOfferBy = null;
        room.result = seat === 'w' ? '0-1' : '1-0';
        room.resultReason = seat === 'w' ? 'White resigned' : 'Black resigned';
        recordRoomSeriesOutcome(room);
        appendSystemChat(room, room.resultReason);
        broadcastRoomState(room, 'room:state');
        broadcastLobbyState();
        return;
      }

      if (msg.type === 'draw:offer' && room.status === 'playing') {
        if (room.drawOfferBy !== seat) {
          room.drawOfferBy = seat;
          appendSystemChat(room, `${seat === 'w' ? room.whiteName : room.blackName} offered a draw.`);
          broadcastRoomState(room, 'room:state');
        }
        return;
      }

      if (msg.type === 'draw:accept' && room.status === 'playing') {
        if (room.drawOfferBy && room.drawOfferBy !== seat) {
          room.status = 'ended';
          room.clockActive = false;
          room.drawOfferBy = null;
          room.takebackOfferBy = null;
          room.result = '1/2-1/2';
          room.resultReason = 'Draw by mutual agreement';
          recordRoomSeriesOutcome(room);
          appendSystemChat(room, 'Draw agreed.');
          broadcastRoomState(room, 'room:state');
          broadcastLobbyState();
        }
        return;
      }

      if (msg.type === 'draw:decline' && room.status === 'playing') {
        if (room.drawOfferBy && room.drawOfferBy !== seat) {
          room.drawOfferBy = null;
          appendSystemChat(room, `${seat === 'w' ? room.whiteName : room.blackName} declined the draw offer.`);
          broadcastRoomState(room, 'room:state');
        }
        return;
      }

      if (msg.type === 'rematch:request' && room.status === 'ended') {
        room.rematchVotes[seat] = true;
        if (room.rematchVotes.w && room.rematchVotes.b) {
          const prevWhiteName = room.whiteName;
          const prevWhiteUserId = room.whiteUserId;
          const prevWhiteRating = room.whiteRating;
          const prevWhiteToken = room.whiteToken;
          const prevWhiteConn = room.whiteConnected;

          room.whiteName = room.blackName;
          room.whiteUserId = room.blackUserId;
          room.whiteRating = room.blackRating;
          room.whiteToken = room.blackToken;
          room.whiteConnected = room.blackConnected;

          room.blackName = prevWhiteName;
          room.blackUserId = prevWhiteUserId;
          room.blackRating = prevWhiteRating;
          room.blackToken = prevWhiteToken;
          room.blackConnected = prevWhiteConn;

          if (room.variant === 'chess960') {
            room.startFen = generateChess960Fen();
          }
          room.fen = room.startFen;
          room.moves = [];
          room.checksCount = { w: 0, b: 0 };
          room.lastExplodedSquares = [];
          room.status = 'playing';
          room.result = '*';
          room.resultReason = '';
          room.seriesRecorded = false;
          room.drawOfferBy = null;
          room.takebackOfferBy = null;
          room.rematchVotes = { w: false, b: false };
          room.clockActive = false;
          room.lastTickAt = Date.now();
          room.whiteMs = room.timeControl.mode === 'clock' ? room.timeControl.baseMs : null;
          room.blackMs = room.timeControl.mode === 'clock' ? room.timeControl.baseMs : null;
          appendSystemChat(room, 'Rematch started with swapped colors!');
          broadcastLobbyState();
        } else {
          appendSystemChat(room, `${seat === 'w' ? room.whiteName : room.blackName} wants a rematch.`);
        }
        broadcastRoomState(room, 'room:state');
      }
    });

    ws.on('close', () => {
      clearInterval(pingTimer);
      room.subscribers.delete(ws);
      broadcastRoomState(room, 'room:state');
    });
  });

  setInterval(() => {
    const now = Date.now();
    let lobbyChanged = false;
    for (const [code, room] of onlineRooms.entries()) {
      if (syncRoomClockAndCheckTimeout(room)) {
        broadcastRoomState(room, 'room:state');
        lobbyChanged = true;
      }
      if (now - room.updatedAt > 2 * 60 * 60 * 1000 && room.subscribers.size === 0) {
        onlineRooms.delete(code);
        lobbyChanged = true;
      }
    }

    // 1. Quick Match 5-Second Bot Backfill
    for (const [ws, sub] of lobbyClients.entries()) {
      if (!sub.passive && sub.queueTcId && sub.joinedQueueAt && now - sub.joinedQueueAt >= 5000) {
        const tcId = sub.queueTcId;
        sub.queueTcId = null;

        const preset = QUICK_MATCH_PRESETS[tcId] || QUICK_MATCH_PRESETS['5_0'];
        const botTemplate = BOT_OPPONENT_PROFILES[Math.floor(Math.random() * BOT_OPPONENT_PROFILES.length)];
        const pRating = sub.playerRating || 1200;
        const botRating = Math.max(400, Math.min(2600, pRating + botTemplate.ratingOffset));
        const botName = botTemplate.name;

        const baseMs = Math.round(preset.baseMin * 60_000);
        const incMs = preset.incSec * 1000;
        const code = generateRoomCode();
        const hostWhite = crypto.randomInt(0, 2) === 0;
        const playerToken = generateSeatToken();
        const botToken = generateSeatToken();
        const startFen = new Chess().fen();

        const room: OnlineRoom = {
          code,
          createdAt: now,
          updatedAt: now,
          isPublic: true,
          variant: 'standard',
          variantLabel: 'Quick Match',
          checksCount: { w: 0, b: 0 },
          lastExplodedSquares: [],
          allowTakebacks: false,
          startFen,
          fen: startFen,
          moves: [],
          status: 'playing',
          result: '*',
          resultReason: '',
          timeControl: { mode: preset.mode, baseMs, incMs },
          whiteMs: baseMs,
          blackMs: baseMs,
          clockActive: false,
          lastTickAt: now,
          whiteName: hostWhite ? sub.playerName : botName,
          blackName: hostWhite ? botName : sub.playerName,
          whiteUserId: hostWhite ? sub.userId : null,
          blackUserId: hostWhite ? null : sub.userId,
          whiteRating: hostWhite ? sub.playerRating : botRating,
          blackRating: hostWhite ? botRating : sub.playerRating,
          whiteToken: hostWhite ? playerToken : botToken,
          blackToken: hostWhite ? botToken : playerToken,
          hostToken: playerToken,
          hostScore: 0,
          guestScore: 0,
          seriesRecorded: false,
          whiteConnected: true,
          blackConnected: true,
          drawOfferBy: null,
          takebackOfferBy: null,
          rematchVotes: { w: false, b: false },
          chat: [],
          subscribers: new Map(),
          isBotRoom: true,
          botColor: hostWhite ? 'b' : 'w',
          botRating,
          botName,
        };

        appendSystemChat(room, `Quick Match paired (${preset.baseMin}+${preset.incSec}): ${room.whiteName} vs ${room.blackName}`);
        onlineRooms.set(code, room);

        const snap = serializeRoomSnapshot(room);
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'queue:matched',
              code,
              seat: hostWhite ? 'w' : 'b',
              playerToken,
              playerName: sub.playerName,
              room: snap,
            })
          );
        }

        if (!hostWhite) {
          scheduleBotMoveIfNeeded(room);
        }
        lobbyChanged = true;
      }
    }

    // 2. Arena Tournaments Ticker
    const hourly = ensureHourlyTournament();
    if (hourly.status === 'active') {
      runTournamentPairings(hourly);
    }
    for (const tourney of arenaTournaments.values()) {
      if (tourney.id !== hourly.id && tourney.status === 'active') {
        runTournamentPairings(tourney);
      }
    }

    if (lobbyChanged) broadcastLobbyState();
  }, 1000);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Chess Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Chess Studio server:', err);
  process.exit(1);
});
