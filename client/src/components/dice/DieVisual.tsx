import { useId } from 'react';
import { Lock } from 'lucide-react';
import type { DiceSkinId, DieKind } from '../../core/types';
import { clampCustomSides } from '../../engine/diceEngine';

export interface DieVisualProps {
  kind: DieKind;
  sides: number;
  value: number;
  skin: DiceSkinId;
  usePipsOnD6?: boolean;
  size?: number;
  rolling?: boolean;
  locked?: boolean;
  dropped?: boolean;
  isNatMax?: boolean;
  isNatMin?: boolean;
  reducedMotion?: boolean;
}

interface SkinPalette {
  bodyLight: string;
  bodyMid: string;
  bodyDark: string;
  innerFace: string;
  rimStroke: string;
  bevelHighlight: string;
  facetLight: string;
  facetMid: string;
  facetDark: string;
  facetLine: string;
  ink: string;
  pipOneInk: string;
  pipRecess: string;
  subInk: string;
  specularOpacity: number;
  isPrism?: boolean;
}

const SKIN_PALETTES: Record<DiceSkinId, SkinPalette> = {
  'casino-ivory': {
    bodyLight: '#fffbf2',
    bodyMid: '#f2e7d2',
    bodyDark: '#d5c1a0',
    innerFace: '#f8f0e0',
    rimStroke: '#b89f78',
    bevelHighlight: 'rgba(255, 255, 255, 0.85)',
    facetLight: 'rgba(255, 253, 246, 0.56)',
    facetMid: 'rgba(205, 182, 146, 0.24)',
    facetDark: 'rgba(138, 110, 74, 0.3)',
    facetLine: 'rgba(148, 122, 86, 0.42)',
    ink: '#1d1613',
    pipOneInk: '#b82534',
    pipRecess: 'rgba(84, 62, 36, 0.28)',
    subInk: '#5c4738',
    specularOpacity: 0.48,
  },
  'obsidian-gold': {
    bodyLight: '#332f3d',
    bodyMid: '#1a1820',
    bodyDark: '#0b0a0e',
    innerFace: '#16141b',
    rimStroke: '#e6b858',
    bevelHighlight: 'rgba(255, 232, 168, 0.45)',
    facetLight: 'rgba(255, 224, 152, 0.14)',
    facetMid: 'rgba(0, 0, 0, 0.18)',
    facetDark: 'rgba(0, 0, 0, 0.45)',
    facetLine: 'rgba(230, 184, 88, 0.45)',
    ink: '#fae09a',
    pipOneInk: '#ffe8a8',
    pipRecess: 'rgba(0, 0, 0, 0.65)',
    subInk: '#d8b468',
    specularOpacity: 0.26,
  },
  'ruby-acrylic': {
    bodyLight: '#e32e47',
    bodyMid: '#b5172c',
    bodyDark: '#6f0917',
    innerFace: '#a71427',
    rimStroke: 'rgba(255, 222, 226, 0.62)',
    bevelHighlight: 'rgba(255, 242, 244, 0.68)',
    facetLight: 'rgba(255, 198, 206, 0.28)',
    facetMid: 'rgba(128, 8, 24, 0.22)',
    facetDark: 'rgba(66, 3, 12, 0.42)',
    facetLine: 'rgba(255, 214, 220, 0.36)',
    ink: '#ffffff',
    pipOneInk: '#ffffff',
    pipRecess: 'rgba(72, 4, 14, 0.5)',
    subInk: '#ffe0e4',
    specularOpacity: 0.54,
  },
  'emerald-jade': {
    bodyLight: '#1c9c6b',
    bodyMid: '#0e6947',
    bodyDark: '#063d28',
    innerFace: '#0d5e40',
    rimStroke: '#e8c46f',
    bevelHighlight: 'rgba(255, 244, 206, 0.48)',
    facetLight: 'rgba(166, 245, 210, 0.2)',
    facetMid: 'rgba(4, 52, 34, 0.2)',
    facetDark: 'rgba(2, 28, 18, 0.44)',
    facetLine: 'rgba(232, 196, 111, 0.46)',
    ink: '#fff2c4',
    pipOneInk: '#ffe699',
    pipRecess: 'rgba(3, 32, 20, 0.55)',
    subInk: '#ebd28a',
    specularOpacity: 0.38,
  },
  'cyber-prism': {
    bodyLight: '#1c2b48',
    bodyMid: '#0e1628',
    bodyDark: '#060a14',
    innerFace: '#0b1222',
    rimStroke: 'var(--accent)',
    bevelHighlight: 'rgba(224, 246, 255, 0.42)',
    facetLight: 'rgba(180, 232, 255, 0.14)',
    facetMid: 'rgba(6, 12, 26, 0.24)',
    facetDark: 'rgba(2, 5, 14, 0.5)',
    facetLine: 'var(--accent)',
    ink: '#f4faff',
    pipOneInk: '#7dd3fc',
    pipRecess: 'rgba(0, 0, 0, 0.65)',
    subInk: '#c4def5',
    specularOpacity: 0.32,
    isPrism: true,
  },
};

