import { useId, type CSSProperties } from 'react';
import { X } from 'lucide-react';
import type { CardSkinId } from '../../core/types';
import {
  LOCO_COLORS,
  type CardSuit,
  type DrawnCard,
  type JokerDrawnCard,
  type LocoDrawnCard,
  type PlayingDrawnCard,
  type PlayingRank,
  type TarotDrawnCard,
  type WheelDrawnCard,
} from '../../engine/cardDecks';

export type PlayingCardSize = 'sm' | 'md' | 'lg';

export interface PlayingCardViewProps {
  card: DrawnCard;
  skin: CardSkinId;
  size?: PlayingCardSize;
  onFlip?: (uid: string) => void;
  onDiscard?: (uid: string) => void;
  interactive?: boolean;
  highlightNew?: boolean;
}

interface SkinFaceTheme {
  isDarkFace: boolean;
  cardBg: string;
  borderOuter: string;
  frameStroke: string;
  redInk: string;
  darkInk: string;
  mutedInk: string;
  accentInk: string;
  courtBg: string;
  shadow: string;
  glowRing?: string;
}

function getSkinFaceTheme(skin: CardSkinId): SkinFaceTheme {
  switch (skin) {
    case 'royal-parlor':
      return {
        isDarkFace: false,
        cardBg: 'linear-gradient(155deg, #fdf8ee 0%, #f6ebd6 58%, #eedcb9 100%)',
        borderOuter: '#c9a461',
        frameStroke: 'rgba(166, 120, 44, 0.42)',
        redInk: '#b31b2d',
        darkInk: '#1b161b',
        mutedInk: '#6e583b',
        accentInk: '#9c6e21',
        courtBg: 'rgba(181, 134, 52, 0.08)',
        shadow: '0 8px 18px -6px rgba(14, 8, 6, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.85)',
      };
    case 'obsidian-foil':
      return {
        isDarkFace: true,
        cardBg: 'linear-gradient(155deg, #1b1a23 0%, #111016 62%, #0a090d 100%)',
        borderOuter: '#d9ac56',
        frameStroke: 'rgba(223, 177, 91, 0.42)',
        redInk: '#f2546a',
        darkInk: '#f4d488',
        mutedInk: '#b39a68',
        accentInk: '#e6bc65',
        courtBg: 'rgba(223, 177, 91, 0.08)',
        shadow: '0 10px 22px -6px rgba(0, 0, 0, 0.62), inset 0 1px 0 rgba(244, 212, 136, 0.22)',
      };
    case 'casino-linen':
      return {
        isDarkFace: false,
        cardBg: 'linear-gradient(160deg, #ffffff 0%, #f7f9fc 65%, #edf1f7 100%)',
        borderOuter: '#cbd5e1',
        frameStroke: 'rgba(22, 55, 107, 0.2)',
        redInk: '#c81c2e',
        darkInk: '#111827',
        mutedInk: '#53627a',
        accentInk: '#16376b',
        courtBg: 'rgba(22, 55, 107, 0.05)',
        shadow: '0 8px 18px -6px rgba(9, 17, 34, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.95)',
      };
    case 'celestial-gilt':
      return {
        isDarkFace: false,
        cardBg: 'linear-gradient(155deg, #f8f0dc 0%, #efe1c0 60%, #e4cf9f 100%)',
        borderOuter: '#caa14e',
        frameStroke: 'rgba(28, 24, 66, 0.32)',
        redInk: '#9f1d35',
        darkInk: '#1a163d',
        mutedInk: '#544a6e',
        accentInk: '#8b6419',
        courtBg: 'rgba(28, 24, 66, 0.07)',
        shadow: '0 8px 20px -6px rgba(12, 10, 32, 0.48), inset 0 1px 0 rgba(255, 250, 232, 0.8)',
      };
    case 'neon-holo':
      return {
        isDarkFace: true,
        cardBg: 'linear-gradient(155deg, #0f172a 0%, #090e1c 62%, #050811 100%)',
        borderOuter: 'var(--accent)',
        frameStroke: 'color-mix(in srgb, var(--accent) 46%, transparent)',
        redInk: '#ff5274',
        darkInk: '#eaf6ff',
        mutedInk: '#8ea8c9',
        accentInk: 'var(--accent)',
        courtBg: 'color-mix(in srgb, var(--accent) 11%, transparent)',
        shadow:
          '0 10px 22px -6px rgba(0, 0, 0, 0.65), 0 0 14px -4px var(--accent-glow), inset 0 1px 0 rgba(255, 255, 255, 0.12)',
        glowRing: '0 0 10px -2px var(--accent-glow)',
      };
    default:
      return getSkinFaceTheme('royal-parlor');
  }
}

/**
 * Crisp optical vector suit glyphs — zero emojis or inconsistent OS text glyphs.
 */
function SuitPath({ suit, fill }: { suit: CardSuit; fill: string }) {
  switch (suit) {
    case 'spades':
      return (
        <path
          d="M12 2.2C9.2 6.2 4 9.9 4 14.1C4 16.9 6.1 18.8 8.6 18.8C10 18.8 11.1 18.1 11.7 17.2C11.6 18.9 10.9 20.5 9.2 21.8H14.8C13.1 20.5 12.4 18.9 12.3 17.2C12.9 18.1 14 18.8 15.4 18.8C17.9 18.8 20 16.9 20 14.1C20 9.9 14.8 6.2 12 2.2Z"
          fill={fill}
        />
      );
    case 'hearts':
      return (
        <path
          d="M12 21.3C11.7 21.1 3.6 15.6 3.6 9.6C3.6 6.4 6 4.1 8.8 4.1C10.5 4.1 11.4 5 12 6.2C12.6 5 13.5 4.1 15.2 4.1C18 4.1 20.4 6.4 20.4 9.6C20.4 15.6 12.3 21.1 12 21.3Z"
          fill={fill}
        />
      );
    case 'diamonds':
      return (
        <path
          d="M12 2.3L19.6 12L12 21.7L4.4 12L12 2.3Z"
          fill={fill}
        />
      );
    case 'clubs':
      return (
        <path
          d="M12 3.1C9.7 3.1 7.9 4.9 7.9 7.2C7.9 8.4 8.4 9.4 9.2 10.2C8.7 10 8.1 9.9 7.5 9.9C5.2 9.9 3.4 11.7 3.4 14C3.4 16.3 5.2 18.1 7.5 18.1C9.2 18.1 10.6 17.1 11.3 15.7C11.4 17.9 10.8 19.9 9.1 21.6H14.9C13.2 19.9 12.6 17.9 12.7 15.7C13.4 17.1 14.8 18.1 16.5 18.1C18.8 18.1 20.6 16.3 20.6 14C20.6 11.7 18.8 9.9 16.5 9.9C15.9 9.9 15.3 10 14.8 10.2C15.6 9.4 16.1 8.4 16.1 7.2C16.1 4.9 14.3 3.1 12 3.1Z"
          fill={fill}
        />
      );
  }
}

function SuitIcon({
  suit,
  fill,
  className = 'h-3 w-3',
}: {
  suit: CardSuit;
  fill: string;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <SuitPath suit={suit} fill={fill} />
    </svg>
  );
}

interface PipCoord {
  x: number;
  y: number;
  flip?: boolean;
}

