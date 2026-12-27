import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  type CSSProperties,
  type RefObject,
} from 'react';
import type { CoinSkinId } from '../../core/types';
import {
  createRestCoinFrame,
  type CoinFrame,
  type CoinSide,
} from '../../engine/coinPhysics';

export interface CoinVisualHandle {
  applyFrame: (frame: CoinFrame) => void;
}

export interface CoinVisualProps {
  skin: CoinSkinId;
  headsLabel: string;
  tailsLabel: string;
  activeSide: CoinSide;
  initialFrame?: CoinFrame;
  size?: number;
  reducedMotion?: boolean;
  isFlipping?: boolean;
}

interface LabelMetrics {
  fontSizePx: number;
  letterSpacing: string;
  maxLines: number;
}

function getCoinLabelMetrics(rawLabel: string, coinSize: number): LabelMetrics {
  const clean = rawLabel.trim() || '—';
  const len = clean.length;
  const words = clean.split(/\s+/);
  const longestWord = words.reduce((max, w) => Math.max(max, w.length), 0);
  const ratio = coinSize / 216;

  if (len <= 3 && longestWord <= 3) {
    return { fontSizePx: Math.round(42 * ratio), letterSpacing: '0.06em', maxLines: 1 };
  }
  if (len <= 5 && longestWord <= 5) {
    return { fontSizePx: Math.round(33 * ratio), letterSpacing: '0.05em', maxLines: 1 };
  }
  if (len <= 8 && longestWord <= 7) {
    return { fontSizePx: Math.round(25 * ratio), letterSpacing: '0.04em', maxLines: 2 };
  }
  if (len <= 14) {
    return { fontSizePx: Math.round(19 * ratio), letterSpacing: '0.03em', maxLines: 2 };
  }
  return { fontSizePx: Math.round(15 * ratio), letterSpacing: '0.02em', maxLines: 2 };
}

interface SkinEdgeStyle {
  rimBackground: string;
  rimHighlight: string;
  rimShadow: string;
  rimBorder: string;
}

function getEdgeStyle(skin: CoinSkinId): SkinEdgeStyle {
  switch (skin) {
    case 'royal-mint':
      return {
        rimBackground:
          'repeating-conic-gradient(from 0deg, #f9e29c 0deg 2deg, #9a6816 2deg 4deg, #d8a642 4deg 6deg)',
        rimHighlight: 'rgba(255, 241, 194, 0.45)',
        rimShadow: 'rgba(56, 32, 4, 0.8)',
        rimBorder: 'rgba(130, 82, 16, 0.85)',
      };
    case 'obsidian-chip':
      return {
        rimBackground:
          'conic-gradient(from -10deg, #f3ede2 0deg 20deg, #1d1c22 20deg 60deg, var(--accent) 60deg 80deg, #1d1c22 80deg 120deg, #f3ede2 120deg 140deg, #1d1c22 140deg 180deg, var(--accent) 180deg 200deg, #1d1c22 200deg 240deg, #f3ede2 240deg 260deg, #1d1c22 260deg 300deg, var(--accent) 300deg 320deg, #1d1c22 320deg 360deg)',
        rimHighlight: 'rgba(255, 255, 255, 0.16)',
        rimShadow: 'rgba(0, 0, 0, 0.85)',
        rimBorder: 'rgba(12, 12, 16, 0.9)',
      };
    case 'neon-token':
      return {
        rimBackground:
          'repeating-conic-gradient(from 0deg, #2b3242 0deg 3deg, #0d1018 3deg 6deg, var(--accent) 6deg 7deg, #141926 7deg 12deg)',
        rimHighlight: 'var(--accent-glow)',
        rimShadow: 'rgba(4, 6, 12, 0.92)',
        rimBorder: 'rgba(255, 255, 255, 0.14)',
      };
    case 'vintage-brass':
      return {
        rimBackground:
          'repeating-conic-gradient(from 0deg, #caa058 0deg 2.2deg, #5c3a12 2.2deg 4.4deg, #986b2b 4.4deg 6.6deg)',
        rimHighlight: 'rgba(243, 211, 145, 0.35)',
        rimShadow: 'rgba(35, 20, 5, 0.88)',
        rimBorder: 'rgba(84, 53, 18, 0.9)',
      };
    case 'prism-foil':
      return {
        rimBackground:
          'repeating-conic-gradient(from 0deg, #ffffff 0deg 2deg, #747d8c 2deg 4deg, #d7e0ec 4deg 6deg)',
        rimHighlight: 'rgba(255, 255, 255, 0.65)',
        rimShadow: 'rgba(26, 30, 40, 0.82)',
        rimBorder: 'rgba(116, 126, 144, 0.85)',
      };
    default:
      return {
        rimBackground:
          'repeating-conic-gradient(from 0deg, #f9e29c 0deg 2deg, #9a6816 2deg 4deg, #d8a642 4deg 6deg)',
        rimHighlight: 'rgba(255, 241, 194, 0.45)',
        rimShadow: 'rgba(56, 32, 4, 0.8)',
        rimBorder: 'rgba(130, 82, 16, 0.85)',
      };
  }
}