// Classic casino pip layout in 100x100 viewBox
const D6_PIPS: Record<number, ReadonlyArray<readonly [number, number, number]>> = {
  1: [[50, 50, 10.6]],
  2: [
    [31, 31, 7.2],
    [69, 69, 7.2],
  ],
  3: [
    [31, 31, 7.0],
    [50, 50, 7.0],
    [69, 69, 7.0],
  ],
  4: [
    [31, 31, 7.0],
    [69, 31, 7.0],
    [31, 69, 7.0],
    [69, 69, 7.0],
  ],
  5: [
    [31, 31, 6.8],
    [69, 31, 6.8],
    [50, 50, 6.8],
    [31, 69, 6.8],
    [69, 69, 6.8],
  ],
  6: [
    [31, 28, 6.5],
    [69, 28, 6.5],
    [31, 50, 6.5],
    [69, 50, 6.5],
    [31, 72, 6.5],
    [69, 72, 6.5],
  ],
};

function regularPolygonPoints(
  sides: number,
  cx: number,
  cy: number,
  radius: number,
  startDeg = -90,
): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < sides; i++) {
    const rad = ((startDeg + (360 / sides) * i) * Math.PI) / 180;
    pts.push([
      Number((cx + radius * Math.cos(rad)).toFixed(2)),
      Number((cy + radius * Math.sin(rad)).toFixed(2)),
    ]);
  }
  return pts;
}

function toPointsAttr(pts: ReadonlyArray<readonly [number, number]>): string {
  return pts.map(([x, y]) => `${x},${y}`).join(' ');
}

const D12_OUTER = regularPolygonPoints(5, 50, 52, 43.5, -90);
const D12_INNER = regularPolygonPoints(5, 50, 52, 29.5, -90);

const D20_OUTER = regularPolygonPoints(6, 50, 50, 44, -90);
const D20_INNER_TRI: ReadonlyArray<readonly [number, number]> = [
  [50, 21.5],
  [76, 66.5],
  [24, 66.5],
];

const D100_OUTER = regularPolygonPoints(10, 50, 50, 44, -90);
const D100_INNER = regularPolygonPoints(10, 50, 50, 34.5, -90);

const CUSTOM_OUTER = regularPolygonPoints(8, 50, 50, 44, -67.5);
const CUSTOM_INNER = regularPolygonPoints(8, 50, 50, 35, -67.5);

function numeralFontSize(text: string, base: number): number {
  const len = text.length;
  if (len <= 1) return base;
  if (len === 2) return Math.round(base * 0.88);
  if (len === 3) return Math.round(base * 0.72);
  return Math.round(base * 0.58);
}