const PIP_LAYOUTS: Record<'2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10', readonly PipCoord[]> = {
  '2': [
    { x: 50, y: 22 },
    { x: 50, y: 118, flip: true },
  ],
  '3': [
    { x: 50, y: 20 },
    { x: 50, y: 70 },
    { x: 50, y: 120, flip: true },
  ],
  '4': [
    { x: 26, y: 22 },
    { x: 74, y: 22 },
    { x: 26, y: 118, flip: true },
    { x: 74, y: 118, flip: true },
  ],
  '5': [
    { x: 26, y: 22 },
    { x: 74, y: 22 },
    { x: 50, y: 70 },
    { x: 26, y: 118, flip: true },
    { x: 74, y: 118, flip: true },
  ],
  '6': [
    { x: 26, y: 22 },
    { x: 74, y: 22 },
    { x: 26, y: 70 },
    { x: 74, y: 70 },
    { x: 26, y: 118, flip: true },
    { x: 74, y: 118, flip: true },
  ],
  '7': [
    { x: 26, y: 20 },
    { x: 74, y: 20 },
    { x: 50, y: 45 },
    { x: 26, y: 70 },
    { x: 74, y: 70 },
    { x: 26, y: 120, flip: true },
    { x: 74, y: 120, flip: true },
  ],
  '8': [
    { x: 26, y: 20 },
    { x: 74, y: 20 },
    { x: 50, y: 45 },
    { x: 26, y: 70 },
    { x: 74, y: 70 },
    { x: 50, y: 95, flip: true },
    { x: 26, y: 120, flip: true },
    { x: 74, y: 120, flip: true },
  ],
  '9': [
    { x: 26, y: 18 },
    { x: 74, y: 18 },
    { x: 26, y: 52 },
    { x: 74, y: 52 },
    { x: 50, y: 70 },
    { x: 26, y: 88, flip: true },
    { x: 74, y: 88, flip: true },
    { x: 26, y: 122, flip: true },
    { x: 74, y: 122, flip: true },
  ],
  '10': [
    { x: 26, y: 17 },
    { x: 74, y: 17 },
    { x: 50, y: 36 },
    { x: 26, y: 53 },
    { x: 74, y: 53 },
    { x: 26, y: 87, flip: true },
    { x: 74, y: 87, flip: true },
    { x: 50, y: 104, flip: true },
    { x: 26, y: 123, flip: true },
    { x: 74, y: 123, flip: true },
  ],
};

function isNumericPipRank(
  rank: PlayingRank,
): rank is '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' {
  return rank !== 'A' && rank !== 'J' && rank !== 'Q' && rank !== 'K';
}

function PlayingCardCenter({
  rank,
  suit,
  ink,
  accentInk,
  frameStroke,
  courtBg,
}: {
  rank: PlayingRank;
  suit: CardSuit;
  ink: string;
  accentInk: string;
  frameStroke: string;
  courtBg: string;
}) {
  if (rank === 'A') {
    const isAceOfSpades = suit === 'spades';
    return (
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <svg viewBox="0 0 100 140" className="h-[74%] w-[74%]" aria-hidden="true">
          {isAceOfSpades && (
            <g fill="none" stroke={accentInk} opacity="0.62">
              <circle cx="50" cy="70" r="34" strokeWidth="1.2" strokeDasharray="2 3" />
              <circle cx="50" cy="70" r="29" strokeWidth="0.9" />
              <polygon points="50,30 53,36 50,40 47,36" fill={accentInk} stroke="none" />
              <polygon points="50,110 53,104 50,100 47,104" fill={accentInk} stroke="none" />
            </g>
          )}
          <g transform="translate(27, 47) scale(1.92)">
            <SuitPath suit={suit} fill={ink} />
          </g>
        </svg>
      </div>
    );
  }

  if (rank === 'J' || rank === 'Q' || rank === 'K') {
    return (
      <div className="pointer-events-none absolute inset-[16%_18%] flex items-center justify-center">
        <div
          className="relative flex h-full w-full flex-col items-center justify-center rounded-md border"
          style={{
            borderColor: frameStroke,
            backgroundColor: courtBg,
          }}
        >
          <svg viewBox="0 0 80 110" className="h-full w-full" aria-hidden="true">
            {/* Inner filigree border */}
            <rect
              x="4"
              y="4"
              width="72"
              height="102"
              rx="3"
              fill="none"
              stroke={accentInk}
              strokeWidth="0.8"
              opacity="0.45"
            />
            {/* Diagonal royal sash line */}
            <line
              x1="8"
              y1="100"
              x2="72"
              y2="10"
              stroke={accentInk}
              strokeWidth="0.7"
              strokeDasharray="2.5 3"
              opacity="0.35"
            />
            {/* Bespoke court regalia per rank */}
            {rank === 'K' && (
              <g fill="none" stroke={accentInk} strokeWidth="1.8" strokeLinejoin="round">
                <path
                  d="M22 36L26 21L35 29L40 17L45 29L54 21L58 36Z"
                  fill={accentInk}
                  fillOpacity="0.22"
                />
                <line x1="22" y1="40" x2="58" y2="40" />
                <circle cx="40" cy="14" r="2" fill={accentInk} stroke="none" />
              </g>
            )}
            {rank === 'Q' && (
              <g fill="none" stroke={accentInk} strokeWidth="1.6" strokeLinejoin="round">
                <path
                  d="M24 37L28 24L35 31L40 20L45 31L52 24L56 37Z"
                  fill={accentInk}
                  fillOpacity="0.2"
                />
                <circle cx="28" cy="21" r="1.8" fill={accentInk} stroke="none" />
                <circle cx="40" cy="17" r="2.2" fill={accentInk} stroke="none" />
                <circle cx="52" cy="21" r="1.8" fill={accentInk} stroke="none" />
                <path d="M26 40H54" />
              </g>
            )}
            {rank === 'J' && (
              <g fill="none" stroke={accentInk} strokeWidth="1.7" strokeLinejoin="round">
                <path
                  d="M28 19H52V31C52 38 40 43 40 43C40 43 28 38 28 31Z"
                  fill={accentInk}
                  fillOpacity="0.18"
                />
                <path d="M33 27L40 33L47 27" strokeLinecap="round" />
              </g>
            )}

            {/* Central Suit Crest */}
            <g transform="translate(24, 48) scale(1.34)">
              <SuitPath suit={suit} fill={ink} />
            </g>

            {/* Bottom mirrored diamond ornament */}
            <polygon points="40,86 44,91 40,96 36,91" fill={accentInk} opacity="0.65" />
            <line x1="22" y1="91" x2="33" y2="91" stroke={accentInk} strokeWidth="0.9" opacity="0.5" />
            <line x1="47" y1="91" x2="58" y2="91" stroke={accentInk} strokeWidth="0.9" opacity="0.5" />
          </svg>
        </div>
      </div>
    );
  }

  if (isNumericPipRank(rank)) {
    const coords = PIP_LAYOUTS[rank];
    const pipScale = rank === '9' || rank === '10' ? 0.88 : rank === '7' || rank === '8' ? 0.96 : 1.08;
    return (
      <div className="pointer-events-none absolute inset-[14%_19%] flex items-center justify-center">
        <svg viewBox="0 0 100 140" className="h-full w-full" aria-hidden="true">
          {coords.map((pip, idx) => (
            <g
              key={idx}
              transform={`translate(${pip.x}, ${pip.y}) ${pip.flip ? 'rotate(180) ' : ''}scale(${pipScale}) translate(-12, -12)`}
            >
              <SuitPath suit={suit} fill={ink} />
            </g>
          ))}
        </svg>
      </div>
    );
  }

  return null;
}

function PlayingCardFace({
  card,
  skinTheme,
  size,
}: {
  card: PlayingDrawnCard;
  skinTheme: SkinFaceTheme;
  size: PlayingCardSize;
}) {
  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const ink = isRed ? skinTheme.redInk : skinTheme.darkInk;
  const rankSizeClass =
    size === 'sm'
      ? 'text-[11px] leading-none'
      : size === 'lg'
        ? 'text-[15px] leading-none'
        : 'text-[13px] leading-none';
  const miniSuitClass = size === 'sm' ? 'h-2.5 w-2.5' : size === 'lg' ? 'h-3.5 w-3.5' : 'h-3 w-3';

  return (
    <div
      className="relative h-full w-full overflow-hidden rounded-[inherit] select-none"
      style={{
        background: skinTheme.cardBg,
        border: `1.5px solid ${skinTheme.borderOuter}`,
        boxShadow: skinTheme.shadow,
      }}
    >
      {/* Subtle decorative inner hairline frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[4px] rounded-[7px] border"
        style={{ borderColor: skinTheme.frameStroke }}
      />

      {/* Top-left corner index */}
      <div
        className="pointer-events-none absolute top-1.5 left-1.5 z-10 flex flex-col items-center gap-0.5"
        style={{ color: ink }}
      >
        <span className={`font-display font-bold tracking-tight ${rankSizeClass}`}>
          {card.rank}
        </span>
        <SuitIcon suit={card.suit} fill={ink} className={miniSuitClass} />
      </div>

      {/* Center artwork */}
      <PlayingCardCenter
        rank={card.rank}
        suit={card.suit}
        ink={ink}
        accentInk={skinTheme.accentInk}
        frameStroke={skinTheme.frameStroke}
        courtBg={skinTheme.courtBg}
      />

      {/* Inverted bottom-right corner index */}
      <div
        className="pointer-events-none absolute right-1.5 bottom-1.5 z-10 flex rotate-180 flex-col items-center gap-0.5"
        style={{ color: ink }}
      >
        <span className={`font-display font-bold tracking-tight ${rankSizeClass}`}>
          {card.rank}
        </span>
        <SuitIcon suit={card.suit} fill={ink} className={miniSuitClass} />
      </div>
    </div>
  );
}