interface FaceProps {
  skin: CoinSkinId;
  side: CoinSide;
  label: string;
  size: number;
  initialFrame: CoinFrame;
  sheenRef?: RefObject<HTMLDivElement | null>;
}

function CoinFaceOrnament({ skin, side }: { skin: CoinSkinId; side: CoinSide }) {
  if (skin === 'royal-mint') {
    const strokeMain = side === 'heads' ? '#70470b' : '#e6bc66';
    const strokeSoft = side === 'heads' ? 'rgba(92, 56, 8, 0.45)' : 'rgba(235, 194, 108, 0.38)';
    return (
      <svg
        viewBox="0 0 200 200"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        {/* Outer milled bead ring */}
        <circle
          cx="100"
          cy="100"
          r="91"
          fill="none"
          stroke={strokeMain}
          strokeWidth="1.2"
          strokeDasharray="1.8 4.2"
          opacity="0.7"
        />
        <circle cx="100" cy="100" r="85" fill="none" stroke={strokeMain} strokeWidth="1.35" opacity="0.72" />
        <circle cx="100" cy="100" r="78" fill="none" stroke={strokeSoft} strokeWidth="0.9" />

        {/* Subtle 8-point compass diamond ticks */}
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <g key={deg} transform={`rotate(${deg} 100 100)`}>
            {deg % 90 === 0 ? (
              <polygon
                points="100,14 103.2,21 100,26 96.8,21"
                fill={strokeMain}
                opacity="0.75"
              />
            ) : (
              <circle cx="100" cy="19.5" r="1.7" fill={strokeMain} opacity="0.55" />
            )}
          </g>
        ))}

        {side === 'heads' ? (
          /* Stylized geometric laurel arcs flanking the center */
          <g fill="none" stroke={strokeMain} strokeWidth="1.25" strokeLinecap="round" opacity="0.55">
            <path d="M 38 134 A 70 70 0 0 1 38 66" />
            <path d="M 162 134 A 70 70 0 0 0 162 66" />
            <path d="M 33 108 L 41 104 M 33 92 L 41 96 M 38 122 L 45 117 M 38 78 L 45 83" />
            <path d="M 167 108 L 159 104 M 167 92 L 159 96 M 162 122 L 155 117 M 162 78 L 155 83" />
          </g>
        ) : (
          /* Radiant guilloche compass star relief on obsidian reverse */
          <g stroke={strokeSoft} fill="none" strokeWidth="0.9">
            <polygon
              points="100,34 111,89 166,100 111,111 100,166 89,111 34,100 89,89"
              opacity="0.35"
            />
            <circle cx="100" cy="100" r="62" strokeDasharray="3 3" opacity="0.38" />
          </g>
        )}

        {/* Top & bottom crown diamond emblems */}
        <polygon points="100,42 104,47 100,52 96,47" fill={strokeMain} opacity="0.65" />
        <polygon points="100,148 104,153 100,158 96,153" fill={strokeMain} opacity="0.65" />
      </svg>
    );
  }

  if (skin === 'obsidian-chip') {
    const innerRing = side === 'heads' ? 'rgba(243, 237, 226, 0.35)' : 'rgba(216, 222, 234, 0.28)';
    const dotFill = side === 'heads' ? 'var(--accent)' : 'var(--metal-mid)';
    return (
      <svg
        viewBox="0 0 200 200"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        {/* Recessed medallion groove rings */}
        <circle cx="100" cy="100" r="71" fill="none" stroke="rgba(0,0,0,0.65)" strokeWidth="3" />
        <circle cx="100" cy="100" r="68.5" fill="none" stroke={innerRing} strokeWidth="1.2" />
        <circle cx="100" cy="100" r="61" fill="none" stroke={innerRing} strokeWidth="0.9" strokeDasharray="2.5 3.5" />

        {/* 6 crisp geometric perimeter markers aligned between edge stripes */}
        {[30, 90, 150, 210, 270, 330].map((deg) => (
          <g key={deg} transform={`rotate(${deg} 100 100)`}>
            <rect
              x="98"
              y="14"
              width="4"
              height="10"
              rx="1.5"
              fill={dotFill}
              opacity="0.72"
            />
          </g>
        ))}

        {/* Clean central geometric emblems (no monetary symbols) */}
        <g fill={innerRing}>
          <polygon points="100,48 104.5,53.5 100,59 95.5,53.5" />
          <polygon points="100,141 104.5,146.5 100,152 95.5,146.5" />
        </g>
      </svg>
    );
  }

  if (skin === 'neon-token') {
    const ringColor = side === 'heads' ? 'var(--accent)' : 'var(--metal-light)';
    return (
      <svg
        viewBox="0 0 200 200"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        {/* Glowing perimeter ring */}
        <circle
          cx="100"
          cy="100"
          r="90"
          fill="none"
          stroke={ringColor}
          strokeWidth="2.4"
          opacity={side === 'heads' ? '0.92' : '0.78'}
        />
        <circle
          cx="100"
          cy="100"
          r="84"
          fill="none"
          stroke={ringColor}
          strokeWidth="0.8"
          opacity="0.35"
        />

        {/* 36 futuristic precision ticks */}
        {Array.from({ length: 36 }, (_, idx) => {
          const deg = idx * 10;
          const isMajor = idx % 3 === 0;
          return (
            <line
              key={deg}
              x1="100"
              y1={isMajor ? 16 : 19}
              x2="100"
              y2="25"
              stroke={ringColor}
              strokeWidth={isMajor ? '1.6' : '0.9'}
              opacity={isMajor ? '0.78' : '0.35'}
              transform={`rotate(${deg} 100 100)`}
            />
          );
        })}

        {/* Segmented inner HUD arcs */}
        <circle
          cx="100"
          cy="100"
          r="66"
          fill="none"
          stroke={ringColor}
          strokeWidth="1.2"
          strokeDasharray="34 18 10 18"
          opacity="0.45"
        />

        {/* Geometric hexagonal chevron accent */}
        <path
          d="M 86 48 L 100 41 L 114 48 M 86 152 L 100 159 L 114 152"
          fill="none"
          stroke={ringColor}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.72"
        />
      </svg>
    );
  }

  if (skin === 'vintage-brass') {
    const ink = side === 'heads' ? '#462b0b' : '#e4be78';
    const faint = side === 'heads' ? 'rgba(70, 43, 11, 0.34)' : 'rgba(228, 190, 120, 0.32)';
    return (
      <svg
        viewBox="0 0 200 200"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        {/* Double beaded heirloom border */}
        <circle cx="100" cy="100" r="91" fill="none" stroke={ink} strokeWidth="2.2" strokeDasharray="0.5 5.6" strokeLinecap="round" opacity="0.72" />
        <circle cx="100" cy="100" r="85" fill="none" stroke={ink} strokeWidth="1.1" opacity="0.6" />
        <circle cx="100" cy="100" r="79" fill="none" stroke={ink} strokeWidth="1.9" strokeDasharray="0.5 6.4" strokeLinecap="round" opacity="0.58" />

        {/* Engraved compass star relief */}
        <g stroke={faint} fill="none" strokeWidth="1.1">
          <polygon points="100,26 109,88 174,100 109,112 100,174 91,112 26,100 91,88" />
          <polygon
            points="100,44 106,92 156,100 106,108 100,156 94,108 44,100 94,92"
            transform="rotate(45 100 100)"
          />
          <circle cx="100" cy="100" r="56" />
        </g>

        {/* Cardinal stars */}
        {[0, 90, 180, 270].map((deg) => (
          <circle
            key={deg}
            cx="100"
            cy="32"
            r="2.2"
            fill={ink}
            opacity="0.68"
            transform={`rotate(${deg} 100 100)`}
          />
        ))}
      </svg>
    );
  }

  // prism-foil
  const stroke = side === 'heads' ? '#30394a' : '#dce4f2';
  const subtle = side === 'heads' ? 'rgba(48, 57, 74, 0.24)' : 'rgba(220, 228, 242, 0.24)';
  return (
    <svg
      viewBox="0 0 200 200"
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    >
      <circle cx="100" cy="100" r="90" fill="none" stroke={stroke} strokeWidth="1.2" opacity="0.55" />
      <circle cx="100" cy="100" r="83" fill="none" stroke={subtle} strokeWidth="0.9" />
      {/* Faceted octagonal prism geometry */}
      <polygon
        points="100,22 155,45 178,100 155,155 100,178 45,155 22,100 45,45"
        fill="none"
        stroke={subtle}
        strokeWidth="1.15"
      />
      {/* Crisp faceted diamond markers */}
      <polygon points="100,38 106,46 100,54 94,46" fill="none" stroke={stroke} strokeWidth="1.2" opacity="0.65" />
      <polygon points="100,146 106,154 100,162 94,154" fill="none" stroke={stroke} strokeWidth="1.2" opacity="0.65" />
    </svg>
  );
}

