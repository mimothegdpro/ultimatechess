import type {
  BoardThemeId,
  CosmeticItem,
  FlairId,
  PieceThemeId,
  RippleAccentId,
  StarterSkillTier,
} from '../types/chess';

export const THE_BEGINNING_EVENT = {
  id: 'the-beginning',
  name: 'The Beginning',
  subtitle: '30-Day Founding Launch Event',
  durationDays: 30,
  endsAtIso: '2027-01-02T23:59:59Z',
  endsAtMs: Date.parse('2027-01-02T23:59:59Z'),
} as const;

export const STARTER_SKILL_TIERS: Record<
  StarterSkillTier,
  { id: StarterSkillTier; label: string; elo: number; subtitle: string }
> = {
  beginner: {
    id: 'beginner',
    label: 'Beginner',
    elo: 400,
    subtitle: 'Learning fundamentals & mates',
  },
  casual: {
    id: 'casual',
    label: 'Casual',
    elo: 800,
    subtitle: 'Basic tactics & opening principles',
  },
  intermediate: {
    id: 'intermediate',
    label: 'Intermediate',
    elo: 1200,
    subtitle: 'Club-level strategy & calculation',
  },
  advanced: {
    id: 'advanced',
    label: 'Advanced',
    elo: 1600,
    subtitle: 'Strong positional & tactical play',
  },
};

