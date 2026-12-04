import React from 'react';
import type { FlairId, UserRole } from '../../types/chess';

export const OwnerCrownSvg: React.FC<{ className?: string }> = ({ className = 'h-3.5 w-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M3 18L4.5 8L9.5 12L12 5L14.5 12L19.5 8L21 18H3Z"
      fill="url(#ownerCrownGrad)"
      stroke="#FDE68A"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <rect x="4" y="19" width="16" height="2" rx="1" fill="#F59E0B" />
    <circle cx="12" cy="4" r="1.4" fill="#FEF08A" />
    <circle cx="4.3" cy="7" r="1.1" fill="#FDE047" />
    <circle cx="19.7" cy="7" r="1.1" fill="#FDE047" />
    <defs>
      <linearGradient id="ownerCrownGrad" x1="3" y1="5" x2="21" y2="18" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FEF08A" />
        <stop offset="0.5" stopColor="#F59E0B" />
        <stop offset="1" stopColor="#D97706" />
      </linearGradient>
    </defs>
  </svg>
);

export const SupremeArchitectCrownSvg: React.FC<{ className?: string }> = ({
  className = 'h-4 w-4',
}) => (
  <svg
    viewBox="0 0 28 28"
    fill="none"
    className={`${className} cs-architect-flair shrink-0`}
    aria-hidden="true"
  >
    <circle cx="5" cy="6" r="1.2" fill="#FDE68A" className="cs-sparkle-dot" />
    <circle cx="23" cy="6" r="1.2" fill="#C084FC" className="cs-sparkle-dot-delay" />
    <circle cx="14" cy="3" r="1.3" fill="#FEF08A" className="cs-sparkle-dot" />
    <path
      d="M4.5 20L6 10.5L10.5 14L14 6.5L17.5 14L22 10.5L23.5 20H4.5Z"
      fill="url(#supArchGrad)"
      stroke="#FEF08A"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <rect x="5" y="21.5" width="18" height="2.4" rx="1.2" fill="url(#supArchBase)" />
    <defs>
      <linearGradient id="supArchGrad" x1="4.5" y1="6.5" x2="23.5" y2="20" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FEF08A" />
        <stop offset="0.52" stopColor="#F59E0B" />
        <stop offset="1" stopColor="#A855F7" />
      </linearGradient>
      <linearGradient id="supArchBase" x1="5" y1="21.5" x2="23" y2="23.9" gradientUnits="userSpaceOnUse">
        <stop stopColor="#F59E0B" />
        <stop offset="1" stopColor="#9333EA" />
      </linearGradient>
    </defs>
  </svg>
);

export const BeginningFlairSvg: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={`${className} cs-beginning-flair shrink-0`} aria-hidden="true">
    <path
      d="M12 2L14.6 9.4L22 12L14.6 14.6L12 22L9.4 14.6L2 12L9.4 9.4L12 2Z"
      fill="url(#begGrad)"
      stroke="#FEF08A"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="12" r="2.2" fill="#FFFBEB" />
    <defs>
      <linearGradient id="begGrad" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FDE68A" />
        <stop offset="0.5" stopColor="#F59E0B" />
        <stop offset="1" stopColor="#EA580C" />
      </linearGradient>
    </defs>
  </svg>
);

