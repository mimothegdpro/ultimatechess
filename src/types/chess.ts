export type WorkspaceSection =
  | 'home'
  | 'play'
  | 'bots'
  | 'online'
  | 'tournaments'
  | 'clans'
  | 'leaderboard'
  | 'locker'
  | 'analysis'
  | 'review'
  | 'puzzles'
  | 'endgames'
  | 'repertoire'
  | 'explorer'
  | 'library'
  | 'search'
  | 'helper'
  | 'engines'
  | 'databases'
  | 'settings';

export type ChessVariantId = 'standard' | 'chess960' | 'koth' | 'three-check' | 'atomic';

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder'
  | 'book';

export interface EngineEvalSnapshot {
  cp: number | null;
  mate: number | null;
  depth: number;
  bestMoveUci?: string;
  bestMoveSan?: string;
  secondBestCp?: number | null;
  secondBestMate?: number | null;
}

export interface MoveNode {
  id: string;
  parentId: string | null;
  ply: number;
  moveNumber: number;
  color: 'w' | 'b';
  san: string;
  uci: string;
  from: string;
  to: string;
  promotion?: string;
  captured?: string;
  flags?: string;
  fen: string;
  comment?: string;
  nags?: number[];
  classification?: MoveClassification;
  classificationReason?: string;
  eval?: EngineEvalSnapshot;
  childrenIds: string[];
}

export interface MoveTree {
  rootId: string;
  nodes: Record<string, MoveNode>;
  headers: Record<string, string>;
}

export interface EngineLine {
  multipv: number;
  depth: number;
  seldepth: number;
  nodes: number;
  nps: number;
  scoreCp: number | null;
  scoreMate: number | null;
  scoreText: string;
  pvUci: string[];
  pvSan: string[];
}

export interface EngineConfig {
  id: string;
  name: string;
  hashMb: number;
  multiPv: number;
  depthLimit: number;
  limitStrength: boolean;
  uciElo: number;
  skillLevel: number;
  showBestMoveArrow: boolean;
  showThreatArrow: boolean;
  autoAnalyze: boolean;
}