export const COSMETIC_CATALOG: CosmeticItem[] = [
  // Board Themes (Standard Free)
  {
    id: 'classic-green',
    catalogKey: 'board:classic-green',
    name: 'Classic Green',
    category: 'board',
    description: 'Signature green & cream tournament woodboard contrast.',
    availability: 'free',
    eventCost: 0,
    previewLight: '#EEEED2',
    previewDark: '#769656',
  },
  {
    id: 'tournament-blue',
    catalogKey: 'board:tournament-blue',
    name: 'Tournament Blue',
    category: 'board',
    description: 'Crisp marine slate & porcelain squares for sharp focus.',
    availability: 'free',
    eventCost: 0,
    previewLight: '#DEE3E6',
    previewDark: '#4B7399',
  },
  {
    id: 'walnut',
    catalogKey: 'board:walnut',
    name: 'Walnut Wood',
    category: 'board',
    description: 'Warm grained walnut and maple craftsmanship.',
    availability: 'free',
    eventCost: 0,
    previewLight: '#E8D0B0',
    previewDark: '#A67853',
  },
  {
    id: 'neon-obsidian',
    catalogKey: 'board:neon-obsidian',
    name: 'Neon Obsidian',
    category: 'board',
    description: 'Stealth graphite obsidian squares with emerald rim highlights.',
    availability: 'free',
    eventCost: 0,
    previewLight: '#363D4A',
    previewDark: '#1C2129',
    previewAccent: '#10B981',
  },
  {
    id: 'ice',
    catalogKey: 'board:ice',
    name: 'Ice Glacier',
    category: 'board',
    description: 'Frosted Arctic sky and crisp glacial slate.',
    availability: 'free',
    eventCost: 0,
    previewLight: '#E4EEF7',
    previewDark: '#7CA1C4',
  },
  {
    id: 'slate',
    catalogKey: 'board:slate',
    name: 'Studio Slate',
    category: 'board',
    description: 'Neutral low-glare studio slate.',
    availability: 'free',
    eventCost: 0,
    previewLight: '#B6C0CC',
    previewDark: '#637385',
  },
  {
    id: 'emerald',
    catalogKey: 'board:emerald',
    name: 'Tournament Felt',
    category: 'board',
    description: 'Muted velvet felt emerald finish.',
    availability: 'free',
    eventCost: 0,
    previewLight: '#D7E2D9',
    previewDark: '#4B7462',
  },
  {
    id: 'rosewood',
    catalogKey: 'board:rosewood',
    name: 'Deep Rosewood',
    category: 'board',
    description: 'Mahogany red-brown luxury board.',
    availability: 'free',
    eventCost: 0,
    previewLight: '#E6D2C0',
    previewDark: '#8B4C42',
  },
  {
    id: 'midnight',
    catalogKey: 'board:midnight',
    name: 'Midnight Steel',
    category: 'board',
    description: 'Nocturnal indigo-blue steel surface.',
    availability: 'free',
    eventCost: 0,
    previewLight: '#899BB2',
    previewDark: '#334358',
  },
  {
    id: 'obsidian',
    catalogKey: 'board:obsidian',
    name: 'Obsidian Matte',
    category: 'board',
    description: 'Dark minimalist competition surface.',
    availability: 'free',
    eventCost: 0,
    previewLight: '#525866',
    previewDark: '#282C35',
  },
  {
    id: 'tournament',
    catalogKey: 'board:tournament',
    name: 'Vintage Felt Green',
    category: 'board',
    description: 'Heritage club felt board.',
    availability: 'free',
    eventCost: 0,
    previewLight: '#EEEED2',
    previewDark: '#769656',
  },
  // Event Board
  {
    id: 'founders-gold',
    catalogKey: 'board:founders-gold',
    name: "Founder's Golden Board",
    category: 'board',
    description: 'Limited-edition gilded brass & charcoal marble finish from The Beginning event.',
    availability: 'event-beginning',
    eventCost: 150,
    previewLight: '#F3DFAC',
    previewDark: '#8F6A2B',
    previewAccent: '#FBBF24',
  },
  // Owner Exclusive Board
  {
    id: 'celestial-gold',
    catalogKey: 'board:celestial-gold',
    name: "Creator's Celestial Gold",
    category: 'board',
    description: 'Animated gold & obsidian board with radiant cosmic square borders.',
    availability: 'owner-only',
    eventCost: 0,
    previewLight: '#FFE28A',
    previewDark: '#17151D',
    previewAccent: '#F59E0B',
  },

  // Piece Styles
  {
    id: 'cburnett',
    catalogKey: 'piece:cburnett',
    name: 'Cburnett Classic',
    category: 'piece',
    description: 'Tournament-standard clean Staunton silhouettes.',
    availability: 'free',
    eventCost: 0,
  },
  {
    id: 'ivory-onyx',
    catalogKey: 'piece:ivory-onyx',
    name: 'Ivory & Onyx',
    category: 'piece',
    description: 'Warm carved ivory light pieces and glossy onyx dark pieces.',
    availability: 'free',
    eventCost: 0,
  },
  {
    id: 'studio-mono',
    catalogKey: 'piece:studio-mono',
    name: 'Mono Slate',
    category: 'piece',
    description: 'High-contrast monochrome studio set.',
    availability: 'free',
    eventCost: 0,
  },
  {
    id: 'neo-gold',
    catalogKey: 'piece:neo-gold',
    name: 'Neo Gilded',
    category: 'piece',
    description: 'Luminous gold-tinted light pieces paired with obsidian contours.',
    availability: 'free',
    eventCost: 0,
  },

  // Highlights / Trails
  {
    id: 'teal',
    catalogKey: 'highlight:teal',
    name: 'Emerald Ripple',
    category: 'highlight',
    description: 'Clean emerald ripple highlight on piece landing.',
    availability: 'free',
    eventCost: 0,
    previewAccent: '#2DD4BF',
  },
  {
    id: 'amber',
    catalogKey: 'highlight:amber',
    name: 'Solar Amber',
    category: 'highlight',
    description: 'Warm gold-amber landing highlight.',
    availability: 'free',
    eventCost: 0,
    previewAccent: '#F59E0B',
  },
  {
    id: 'ice',
    catalogKey: 'highlight:ice',
    name: 'Arctic Ice',
    category: 'highlight',
    description: 'Cool azure glacial highlight pulse.',
    availability: 'free',
    eventCost: 0,
    previewAccent: '#60A5FA',
  },
  {
    id: 'genesis-trail',
    catalogKey: 'highlight:genesis-trail',
    name: "'Genesis' Piece Trail",
    category: 'highlight',
    description: 'Limited-edition radiant prism trail & double golden shockwave.',
    availability: 'event-beginning',
    eventCost: 80,
    previewAccent: '#FBBF24',
  },

  // Flairs
  {
    id: 'none',
    catalogKey: 'flair:none',
    name: 'No Flair',
    category: 'flair',
    description: 'Clean minimalist nameplate without an icon badge.',
    availability: 'free',
    eventCost: 0,
  },
  {
    id: 'pawn-spark',
    catalogKey: 'flair:pawn-spark',
    name: 'Opening Spark',
    category: 'flair',
    description: 'Clean emerald pawn crest awarded to all new members.',
    availability: 'free',
    eventCost: 0,
    previewAccent: '#10B981',
  },
  {
    id: 'knight-crest',
    catalogKey: 'flair:knight-crest',
    name: 'Gallant Knight',
    category: 'flair',
    description: 'Metallic knight crest for tactical players.',
    availability: 'free',
    eventCost: 0,
    previewAccent: '#38BDF8',
  },
  {
    id: 'tactician-flame',
    catalogKey: 'flair:tactician-flame',
    name: 'Tactician Edge',
    category: 'flair',
    description: 'Crisp crossed-blades tactical flair.',
    availability: 'free',
    eventCost: 0,
    previewAccent: '#FB923C',
  },
  {
    id: 'event-beginning',
    catalogKey: 'flair:event-beginning',
    name: "'The Beginning' Animated Flair",
    category: 'flair',
    description: 'Animated golden nova crest exclusive to the 30-day launch event.',
    availability: 'event-beginning',
    eventCost: 100,
    previewAccent: '#FBBF24',
  },
  {
    id: 'tournament-champion',
    catalogKey: 'flair:tournament-champion',
    name: 'Tournament Champion Trophy',
    category: 'flair',
    description: 'Gold champion trophy flair awarded for winning an Arena Tournament.',
    availability: 'free',
    eventCost: 0,
    previewAccent: '#F59E0B',
  },
  {
    id: 'supreme-architect',
    catalogKey: 'flair:supreme-architect',
    name: 'Supreme Architect Crown',
    category: 'flair',
    description: 'Exclusive animated celestial crown flair with orbiting particle glow.',
    availability: 'owner-only',
    eventCost: 0,
    previewAccent: '#F59E0B',
  },

  // Titles
  {
    id: '',
    catalogKey: 'title:none',
    name: 'No Title',
    category: 'title',
    description: 'Display only your username.',
    availability: 'free',
    eventCost: 0,
  },
  {
    id: 'Club Challenger',
    catalogKey: 'title:Club Challenger',
    name: 'Club Challenger',
    category: 'title',
    description: 'Standard competitor title.',
    availability: 'free',
    eventCost: 0,
  },
  {
    id: 'Day One',
    catalogKey: 'title:Day One',
    name: 'Day One',
    category: 'title',
    description: 'Free commemorative title claimable only during The Beginning launch window.',
    availability: 'event-beginning',
    eventCost: 0,
  },
  {
    id: 'Pioneer',
    catalogKey: 'title:Pioneer',
    name: 'Pioneer',
    category: 'title',
    description: 'Early adopter legacy title from The Beginning event.',
    availability: 'event-beginning',
    eventCost: 60,
  },
  {
    id: 'Genesis Grandmaster',
    catalogKey: 'title:Genesis Grandmaster',
    name: 'Genesis Grandmaster',
    category: 'title',
    description: 'Prestigious limited launch event prestige title.',
    availability: 'event-beginning',
    eventCost: 200,
  },
  {
    id: 'The Creator',
    catalogKey: 'title:The Creator',
    name: 'The Creator',
    category: 'title',
    description: 'Exclusive Owner gold-to-purple radiant title.',
    availability: 'owner-only',
    eventCost: 0,
  },
];

export const FREE_DEFAULT_ITEM_KEYS: string[] = COSMETIC_CATALOG.filter(
  (item) => item.availability === 'free'
).map((item) => item.catalogKey);

export const ALL_CATALOG_ITEM_KEYS: string[] = COSMETIC_CATALOG.map((item) => item.catalogKey);

export function findCosmeticByKey(catalogKey: string): CosmeticItem | undefined {
  return COSMETIC_CATALOG.find((c) => c.catalogKey === catalogKey);
}

export function isValidBoardTheme(val: unknown): val is BoardThemeId {
  return COSMETIC_CATALOG.some((c) => c.category === 'board' && c.id === val);
}

export function isValidPieceTheme(val: unknown): val is PieceThemeId {
  return COSMETIC_CATALOG.some((c) => c.category === 'piece' && c.id === val);
}

export function isValidHighlight(val: unknown): val is RippleAccentId {
  return COSMETIC_CATALOG.some((c) => c.category === 'highlight' && c.id === val);
}

export function isValidFlair(val: unknown): val is FlairId {
  return COSMETIC_CATALOG.some((c) => c.category === 'flair' && c.id === val);
}
