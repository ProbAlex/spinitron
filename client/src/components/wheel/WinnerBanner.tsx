import { useEffect, useRef } from 'react';
import {
  Check,
  ChevronRight,
  EyeOff,
  Flame,
  RotateCcw,
  RotateCw,
  Trophy,
  X,
} from 'lucide-react';
import { formatPercentage } from '../../core/probability';

export interface WinnerBannerData {
  optionId: string;
  optionLabel: string;
  wheelId: string;
  wheelTitle: string;
  /** Full path of wheel/category names leading to this leaf, if came via sub-wheels. */
  breadcrumbs: string[];
  /** Probability on the immediate wheel (0..100). */
  localPercentage: number;
  /** Active outcomes count on the immediate wheel. */
  localOutcomeCount: number;
  /** End-to-end probability from the root wheel (0..100), if nested. */
  endToEndPercentage?: number;
  /** Total reachable leaf outcomes from the root wheel, if nested. */
  totalLeafCount?: number;
  /** True if the wheel automatically disabled the winner after spin. */
  autoRemoved?: boolean;
  /** Standard winner, Elimination knockout round, or final survivor champion. */
  mode?: 'standard' | 'eliminated' | 'survivor';
  /** Remaining contenders left in Elimination Mode after this knockout. */
  remainingSurvivors?: number;
  /** Option knocked out in the final elimination round that crowned the survivor. */
  eliminatedLabel?: string;
}