export function DieVisual({
  kind,
  sides,
  value,
  skin,
  usePipsOnD6 = true,
  size = 84,
  rolling = false,
  locked = false,
  dropped = false,
  isNatMax = false,
  isNatMin = false,
  reducedMotion = false,
}: DieVisualProps) {
  const rawUid = useId();
  const uid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '');
  const palette = SKIN_PALETTES[skin] ?? SKIN_PALETTES['casino-ivory'];

  const bodyGradId = `${uid}-body`;
  const innerGradId = `${uid}-inner`;
  const sheenGradId = `${uid}-sheen`;
  const clipId = `${uid}-clip`;

  const showNatMax = isNatMax && !rolling && !dropped;
  const showNatMin = isNatMin && !rolling && !dropped;
  const safeCustomSides = clampCustomSides(sides);
  const valueText = String(value);

  const renderShapeClip = () => {
    switch (kind) {
      case 'd6':
      case 'dF':
        return <rect x="8" y="8" width="84" height="84" rx="18" />;
      case 'd4':
        return (
          <path d="M 46.2 12.6 Q 50 6.2 53.8 12.6 L 89.8 78.2 Q 93.4 84.6 86 84.6 L 14 84.6 Q 6.6 84.6 10.2 78.2 Z" />
        );
      case 'd8':
        return <polygon points="50,6 90,50 50,94 10,50" />;
      case 'd10':
        return <polygon points="50,6 88,39 83,65 50,94 17,65 12,39" />;
      case 'd12':
        return <polygon points={toPointsAttr(D12_OUTER)} />;
      case 'd20':
        return <polygon points={toPointsAttr(D20_OUTER)} />;
      case 'd100':
        return <polygon points={toPointsAttr(D100_OUTER)} />;
      case 'd2':
        return <circle cx="50" cy="50" r="43.5" />;
      case 'custom':
        return <polygon points={toPointsAttr(CUSTOM_OUTER)} />;
    }
  };

  const renderDieBodyAndFace = () => {
    switch (kind) {
      case 'd6': {
        const clampedVal = Math.max(1, Math.min(6, Math.round(value)));
        const pips = D6_PIPS[clampedVal] ?? D6_PIPS[6]!;
        return (
          <>
            <rect
              x="8"
              y="8"
              width="84"
              height="84"
              rx="18"
              fill={`url(#${bodyGradId})`}
              stroke={palette.rimStroke}
              strokeWidth={palette.isPrism ? '2.4' : '2.1'}
            />
            {/* Inner recessed cushion bevel */}
            <rect
              x="14.5"
              y="14.5"
              width="71"
              height="71"
              rx="13.5"
              fill={`url(#${innerGradId})`}
              stroke={palette.bevelHighlight}
              strokeWidth="1.15"
              opacity="0.9"
            />
            {palette.isPrism && (
              <rect
                x="15.5"
                y="15.5"
                width="69"
                height="69"
                rx="12.5"
                fill="none"
                stroke={palette.facetLine}
                strokeWidth="0.85"
                opacity="0.55"
              />
            )}

            {usePipsOnD6 ? (
              <g>
                {pips.map(([cx, cy, r], idx) => {
                  const pipColor =
                    clampedVal === 1 ? palette.pipOneInk : palette.ink;
                  return (
                    <g key={idx}>
                      {/* Recessed cavity rim */}
                      <circle
                        cx={cx}
                        cy={cy + 0.9}
                        r={r + 0.8}
                        fill={palette.bevelHighlight}
                        opacity="0.32"
                      />
                      <circle
                        cx={cx}
                        cy={cy - 0.5}
                        r={r + 0.7}
                        fill={palette.pipRecess}
                      />
                      <circle cx={cx} cy={cy} r={r} fill={pipColor} />
                      {/* Subtle dimple catchlight */}
                      <circle
                        cx={cx - r * 0.26}
                        cy={cy - r * 0.26}
                        r={r * 0.24}
                        fill="#ffffff"
                        opacity={skin === 'casino-ivory' ? '0.22' : '0.18'}
                      />
                    </g>
                  );
                })}
              </g>
            ) : (
              <text
                x="50"
                y="53"
                textAnchor="middle"
                dominantBaseline="central"
                fill={palette.ink}
                fontSize="38"
                fontWeight="800"
                className="font-sans tabular-nums"
              >
                {clampedVal}
              </text>
            )}
          </>
        );
      }

      case 'dF': {
        const sign = value > 0 ? 1 : value < 0 ? -1 : 0;
        return (
          <>
            <rect
              x="8"
              y="8"
              width="84"
              height="84"
              rx="18"
              fill={`url(#${bodyGradId})`}
              stroke={palette.rimStroke}
              strokeWidth={palette.isPrism ? '2.4' : '2.1'}
            />
            <rect
              x="14.5"
              y="14.5"
              width="71"
              height="71"
              rx="13.5"
              fill={`url(#${innerGradId})`}
              stroke={palette.bevelHighlight}
              strokeWidth="1.15"
              opacity="0.9"
            />
            {sign > 0 && (
              <g
                stroke={skin === 'casino-ivory' ? palette.pipOneInk : palette.ink}
                strokeWidth="9.5"
                strokeLinecap="round"
              >
                <line x1="50" y1="29" x2="50" y2="71" />
                <line x1="29" y1="50" x2="71" y2="50" />
              </g>
            )}
            {sign < 0 && (
              <line
                x1="28"
                y1="50"
                x2="72"
                y2="50"
                stroke={palette.ink}
                strokeWidth="9.5"
                strokeLinecap="round"
              />
            )}
            {sign === 0 && (
              <g>
                <circle
                  cx="50"
                  cy="50"
                  r="14.5"
                  fill="none"
                  stroke={palette.ink}
                  strokeWidth="4.2"
                  opacity="0.62"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="3.2"
                  fill={palette.ink}
                  opacity="0.35"
                />
              </g>
            )}
          </>
        );
      }

      case 'd4': {
        return (
          <>
            <path
              d="M 46.2 12.6 Q 50 6.2 53.8 12.6 L 89.8 78.2 Q 93.4 84.6 86 84.6 L 14 84.6 Q 6.6 84.6 10.2 78.2 Z"
              fill={`url(#${bodyGradId})`}
              stroke={palette.rimStroke}
              strokeWidth={palette.isPrism ? '2.4' : '2.1'}
              strokeLinejoin="round"
            />
            {/* Tetrahedral 3-facet shading */}
            <polygon points="50,10 50,58 11,83" fill={palette.facetLight} />
            <polygon points="50,10 89,83 50,58" fill={palette.facetMid} />
            <polygon points="11,83 50,58 89,83" fill={palette.facetDark} />
            {/* Inner facet hairline */}
            <path
              d="M 50 18 L 80.5 76.5 L 19.5 76.5 Z"
              fill="none"
              stroke={palette.facetLine}
              strokeWidth="1.2"
              strokeLinejoin="round"
              opacity={palette.isPrism ? '0.85' : '0.65'}
            />
            <line
              x1="50"
              y1="9"
              x2="50"
              y2="18"
              stroke={palette.facetLine}
              strokeWidth="1.1"
              opacity="0.7"
            />
            <line
              x1="11"
              y1="82.5"
              x2="19.5"
              y2="76.5"
              stroke={palette.facetLine}
              strokeWidth="1.1"
              opacity="0.7"
            />
            <line
              x1="89"
              y1="82.5"
              x2="80.5"
              y2="76.5"
              stroke={palette.facetLine}
              strokeWidth="1.1"
              opacity="0.7"
            />
            <text
              x="50"
              y="60"
              textAnchor="middle"
              dominantBaseline="central"
              fill={palette.ink}
              fontSize="31"
              fontWeight="800"
              className="font-sans tabular-nums"
            >
              {valueText}
            </text>
          </>
        );
      }

      case 'd8': {
        return (
          <>
            <polygon
              points="50,6 90,50 50,94 10,50"
              fill={`url(#${bodyGradId})`}
              stroke={palette.rimStroke}
              strokeWidth={palette.isPrism ? '2.4' : '2.1'}
              strokeLinejoin="round"
            />
            {/* Surrounding octahedral facets */}
            <polygon points="50,6 50,19 20,64 10,50" fill={palette.facetLight} />
            <polygon points="50,6 90,50 80,64 50,19" fill={palette.facetMid} />
            <polygon points="10,50 20,64 50,94" fill={palette.facetDark} />
            <polygon points="90,50 50,94 80,64" fill={palette.facetDark} />
            <polygon points="20,64 80,64 50,94" fill={palette.facetDark} opacity="0.7" />
            {/* Front octahedral triangle */}
            <polygon
              points="50,19 80,64 20,64"
              fill={`url(#${innerGradId})`}
              stroke={palette.facetLine}
              strokeWidth="1.25"
              strokeLinejoin="round"
            />
            {/* Connecting bevel lines */}
            <g stroke={palette.facetLine} strokeWidth="1.1" opacity="0.78">
              <line x1="50" y1="6" x2="50" y2="19" />
              <line x1="10" y1="50" x2="20" y2="64" />
              <line x1="90" y1="50" x2="80" y2="64" />
              <line x1="50" y1="94" x2="20" y2="64" />
              <line x1="50" y1="94" x2="80" y2="64" />
            </g>
            <text
              x="50"
              y="49.5"
              textAnchor="middle"
              dominantBaseline="central"
              fill={palette.ink}
              fontSize="29"
              fontWeight="800"
              className="font-sans tabular-nums"
            >
              {valueText}
            </text>
          </>
        );
      }

      case 'd10': {
        return (
          <>
            <polygon
              points="50,6 88,39 83,65 50,94 17,65 12,39"
              fill={`url(#${bodyGradId})`}
              stroke={palette.rimStroke}
              strokeWidth={palette.isPrism ? '2.4' : '2.1'}
              strokeLinejoin="round"
            />
            {/* Outer trapezohedron facets */}
            <polygon points="50,6 24,52 12,39" fill={palette.facetLight} />
            <polygon points="50,6 88,39 76,52" fill={palette.facetMid} />
            <polygon points="12,39 24,52 17,65" fill={palette.facetMid} />
            <polygon points="88,39 83,65 76,52" fill={palette.facetDark} />
            <polygon points="17,65 24,52 50,79 50,94" fill={palette.facetDark} />
            <polygon points="83,65 50,94 50,79 76,52" fill={palette.facetDark} />
            {/* Central kite face */}
            <polygon
              points="50,13 76,52 50,79 24,52"
              fill={`url(#${innerGradId})`}
              stroke={palette.facetLine}
              strokeWidth="1.25"
              strokeLinejoin="round"
            />
            <g stroke={palette.facetLine} strokeWidth="1.05" opacity="0.78">
              <line x1="50" y1="6" x2="50" y2="13" />
              <line x1="12" y1="39" x2="24" y2="52" />
              <line x1="88" y1="39" x2="76" y2="52" />
              <line x1="17" y1="65" x2="24" y2="52" />
              <line x1="83" y1="65" x2="76" y2="52" />
              <line x1="50" y1="79" x2="50" y2="94" />
            </g>
            <text
              x="50"
              y="50"
              textAnchor="middle"
              dominantBaseline="central"
              fill={palette.ink}
              fontSize={numeralFontSize(valueText, 29)}
              fontWeight="800"
              className="font-sans tabular-nums"
            >
              {valueText}
            </text>
          </>
        );
      }

      case 'd12': {
        return (
          <>
            <polygon
              points={toPointsAttr(D12_OUTER)}
              fill={`url(#${bodyGradId})`}
              stroke={palette.rimStroke}
              strokeWidth={palette.isPrism ? '2.4' : '2.1'}
              strokeLinejoin="round"
            />
            {/* 5 outer pentagonal bevel facets */}
            {D12_OUTER.map((pt, i) => {
              const next = (i + 1) % 5;
              const fill =
                i === 4 || i === 0
                  ? palette.facetLight
                  : i === 1 || i === 3
                    ? palette.facetMid
                    : palette.facetDark;
              return (
                <polygon
                  key={i}
                  points={`${pt[0]},${pt[1]} ${D12_OUTER[next]![0]},${D12_OUTER[next]![1]} ${D12_INNER[next]![0]},${D12_INNER[next]![1]} ${D12_INNER[i]![0]},${D12_INNER[i]![1]}`}
                  fill={fill}
                  stroke={palette.facetLine}
                  strokeWidth="1"
                  strokeLinejoin="round"
                />
              );
            })}
            {/* Central pentagonal face */}
            <polygon
              points={toPointsAttr(D12_INNER)}
              fill={`url(#${innerGradId})`}
              stroke={palette.facetLine}
              strokeWidth="1.25"
              strokeLinejoin="round"
            />
            {/* Subtle pentagram bevel lines */}
            <polygon
              points={`${D12_INNER[0]![0]},${D12_INNER[0]![1]} ${D12_INNER[2]![0]},${D12_INNER[2]![1]} ${D12_INNER[4]![0]},${D12_INNER[4]![1]} ${D12_INNER[1]![0]},${D12_INNER[1]![1]} ${D12_INNER[3]![0]},${D12_INNER[3]![1]}`}
              fill="none"
              stroke={palette.facetLine}
              strokeWidth="0.7"
              opacity="0.26"
            />
            <text
              x="50"
              y="53"
              textAnchor="middle"
              dominantBaseline="central"
              fill={palette.ink}
              fontSize={numeralFontSize(valueText, 29)}
              fontWeight="800"
              className="font-sans tabular-nums"
            >
              {valueText}
            </text>
          </>
        );
      }

      case 'd20': {
        const [v0, v1, v2, v3, v4, v5] = D20_OUTER as [
          [number, number],
          [number, number],
          [number, number],
          [number, number],
          [number, number],
          [number, number],
        ];
        const [tTop, tRight, tLeft] = D20_INNER_TRI as [
          [number, number],
          [number, number],
          [number, number],
        ];
        const facets: Array<{ pts: Array<[number, number]>; fill: string }> = [
          { pts: [v0, tTop, v5], fill: palette.facetLight },
          { pts: [v0, v1, tTop], fill: palette.facetMid },
          { pts: [v5, tTop, tLeft], fill: palette.facetLight },
          { pts: [v1, tRight, tTop], fill: palette.facetMid },
          { pts: [v5, tLeft, v4], fill: palette.facetMid },
          { pts: [v1, v2, tRight], fill: palette.facetDark },
          { pts: [v4, tLeft, v3], fill: palette.facetDark },
          { pts: [tLeft, tRight, v3], fill: palette.facetDark },
          { pts: [tRight, v2, v3], fill: palette.facetDark },
        ];

        return (
          <>
            <polygon
              points={toPointsAttr(D20_OUTER)}
              fill={`url(#${bodyGradId})`}
              stroke={palette.rimStroke}
              strokeWidth={palette.isPrism ? '2.4' : '2.1'}
              strokeLinejoin="round"
            />
            {/* Authentic icosahedron triangular facets */}
            {facets.map((f, idx) => (
              <polygon
                key={idx}
                points={toPointsAttr(f.pts)}
                fill={f.fill}
                stroke={palette.facetLine}
                strokeWidth="1.05"
                strokeLinejoin="round"
              />
            ))}
            {/* Central icosahedron triangle */}
            <polygon
              points={toPointsAttr(D20_INNER_TRI)}
              fill={`url(#${innerGradId})`}
              stroke={palette.facetLine}
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            <text
              x="50"
              y="52"
              textAnchor="middle"
              dominantBaseline="central"
              fill={palette.ink}
              fontSize={numeralFontSize(valueText, 26)}
              fontWeight="800"
              className="font-sans tabular-nums"
            >
              {valueText}
            </text>
          </>
        );
      }

      case 'd100': {
        return (
          <>
            <polygon
              points={toPointsAttr(D100_OUTER)}
              fill={`url(#${bodyGradId})`}
              stroke={palette.rimStroke}
              strokeWidth={palette.isPrism ? '2.4' : '2.1'}
              strokeLinejoin="round"
            />
            {/* 10 alternating decagonal rim facets */}
            {D100_OUTER.map((pt, i) => {
              const next = (i + 1) % 10;
              const fill =
                i % 2 === 0
                  ? i < 4 || i > 7
                    ? palette.facetLight
                    : palette.facetMid
                  : palette.facetDark;
              return (
                <polygon
                  key={i}
                  points={`${pt[0]},${pt[1]} ${D100_OUTER[next]![0]},${D100_OUTER[next]![1]} ${D100_INNER[next]![0]},${D100_INNER[next]![1]} ${D100_INNER[i]![0]},${D100_INNER[i]![1]}`}
                  fill={fill}
                  stroke={palette.facetLine}
                  strokeWidth="0.9"
                  strokeLinejoin="round"
                />
              );
            })}
            <polygon
              points={toPointsAttr(D100_INNER)}
              fill={`url(#${innerGradId})`}
              stroke={palette.facetLine}
              strokeWidth="1.15"
            />
            <circle
              cx="50"
              cy="50"
              r="28.5"
              fill="none"
              stroke={palette.facetLine}
              strokeWidth="0.8"
              strokeDasharray="2 3"
              opacity="0.7"
            />
            <text
              x="50"
              y="47.5"
              textAnchor="middle"
              dominantBaseline="central"
              fill={palette.ink}
              fontSize={numeralFontSize(valueText, 30)}
              fontWeight="800"
              className="font-sans tabular-nums"
            >
              {valueText}
            </text>
            <text
              x="50"
              y="70.5"
              textAnchor="middle"
              dominantBaseline="central"
              fill={palette.subInk}
              fontSize="9.5"
              fontWeight="700"
              letterSpacing="0.08em"
              className="font-mono-num"
            >
              %
            </text>
          </>
        );
      }

      case 'd2': {
        return (
          <>
            <circle
              cx="50"
              cy="50"
              r="43.5"
              fill={`url(#${bodyGradId})`}
              stroke={palette.rimStroke}
              strokeWidth={palette.isPrism ? '2.4' : '2.2'}
            />
            {/* Split coin-die half tone */}
            <path
              d="M 50 6.5 A 43.5 43.5 0 0 1 50 93.5 Z"
              fill={palette.facetDark}
              opacity="0.45"
            />
            <circle
              cx="50"
              cy="50"
              r="36.5"
              fill="none"
              stroke={palette.facetLine}
              strokeWidth="1.4"
              strokeDasharray="2.2 3.4"
            />
            <circle
              cx="50"
              cy="50"
              r="30"
              fill={`url(#${innerGradId})`}
              stroke={palette.facetLine}
              strokeWidth="1.2"
            />
            <text
              x="50"
              y="51.5"
              textAnchor="middle"
              dominantBaseline="central"
              fill={palette.ink}
              fontSize="36"
              fontWeight="800"
              className="font-sans tabular-nums"
            >
              {valueText}
            </text>
          </>
        );
      }

      case 'custom': {
        return (
          <>
            <polygon
              points={toPointsAttr(CUSTOM_OUTER)}
              fill={`url(#${bodyGradId})`}
              stroke={palette.rimStroke}
              strokeWidth={palette.isPrism ? '2.4' : '2.1'}
              strokeLinejoin="round"
            />
            {CUSTOM_OUTER.map((pt, i) => {
              const next = (i + 1) % 8;
              const fill =
                i === 0 || i === 6 || i === 7
                  ? palette.facetLight
                  : i === 1 || i === 5
                    ? palette.facetMid
                    : palette.facetDark;
              return (
                <polygon
                  key={i}
                  points={`${pt[0]},${pt[1]} ${CUSTOM_OUTER[next]![0]},${CUSTOM_OUTER[next]![1]} ${CUSTOM_INNER[next]![0]},${CUSTOM_INNER[next]![1]} ${CUSTOM_INNER[i]![0]},${CUSTOM_INNER[i]![1]}`}
                  fill={fill}
                  stroke={palette.facetLine}
                  strokeWidth="0.9"
                  strokeLinejoin="round"
                />
              );
            })}
            <polygon
              points={toPointsAttr(CUSTOM_INNER)}
              fill={`url(#${innerGradId})`}
              stroke={palette.facetLine}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <text
              x="50"
              y="45.5"
              textAnchor="middle"
              dominantBaseline="central"
              fill={palette.ink}
              fontSize={numeralFontSize(valueText, 30)}
              fontWeight="800"
              className="font-sans tabular-nums"
            >
              {valueText}
            </text>
            <text
              x="50"
              y="72"
              textAnchor="middle"
              dominantBaseline="central"
              fill={palette.subInk}
              fontSize="10"
              fontWeight="700"
              letterSpacing="0.04em"
              className="font-mono-num"
            >
              {`d${safeCustomSides}`}
            </text>
          </>
        );
      }
    }
  };

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none transition-[opacity,transform] duration-150 ${
        dropped ? 'opacity-45' : 'opacity-100'
      }`}
      style={{
        width: size,
        height: size,
        transform:
          rolling && reducedMotion ? 'scale(0.95)' : undefined,
      }}
    >
      {/* Subtle grounded contact shadow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-[12%] -bottom-1.5 h-3.5 rounded-full transition-[transform,opacity] duration-150"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(0, 0, 0, 0.42) 0%, rgba(0, 0, 0, 0.14) 52%, rgba(0, 0, 0, 0) 78%)',
          transform: rolling && !reducedMotion ? 'scale(0.76, 0.65) translateY(3px)' : 'scale(1)',
          opacity: dropped ? 0.25 : rolling ? 0.48 : 0.72,
        }}
      />

      {/* Golden lock halo when held */}
      {locked && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1 rounded-[22px] border-2"
          style={{
            borderColor: 'var(--metal-mid)',
            boxShadow: '0 0 0 1px rgba(0,0,0,0.22), 0 0 14px -2px var(--metal-mid)',
          }}
        />
      )}

      {/* Metallic natural-max / subtle natural-min ring when settled */}
      {!locked && showNatMax && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1 rounded-[22px] border"
          style={{
            borderColor: 'var(--metal-mid)',
            boxShadow: '0 0 16px -3px var(--metal-mid)',
          }}
        />
      )}
      {!locked && showNatMin && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1 rounded-[22px] border border-dashed"
          style={{
            borderColor: 'color-mix(in srgb, var(--status-danger) 55%, var(--border-strong))',
          }}
        />
      )}

      {/* Main bespoke SVG die */}
      <svg
        viewBox="0 0 100 100"
        width={size}
        height={size}
        aria-hidden="true"
        className="relative z-10 overflow-visible"
        style={{
          filter: palette.isPrism
            ? 'drop-shadow(0 3px 6px rgba(0, 0, 0, 0.42)) drop-shadow(0 0 8px var(--accent-glow))'
            : 'drop-shadow(0 5px 8px rgba(0, 0, 0, 0.28))',
        }}
      >
        <defs>
          <radialGradient id={bodyGradId} cx="32%" cy="24%" r="76%">
            <stop offset="0%" stopColor={palette.bodyLight} />
            <stop offset="56%" stopColor={palette.bodyMid} />
            <stop offset="100%" stopColor={palette.bodyDark} />
          </radialGradient>

          <radialGradient id={innerGradId} cx="36%" cy="28%" r="74%">
            <stop offset="0%" stopColor={palette.bodyLight} stopOpacity="0.32" />
            <stop offset="48%" stopColor={palette.innerFace} stopOpacity="0.96" />
            <stop offset="100%" stopColor={palette.bodyDark} stopOpacity="0.92" />
          </radialGradient>

          <linearGradient id={sheenGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity={palette.specularOpacity} />
            <stop offset="38%" stopColor="#ffffff" stopOpacity={palette.specularOpacity * 0.16} />
            <stop offset="65%" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.16" />
          </linearGradient>

          <clipPath id={clipId}>{renderShapeClip()}</clipPath>
        </defs>

        {renderDieBodyAndFace()}

        {/* Clipped specular top-left sheen */}
        <rect
          x="4"
          y="4"
          width="92"
          height="92"
          fill={`url(#${sheenGradId})`}
          clipPath={`url(#${clipId})`}
          pointerEvents="none"
        />

        {/* Subtle diagonal strike line when dropped by keep rule */}
        {dropped && (
          <line
            x1="18"
            y1="82"
            x2="82"
            y2="18"
            stroke="var(--text-primary)"
            strokeWidth="2.6"
            strokeLinecap="round"
            opacity="0.55"
          />
        )}
      </svg>

      {/* Crisp locked indicator badge */}
      {locked && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-1.5 -right-1.5 z-20 inline-flex h-5 w-5 items-center justify-center rounded-full border shadow-sm"
          style={{
            backgroundColor: 'var(--metal-mid)',
            borderColor: 'var(--bg-surface)',
            color: '#181104',
          }}
        >
          <Lock className="h-2.5 w-2.5" strokeWidth={2.75} />
        </span>
      )}

      {/* Subtle authored 4-point metallic star glint on natural max */}
      {showNatMax && (
        <svg
          viewBox="0 0 16 16"
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-1 -right-1 z-20 h-4 w-4 drop-shadow-sm"
        >
          <path
            d="M8 1 L9.6 6.4 L15 8 L9.6 9.6 L8 15 L6.4 9.6 L1 8 L6.4 6.4 Z"
            fill="var(--metal-light)"
            stroke="var(--metal-dark)"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </div>
  );
}