function getFaceAppearance(skin: CoinSkinId, side: CoinSide): {
  surfaceStyle: CSSProperties;
  medallionStyle?: CSSProperties;
  labelStyle: CSSProperties;
  useSerif: boolean;
} {
  switch (skin) {
    case 'royal-mint':
      if (side === 'heads') {
        return {
          surfaceStyle: {
            background:
              'radial-gradient(circle at 32% 26%, #fff5cf 0%, #f0c869 36%, #c88e2b 74%, #8d5c12 100%)',
            boxShadow:
              'inset 0 2px 6px rgba(255, 250, 224, 0.85), inset 0 -5px 12px rgba(74, 42, 4, 0.55)',
            border: '2px solid #e8bf60',
          },
          labelStyle: {
            color: '#341e04',
            textShadow: '0 1px 0 rgba(255, 245, 208, 0.65)',
          },
          useSerif: true,
        };
      }
      return {
        surfaceStyle: {
          background:
            'radial-gradient(circle at 34% 28%, #2e252a 0%, #151115 58%, #0a080a 100%)',
          boxShadow:
            'inset 0 0 0 8px #cfa042, inset 0 0 0 10px #6d470e, inset 0 4px 12px rgba(0, 0, 0, 0.75)',
          border: '2px solid #f2ce78',
        },
        labelStyle: {
          color: '#fae4a8',
          textShadow: '0 2px 10px rgba(0, 0, 0, 0.75)',
        },
        useSerif: true,
      };

    case 'obsidian-chip':
      if (side === 'heads') {
        return {
          surfaceStyle: {
            background:
              'conic-gradient(from -10deg, #f3ede2 0deg 20deg, #232229 20deg 60deg, var(--accent) 60deg 80deg, #232229 80deg 120deg, #f3ede2 120deg 140deg, #232229 140deg 180deg, var(--accent) 180deg 200deg, #232229 200deg 240deg, #f3ede2 240deg 260deg, #232229 260deg 300deg, var(--accent) 300deg 320deg, #232229 320deg 360deg)',
            boxShadow:
              'inset 0 2px 5px rgba(255, 255, 255, 0.22), inset 0 -5px 10px rgba(0, 0, 0, 0.65)',
            border: '2px solid rgba(255, 255, 255, 0.14)',
          },
          medallionStyle: {
            background: 'radial-gradient(circle at 35% 30%, #2d2c35 0%, #19181f 68%, #121116 100%)',
            boxShadow:
              'inset 0 3px 8px rgba(0, 0, 0, 0.72), 0 1px 2px rgba(255, 255, 255, 0.16)',
          },
          labelStyle: {
            color: '#f8f4ec',
            textShadow: '0 2px 6px rgba(0, 0, 0, 0.65)',
          },
          useSerif: false,
        };
      }
      return {
        surfaceStyle: {
          background:
            'conic-gradient(from -10deg, var(--metal-light) 0deg 20deg, #17181f 20deg 60deg, var(--metal-mid) 60deg 80deg, #17181f 80deg 120deg, var(--metal-light) 120deg 140deg, #17181f 140deg 180deg, var(--metal-mid) 180deg 200deg, #17181f 200deg 240deg, var(--metal-light) 240deg 260deg, #17181f 260deg 300deg, var(--metal-mid) 300deg 320deg, #17181f 320deg 360deg)',
          boxShadow:
            'inset 0 2px 5px rgba(255, 255, 255, 0.18), inset 0 -5px 10px rgba(0, 0, 0, 0.72)',
          border: '2px solid rgba(255, 255, 255, 0.12)',
        },
        medallionStyle: {
          background: 'radial-gradient(circle at 35% 30%, #22242e 0%, #121319 72%, #0c0d12 100%)',
          boxShadow:
            'inset 0 3px 8px rgba(0, 0, 0, 0.78), 0 1px 2px rgba(255, 255, 255, 0.12)',
        },
        labelStyle: {
          color: '#e9edf7',
          textShadow: '0 2px 6px rgba(0, 0, 0, 0.7)',
        },
        useSerif: false,
      };

    case 'neon-token':
      if (side === 'heads') {
        return {
          surfaceStyle: {
            background:
              'radial-gradient(circle at 30% 25%, #232a3a 0%, #10141f 58%, #080a10 100%)',
            boxShadow:
              'inset 0 0 18px var(--accent-soft), inset 0 2px 4px rgba(255, 255, 255, 0.18), 0 0 18px var(--accent-glow)',
            border: '2px solid var(--accent)',
          },
          labelStyle: {
            color: '#f5f9ff',
            textShadow: '0 0 14px var(--accent-glow), 0 1px 2px rgba(0, 0, 0, 0.8)',
          },
          useSerif: false,
        };
      }
      return {
        surfaceStyle: {
          background:
            'radial-gradient(circle at 34% 28%, #1a2030 0%, #0b0e17 62%, #06070c 100%)',
          boxShadow:
            'inset 0 0 14px rgba(255, 255, 255, 0.08), inset 0 2px 4px rgba(255, 255, 255, 0.14)',
          border: '2px solid var(--metal-mid)',
        },
        labelStyle: {
          color: 'var(--metal-light)',
          textShadow: '0 0 10px rgba(255, 255, 255, 0.25), 0 1px 2px rgba(0, 0, 0, 0.85)',
        },
        useSerif: false,
      };

    case 'vintage-brass':
      if (side === 'heads') {
        return {
          surfaceStyle: {
            background:
              'radial-gradient(circle at 32% 28%, #efd395 0%, #c69242 44%, #8d5c20 82%, #59370e 100%)',
            boxShadow:
              'inset 0 2px 6px rgba(255, 240, 200, 0.65), inset 0 -6px 14px rgba(48, 26, 4, 0.68)',
            border: '2px solid #cfa053',
          },
          labelStyle: {
            color: '#2e1a05',
            textShadow: '0 1px 0 rgba(246, 220, 162, 0.55)',
          },
          useSerif: true,
        };
      }
      return {
        surfaceStyle: {
          background:
            'radial-gradient(circle at 35% 30%, #996a2a 0%, #633f14 55%, #3a2208 100%)',
          boxShadow:
            'inset 0 2px 5px rgba(236, 198, 128, 0.35), inset 0 -6px 14px rgba(20, 10, 2, 0.82)',
          border: '2px solid #9f702f',
        },
        labelStyle: {
          color: '#f5dfb0',
          textShadow: '0 2px 6px rgba(26, 14, 2, 0.75)',
        },
        useSerif: true,
      };

    case 'prism-foil':
      if (side === 'heads') {
        return {
          surfaceStyle: {
            background:
              'linear-gradient(135deg, #ffffff 0%, #d8e1ee 26%, #f4f7fc 48%, #9faab9 74%, #eef3fa 100%)',
            boxShadow:
              'inset 0 2px 8px rgba(255, 255, 255, 0.95), inset 0 -6px 14px rgba(52, 62, 78, 0.45)',
            border: '2px solid #f4f7fc',
          },
          labelStyle: {
            color: '#1b2230',
            textShadow: '0 1px 0 rgba(255, 255, 255, 0.85)',
          },
          useSerif: false,
        };
      }
      return {
        surfaceStyle: {
          background:
            'linear-gradient(140deg, #4b5263 0%, #262b36 44%, #151820 78%, #2e3442 100%)',
          boxShadow:
            'inset 0 2px 6px rgba(235, 242, 255, 0.3), inset 0 -6px 14px rgba(4, 6, 10, 0.8)',
          border: '2px solid #c6d0df',
        },
        labelStyle: {
          color: '#f2f6fc',
          textShadow: '0 2px 8px rgba(0, 0, 0, 0.7)',
        },
        useSerif: false,
      };
    default:
      return getFaceAppearance('royal-mint', side);
  }
}

