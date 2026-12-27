import { memo, useMemo } from 'react';
import type { SlicePaletteId, ThemeId, Wheel } from '../../core/types';
import { resolveDisplaySlices } from '../../core/probability';
import { resolveSliceColor } from '../../core/themes';

export interface MiniWheelThumbProps {
  wheelId: string;
  wheels: Record<string, Wheel>;
  themeId: ThemeId;
  defaultPalette: SlicePaletteId;
  size?: number;
  className?: string;
}

function describeArcWedge(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
): string {
  const x1 = cx + r * Math.cos(startAngle);
  const y1 = cy + r * Math.sin(startAngle);
  const x2 = cx + r * Math.cos(endAngle);
  const y2 = cy + r * Math.sin(endAngle);
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
  return `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
}

export const MiniWheelThumb = memo(function MiniWheelThumb({
  wheelId,
  wheels,
  themeId,
  defaultPalette,
  size = 64,
  className = '',
}: MiniWheelThumbProps) {
  const wheel = wheels[wheelId];
  const paletteId = wheel?.paletteId ?? defaultPalette;

  const activeSlices = useMemo(() => {
    const resolved = resolveDisplaySlices(wheelId, wheels);
    return resolved.filter((s) => s.status === 'active' && s.endAngle > s.startAngle);
  }, [wheelId, wheels]);

  const cx = 40;
  const cy = 40;
  const r = 32;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {/* Outer machined rim */}
      <circle
        cx={cx}
        cy={cy}
        r={36}
        fill="var(--bg-base)"
        stroke="var(--metal-mid)"
        strokeWidth="2.5"
        strokeOpacity="0.82"
      />

      {activeSlices.length === 0 ? (
        <circle cx={cx} cy={cy} r={r} fill="var(--bg-surface-elevated)" />
      ) : activeSlices.length === 1 ? (
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill={resolveSliceColor(
            themeId,
            paletteId,
            0,
            1,
            activeSlices[0]?.option.color,
          )}
        />
      ) : (
        <g>
          {activeSlices.map((slice, idx) => {
            const fill = resolveSliceColor(
              themeId,
              paletteId,
              slice.logicalIndex ?? idx,
              slice.logicalCount ?? activeSlices.length,
              slice.option.color,
            );
            // Offset by -PI/2 so slice 0 starts at 12 o'clock
            const start = slice.startAngle - Math.PI / 2;
            const end = slice.endAngle - Math.PI / 2;
            return (
              <path
                key={slice.pocketKey ?? slice.option.id}
                d={describeArcWedge(cx, cy, r, start, end)}
                fill={fill}
                stroke="var(--bg-base)"
                strokeWidth={activeSlices.length > 20 ? '0.45' : '0.9'}
              />
            );
          })}
        </g>
      )}

      {/* Center hub */}
      <circle
        cx={cx}
        cy={cy}
        r={8}
        fill="var(--bg-surface)"
        stroke="var(--metal-light)"
        strokeWidth="1.6"
      />
      <circle cx={cx} cy={cy} r={3} fill="var(--metal-mid)" />

      {/* Top pointer diamond */}
      <path
        d="M 40 2 L 44.2 8.5 L 40 13.5 L 35.8 8.5 Z"
        fill="var(--metal-light)"
        stroke="var(--bg-base)"
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </svg>
  );
});
