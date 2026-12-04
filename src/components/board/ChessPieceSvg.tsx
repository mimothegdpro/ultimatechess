import React from 'react';
import { Check, Star } from 'lucide-react';
import type { MoveClassification, PieceThemeId } from '../../types/chess';
import { CLASSIFICATION_META } from '../../utils/moveClassifier';

export type SvgPieceType = 'k' | 'q' | 'r' | 'b' | 'n' | 'p';
export type SvgPieceColor = 'w' | 'b';

interface ChessPieceSvgProps {
  color: SvgPieceColor;
  type: SvgPieceType;
  pieceTheme?: PieceThemeId | string;
  className?: string;
}

interface PiecePalette {
  fill: string;
  stroke: string;
  detailStroke: string;
}

function getPiecePalette(isWhite: boolean, pieceTheme: string): PiecePalette {
  if (pieceTheme === 'ivory-onyx') {
    return isWhite
      ? { fill: '#fbf1dc', stroke: '#332820', detailStroke: '#332820' }
      : { fill: '#26211d', stroke: '#120f0d', detailStroke: '#e7dac6' };
  }
  if (pieceTheme === 'studio-mono') {
    return isWhite
      ? { fill: '#f8fafc', stroke: '#0f172a', detailStroke: '#0f172a' }
      : { fill: '#111827', stroke: '#030712', detailStroke: '#e2e8f0' };
  }
  if (pieceTheme === 'neo-gold' || pieceTheme === 'alpha' || pieceTheme === 'royal-gold') {
    return isWhite
      ? { fill: '#fde68a', stroke: '#78350f', detailStroke: '#78350f' }
      : { fill: '#1c1917', stroke: '#0c0a09', detailStroke: '#facc15' };
  }
  // Official Cburnett Classic Staunton palette
  return isWhite
    ? { fill: '#ffffff', stroke: '#000000', detailStroke: '#000000' }
    : { fill: '#141519', stroke: '#000000', detailStroke: '#ececec' };
}