/**
 * Compact bespoke mini-die swatch preview for Dice Material / Skin selector pills.
 */
export function DieSkinSwatch({ skin }: { skin: DiceSkinId }) {
  const palette = SKIN_PALETTES[skin] ?? SKIN_PALETTES['casino-ivory'];
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-4.5 w-4.5 shrink-0 overflow-visible"
    >
      <defs>
        <linearGradient id={`${uid}-sw`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={palette.bodyLight} />
          <stop offset="100%" stopColor={palette.bodyDark} />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="20"
        height="20"
        rx="5"
        fill={`url(#${uid}-sw)`}
        stroke={palette.rimStroke}
        strokeWidth="1.6"
      />
      <circle cx="12" cy="12" r="2.9" fill={palette.pipOneInk} />
    </svg>
  );
}

/**
 * Crisp geometric silhouette icon for Dice Rack buttons (authored SVG, zero emoji).
 */
export function DieShapeIcon({
  kind,
  className = 'h-4 w-4',
}: {
  kind: DieKind;
  className?: string;
}) {
  switch (kind) {
    case 'd2':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className={className}>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 3.5v17" strokeDasharray="2 2" opacity="0.65" />
        </svg>
      );
    case 'd4':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true" className={className}>
          <polygon points="12,3.5 21,19.5 3,19.5" />
          <path d="M12 3.5v10.5M12 14l9 5.5M12 14L3 19.5" opacity="0.45" strokeWidth="1.2" />
        </svg>
      );
    case 'd6':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className={className}>
          <rect x="4" y="4" width="16" height="16" rx="3.5" />
          <circle cx="9" cy="9" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="15" cy="15" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'd8':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true" className={className}>
          <polygon points="12,2.5 21,12 12,21.5 3,12" />
          <polygon points="12,6 18,15.5 6,15.5" opacity="0.5" strokeWidth="1.2" />
        </svg>
      );
    case 'd10':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true" className={className}>
          <polygon points="12,2.5 20.5,9.5 19.2,15.5 12,21.5 4.8,15.5 3.5,9.5" />
          <polygon points="12,4.5 17.5,12.5 12,18 6.5,12.5" opacity="0.5" strokeWidth="1.2" />
        </svg>
      );
    case 'd12':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true" className={className}>
          <polygon points="12,3 20.6,9.2 17.3,19.4 6.7,19.4 3.4,9.2" />
          <polygon points="12,7 16.8,10.5 15,16.2 9,16.2 7.2,10.5" opacity="0.5" strokeWidth="1.2" />
        </svg>
      );
    case 'd20':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true" className={className}>
          <polygon points="12,2.5 20.2,7.25 20.2,16.75 12,21.5 3.8,16.75 3.8,7.25" />
          <polygon points="12,6.2 17.4,15.4 6.6,15.4" opacity="0.55" strokeWidth="1.25" />
        </svg>
      );
    case 'd100':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true" className={className}>
          <polygon points="12,2.5 17.6,4.3 21,9 21,15 17.6,19.7 12,21.5 6.4,19.7 3,15 3,9 6.4,4.3" />
          <circle cx="12" cy="12" r="4.8" opacity="0.5" strokeWidth="1.2" />
        </svg>
      );
    case 'dF':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" className={className}>
          <rect x="4" y="4" width="16" height="16" rx="3.5" />
          <path d="M12 8.5v7M8.5 12h7" strokeWidth="2" />
        </svg>
      );
    case 'custom':
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true" className={className}>
          <polygon points="8.3,3 15.7,3 21,8.3 21,15.7 15.7,21 8.3,21 3,15.7 3,8.3" />
        </svg>
      );
  }
}
