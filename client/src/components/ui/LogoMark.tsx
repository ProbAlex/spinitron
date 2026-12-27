import { useId } from 'react';

export interface LogoMarkProps {
  size?: number;
  showWordmark?: boolean;
  className?: string;
}

export function LogoMark({ size = 32, showWordmark = false, className = '' }: LogoMarkProps) {
  const uid = useId().replace(/:/g, '');
  const metalGradId = `spinitron-metal-${uid}`;
  const hubGradId = `spinitron-hub-${uid}`;

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id={metalGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--metal-light)" />
            <stop offset="50%" stopColor="var(--metal-mid)" />
            <stop offset="100%" stopColor="var(--metal-dark)" />
          </linearGradient>
          <radialGradient id={hubGradId} cx="38%" cy="32%" r="72%">
            <stop offset="0%" stopColor="var(--metal-light)" />
            <stop offset="52%" stopColor="var(--metal-mid)" />
            <stop offset="100%" stopColor="var(--metal-dark)" />
          </radialGradient>
        </defs>

        {/* Outer machined bezel */}
        <circle
          cx="32"
          cy="34"
          r="25"
          fill="var(--bg-surface)"
          stroke={`url(#${metalGradId})`}
          strokeWidth="2.5"
        />

        {/* 8 faceted roulette sectors picking up live theme tokens */}
        <path
          d="M 32 34 L 32 13 A 21 21 0 0 1 46.85 19.15 Z"
          fill="var(--accent)"
          stroke={`url(#${metalGradId})`}
          strokeWidth="0.9"
          strokeOpacity="0.8"
        />
        <path
          d="M 32 34 L 46.85 19.15 A 21 21 0 0 1 53 34 Z"
          fill="var(--bg-surface-elevated)"
          stroke={`url(#${metalGradId})`}
          strokeWidth="0.9"
          strokeOpacity="0.8"
        />
        <path
          d="M 32 34 L 53 34 A 21 21 0 0 1 46.85 48.85 Z"
          fill="var(--metal-mid)"
          fillOpacity="0.85"
          stroke={`url(#${metalGradId})`}
          strokeWidth="0.9"
          strokeOpacity="0.8"
        />
        <path
          d="M 32 34 L 46.85 48.85 A 21 21 0 0 1 32 55 Z"
          fill="var(--bg-surface-elevated)"
          stroke={`url(#${metalGradId})`}
          strokeWidth="0.9"
          strokeOpacity="0.8"
        />
        <path
          d="M 32 34 L 32 55 A 21 21 0 0 1 17.15 48.85 Z"
          fill="var(--accent)"
          stroke={`url(#${metalGradId})`}
          strokeWidth="0.9"
          strokeOpacity="0.8"
        />
        <path
          d="M 32 34 L 17.15 48.85 A 21 21 0 0 1 11 34 Z"
          fill="var(--bg-surface-elevated)"
          stroke={`url(#${metalGradId})`}
          strokeWidth="0.9"
          strokeOpacity="0.8"
        />
        <path
          d="M 32 34 L 11 34 A 21 21 0 0 1 17.15 19.15 Z"
          fill="var(--metal-mid)"
          fillOpacity="0.85"
          stroke={`url(#${metalGradId})`}
          strokeWidth="0.9"
          strokeOpacity="0.8"
        />
        <path
          d="M 32 34 L 17.15 19.15 A 21 21 0 0 1 32 13 Z"
          fill="var(--bg-surface-elevated)"
          stroke={`url(#${metalGradId})`}
          strokeWidth="0.9"
          strokeOpacity="0.8"
        />

        {/* Inner brass rim */}
        <circle cx="32" cy="34" r="21" fill="none" stroke={`url(#${metalGradId})`} strokeWidth="1.4" />

        {/* Precision compass turret */}
        <circle
          cx="32"
          cy="34"
          r="8"
          fill="var(--bg-base)"
          stroke={`url(#${metalGradId})`}
          strokeWidth="1.4"
        />
        <circle cx="32" cy="34" r="5.6" fill={`url(#${hubGradId})`} />
        <path
          d="M 32 29.2 L 33.4 32.6 L 36.8 34 L 33.4 35.4 L 32 38.8 L 30.6 35.4 L 27.2 34 L 30.6 32.6 Z"
          fill="var(--bg-base)"
        />
        <circle cx="32" cy="34" r="1.2" fill="var(--metal-light)" />

        {/* 12 o'clock inlaid diamond pointer */}
        <path
          d="M 32 4 L 36.2 9.4 L 32 19.2 L 27.8 9.4 Z"
          fill={`url(#${metalGradId})`}
          stroke="var(--bg-base)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <path d="M 32 6.8 L 34 9.5 L 32 16.5 L 30 9.5 Z" fill="var(--accent)" />
      </svg>

      {showWordmark && (
        <span
          className="font-display text-[1.22rem] font-semibold tracking-[-0.025em] leading-none"
          style={{ color: 'var(--text-primary)' }}
        >
          Spinitron
        </span>
      )}
    </span>
  );
}