function formatSheenTransform(frame: CoinFrame): string {
  return `translate3d(${(frame.specularOffsetPct * 0.45).toFixed(2)}%, ${(-frame.specularOffsetPct * 0.35).toFixed(2)}%, 0) rotate(${frame.specularAngleDeg.toFixed(2)}deg)`;
}

function formatCoin3DTransform(frame: CoinFrame): string {
  return `translate3d(0, ${frame.translateY.toFixed(2)}px, 0) scale(${frame.scale.toFixed(4)}) rotateX(${frame.rotateX.toFixed(2)}deg) rotateY(${frame.rotateY.toFixed(2)}deg) rotateZ(${frame.rotateZ.toFixed(2)}deg)`;
}

function formatShadowTransform(frame: CoinFrame): string {
  // Pre-softened radial gradient expands gently with altitude via GPU scale (zero per-frame CSS blur)
  const softSpread = 1 + frame.altitude * 0.16;
  return `translate3d(0, ${frame.shadowOffsetY.toFixed(1)}px, 0) scale(${(frame.shadowScaleX * softSpread).toFixed(3)}, ${(frame.shadowScaleY * softSpread).toFixed(3)})`;
}

function CoinFace({ skin, side, label, size, initialFrame, sheenRef }: FaceProps) {
  const appearance = getFaceAppearance(skin, side);
  const metrics = getCoinLabelMetrics(label, size);
  const displayLabel = label.trim() || (side === 'heads' ? 'HEADS' : 'TAILS');

  const specularStyle: CSSProperties = {
    transform: formatSheenTransform(initialFrame),
    opacity: initialFrame.specularIntensity,
    background:
      skin === 'prism-foil'
        ? 'linear-gradient(105deg, transparent 22%, rgba(160, 224, 255, 0.24) 38%, rgba(255, 255, 255, 0.62) 50%, rgba(236, 184, 255, 0.26) 62%, transparent 78%)'
        : 'linear-gradient(105deg, transparent 28%, rgba(255, 255, 255, 0.48) 50%, transparent 72%)',
  };

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full select-none"
      style={appearance.surfaceStyle}
    >
      {/* Brushed micro-sheen texture */}
      <div
        className="pointer-events-none absolute inset-0 rounded-full opacity-25"
        style={{
          background:
            'repeating-conic-gradient(from 15deg, rgba(255,255,255,0.14) 0deg 6deg, rgba(0,0,0,0.08) 6deg 12deg)',
        }}
      />

      {/* Recessed center medallion for Parlor Chip */}
      {appearance.medallionStyle && (
        <div
          className="pointer-events-none absolute inset-[14%] rounded-full"
          style={appearance.medallionStyle}
        />
      )}

      {/* Custom vector bezel & relief geometry */}
      <CoinFaceOrnament skin={skin} side={side} />

      {/* Center label */}
      <div className="relative z-10 flex max-w-[70%] flex-col items-center justify-center px-2 text-center">
        <span
          className={appearance.useSerif ? 'font-display font-semibold' : 'font-sans font-extrabold'}
          style={{
            ...appearance.labelStyle,
            fontSize: `${metrics.fontSizePx}px`,
            letterSpacing: metrics.letterSpacing,
            lineHeight: 1.08,
            display: '-webkit-box',
            WebkitLineClamp: metrics.maxLines,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
            wordBreak: 'break-word',
          }}
        >
          {displayLabel}
        </span>
      </div>

      {/* Moving dynamic specular sheen (avoids mix-blend-mode which flattens CSS 3D preserve-3d) */}
      <div
        ref={sheenRef}
        className="pointer-events-none absolute -inset-[35%] rounded-full will-change-transform"
        style={specularStyle}
      />
    </div>
  );
}