export const ChessPieceSvg: React.FC<ChessPieceSvgProps> = ({
  color,
  type,
  pieceTheme = 'cburnett',
  className = 'h-6 w-6',
}) => {
  const isWhite = color === 'w';
  const { fill, stroke, detailStroke } = getPiecePalette(isWhite, pieceTheme);

  return (
    <svg
      viewBox="0 0 45 45"
      className={className}
      aria-hidden="true"
      shapeRendering="geometricPrecision"
      xmlns="http://www.w3.org/2000/svg"
    >
      {type === 'p' && (
        <path
          d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      )}

      {type === 'b' && (
        <g
          fill="none"
          fillRule="evenodd"
          stroke={stroke}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <g fill={fill} strokeLinecap="butt">
            <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" />
            <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
            <path d="M25 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z" />
          </g>
          <path
            d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5"
            stroke={detailStroke}
            strokeLinejoin="miter"
          />
        </g>
      )}

      {type === 'n' && (
        <g
          fill="none"
          fillRule="evenodd"
          stroke={stroke}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" fill={fill} />
          <path
            d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"
            fill={fill}
          />
          <path
            d="M9.5 25.5a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0zm5.433-9.75a.5 1.5 30 1 1-.866-.5.5 1.5 30 1 1 .866.5z"
            fill={detailStroke}
            stroke={detailStroke}
          />
          {!isWhite && (
            <path
              d="M24.55 10.4l-.45 1.45.5.15c3.15 1 5.65 2.49 7.9 6.75S35.75 29.06 35.25 39l-.05.5h2.25l.05-.5c.5-10.06-.88-16.85-3.25-21.34-2.37-4.49-5.79-6.64-9.19-7.16l-.51-.1z"
              fill={detailStroke}
              stroke="none"
            />
          )}
        </g>
      )}

      {type === 'r' &&
        (isWhite ? (
          <g
            fill={fill}
            fillRule="evenodd"
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path
              d="M9 39h27v-3H9v3zm3-3v-4h21v4H12zm-1-22V9h4v2h5V9h5v2h5V9h4v5"
              strokeLinecap="butt"
            />
            <path d="M34 14l-3 3H14l-3-3" />
            <path d="M31 17v12.5H14V17" strokeLinecap="butt" strokeLinejoin="miter" />
            <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" />
            <path d="M11 14h23" fill="none" strokeLinejoin="miter" />
          </g>
        ) : (
          <g
            fill={fill}
            fillRule="evenodd"
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path
              d="M9 39h27v-3H9v3zm3.5-7l1.5-2.5h17l1.5 2.5h-20zm-.5 4v-4h21v4H12z"
              strokeLinecap="butt"
            />
            <path d="M14 29.5v-13h17v13H14z" strokeLinecap="butt" strokeLinejoin="miter" />
            <path
              d="M14 16.5L11 14h23l-3 2.5H14zM11 14V9h4v2h5V9h5v2h5V9h4v5H11z"
              strokeLinecap="butt"
            />
            <path
              d="M12 35.5h21m-20-4h19m-18-2h17m-17-13h17M11 14h23"
              fill="none"
              stroke={detailStroke}
              strokeWidth="1"
              strokeLinejoin="miter"
            />
          </g>
        ))}

      {type === 'q' &&
        (isWhite ? (
          <g
            fill={fill}
            fillRule="evenodd"
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M8 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0zm16.5-4.5a2 2 0 1 1-4 0 2 2 0 1 1 4 0zM41 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0zM16 8.5a2 2 0 1 1-4 0 2 2 0 1 1 4 0zM33 9a2 2 0 1 1-4 0 2 2 0 1 1 4 0z" />
            <path
              d="M9 26c8.5-1.5 21-1.5 27 0l2-12-7 11V11l-5.5 13.5-3-15-3 15-5.5-14V25L7 14l2 12z"
              strokeLinecap="butt"
            />
            <path
              d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"
              strokeLinecap="butt"
            />
            <path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" fill="none" />
          </g>
        ) : (
          <g
            fill={fill}
            fillRule="evenodd"
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <g stroke="none">
              <circle cx="6" cy="12" r="2.75" />
              <circle cx="14" cy="9" r="2.75" />
              <circle cx="22.5" cy="8" r="2.75" />
              <circle cx="31" cy="9" r="2.75" />
              <circle cx="39" cy="12" r="2.75" />
            </g>
            <path
              d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z"
              strokeLinecap="butt"
            />
            <path
              d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"
              strokeLinecap="butt"
            />
            <path d="M11 38.5a35 35 1 0 0 23 0" fill="none" strokeLinecap="butt" />
            <path
              d="M11 29a35 35 1 0 1 23 0m-21.5 2.5h20m-21 3a35 35 1 0 0 22 0m-23 3a35 35 1 0 0 24 0"
              fill="none"
              stroke={detailStroke}
            />
          </g>
        ))}

      {type === 'k' &&
        (isWhite ? (
          <g
            fill="none"
            fillRule="evenodd"
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M22.5 11.63V6M20 8h5" strokeLinejoin="miter" />
            <path
              d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"
              fill={fill}
              strokeLinecap="butt"
              strokeLinejoin="miter"
            />
            <path
              d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"
              fill={fill}
            />
            <path d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0" />
          </g>
        ) : (
          <g
            fill="none"
            fillRule="evenodd"
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M22.5 11.63V6" strokeLinejoin="miter" />
            <path
              d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"
              fill={fill}
              strokeLinecap="butt"
              strokeLinejoin="miter"
            />
            <path
              d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"
              fill={fill}
            />
            <path d="M20 8h5" strokeLinejoin="miter" />
            <path
              d="M32 29.5s8.5-4 6.03-9.65C34.15 14 25 18 22.5 24.5l.01 2.1-.01-2.1C20 18 9.906 14 6.997 19.85c-2.497 5.65 4.853 9 4.853 9"
              stroke={detailStroke}
            />
            <path
              d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0"
              stroke={detailStroke}
            />
          </g>
        ))}
    </svg>
  );
};

export const BrandKnightSvg: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M18 20H6l1-3h10l1 3Z" fill="currentColor" fillOpacity="0.16" />
    <path d="M8 17c.5-3.2 2.4-4.7 3.8-6.2.8-.9-.8-1.4-2.1-.6-1.2.7-2.6.4-3-.7-.4-1.1.4-2.5 1.8-4.2L9.5 4l2.2.7c.7-1 1.6-1.5 2.3-1.7.4 1-.1 2.1-.1 2.1 2.8.8 4.4 3.5 4.4 7.6 0 1.6-.4 3-.9 4.3" />
    <circle cx="10.2" cy="7.6" r="0.7" fill="currentColor" stroke="none" />
  </svg>
);

export const ClassificationIcon: React.FC<{
  classification: MoveClassification;
  iconClassName?: string;
}> = ({ classification, iconClassName = 'h-2.5 w-2.5' }) => {
  if (classification === 'best') {
    return <Star className={`${iconClassName} fill-current`} aria-hidden="true" />;
  }
  if (classification === 'excellent') {
    return <Check className={iconClassName} strokeWidth={2.75} aria-hidden="true" />;
  }
  return <>{CLASSIFICATION_META[classification].symbol}</>;
};