export const PawnSparkSvg: React.FC<{ className?: string }> = ({ className = 'h-3.5 w-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="7" r="3.2" fill="#34D399" />
    <path
      d="M8.5 11.2H15.5L14.2 15.5H9.8L8.5 11.2ZM6.5 19.5C7 17 9 16 12 16C15 16 17 17 17.5 19.5H6.5Z"
      fill="#10B981"
    />
  </svg>
);

export const KnightCrestSvg: React.FC<{ className?: string }> = ({ className = 'h-3.5 w-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M16.5 19.5H7.5V17L9.5 14.2C8.4 13.4 7.5 12.1 7 10.6L11.5 5L14.5 5.4L13.7 7.5L17.5 10.5C17.8 11.5 17.1 12.5 16 12.6L13.5 12.4L15.6 16.5L16.5 19.5Z"
      fill="#38BDF8"
      stroke="#BAE6FD"
      strokeWidth="1"
      strokeLinejoin="round"
    />
  </svg>
);

export const TacticianFlameSvg: React.FC<{ className?: string }> = ({ className = 'h-3.5 w-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 2.5L18.5 9L14.5 14L19 18.5L12 21.5L5 18.5L9.5 14L5.5 9L12 2.5Z"
      fill="#FB923C"
      stroke="#FED7AA"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
  </svg>
);

export const TournamentChampionFlairSvg: React.FC<{ className?: string }> = ({ className = 'h-3.5 w-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M6 3H18V9C18 12.3 15.3 15 12 15C8.7 15 6 12.3 6 9V3Z"
      fill="#F59E0B"
      stroke="#FDE68A"
      strokeWidth="1.2"
    />
    <path d="M6 5H3C3 7.8 4.8 9.5 6 10V5Z" fill="#D97706" />
    <path d="M18 5H21C21 7.8 19.2 9.5 18 10V5Z" fill="#D97706" />
    <path d="M10 15V19H14V15" stroke="#FBBF24" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M7 21H17" stroke="#FDE68A" strokeWidth="2" strokeLinecap="round" />
    <circle cx="12" cy="8" r="1.5" fill="#FEF3C7" />
  </svg>
);

export const BossChallengerFlairSvg: React.FC<{ className?: string }> = ({ className = 'h-3.5 w-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M12 2L19 7V13C19 17.5 15.8 20.8 12 22C8.2 20.8 5 17.5 5 13V7L12 2Z" fill="#0EA5E9" stroke="#BAE6FD" strokeWidth="1.2" />
    <path d="M12 6.5L13.8 10.5L18 11L15 13.8L15.8 18L12 15.8L8.2 18L9 13.8L6 11L10.2 10.5L12 6.5Z" fill="#E0F2FE" />
  </svg>
);

export const BossSlayerFlairSvg: React.FC<{ className?: string }> = ({ className = 'h-3.5 w-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M5 4L19 18M19 4L5 18" stroke="#FB7185" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M12 2L14.5 9L22 12L14.5 15L12 22L9.5 15L2 12L9.5 9L12 2Z" fill="#F43F5E" fillOpacity="0.85" stroke="#FECDD3" strokeWidth="1" />
  </svg>
);

export const GrandOverlordFlairSvg: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <polygon points="12,2 16,8 22,6 19,15 12,22 5,15 2,6 8,8" fill="#A855F7" stroke="#F3E8FF" strokeWidth="1.2" strokeLinejoin="round" />
    <circle cx="12" cy="12" r="2.3" fill="#FDE047" />
  </svg>
);

export const ClanCaptainFlairSvg: React.FC<{ className?: string }> = ({ className = 'h-3.5 w-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M12 2.5L20 6V12.5C20 17.2 16.5 20.8 12 22C7.5 20.8 4 17.2 4 12.5V6L12 2.5Z" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.3" />
    <path d="M9 12L11 14L15 9.5" stroke="#ECFDF5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const FlairIcon: React.FC<{ flair?: FlairId; className?: string }> = ({
  flair = 'none',
  className,
}) => {
  switch (flair) {
    case 'supreme-architect':
      return <SupremeArchitectCrownSvg className={className} />;
    case 'event-beginning':
      return <BeginningFlairSvg className={className} />;
    case 'tournament-champion':
      return <TournamentChampionFlairSvg className={className} />;
    case 'boss-challenger':
      return <BossChallengerFlairSvg className={className} />;
    case 'boss-slayer':
      return <BossSlayerFlairSvg className={className} />;
    case 'grand-overlord':
      return <GrandOverlordFlairSvg className={className} />;
    case 'clan-captain':
      return <ClanCaptainFlairSvg className={className} />;
    case 'knight-crest':
      return <KnightCrestSvg className={className} />;
    case 'tactician-flame':
      return <TacticianFlameSvg className={className} />;
    case 'pawn-spark':
      return <PawnSparkSvg className={className} />;
    default:
      return null;
  }
};

export const OwnerRoleBadge: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <span
    className={`inline-flex items-center gap-1 rounded border border-amber-400/55 bg-amber-500/15 font-mono font-bold uppercase tracking-wider text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.35)] shrink-0 ${
      compact ? 'px-1 py-0.5 text-[9px]' : 'px-1.5 py-0.5 text-[10px]'
    }`}
    title="Platform Owner"
  >
    <OwnerCrownSvg className={compact ? 'h-2.5 w-2.5' : 'h-3 w-3'} />
    <span>OWNER</span>
  </span>
);

export const TitleTag: React.FC<{ title?: string; compact?: boolean }> = ({
  title,
  compact = false,
}) => {
  if (!title) return null;
  const isCreator = title === 'The Creator';
  if (isCreator) {
    return (
      <span
        className={`inline-block shrink-0 font-display font-bold tracking-wide bg-gradient-to-r from-amber-300 via-yellow-200 to-purple-400 bg-clip-text text-transparent drop-shadow-[0_0_8px_rgba(245,158,11,0.35)] ${
          compact ? 'text-[10px]' : 'text-[11px]'
        }`}
      >
        {title}
      </span>
    );
  }
  const isEventTitle =
    title === 'Genesis Grandmaster' || title === 'Pioneer' || title === 'Day One';
  return (
    <span
      className={`inline-block shrink-0 rounded px-1.5 py-0.5 font-mono font-semibold ${
        isEventTitle
          ? 'border border-amber-400/35 bg-amber-500/10 text-amber-300'
          : 'border border-white/10 bg-white/[0.04] text-zinc-300'
      } ${compact ? 'text-[9px]' : 'text-[10px]'}`}
    >
      {title}
    </span>
  );
};

interface PlayerIdentityBadgeProps {
  username: string;
  role?: UserRole | null;
  title?: string;
  flair?: FlairId;
  clanTag?: string | null;
  rating?: number | null;
  suffix?: string;
  compact?: boolean;
  showTitleAbove?: boolean;
}

export const PlayerIdentityBadge: React.FC<PlayerIdentityBadgeProps> = ({
  username,
  role,
  title,
  flair,
  clanTag,
  rating,
  suffix,
  compact = false,
  showTitleAbove = false,
}) => {
  const isOwner = role === 'owner';

  return (
    <div className={`min-w-0 ${showTitleAbove && title ? 'flex flex-col leading-tight' : 'inline-flex items-center gap-1.5'}`}>
      {showTitleAbove && title && (
        <div className="flex items-center gap-1.5">
          <TitleTag title={title} compact />
        </div>
      )}
      <div className="flex min-w-0 items-center gap-1.5">
        {flair && flair !== 'none' && (
          <FlairIcon flair={flair} className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
        )}
        {!showTitleAbove && title && <TitleTag title={title} compact={compact} />}
        {isOwner && <OwnerRoleBadge compact={compact} />}
        {clanTag && (
          <span className="shrink-0 font-mono text-[10px] font-bold text-emerald-300/90">
            [{clanTag}]
          </span>
        )}
        <span
          className={`truncate font-display font-semibold ${
            isOwner ? 'text-amber-100' : 'text-zinc-100'
          } ${compact ? 'text-xs' : 'text-sm'}`}
        >
          {username}
          {suffix ? <span className="font-normal text-zinc-400">{suffix}</span> : null}
        </span>
        {rating !== null && rating !== undefined && (
          <span className="shrink-0 font-mono text-[11px] font-semibold text-emerald-300 tabular-nums">
            ({rating})
          </span>
        )}
      </div>
    </div>
  );
};