// 6 crisp metallic layers slash mobile GPU VRAM while preserving sculpted rim thickness
const EDGE_LAYER_OFFSETS = [-5.5, -3.3, -1.1, 1.1, 3.3, 5.5];
const HALF_DEPTH_PX = 6.5;

const SHADOW_GRADIENT =
  'radial-gradient(ellipse at center, rgba(0, 0, 0, 0.62) 0%, rgba(0, 0, 0, 0.36) 30%, rgba(0, 0, 0, 0.14) 54%, rgba(0, 0, 0, 0) 76%)';

export const CoinVisual = forwardRef<CoinVisualHandle, CoinVisualProps>(function CoinVisual(
  {
    skin,
    headsLabel,
    tailsLabel,
    activeSide,
    initialFrame,
    size = 216,
    reducedMotion = false,
    isFlipping = false,
  },
  ref,
) {
  const edgeStyle = getEdgeStyle(skin);
  const baseFrame = initialFrame ?? createRestCoinFrame(activeSide);

  const coinBodyRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const headsWrapperRef = useRef<HTMLDivElement | null>(null);
  const tailsWrapperRef = useRef<HTMLDivElement | null>(null);
  const headsSheenRef = useRef<HTMLDivElement | null>(null);
  const tailsSheenRef = useRef<HTMLDivElement | null>(null);
  const lastFrameRef = useRef<CoinFrame>(baseFrame);

  const applyFrameToDom = useCallback((frame: CoinFrame) => {
    lastFrameRef.current = frame;

    const body = coinBodyRef.current;
    if (body) {
      body.style.transform = formatCoin3DTransform(frame);
    }

    // Explicitly toggle face visibility by cosine of X-rotation so Chromium/WebKit
    // never bleed a mirrored front face through the back face even with overflow clipping
    const facingHeads = Math.cos((frame.rotateX * Math.PI) / 180) >= 0;
    if (headsWrapperRef.current) {
      headsWrapperRef.current.style.visibility = facingHeads ? 'visible' : 'hidden';
    }
    if (tailsWrapperRef.current) {
      tailsWrapperRef.current.style.visibility = facingHeads ? 'hidden' : 'visible';
    }

    const shadow = shadowRef.current;
    if (shadow) {
      shadow.style.transform = formatShadowTransform(frame);
      shadow.style.opacity = frame.shadowOpacity.toFixed(3);
    }

    const sheenTransform = formatSheenTransform(frame);
    const sheenOpacity = (frame.specularIntensity * 0.72).toFixed(3);
    if (headsSheenRef.current) {
      headsSheenRef.current.style.transform = sheenTransform;
      headsSheenRef.current.style.opacity = sheenOpacity;
    }
    if (tailsSheenRef.current) {
      tailsSheenRef.current.style.transform = sheenTransform;
      tailsSheenRef.current.style.opacity = sheenOpacity;
    }
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      applyFrame: applyFrameToDom,
    }),
    [applyFrameToDom],
  );

  // Sync resting pose whenever activeSide, reducedMotion, or size changes while at rest
  useEffect(() => {
    if (!reducedMotion) {
      const targetFrame = isFlipping ? lastFrameRef.current : createRestCoinFrame(activeSide);
      applyFrameToDom(targetFrame);
    }
  }, [reducedMotion, size, activeSide, isFlipping, applyFrameToDom]);

  // Reduced-motion mode: crisp flat crossfade with gentle opacity/scale, zero 3D spin
  if (reducedMotion) {
    const showingHeads = activeSide === 'heads';
    return (
      <div
        className="relative flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        {/* Pre-softened grounded felt shadow (zero CSS blur) */}
        <div
          className="pointer-events-none absolute rounded-full"
          style={{
            width: size * 1.08,
            height: size * 0.3,
            bottom: -Math.round(size * 0.19),
            background: SHADOW_GRADIENT,
            opacity: isFlipping ? 0.28 : 0.44,
            transition: 'opacity 180ms cubic-bezier(0.23, 1, 0.32, 1)',
          }}
        />
        <div
          className="relative h-full w-full rounded-full"
          style={{
            opacity: isFlipping ? 0.55 : 1,
            transform: isFlipping ? 'scale(0.97)' : 'scale(1)',
            transition:
              'opacity 180ms cubic-bezier(0.23, 1, 0.32, 1), transform 180ms cubic-bezier(0.23, 1, 0.32, 1)',
          }}
        >
          <CoinFace
            skin={skin}
            side={showingHeads ? 'heads' : 'tails'}
            label={showingHeads ? headsLabel : tailsLabel}
            size={size}
            initialFrame={baseFrame}
          />
        </div>
      </div>
    );
  }

  const renderFrame = lastFrameRef.current;

  return (
    <div
      className="relative flex items-center justify-center"
      style={{
        width: size,
        height: size,
        perspective: '1100px',
      }}
    >
      {/* Pre-softened dynamic cast shadow (pure GPU transform + opacity, zero CSS blur) */}
      <div
        ref={shadowRef}
        className="pointer-events-none absolute rounded-full will-change-transform"
        style={{
          width: size * 1.12,
          height: size * 0.34,
          bottom: -Math.round(size * 0.21),
          background: SHADOW_GRADIENT,
          transform: formatShadowTransform(renderFrame),
          opacity: renderFrame.shadowOpacity,
        }}
      />

      {/* True 3D sculpted coin body */}
      <div
        ref={coinBodyRef}
        className="relative h-full w-full"
        style={{
          transformStyle: 'preserve-3d',
          transform: formatCoin3DTransform(renderFrame),
        }}
      >
        {/* 6 stacked edge-thickness layers with milled/reeded rim texture */}
        {EDGE_LAYER_OFFSETS.map((zOffset, idx) => {
          const isCenterBevel = idx === 2 || idx === 3;
          return (
            <div
              key={zOffset}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full"
              style={{
                zIndex: 1,
                transform: `translateZ(${zOffset}px)`,
                background: edgeStyle.rimBackground,
                border: `1px solid ${edgeStyle.rimBorder}`,
                boxShadow: isCenterBevel
                  ? `inset 0 0 8px ${edgeStyle.rimHighlight}`
                  : `inset 0 0 6px ${edgeStyle.rimShadow}`,
              }}
            />
          );
        })}

        {/* Front Face (Heads, rotateX = 0 deg) */}
        <div
          ref={headsWrapperRef}
          className="absolute inset-0 rounded-full"
          style={{
            zIndex: 10,
            transform: `translateZ(${HALF_DEPTH_PX}px)`,
            visibility: Math.cos((renderFrame.rotateX * Math.PI) / 180) >= 0 ? 'visible' : 'hidden',
          }}
        >
          <CoinFace
            skin={skin}
            side="heads"
            label={headsLabel}
            size={size}
            initialFrame={renderFrame}
            sheenRef={headsSheenRef}
          />
        </div>

        {/* Back Face (Tails, rotateX = 180 deg so upright after 180 deg X-axis flip; visibility-gated so compositor flattening never culls it) */}
        <div
          ref={tailsWrapperRef}
          className="absolute inset-0 rounded-full"
          style={{
            zIndex: 10,
            transform: `rotateX(180deg) translateZ(${HALF_DEPTH_PX}px)`,
            visibility: Math.cos((renderFrame.rotateX * Math.PI) / 180) < 0 ? 'visible' : 'hidden',
          }}
        >
          <CoinFace
            skin={skin}
            side="tails"
            label={tailsLabel}
            size={size}
            initialFrame={renderFrame}
            sheenRef={tailsSheenRef}
          />
        </div>
      </div>
    </div>
  );
});