export interface WinnerBannerProps {
  winner: WinnerBannerData | null;
  canRemoveAndSpin: boolean;
  onSpinAgain: () => void;
  onRemoveAndSpinAgain: () => void;
  onRestoreAll?: () => void;
  onDismiss: () => void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Refined celebratory winner modal card displayed upon landing on a leaf decision.
 * Shows full sub-wheel breadcrumbs, display serif outcome, exact odds note,
 * WCAG modal focus trap & focus restoration, and tactile actions without gimmicks.
 */
export function WinnerBanner({
  winner,
  canRemoveAndSpin,
  onSpinAgain,
  onRemoveAndSpinAgain,
  onRestoreAll,
  onDismiss,
}: WinnerBannerProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const spinAgainBtnRef = useRef<HTMLButtonElement | null>(null);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const isOpen = winner !== null;

  useEffect(() => {
    if (!isOpen) return;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusRaf = window.requestAnimationFrame(() => {
      spinAgainBtnRef.current?.focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onDismissRef.current();
        return;
      }

      if (e.key === 'Tab') {
        const card = cardRef.current;
        if (!card) return;
        const focusables = Array.from(
          card.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        ).filter((el) => el.offsetParent !== null);

        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }

        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const active = document.activeElement;

        if (e.shiftKey) {
          if (active === first || !card.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last || !card.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(focusRaf);
      window.removeEventListener('keydown', onKeyDown);
      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus();
      }
    };
  }, [isOpen]);

  if (!winner) return null;

  const mode = winner.mode ?? 'standard';
  const isNested = winner.breadcrumbs.length > 1;
  const oddsLine =
    mode === 'eliminated'
      ? `Knocked out (${formatPercentage(winner.localPercentage)} chance) · ${
          winner.remainingSurvivors ?? 0
        } ${(winner.remainingSurvivors ?? 0) === 1 ? 'contender' : 'contenders'} remaining`
      : mode === 'survivor'
        ? winner.eliminatedLabel
          ? `Eliminated ${winner.eliminatedLabel} in the final round · Last survivor of ${winner.localOutcomeCount}`
          : `Last survivor standing of ${winner.localOutcomeCount} contenders`
        : isNested &&
            winner.endToEndPercentage !== undefined &&
            winner.totalLeafCount !== undefined
          ? `1 of ${winner.totalLeafCount} total outcomes · ${formatPercentage(winner.endToEndPercentage)} overall (${formatPercentage(winner.localPercentage)} on ${winner.wheelTitle})`
          : `1 of ${winner.localOutcomeCount} outcome${winner.localOutcomeCount === 1 ? '' : 's'} · ${formatPercentage(winner.localPercentage)}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="winner-banner-heading"
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
    >
      {/* Non-tabbable backdrop */}
      <div
        aria-hidden="true"
        onClick={onDismiss}
        className="absolute inset-0 cursor-default bg-black/50 backdrop-blur-[3px] transition-opacity duration-200"
      />

      {/* Winner Card */}
      <div
        ref={cardRef}
        className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border p-6 shadow-2xl transition-[transform,opacity] duration-200 sm:p-7"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow:
            '0 24px 64px -16px rgba(0,0,0,0.6), 0 0 0 1px var(--border-subtle)',
        }}
      >
        {/* Dismiss button */}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss winner banner"
          className="absolute top-3.5 right-3.5 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent transition-[background-color,color,border-color] duration-150 hover:border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)]"
          style={{ color: 'var(--text-muted)' }}
        >
          <X className="h-4 w-4" />
        </button>

        {/* Mode status badge for Elimination Mode rounds / Final Survivor */}
        {mode === 'eliminated' && (
          <div
            className="mb-2.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--danger-bg)',
              color: 'var(--danger-ink)',
            }}
          >
            <Flame className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Eliminated</span>
          </div>
        )}

        {mode === 'survivor' && (
          <div
            className="mb-2.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent-ink)',
            }}
          >
            <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Last One Standing</span>
          </div>
        )}

        {/* Decision Path Breadcrumbs (shown when descended through sub-wheels) */}
        {isNested && (
          <nav
            aria-label="Decision path"
            className="mb-2.5 flex flex-wrap items-center gap-1 pr-8 text-xs"
            style={{ color: 'var(--text-muted)' }}
          >
            {winner.breadcrumbs.map((crumb, idx) => (
              <span key={`${crumb}-${idx}`} className="inline-flex items-center gap-1">
                {idx > 0 && (
                  <ChevronRight className="h-3 w-3 shrink-0 opacity-65" aria-hidden="true" />
                )}
                <span
                  className={idx === winner.breadcrumbs.length - 1 ? 'font-medium' : ''}
                  style={
                    idx === winner.breadcrumbs.length - 1
                      ? { color: 'var(--accent-ink)' }
                      : undefined
                  }
                >
                  {crumb}
                </span>
              </span>
            ))}
          </nav>
        )}

        {/* Winning Option Title in Fraunces Display Serif */}
        <h2
          id="winner-banner-heading"
          className="mb-2.5 pr-8 break-words text-[clamp(1.65rem,4vw,2.35rem)] leading-[1.14] font-semibold tracking-tight"
          style={{
            fontFamily: "'Fraunces Variable', 'Fraunces', Georgia, serif",
            color: 'var(--text-primary)',
          }}
        >
          {winner.optionLabel}
        </h2>

        {/* Exact Odds Note */}
        <p
          className="mb-5 text-xs font-medium tabular-nums sm:text-sm"
          style={{ color: 'var(--text-secondary)' }}
        >
          {oddsLine}
        </p>

        {winner.autoRemoved && (
          <div
            className="mb-4 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--accent-ink)',
            }}
          >
            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Disabled automatically for your next spin</span>
          </div>
        )}

        {/* Tactile Actions */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
          {mode === 'survivor' && onRestoreAll ? (
            <button
              ref={spinAgainBtnRef}
              type="button"
              onClick={onRestoreAll}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm transition-[transform,background-color,box-shadow] duration-150 active:scale-[0.97]"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--text-on-accent)',
                boxShadow: '0 8px 22px -8px var(--accent-glow)',
              }}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Restore All &amp; Play Again</span>
            </button>
          ) : (
            <button
              ref={spinAgainBtnRef}
              type="button"
              onClick={onSpinAgain}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm transition-[transform,background-color,box-shadow] duration-150 active:scale-[0.97]"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--text-on-accent)',
                boxShadow: '0 8px 22px -8px var(--accent-glow)',
              }}
            >
              <RotateCw className="h-4 w-4" aria-hidden="true" />
              <span>{mode === 'eliminated' ? 'Spin Next Round' : 'Spin Again'}</span>
            </button>
          )}

          {mode === 'standard' && canRemoveAndSpin && !winner.autoRemoved && (
            <button
              type="button"
              onClick={onRemoveAndSpinAgain}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-[transform,background-color,border-color] duration-150 hover:bg-[var(--bg-surface-hover)] active:scale-[0.97]"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Remove &amp; Spin Again</span>
            </button>
          )}

          <button
            type="button"
            onClick={onDismiss}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm font-medium transition-[transform,background-color,border-color] duration-150 hover:bg-[var(--bg-surface-hover)] active:scale-[0.97]"
            style={{
              backgroundColor: 'transparent',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>Done</span>
          </button>
        </div>
      </div>
    </div>
  );
}