function JokerCardFace({
  card,
  skinTheme,
  size,
}: {
  card: JokerDrawnCard;
  skinTheme: SkinFaceTheme;
  size: PlayingCardSize;
}) {
  const isRed = card.jokerColor === 'red';
  const primaryInk = isRed ? skinTheme.redInk : skinTheme.darkInk;
  const trimInk = skinTheme.accentInk;

  return (
    <div
      className="relative flex h-full w-full flex-col items-center justify-between overflow-hidden rounded-[inherit] p-2 select-none"
      style={{
        background: skinTheme.cardBg,
        border: `1.5px solid ${skinTheme.borderOuter}`,
        boxShadow: skinTheme.shadow,
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[4px] rounded-[7px] border"
        style={{ borderColor: skinTheme.frameStroke }}
      />

      {/* Top-left star corner */}
      <div className="relative z-10 flex w-full items-center justify-between">
        <span
          className={`font-display font-bold tracking-widest uppercase ${
            size === 'sm' ? 'text-[8px]' : 'text-[9px]'
          }`}
          style={{ color: primaryInk }}
        >
          JKR
        </span>
        <svg viewBox="0 0 16 16" className="h-3 w-3" aria-hidden="true">
          <polygon
            points="8,1 9.8,6.2 15,8 9.8,9.8 8,15 6.2,9.8 1,8 6.2,6.2"
            fill={trimInk}
          />
        </svg>
      </div>

      {/* Ornate Jester Crown & Star Medallion */}
      <svg
        viewBox="0 0 100 100"
        className="relative z-10 h-[60%] w-[78%]"
        aria-hidden="true"
      >
        <circle
          cx="50"
          cy="52"
          r="38"
          fill="none"
          stroke={trimInk}
          strokeWidth="1"
          strokeDasharray="2.2 3.2"
          opacity="0.65"
        />
        <circle cx="50" cy="52" r="31" fill={primaryInk} fillOpacity="0.1" stroke={primaryInk} strokeWidth="1.1" opacity="0.7" />
        {/* 8-point radiant star behind crown */}
        <polygon
          points="50,18 55,44 82,52 55,60 50,86 45,60 18,52 45,44"
          fill={trimInk}
          fillOpacity="0.28"
          stroke={trimInk}
          strokeWidth="0.9"
        />
        {/* Three-point jester crown */}
        <path
          d="M27 63L23 39L39 51L50 30L61 51L77 39L73 63Z"
          fill={primaryInk}
          stroke={trimInk}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <rect x="27" y="65" width="46" height="5.5" rx="2.5" fill={trimInk} />
        <circle cx="22" cy="35" r="3.4" fill={trimInk} />
        <circle cx="50" cy="25" r="3.8" fill={trimInk} />
        <circle cx="78" cy="35" r="3.4" fill={trimInk} />
      </svg>

      {/* Bottom nameplate */}
      <div className="relative z-10 flex flex-col items-center">
        <span
          className={`font-display font-bold tracking-[0.14em] uppercase ${
            size === 'sm' ? 'text-[9px]' : size === 'lg' ? 'text-[12px]' : 'text-[10.5px]'
          }`}
          style={{ color: primaryInk }}
        >
          JOKER
        </span>
      </div>
    </div>
  );
}

function LocoMiniBadge({ card, size }: { card: LocoDrawnCard; size: PlayingCardSize }) {
  const textClass =
    size === 'sm'
      ? 'text-[10px] leading-none'
      : size === 'lg'
        ? 'text-[13px] leading-none'
        : 'text-[11.5px] leading-none';

  if (card.value === 'skip') {
    return (
      <svg viewBox="0 0 20 20" className={size === 'sm' ? 'h-3 w-3' : 'h-3.5 w-3.5'} aria-hidden="true">
        <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeWidth="2.4" />
        <line x1="5.2" y1="14.8" x2="14.8" y2="5.2" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  }
  if (card.value === 'reverse') {
    return (
      <svg viewBox="0 0 20 20" className={size === 'sm' ? 'h-3 w-3' : 'h-3.5 w-3.5'} aria-hidden="true">
        <path
          d="M5 7.5H13.5M11 4.8L14.2 7.5L11 10.2M15 12.5H6.5M9 9.8L5.8 12.5L9 15.2"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (card.value === 'draw2') {
    return <span className={`font-sans font-black tracking-tighter ${textClass}`}>+2</span>;
  }
  if (card.value === 'wild4') {
    return <span className={`font-sans font-black tracking-tighter ${textClass}`}>+4</span>;
  }
  if (card.value === 'wild') {
    return (
      <svg viewBox="0 0 20 20" className={size === 'sm' ? 'h-3 w-3' : 'h-3.5 w-3.5'} aria-hidden="true">
        <path d="M10 2A8 8 0 0 1 18 10H10Z" fill="#c92434" />
        <path d="M18 10A8 8 0 0 1 10 18V10Z" fill="#1d5fd1" />
        <path d="M10 18A8 8 0 0 1 2 10H10Z" fill="#15804f" />
        <path d="M2 10A8 8 0 0 1 10 2V10Z" fill="#c98a12" />
        <circle cx="10" cy="10" r="8" fill="none" stroke="#ffffff" strokeWidth="1.4" />
      </svg>
    );
  }

  return <span className={`font-sans font-black ${textClass}`}>{card.value}</span>;
}

function LocoCardFace({
  card,
  skinTheme,
  size,
}: {
  card: LocoDrawnCard;
  skinTheme: SkinFaceTheme;
  size: PlayingCardSize;
}) {
  const isWild = card.color === 'wild';
  const colorMeta = isWild ? null : LOCO_COLORS[card.color as keyof typeof LOCO_COLORS];
  const baseBg = colorMeta
    ? `linear-gradient(155deg, ${colorMeta.hex} 0%, ${colorMeta.deepHex} 100%)`
    : 'linear-gradient(155deg, #211f2b 0%, #111017 65%, #09080d 100%)';
  const outerRim = skinTheme.isDarkFace ? '#f0e7d8' : '#ffffff';
  const ovalStroke = isWild ? 'rgba(255, 255, 255, 0.85)' : 'rgba(255, 255, 255, 0.92)';

  return (
    <div
      className="relative h-full w-full overflow-hidden rounded-[inherit] p-[4px] select-none"
      style={{
        backgroundColor: outerRim,
        border: `1.5px solid ${skinTheme.borderOuter}`,
        boxShadow: skinTheme.shadow,
      }}
    >
      <div
        className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-[7px]"
        style={{ background: baseBg }}
      >
        {/* Crisp angled iconic Loco! center oval */}
        <svg
          viewBox="0 0 100 140"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <ellipse
            cx="50"
            cy="70"
            rx="34"
            ry="54"
            transform="rotate(24 50 70)"
            fill={isWild ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.16)'}
            stroke={ovalStroke}
            strokeWidth="3.2"
          />
        </svg>

        {/* Top-left badge */}
        <div
          className="pointer-events-none absolute top-1.5 left-1.5 z-10 text-white"
          style={{ textShadow: '0 1.5px 2px rgba(0,0,0,0.45)' }}
        >
          <LocoMiniBadge card={card} size={size} />
        </div>

        {/* Center main emblem */}
        <div className="relative z-10 flex items-center justify-center">
          {card.value === 'skip' ? (
            <svg
              viewBox="0 0 64 64"
              className={size === 'sm' ? 'h-9 w-9' : size === 'lg' ? 'h-12 w-12' : 'h-10 w-10'}
              aria-hidden="true"
            >
              <circle
                cx="32"
                cy="32"
                r="22"
                fill="none"
                stroke="#ffffff"
                strokeWidth="7"
              />
              <line
                x1="17"
                y1="47"
                x2="47"
                y2="17"
                stroke="#ffffff"
                strokeWidth="7"
                strokeLinecap="round"
              />
            </svg>
          ) : card.value === 'reverse' ? (
            <svg
              viewBox="0 0 64 64"
              className={size === 'sm' ? 'h-9 w-9' : size === 'lg' ? 'h-12 w-12' : 'h-10 w-10'}
              aria-hidden="true"
            >
              {/* Opposing sweeping curved arrows */}
              <path
                d="M17 28C19 19 27 14 37 15C42 15.5 46 18 49 21"
                fill="none"
                stroke="#ffffff"
                strokeWidth="5.5"
                strokeLinecap="round"
              />
              <polygon points="52,25 49,13 40,21" fill="#ffffff" />
              <path
                d="M47 36C45 45 37 50 27 49C22 48.5 18 46 15 43"
                fill="none"
                stroke="#ffffff"
                strokeWidth="5.5"
                strokeLinecap="round"
              />
              <polygon points="12,39 15,51 24,43" fill="#ffffff" />
            </svg>
          ) : card.value === 'draw2' ? (
            <svg
              viewBox="0 0 68 68"
              className={size === 'sm' ? 'h-10 w-10' : size === 'lg' ? 'h-14 w-14' : 'h-12 w-12'}
              aria-hidden="true"
            >
              <rect
                x="14"
                y="20"
                width="24"
                height="34"
                rx="4"
                transform="rotate(-10 26 37)"
                fill="#ffffff"
                stroke={colorMeta?.deepHex ?? '#111'}
                strokeWidth="2.5"
              />
              <rect
                x="28"
                y="12"
                width="24"
                height="34"
                rx="4"
                transform="rotate(8 40 29)"
                fill="#ffffff"
                stroke={colorMeta?.deepHex ?? '#111'}
                strokeWidth="2.5"
              />
              <text
                x="40"
                y="34"
                textAnchor="middle"
                fill={colorMeta?.deepHex ?? '#111'}
                fontSize="14"
                fontWeight="900"
                fontFamily="var(--font-sans)"
              >
                +2
              </text>
            </svg>
          ) : card.value === 'wild' ? (
            <svg
              viewBox="0 0 72 72"
              className={size === 'sm' ? 'h-10 w-10' : size === 'lg' ? 'h-14 w-14' : 'h-12 w-12'}
              aria-hidden="true"
            >
              <g transform="rotate(20 36 36)">
                <path d="M36 8A24 28 0 0 1 60 36H36Z" fill="#c92434" />
                <path d="M60 36A24 28 0 0 1 36 64V36Z" fill="#1d5fd1" />
                <path d="M36 64A24 28 0 0 1 12 36H36Z" fill="#15804f" />
                <path d="M12 36A24 28 0 0 1 36 8V36Z" fill="#c98a12" />
                <ellipse
                  cx="36"
                  cy="36"
                  rx="24"
                  ry="28"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="3"
                />
                <circle cx="36" cy="36" r="6" fill="#15141c" stroke="#ffffff" strokeWidth="2" />
              </g>
            </svg>
          ) : card.value === 'wild4' ? (
            <svg
              viewBox="0 0 76 76"
              className={size === 'sm' ? 'h-11 w-11' : size === 'lg' ? 'h-15 w-15' : 'h-13 w-13'}
              aria-hidden="true"
            >
              <rect x="11" y="25" width="19" height="28" rx="3.5" transform="rotate(-18 20 39)" fill="#c92434" stroke="#ffffff" strokeWidth="2" />
              <rect x="22" y="18" width="19" height="28" rx="3.5" transform="rotate(-6 31 32)" fill="#1d5fd1" stroke="#ffffff" strokeWidth="2" />
              <rect x="34" y="20" width="19" height="28" rx="3.5" transform="rotate(7 43 34)" fill="#15804f" stroke="#ffffff" strokeWidth="2" />
              <rect x="44" y="28" width="19" height="28" rx="3.5" transform="rotate(18 53 42)" fill="#c98a12" stroke="#ffffff" strokeWidth="2" />
              <rect x="20" y="32" width="36" height="19" rx="9.5" fill="#13121a" stroke="#ffffff" strokeWidth="1.8" />
              <text
                x="38"
                y="45.5"
                textAnchor="middle"
                fill="#ffffff"
                fontSize="13.5"
                fontWeight="900"
                fontFamily="var(--font-sans)"
              >
                +4
              </text>
            </svg>
          ) : (
            <div className="flex flex-col items-center">
              <span
                className={`font-sans font-black tracking-tight text-white ${
                  size === 'sm'
                    ? 'text-[30px] leading-none'
                    : size === 'lg'
                      ? 'text-[44px] leading-none'
                      : 'text-[36px] leading-none'
                }`}
                style={{
                  textShadow: '0 3px 0 rgba(0, 0, 0, 0.34), 0 6px 14px rgba(0, 0, 0, 0.28)',
                }}
              >
                {card.value}
              </span>
              {(card.value === '6' || card.value === '9') && (
                <span
                  aria-hidden="true"
                  className="mt-0.5 h-[3px] w-4 rounded-full bg-white/95"
                  style={{ boxShadow: '0 1.5px 0 rgba(0, 0, 0, 0.32)' }}
                />
              )}
            </div>
          )}
        </div>

        {/* Inverted bottom-right badge */}
        <div
          className="pointer-events-none absolute right-1.5 bottom-1.5 z-10 rotate-180 text-white"
          style={{ textShadow: '0 1.5px 2px rgba(0,0,0,0.45)' }}
        >
          <LocoMiniBadge card={card} size={size} />
        </div>
      </div>
    </div>
  );
}

/**
 * Bespoke geometric celestial sigils for Major Arcana 0..21.
 */
function TarotArcanaSigil({ number, stroke }: { number: number; stroke: string }) {
  switch (number) {
    case 0: // The Fool — rising sun & cliff feather
      return (
        <g stroke={stroke} fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="50" cy="36" r="10" />
          <path d="M50 20V23M50 49V52M34 36H37M63 36H66M39 25L41 27M59 45L61 47M61 25L59 27M41 45L39 47" />
          <path d="M26 68L42 54L56 62L74 48" />
        </g>
      );
    case 1: // The Magician — lemniscate & wand
      return (
        <g stroke={stroke} fill="none" strokeWidth="1.6" strokeLinecap="round">
          <path d="M32 34C32 28 42 28 50 34C58 40 68 40 68 34C68 28 58 28 50 34C42 40 32 40 32 34Z" />
          <line x1="50" y1="45" x2="50" y2="70" />
          <polygon points="50,41 53,46 50,49 47,46" fill={stroke} stroke="none" />
        </g>
      );
    case 2: // The High Priestess — triple moon & pillars
      return (
        <g stroke={stroke} fill="none" strokeWidth="1.6" strokeLinecap="round">
          <circle cx="50" cy="44" r="9" />
          <path d="M36 36A9 9 0 0 0 36 52" />
          <path d="M64 36A9 9 0 0 1 64 52" />
          <line x1="30" y1="26" x2="30" y2="68" />
          <line x1="70" y1="26" x2="70" y2="68" />
        </g>
      );
    case 3: // The Empress — Venus emblem & crown stars
      return (
        <g stroke={stroke} fill="none" strokeWidth="1.6" strokeLinecap="round">
          <circle cx="50" cy="40" r="12" />
          <line x1="50" y1="52" x2="50" y2="70" />
          <line x1="42" y1="62" x2="58" y2="62" />
          <circle cx="38" cy="24" r="1.5" fill={stroke} stroke="none" />
          <circle cx="50" cy="20" r="1.8" fill={stroke} stroke="none" />
          <circle cx="62" cy="24" r="1.5" fill={stroke} stroke="none" />
        </g>
      );
    case 4: // The Emperor — throne crown & orb
      return (
        <g stroke={stroke} fill="none" strokeWidth="1.6" strokeLinejoin="round">
          <path d="M30 42L34 26L43 34L50 22L57 34L66 26L70 42Z" />
          <circle cx="50" cy="58" r="9" />
          <line x1="50" y1="45" x2="50" y2="49" />
        </g>
      );
    case 5: // The Hierophant — crossed keys
      return (
        <g stroke={stroke} fill="none" strokeWidth="1.6" strokeLinecap="round">
          <circle cx="38" cy="34" r="6" />
          <circle cx="62" cy="34" r="6" />
          <line x1="42" y1="39" x2="64" y2="66" />
          <line x1="58" y1="39" x2="36" y2="66" />
          <line x1="59" y1="60" x2="64" y2="57" />
          <line x1="41" y1="60" x2="36" y2="57" />
        </g>
      );
    case 6: // The Lovers — interlocking rings & sun
      return (
        <g stroke={stroke} fill="none" strokeWidth="1.6">
          <circle cx="42" cy="50" r="13" />
          <circle cx="58" cy="50" r="13" />
          <polygon points="50,21 53,28 50,33 47,28" fill={stroke} stroke="none" />
        </g>
      );
    case 7: // The Chariot — winged wheel & spear
      return (
        <g stroke={stroke} fill="none" strokeWidth="1.6" strokeLinecap="round">
          <circle cx="50" cy="52" r="13" />
          <circle cx="50" cy="52" r="4" />
          <path d="M50 39V65M37 52H63" />
          <path d="M24 38L36 44M76 38L64 44M50 22L50 35" />
          <path d="M45 27L50 21L55 27" />
        </g>
      );
    case 8: // Strength — infinity above radiant heart-shield
      return (
        <g stroke={stroke} fill="none" strokeWidth="1.6" strokeLinecap="round">
          <path d="M36 28C36 23 44 23 50 28C56 33 64 33 64 28C64 23 56 23 50 28C44 33 36 33 36 28Z" />
          <path d="M34 40H66V52C66 61 50 69 50 69C50 69 34 61 34 52Z" />
          <circle cx="50" cy="52" r="4" />
        </g>
      );
    case 9: // The Hermit — lantern with inner star
      return (
        <g stroke={stroke} fill="none" strokeWidth="1.6" strokeLinejoin="round">
          <path d="M42 26H58L63 36V58L55 66H45L37 58V36Z" />
          <path d="M45 26C45 20 55 20 55 26" />
          <polygon points="50,38 52.5,45 59,47 52.5,49 50,56 47.5,49 41,47 47.5,45" fill={stroke} stroke="none" />
        </g>
      );
    case 10: // Wheel of Fortune — 8-spoke wheel
      return (
        <g stroke={stroke} fill="none" strokeWidth="1.5">
          <circle cx="50" cy="47" r="20" />
          <circle cx="50" cy="47" r="12" />
          <circle cx="50" cy="47" r="3" fill={stroke} />
          <path d="M50 27V67M30 47H70M36 33L64 61M64 33L36 61" />
        </g>
      );
    case 11: // Justice — balanced scales & sword
      return (
        <g stroke={stroke} fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <line x1="50" y1="22" x2="50" y2="68" />
          <line x1="28" y1="36" x2="72" y2="36" />
          <path d="M28 36L23 51H33Z" />
          <path d="M72 36L67 51H77Z" />
          <line x1="40" y1="68" x2="60" y2="68" />
        </g>
      );
    case 12: // The Hanged Man — inverted triangle & halo
      return (
        <g stroke={stroke} fill="none" strokeWidth="1.6" strokeLinejoin="round">
          <line x1="26" y1="26" x2="74" y2="26" />
          <line x1="50" y1="26" x2="50" y2="54" />
          <polygon points="34,38 66,38 50,62" />
          <circle cx="50" cy="64" r="6" strokeDasharray="2 2" />
        </g>
      );
    case 13: // Death — eclipse rising over horizon
      return (
        <g stroke={stroke} fill="none" strokeWidth="1.6" strokeLinecap="round">
          <line x1="24" y1="58" x2="76" y2="58" />
          <path d="M36 58A14 14 0 0 1 64 58" />
          <circle cx="50" cy="34" r="9" />
          <path d="M53 26A8 8 0 0 0 53 42" fill={stroke} fillOpacity="0.22" />
        </g>
      );
    case 14: // Temperance — twin chalices & flowing stream
      return (
        <g stroke={stroke} fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M26 30H40L36 41H30Z" />
          <path d="M60 54H74L70 65H64Z" />
          <path d="M38 36C48 36 52 54 62 56" />
          <path d="M36 40C46 42 50 58 60 60" strokeDasharray="2 2.5" />
        </g>
      );
    case 15: // The Devil — broken chain & horned star
      return (
        <g stroke={stroke} fill="none" strokeWidth="1.6" strokeLinecap="round">
          <polygon points="50,62 35,34 65,34" />
          <rect x="28" y="48" width="14" height="8" rx="4" />
          <rect x="58" y="48" width="14" height="8" rx="4" />
          <path d="M45 52H55" strokeDasharray="2 3" />
        </g>
      );
    case 16: // The Tower — spire & lightning bolt
      return (
        <g stroke={stroke} fill="none" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
          <path d="M38 68V34H62V68" />
          <path d="M35 34L42 26L50 32L58 26L65 34" />
          <polyline points="68,20 53,36 60,38 45,54" />
        </g>
      );
    case 17: // The Star — great 8-point guiding star & ripples
      return (
        <g stroke={stroke} fill="none" strokeWidth="1.5" strokeLinejoin="round">
          <polygon
            points="50,20 55,39 74,44 55,49 50,68 45,49 26,44 45,39"
            fill={stroke}
            fillOpacity="0.16"
          />
          <circle cx="31" cy="27" r="2" fill={stroke} stroke="none" />
          <circle cx="69" cy="27" r="2" fill={stroke} stroke="none" />
          <circle cx="31" cy="62" r="1.8" fill={stroke} stroke="none" />
          <circle cx="69" cy="62" r="1.8" fill={stroke} stroke="none" />
        </g>
      );
    case 18: // The Moon — crescent moon over water waves
      return (
        <g stroke={stroke} fill="none" strokeWidth="1.6" strokeLinecap="round">
          <path
            d="M56 26A16 16 0 1 0 56 54A12 12 0 1 1 56 26Z"
            fill={stroke}
            fillOpacity="0.18"
          />
          <path d="M26 62Q34 58 42 62T58 62T74 62" />
          <path d="M32 68Q41 64 50 68T68 68" opacity="0.7" />
        </g>
      );
    case 19: // The Sun — radiant 12-ray sun
      return (
        <g stroke={stroke} fill="none" strokeWidth="1.6" strokeLinecap="round">
          <circle cx="50" cy="46" r="11" fill={stroke} fillOpacity="0.16" />
          {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
            <line
              key={deg}
              x1="50"
              y1="23"
              x2="50"
              y2={deg % 60 === 0 ? '30' : '27'}
              transform={`rotate(${deg} 50 46)`}
            />
          ))}
        </g>
      );
    case 20: // Judgement — herald trumpet & rising wings
      return (
        <g stroke={stroke} fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M50 22V48" />
          <polygon points="44,48 56,48 50,58" />
          <path d="M26 42Q38 30 50 40Q62 30 74 42" />
          <path d="M30 50Q40 42 50 48Q60 42 70 50" />
        </g>
      );
    case 21: // The World — cosmic laurel wreath & compass star
    default:
      return (
        <g stroke={stroke} fill="none" strokeWidth="1.5">
          <ellipse cx="50" cy="46" rx="18" ry="23" strokeDasharray="3.5 2.5" />
          <ellipse cx="50" cy="46" rx="13" ry="18" />
          <polygon points="50,35 53,43 61,46 53,49 50,57 47,49 39,46 47,43" fill={stroke} fillOpacity="0.24" />
        </g>
      );
  }
}

function TarotCardFace({
  card,
  skinTheme,
  size,
}: {
  card: TarotDrawnCard;
  skinTheme: SkinFaceTheme;
  size: PlayingCardSize;
}) {
  const ink = skinTheme.darkInk;
  const accent = skinTheme.accentInk;

  return (
    <div
      className="relative flex h-full w-full flex-col items-center justify-between overflow-hidden rounded-[inherit] px-2 py-2 select-none"
      style={{
        background: skinTheme.cardBg,
        border: `1.5px solid ${skinTheme.borderOuter}`,
        boxShadow: skinTheme.shadow,
      }}
    >
      {/* Celestial Archway & Sunburst Frame */}
      <svg
        viewBox="0 0 100 140"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <rect
          x="5"
          y="5"
          width="90"
          height="130"
          rx="5"
          fill="none"
          stroke={skinTheme.frameStroke}
          strokeWidth="1"
        />
        <path
          d="M12 106V42A38 36 0 0 1 88 42V106Z"
          fill={skinTheme.courtBg}
          stroke={accent}
          strokeWidth="0.9"
          opacity="0.7"
        />
        {/* Corner tiny 4-point stars */}
        <polygon points="14,14 15.5,17 18.5,18.5 15.5,20 14,23 12.5,20 9.5,18.5 12.5,17" fill={accent} opacity="0.65" />
        <polygon points="86,14 87.5,17 90.5,18.5 87.5,20 86,23 84.5,20 81.5,18.5 84.5,17" fill={accent} opacity="0.65" />
      </svg>

      {/* Roman Numeral Top */}
      <span
        className={`relative z-10 font-display font-bold tracking-[0.14em] ${
          size === 'sm' ? 'text-[9px]' : size === 'lg' ? 'text-[12px]' : 'text-[10.5px]'
        }`}
        style={{ color: accent }}
      >
        {card.roman}
      </span>

      {/* Bespoke Major Arcana Sigil */}
      <svg
        viewBox="0 0 100 84"
        className="relative z-10 my-auto h-[50%] w-[84%]"
        aria-hidden="true"
      >
        <TarotArcanaSigil number={card.number} stroke={ink} />
      </svg>

      {/* Arcana Nameplate & Keyword */}
      <div className="relative z-10 flex w-full flex-col items-center text-center">
        <span
          className={`font-display font-semibold leading-tight tracking-tight ${
            size === 'sm' ? 'text-[9px]' : size === 'lg' ? 'text-[11.5px]' : 'text-[10px]'
          }`}
          style={{
            color: ink,
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {card.arcanaName}
        </span>
        {size !== 'sm' && (
          <span
            className="mt-0.5 w-full truncate text-[8px] font-medium tracking-wide"
            style={{ color: skinTheme.mutedInk }}
          >
            {card.subtitle.split('·')[0]?.trim()}
          </span>
        )}
      </div>
    </div>
  );
}

function WheelCardFace({
  card,
  skinTheme,
  size,
}: {
  card: WheelDrawnCard;
  skinTheme: SkinFaceTheme;
  size: PlayingCardSize;
}) {
  const accentColor = card.wheelColor ?? 'var(--accent)';
  const labelLen = card.label.trim().length;
  const labelSizeClass =
    size === 'sm'
      ? labelLen > 14
        ? 'text-[10px] leading-tight'
        : 'text-[11.5px] leading-tight'
      : size === 'lg'
        ? labelLen > 18
          ? 'text-[13px] leading-snug'
          : 'text-[15.5px] leading-snug'
        : labelLen > 16
          ? 'text-[11.5px] leading-snug'
          : 'text-[13.5px] leading-snug';

  return (
    <div
      className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[inherit] select-none"
      style={{
        background: skinTheme.cardBg,
        border: `1.5px solid ${skinTheme.borderOuter}`,
        boxShadow: skinTheme.shadow,
      }}
    >
      {/* Top color accent ribbon */}
      <div
        aria-hidden="true"
        className="h-2 w-full shrink-0"
        style={{ backgroundColor: accentColor }}
      />

      {/* Subtle spoke wheel watermark */}
      <svg
        viewBox="0 0 100 100"
        className="pointer-events-none absolute top-1/2 left-1/2 h-[72%] w-[72%] -translate-x-1/2 -translate-y-1/2 opacity-[0.09]"
        aria-hidden="true"
      >
        <circle cx="50" cy="50" r="42" fill="none" stroke={accentColor} strokeWidth="2.4" />
        <circle cx="50" cy="50" r="10" fill="none" stroke={accentColor} strokeWidth="2" />
        {[0, 45, 90, 135].map((deg) => (
          <line
            key={deg}
            x1="50"
            y1="8"
            x2="50"
            y2="92"
            stroke={accentColor}
            strokeWidth="1.6"
            transform={`rotate(${deg} 50 50)`}
          />
        ))}
      </svg>

      {/* Top row: index badge + color pip */}
      <div className="relative z-10 flex items-center justify-between px-2 pt-1">
        <span
          className="font-mono-num text-[9px] font-semibold"
          style={{ color: skinTheme.mutedInk }}
        >
          {card.optionIndex}/{card.optionTotal}
        </span>
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 rounded-full border border-black/15"
          style={{ backgroundColor: accentColor }}
        />
      </div>

      {/* Centered option label */}
      <div className="relative z-10 flex flex-1 items-center justify-center px-2 text-center">
        <span
          className={`font-display font-semibold break-words ${labelSizeClass}`}
          style={{
            color: skinTheme.darkInk,
            display: '-webkit-box',
            WebkitLineClamp: 3,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {card.label}
        </span>
      </div>

      {/* Source wheel footer */}
      <div
        className="relative z-10 border-t px-2 py-1 text-center"
        style={{ borderColor: skinTheme.frameStroke }}
      >
        <span
          className="block truncate text-[8.5px] font-medium tracking-wide uppercase"
          style={{ color: skinTheme.mutedInk }}
        >
          {card.wheelTitle}
        </span>
      </div>
    </div>
  );
}

/**
 * Bespoke SVG card back artwork distinct per CardSkinId.
 * Exported so the physical Stacked Card Shoe matches every face-down card on the table.
 */
export function CardBackGraphic({
  skin,
  className = 'h-full w-full',
}: {
  skin: CardSkinId;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');

  if (skin === 'royal-parlor') {
    const patId = `rp-pat-${uid}`;
    return (
      <div
        className={`relative overflow-hidden rounded-[inherit] select-none ${className}`}
        style={{
          background: 'linear-gradient(155deg, #8e182a 0%, #6b101f 55%, #4a0a15 100%)',
          border: '1.5px solid #e8c16d',
          boxShadow:
            '0 8px 18px -6px rgba(10, 4, 6, 0.55), inset 0 0 0 3px #f8eed9, inset 0 0 0 4.5px #8e182a',
        }}
      >
        <svg viewBox="0 0 100 140" className="h-full w-full" aria-hidden="true">
          <defs>
            <pattern id={patId} width="12" height="12" patternUnits="userSpaceOnUse">
              <path
                d="M6 0L12 6L6 12L0 6Z"
                fill="none"
                stroke="#e8c16d"
                strokeWidth="0.65"
                opacity="0.48"
              />
              <circle cx="6" cy="6" r="1" fill="#e8c16d" opacity="0.42" />
            </pattern>
          </defs>
          <rect x="9" y="9" width="82" height="122" rx="4" fill={`url(#${patId})`} />
          <rect
            x="9"
            y="9"
            width="82"
            height="122"
            rx="4"
            fill="none"
            stroke="#e8c16d"
            strokeWidth="1.2"
          />
          <rect
            x="13"
            y="13"
            width="74"
            height="114"
            rx="2.5"
            fill="none"
            stroke="#e8c16d"
            strokeWidth="0.7"
            opacity="0.75"
          />
          {/* Corner diamond ornaments */}
          {[
            [16, 16],
            [84, 16],
            [16, 124],
            [84, 124],
          ].map(([cx, cy], i) => (
            <polygon
              key={i}
              points={`${cx},${cy! - 3.5} ${cx! + 3.5},${cy} ${cx},${cy! + 3.5} ${cx! - 3.5},${cy}`}
              fill="#e8c16d"
            />
          ))}
          {/* Central Victorian rosette */}
          <ellipse cx="50" cy="70" rx="18" ry="25" fill="#5e0d1b" stroke="#e8c16d" strokeWidth="1.4" />
          <ellipse cx="50" cy="70" rx="13.5" ry="19.5" fill="none" stroke="#e8c16d" strokeWidth="0.7" strokeDasharray="2 2" />
          <polygon
            points="50,53 54,66 64,70 54,74 50,87 46,74 36,70 46,66"
            fill="#e8c16d"
            opacity="0.92"
          />
          <circle cx="50" cy="70" r="3" fill="#6b101f" />
        </svg>
      </div>
    );
  }

  if (skin === 'obsidian-foil') {
    return (
      <div
        className={`relative overflow-hidden rounded-[inherit] select-none ${className}`}
        style={{
          background: 'linear-gradient(155deg, #1b1a23 0%, #100f15 55%, #07070a 100%)',
          border: '1.5px solid #dfb15b',
          boxShadow: '0 10px 22px -6px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(244, 212, 136, 0.25)',
        }}
      >
        <svg viewBox="0 0 100 140" className="h-full w-full" aria-hidden="true">
          {/* Art Deco sunburst rays */}
          <g stroke="#dfb15b" strokeWidth="0.7" opacity="0.42">
            {[0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165].map((deg) => (
              <line
                key={deg}
                x1="50"
                y1="10"
                x2="50"
                y2="130"
                transform={`rotate(${deg} 50 70)`}
              />
            ))}
          </g>
          {/* Stepped Art Deco double border */}
          <path
            d="M14 8H86V14H92V126H86V132H14V126H8V14H14Z"
            fill="none"
            stroke="#dfb15b"
            strokeWidth="1.35"
          />
          <rect
            x="14"
            y="14"
            width="72"
            height="112"
            fill="none"
            stroke="#dfb15b"
            strokeWidth="0.75"
            opacity="0.72"
          />
          {/* Central Art Deco diamond medallion */}
          <polygon points="50,42 70,70 50,98 30,70" fill="#100f15" stroke="#dfb15b" strokeWidth="1.5" />
          <polygon points="50,50 63,70 50,90 37,70" fill="none" stroke="#f4d488" strokeWidth="0.9" />
          <polygon points="50,60 56,70 50,80 44,70" fill="#dfb15b" />
        </svg>
      </div>
    );
  }

  if (skin === 'casino-linen') {
    const patId = `cl-pat-${uid}`;
    return (
      <div
        className={`relative overflow-hidden rounded-[inherit] select-none ${className}`}
        style={{
          background: '#f7f9fd',
          border: '1.5px solid #cbd5e1',
          boxShadow: '0 8px 18px -6px rgba(9, 17, 34, 0.45)',
        }}
      >
        <svg viewBox="0 0 100 140" className="h-full w-full" aria-hidden="true">
          <defs>
            <pattern id={patId} width="10" height="10" patternUnits="userSpaceOnUse">
              <path
                d="M0 5L5 0L10 5L5 10Z"
                fill="none"
                stroke="#dbeafe"
                strokeWidth="0.7"
                opacity="0.52"
              />
              <path d="M0 0L10 10M10 0L0 10" stroke="#93c5fd" strokeWidth="0.45" opacity="0.34" />
            </pattern>
          </defs>
          {/* Classic white bordered tournament navy panel */}
          <rect x="7" y="7" width="86" height="126" rx="4" fill="#16376b" />
          <rect x="11" y="11" width="78" height="118" rx="2.5" fill={`url(#${patId})`} />
          <rect
            x="11"
            y="11"
            width="78"
            height="118"
            rx="2.5"
            fill="none"
            stroke="#eff6ff"
            strokeWidth="1.2"
          />
          <rect
            x="15"
            y="15"
            width="70"
            height="110"
            rx="1.5"
            fill="none"
            stroke="#93c5fd"
            strokeWidth="0.7"
            opacity="0.75"
          />
          {/* Central tournament compass emblem */}
          <ellipse cx="50" cy="70" rx="16" ry="22" fill="#102a54" stroke="#eff6ff" strokeWidth="1.3" />
          <polygon points="50,55 54,67 61,70 54,73 50,85 46,73 39,70 46,67" fill="#eff6ff" />
        </svg>
      </div>
    );
  }

  if (skin === 'celestial-gilt') {
    return (
      <div
        className={`relative overflow-hidden rounded-[inherit] select-none ${className}`}
        style={{
          background: 'linear-gradient(155deg, #211c4d 0%, #151133 55%, #0c0920 100%)',
          border: '1.5px solid #f3d485',
          boxShadow: '0 10px 22px -6px rgba(8, 6, 26, 0.65), inset 0 1px 0 rgba(243, 212, 133, 0.25)',
        }}
      >
        <svg viewBox="0 0 100 140" className="h-full w-full" aria-hidden="true">
          <rect
            x="8"
            y="8"
            width="84"
            height="124"
            rx="4"
            fill="none"
            stroke="#f3d485"
            strokeWidth="1.15"
            opacity="0.88"
          />
          <rect
            x="12"
            y="12"
            width="76"
            height="116"
            rx="2.5"
            fill="none"
            stroke="#f3d485"
            strokeWidth="0.6"
            strokeDasharray="2 2.5"
            opacity="0.55"
          />
          {/* Astrolabe orbital rings */}
          <circle cx="50" cy="70" r="32" fill="none" stroke="#f3d485" strokeWidth="0.85" opacity="0.65" />
          <circle cx="50" cy="70" r="24" fill="none" stroke="#f3d485" strokeWidth="0.7" strokeDasharray="3 2.5" opacity="0.6" />
          <circle cx="50" cy="70" r="14" fill="none" stroke="#f3d485" strokeWidth="1" opacity="0.8" />
          <ellipse cx="50" cy="70" rx="34" ry="12" transform="rotate(-32 50 70)" fill="none" stroke="#f3d485" strokeWidth="0.65" opacity="0.48" />
          <ellipse cx="50" cy="70" rx="34" ry="12" transform="rotate(32 50 70)" fill="none" stroke="#f3d485" strokeWidth="0.65" opacity="0.48" />
          {/* Central 8-point gilded star */}
          <polygon
            points="50,48 53.5,66.5 72,70 53.5,73.5 50,92 46.5,73.5 28,70 46.5,66.5"
            fill="#f3d485"
            opacity="0.92"
          />
          <circle cx="50" cy="70" r="3.5" fill="#151133" />
          {/* Top & bottom crescent moons */}
          <path d="M53 22A6 6 0 1 0 53 32A4.5 4.5 0 1 1 53 22Z" fill="#f3d485" opacity="0.85" />
          <path d="M47 118A6 6 0 1 0 47 108A4.5 4.5 0 1 1 47 118Z" fill="#f3d485" opacity="0.85" />
          {/* Corner star dots */}
          <circle cx="19" cy="20" r="1.4" fill="#f3d485" opacity="0.75" />
          <circle cx="81" cy="20" r="1.4" fill="#f3d485" opacity="0.75" />
          <circle cx="19" cy="120" r="1.4" fill="#f3d485" opacity="0.75" />
          <circle cx="81" cy="120" r="1.4" fill="#f3d485" opacity="0.75" />
        </svg>
      </div>
    );
  }

  // neon-holo
  const gridId = `nh-grid-${uid}`;
  return (
    <div
      className={`relative overflow-hidden rounded-[inherit] select-none ${className}`}
      style={{
        background: 'linear-gradient(155deg, #0d1629 0%, #070d1a 55%, #04070f 100%)',
        border: '1.5px solid var(--accent)',
        boxShadow:
          '0 10px 22px -6px rgba(0, 0, 0, 0.72), 0 0 16px -4px var(--accent-glow), inset 0 0 16px var(--accent-soft)',
      }}
    >
      <svg viewBox="0 0 100 140" className="h-full w-full" aria-hidden="true">
        <defs>
          <pattern id={gridId} width="12" height="12" patternUnits="userSpaceOnUse">
            <path
              d="M12 0H0V12"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="0.6"
              opacity="0.3"
            />
          </pattern>
        </defs>
        <rect x="6" y="6" width="88" height="128" rx="4" fill={`url(#${gridId})`} />
        {/* Diagonal holographic refraction stripe */}
        <polygon points="0,95 100,25 100,45 0,115" fill="var(--accent)" opacity="0.1" />
        {/* Corner HUD brackets */}
        <g fill="none" stroke="var(--accent)" strokeWidth="1.8" strokeLinecap="square">
          <path d="M12 22V12H22" />
          <path d="M78 12H88V22" />
          <path d="M12 118V128H22" />
          <path d="M78 128H88V118" />
        </g>
        {/* Central glowing prism */}
        <polygon
          points="50,40 72,70 50,100 28,70"
          fill="var(--accent-soft)"
          stroke="var(--accent)"
          strokeWidth="1.6"
        />
        <polygon
          points="50,52 63,70 50,88 37,70"
          fill="none"
          stroke="var(--metal-light)"
          strokeWidth="0.9"
          opacity="0.85"
        />
        <line x1="20" y1="70" x2="80" y2="70" stroke="var(--accent)" strokeWidth="0.7" opacity="0.55" />
      </svg>
    </div>
  );
}

const SIZE_CLASSES: Record<PlayingCardSize, string> = {
  sm: 'w-[80px] sm:w-[88px] aspect-[5/7] rounded-[10px]',
  md: 'w-[100px] sm:w-[114px] aspect-[5/7] rounded-[11px]',
  lg: 'w-[116px] sm:w-[132px] aspect-[5/7] rounded-[12px]',
};

export function PlayingCardView({
  card,
  skin,
  size = 'md',
  onFlip,
  onDiscard,
  interactive = true,
  highlightNew = false,
}: PlayingCardViewProps) {
  const skinTheme = getSkinFaceTheme(skin);
  const sizeClass = SIZE_CLASSES[size];

  const renderFace = () => {
    switch (card.kind) {
      case 'playing':
        return <PlayingCardFace card={card} skinTheme={skinTheme} size={size} />;
      case 'joker':
        return <JokerCardFace card={card} skinTheme={skinTheme} size={size} />;
      case 'loco':
        return <LocoCardFace card={card} skinTheme={skinTheme} size={size} />;
      case 'tarot':
        return <TarotCardFace card={card} skinTheme={skinTheme} size={size} />;
      case 'wheel':
        return <WheelCardFace card={card} skinTheme={skinTheme} size={size} />;
    }
  };

  const flipAriaLabel = card.faceDown
    ? 'Face-down card. Press to reveal.'
    : `${card.label}. Press to flip face-down.`;

  const flipTransformStyle: CSSProperties = {
    transformStyle: 'preserve-3d',
    transform: card.faceDown ? 'rotateY(180deg)' : 'rotateY(0deg)',
    transition: 'transform 340ms cubic-bezier(0.23, 1, 0.32, 1)',
  };

  const faceLayerStyle: CSSProperties = {
    backfaceVisibility: 'hidden',
    WebkitBackfaceVisibility: 'hidden',
  };

  const backLayerStyle: CSSProperties = {
    backfaceVisibility: 'hidden',
    WebkitBackfaceVisibility: 'hidden',
    transform: 'rotateY(180deg)',
  };

  return (
    <div
      className={`group relative shrink-0 ${sizeClass} ${
        highlightNew ? 'coin-result-reveal' : ''
      }`}
      style={{ perspective: '900px' }}
    >
      {interactive && onFlip ? (
        <button
          type="button"
          onClick={() => onFlip(card.uid)}
          aria-label={flipAriaLabel}
          title={card.faceDown ? 'Click to reveal' : `${card.label} — click to flip`}
          className="relative block h-full w-full cursor-pointer rounded-[inherit] p-0 text-left transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.96] [@media(hover:hover)_and_(pointer:fine)]:hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-transparent"
        >
          <div className="relative h-full w-full rounded-[inherit]" style={flipTransformStyle}>
            <div
              className="absolute inset-0 rounded-[inherit]"
              style={faceLayerStyle}
              aria-hidden={card.faceDown}
            >
              {renderFace()}
            </div>
            <div
              className="absolute inset-0 rounded-[inherit]"
              style={backLayerStyle}
              aria-hidden={!card.faceDown}
            >
              <CardBackGraphic skin={skin} />
            </div>
          </div>
        </button>
      ) : (
        <div
          className="relative h-full w-full rounded-[inherit]"
          aria-label={card.faceDown ? 'Face-down card' : card.label}
        >
          {card.faceDown ? <CardBackGraphic skin={skin} /> : renderFace()}
        </div>
      )}

      {/* Subtle hover/focus corner Discard button (sibling button — never nested!) */}
      {onDiscard && (
        <button
          type="button"
          onClick={() => onDiscard(card.uid)}
          aria-label={`Discard ${card.faceDown ? 'face-down card' : card.label}`}
          title="Discard card"
          className="pressable absolute -top-1.5 -right-1.5 z-20 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border shadow-md transition-opacity duration-150 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:group-focus-within:opacity-100"
          style={{
            backgroundColor: 'var(--bg-surface-elevated)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        >
          <X className="h-3 w-3" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/**
 * Miniature card-back preview tile for Card Skin selector pills.
 */
export function CardSkinSwatch({ skin }: { skin: CardSkinId }) {
  switch (skin) {
    case 'royal-parlor':
      return (
        <span
          aria-hidden="true"
          className="relative inline-flex h-5 w-3.5 shrink-0 items-center justify-center overflow-hidden rounded-[3px]"
          style={{
            background: 'linear-gradient(155deg, #8e182a, #4d0a15)',
            border: '1px solid #e8c16d',
          }}
        >
          <span className="h-1.5 w-1.5 rotate-45 bg-[#e8c16d]" />
        </span>
      );
    case 'obsidian-foil':
      return (
        <span
          aria-hidden="true"
          className="relative inline-flex h-5 w-3.5 shrink-0 items-center justify-center overflow-hidden rounded-[3px]"
          style={{
            background: 'linear-gradient(155deg, #1b1a23, #09090d)',
            border: '1px solid #dfb15b',
          }}
        >
          <span className="h-2 w-2 rotate-45 border border-[#dfb15b]" />
        </span>
      );
    case 'casino-linen':
      return (
        <span
          aria-hidden="true"
          className="relative inline-flex h-5 w-3.5 shrink-0 items-center justify-center overflow-hidden rounded-[3px] p-[1.5px]"
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #94a3b8',
          }}
        >
          <span className="h-full w-full rounded-[1.5px] bg-[#16376b]" />
        </span>
      );
    case 'celestial-gilt':
      return (
        <span
          aria-hidden="true"
          className="relative inline-flex h-5 w-3.5 shrink-0 items-center justify-center overflow-hidden rounded-[3px]"
          style={{
            background: 'linear-gradient(155deg, #211c4d, #0d0a24)',
            border: '1px solid #f3d485',
          }}
        >
          <span className="h-1.5 w-1.5 rounded-full border border-[#f3d485]" />
        </span>
      );
    case 'neon-holo':
      return (
        <span
          aria-hidden="true"
          className="relative inline-flex h-5 w-3.5 shrink-0 items-center justify-center overflow-hidden rounded-[3px]"
          style={{
            background: 'linear-gradient(155deg, #0d1629, #050912)',
            border: '1px solid var(--accent)',
            boxShadow: '0 0 6px -1px var(--accent-glow)',
          }}
        >
          <span
            className="h-1.5 w-1.5 rotate-45"
            style={{ backgroundColor: 'var(--accent)' }}
          />
        </span>
      );
  }
}