export interface WorkspaceTab {
  id: string;
  title: string;
  section: WorkspaceSection;
  tree: MoveTree;
  currentNodeId: string;
  orientation: 'white' | 'black';
  engineRunning: boolean;
  engineConfig: EngineConfig;
  engineLines: EngineLine[];
  linkedGameId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface ClosedTabEntry {
  tab: WorkspaceTab;
  closedAt: number;
}

export type BoardThemeId =
  | 'classic-green'
  | 'tournament-blue'
  | 'walnut'
  | 'neon-obsidian'
  | 'ice'
  | 'slate'
  | 'emerald'
  | 'tournament'
  | 'rosewood'
  | 'midnight'
  | 'obsidian'
  | 'founders-gold'
  | 'celestial-gold'
  | 'boss-inferno'
  | 'boss-void'
  | 'boss-aurelia'
  | 'clan-banner-gold';

export type PieceThemeId = 'cburnett' | 'ivory-onyx' | 'studio-mono' | 'neo-gold';
export type RippleAccentId = 'teal' | 'amber' | 'ice' | 'genesis-trail';
export type MoveInputMode = 'both' | 'drag' | 'click';
export type AnimationSpeedId = 'none' | 'fast' | 'normal' | 'smooth';

export type UserRole = 'user' | 'owner';
export type StarterSkillTier = 'beginner' | 'casual' | 'intermediate' | 'advanced';
export type FlairId =
  | 'none'
  | 'pawn-spark'
  | 'knight-crest'
  | 'tactician-flame'
  | 'tournament-champion'
  | 'event-beginning'
  | 'supreme-architect'
  | 'boss-challenger'
  | 'boss-slayer'
  | 'grand-overlord'
  | 'clan-captain';

export type CosmeticCategory = 'board' | 'piece' | 'highlight' | 'flair' | 'title';
export type CosmeticAvailability = 'free' | 'event-beginning' | 'owner-only' | 'boss-reward' | 'clan-reward';

export interface CosmeticItem {
  id: string;
  catalogKey: string;
  name: string;
  category: CosmeticCategory;
  description: string;
  availability: CosmeticAvailability;
  eventCost: number;
  previewLight?: string;
  previewDark?: string;
  previewAccent?: string;
}

export interface UserPreferences {
  soundEnabled: boolean;
  soundVolume: number;
  showCoordinates: boolean;
  animationSpeed: AnimationSpeedId;
  autoQueen: boolean;
  showLegalMoves: boolean;
  highlightLastMove: boolean;
  moveInputMode: MoveInputMode;
  premovesEnabled: boolean;
  showEvalBar: boolean;
  showClassificationBadges: boolean;
  waterRippleEnabled: boolean;
}

export interface PublicUserAccount {
  id: string;
  username: string;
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
  preferences?: UserPreferences;
  unlockedItems: string[];
  eventCurrency: number;
  infiniteUnlock: boolean;
  defeatedBots: string[];
  bossStageCleared?: number;
  clanId?: string | null;
  clanTag?: string | null;
  matchHistoryCount?: number;
  createdAt: number;
  updatedAt: number;
}

export interface MatchHistoryMove {
  san: string;
  uci: string;
  from: string;
  to: string;
  promotion?: string;
  captured?: string;
  flags?: string;
  fen: string;
}

export interface MatchHistoryEntry {
  id: string;
  playedAt: number;
  mode: 'online' | 'bot' | 'boss' | 'tournament';
  variant: ChessVariantId;
  variantLabel?: string;
  whiteName: string;
  blackName: string;
  whiteRating?: number | null;
  blackRating?: number | null;
  playerColor: 'w' | 'b';
  result: '1-0' | '0-1' | '1/2-1/2';
  resultReason: string;
  startFen: string;
  pgn: string;
  moves: MatchHistoryMove[];
}

export interface DailyQuestItem {
  id: string;
  kind: 'puzzles' | 'bots' | 'variant_or_online';
  title: string;
  description: string;
  target: number;
  progress: number;
  rewardSparks: number;
  rewardElo: number;
  claimed: boolean;
}

export interface FriendSummary {
  id: string;
  username: string;
  rating: number;
  role: UserRole;
  title: string;
  flair: FlairId;
  clanTag?: string | null;
  presence: 'online' | 'in-game' | 'offline';
  currentRoomCode?: string | null;
}

export interface DirectChallengeInvite {
  id: string;
  fromUserId: string;
  fromUsername: string;
  fromRating: number;
  fromClanTag?: string | null;
  toUserId: string;
  variant: ChessVariantId;
  timeControlId: string;
  createdAt: number;
  expiresAt: number;
}

export interface ClanProfile {
  id: string;
  tag: string;
  name: string;
  description: string;
  emblem: 'shield' | 'crown' | 'flame' | 'swords';
  leaderId: string;
  leaderName: string;
  memberIds: string[];
  weeklyWins: number;
  weeklyPoints: number;
  totalGames: number;
  weekKey: string;
  createdAt: number;
}

export interface WeeklyClanLeaderboardEntry {
  rank: number;
  clanId: string;
  tag: string;
  name: string;
  emblem: ClanProfile['emblem'];
  memberCount: number;
  weeklyWins: number;
  weeklyPoints: number;
}

export interface PromoCodeRecord {
  code: string;
  sparks: number;
  catalogKey?: string | null;
  maxUses: number;
  uses: number;
  createdBy: string;
  createdAt: number;
}

export interface AdminServerStats {
  activeRooms: number;
  connectedSockets: number;
  onlineUsersCount: number;
  totalAccounts: number;
  totalGamesPlayed: number;
  totalClans: number;
  doubleXpUntilMs: number;
}

export interface GlobalAnnouncement {
  id: string;
  text: string;
  author: string;
  createdAt: number;
}

export interface BotProfile {
  id: string;
  name: string;
  elo: number;
  title: string;
  tagline: string;
  description: string;
  playStyle: string;
  accentColor: string;
  avatarVariant: 'martin' | 'emir' | 'sofia' | 'nelson' | 'danny' | 'elena' | 'master';
  moveDelayMs: number;
  openingLines: string[];
  winQuote: string;
  loseQuote: string;
}

export interface StudioSettings {
  boardTheme: BoardThemeId;
  pieceTheme: PieceThemeId;
  waterRippleEnabled: boolean;
  rippleAccent: RippleAccentId;
  soundEnabled: boolean;
  soundVolume: number;
  showCoordinates: boolean;
  showEvalBar: boolean;
  showClassificationBadges: boolean;
  showMoveHints: boolean;
  premovesEnabled: boolean;
  autoQueen: boolean;
  confirmResign: boolean;
  moveInputMode: MoveInputMode;
  animationSpeed: AnimationSpeedId;
  showLegalMoves: boolean;
  highlightLastMove: boolean;
  aiSkillLevel: 'Beginner (<1000)' | 'Intermediate (1000-1600)' | 'Advanced (1600-2100)' | 'Master (2100+)';
  keyboardShortcutsEnabled: boolean;
  reviewDepth: number;
}

export interface StoredGame {
  id: string;
  white: string;
  black: string;
  whiteElo?: number;
  blackElo?: number;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  date: string;
  event: string;
  eco: string;
  opening: string;
  pgn: string;
  collectionId: string;
  fens: string[];
  reviewed: boolean;
  whiteAccuracy?: number;
  blackAccuracy?: number;
  createdAt: number;
}

export interface GameCollection {
  id: string;
  name: string;
  description: string;
  createdAt: number;
}

export interface ReviewMoveSummary {
  ply: number;
  nodeId: string;
  san: string;
  color: 'w' | 'b';
  fenBefore: string;
  fenAfter: string;
  evalBeforeCp: number | null;
  evalBeforeMate: number | null;
  evalAfterCp: number | null;
  evalAfterMate: number | null;
  bestMoveUci?: string;
  bestMoveSan?: string;
  classification: MoveClassification;
  classificationReason: string;
  accuracy: number;
  winPctDrop: number;
  isCritical: boolean;
}

export interface GameReviewReport {
  id: string;
  gameId?: string;
  title: string;
  white: string;
  black: string;
  result: string;
  eco: string;
  opening: string;
  depth: number;
  whiteAccuracy: number;
  blackAccuracy: number;
  whiteCounts: Record<MoveClassification, number>;
  blackCounts: Record<MoveClassification, number>;
  moves: ReviewMoveSummary[];
  criticalMoments: ReviewMoveSummary[];
  createdAt: number;
}

export interface PuzzleItem {
  id: string;
  title: string;
  fen: string;
  movesUci: string[];
  rating: number;
  themes: string[];
  description: string;
  isDaily?: boolean;
  isCustom?: boolean;
  alternativeFirstMoves?: string[];
}

export interface PuzzleStats {
  rating: number;
  streak: number;
  bestStreak: number;
  rushBestScore?: number;
  visionBestScore?: number;
  solvedIds: string[];
  history: Array<{
    puzzleId: string;
    title: string;
    rating: number;
    solved: boolean;
    ratingDelta: number;
    timestamp: number;
  }>;
}

export interface RepertoireLine {
  id: string;
  side: 'white' | 'black';
  name: string;
  eco: string;
  movesSan: string[];
  fen: string;
  notes: string;
  easeFactor: number;
  intervalDays: number;
  nextReviewAt: number;
  attempts: number;
  correct: number;
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
  fenContext?: string;
}

export interface TournamentPlayer {
  id: string;
  username: string;
  rating: number;
  role?: UserRole;
  flair?: FlairId;
  title?: string;
  score: number;
  streak: number;
  wins: number;
  losses: number;
  draws: number;
  status: 'waiting' | 'playing' | 'paused';
  currentRoomCode?: string;
  isBot?: boolean;
}

export interface TournamentPairing {
  roomCode: string;
  whiteId: string;
  whiteName: string;
  whiteRating: number;
  blackId: string;
  blackName: string;
  blackRating: number;
  startedAt: number;
}

export interface TournamentGameResult {
  whiteName: string;
  blackName: string;
  result: '1-0' | '0-1' | '1/2-1/2';
  reason: string;
  timestamp: number;
}

export interface ArenaTournament {
  id: string;
  name: string;
  type: 'hourly' | 'custom';
  timeControlId: string;
  timeControl: {
    mode: 'clock';
    baseMs: number;
    incMs: number;
  };
  durationMin: number;
  startsAt: number;
  endsAt: number;
  status: 'upcoming' | 'active' | 'completed';
  createdBy?: string;
  prizeTitle?: string;
  prizeFlair?: FlairId;
  winner?: {
    username: string;
    score: number;
    flair: FlairId;
    title: string;
  };
  players: Record<string, TournamentPlayer>;
  activePairings: TournamentPairing[];
  recentResults: TournamentGameResult[];
}

export interface LeaderboardEntry {
  rank: number;
  id: string;
  username: string;
  role: UserRole;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  title: string;
  flair: FlairId;
  clanTag?: string | null;
  equippedBoard: BoardThemeId;
  equippedPiece: PieceThemeId;
}

export interface ActivityFeedItem {
  id: string;
  type: 'match_ended' | 'tournament_joined' | 'tournament_win' | 'puzzle_streak' | 'bot_defeated' | 'boss_defeated' | 'clan_war';
  title: string;
  description: string;
  timestamp: number;
  badge?: string;
}