/**
 * Compact visual swatch circle for Coin Skin selector pills.
 */
export function CoinSkinSwatch({ skin }: { skin: CoinSkinId }) {
  const styles: Record<CoinSkinId, CSSProperties> = {
    'royal-mint': {
      background: 'linear-gradient(135deg, #fff1be 0%, #d8a23c 55%, #23191d 100%)',
      borderColor: '#e8bf60',
    },
    'obsidian-chip': {
      background:
        'conic-gradient(from 0deg, #f3ede2 0deg 45deg, #1d1c22 45deg 135deg, var(--accent) 135deg 180deg, #1d1c22 180deg 270deg, #f3ede2 270deg 315deg, #1d1c22 315deg 360deg)',
      borderColor: 'rgba(255, 255, 255, 0.25)',
    },
    'neon-token': {
      background: 'radial-gradient(circle at 35% 35%, #222a3a 0%, #090b10 80%)',
      borderColor: 'var(--accent)',
      boxShadow: '0 0 8px var(--accent-glow)',
    },
    'vintage-brass': {
      background: 'linear-gradient(135deg, #ecd090 0%, #a5722b 60%, #4e310d 100%)',
      borderColor: '#c99848',
    },
    'prism-foil': {
      background: 'linear-gradient(135deg, #ffffff 0%, #c8d6ea 50%, #3a4150 100%)',
      borderColor: '#e5edf7',
    },
  };

  return (
    <span
      aria-hidden="true"
      className="inline-block h-4 w-4 shrink-0 rounded-full border"
      style={styles[skin] ?? styles['royal-mint']}
    />
  );
}
