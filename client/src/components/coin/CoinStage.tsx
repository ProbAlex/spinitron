import { useCallback, useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ArrowLeftRight, Check, Pencil, X } from 'lucide-react';
import { audioEngine, triggerHaptic } from '../../core/audio';
import { COIN_SKINS } from '../../core/themes';
import type { CoinSkinId } from '../../core/types';
import {
  computeCoinFrame,
  createCoinTossPlan,
  createRestCoinFrame,
  type CoinSide,
  type CoinTossPlan,
} from '../../engine/coinPhysics';
import { useSpinitronStore } from '../../store/useSpinitronStore';
import { CoinSkinSwatch, CoinVisual, type CoinVisualHandle } from './CoinVisual';

interface CoinLabelPreset {
  id: string;
  heads: string;
  tails: string;
}

const COIN_PRESETS: readonly CoinLabelPreset[] = [
  { id: 'yes-no', heads: 'YES', tails: 'NO' },
  { id: 'heads-tails', heads: 'HEADS', tails: 'TAILS' },
  { id: 'do-skip', heads: 'DO IT', tails: 'SKIP' },
];

const MAX_LABEL_LENGTH = 24;

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('button, a, [role="button"], [role="switch"]'));
}

export function CoinStage() {
  const coinConfig = useSpinitronStore((s) => s.workspace.coin);
  const soundEnabled = useSpinitronStore((s) => s.workspace.preferences.soundEnabled);
  const soundVolume = useSpinitronStore((s) => s.workspace.preferences.soundVolume);
  const hapticsEnabled = useSpinitronStore((s) => s.workspace.preferences.hapticsEnabled);
  const coinHistory = useSpinitronStore((s) => s.coinHistory);
  const updateCoinConfig = useSpinitronStore((s) => s.updateCoinConfig);
  const recordCoinFlip = useSpinitronStore((s) => s.recordCoinFlip);
  const clearCoinHistory = useSpinitronStore((s) => s.clearCoinHistory);

  const reducedMotion = usePrefersReducedMotion();

  const [currentSide, setCurrentSide] = useState<CoinSide>('heads');
  const [isFlipping, setIsFlipping] = useState(false);
  const [lastOutcome, setLastOutcome] = useState<{
    side: CoinSide;
    label: string;
    seq: number;
  } | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [isEditingLabels, setIsEditingLabels] = useState(false);
  const [isPulling, setIsPulling] = useState(false);

  // Local draft strings so clearing an input while typing never pushes "" to store/cloud sync
  const [headsDraft, setHeadsDraft] = useState(coinConfig.headsLabel);
  const [tailsDraft, setTailsDraft] = useState(coinConfig.tailsLabel);

  useEffect(() => {
    setHeadsDraft(coinConfig.headsLabel);
  }, [coinConfig.headsLabel]);

  useEffect(() => {
    setTailsDraft(coinConfig.tailsLabel);
  }, [coinConfig.tailsLabel]);

  const headsInputId = useId();
  const tailsInputId = useId();

  // Imperative 60fps coin DOM handle (0 React re-renders per animation frame)
  const coinVisualRef = useRef<CoinVisualHandle | null>(null);

  // Animation & gesture refs
  const rafRef = useRef<number | null>(null);
  const reducedTimerRef = useRef<number | null>(null);
  const isFlippingRef = useRef(false);
  const currentSideRef = useRef<CoinSide>('heads');
  const seqRef = useRef(0);
  const activePlanRef = useRef<CoinTossPlan | null>(null);
  const landSoundPlayedRef = useRef(false);

  // Pointer flick state (with multi-touch protection)
  const gestureRef = useRef<{
    pointerId: number | null;
    startX: number;
    startY: number;
    startTime: number;
  }>({
    pointerId: null,
    startX: 0,
    startY: 0,
    startTime: 0,
  });

  const safeHeads = (isEditingLabels ? headsDraft : coinConfig.headsLabel).trim() || 'YES';
  const safeTails = (isEditingLabels ? tailsDraft : coinConfig.tailsLabel).trim() || 'NO';

  // Always-fresh refs for callbacks invoked inside RAF
  const labelsRef = useRef({
    heads: safeHeads,
    tails: safeTails,
  });
  labelsRef.current = {
    heads: safeHeads,
    tails: safeTails,
  };

  const prefsRef = useRef({
    soundEnabled,
    soundVolume,
    hapticsEnabled,
  });
  prefsRef.current = {
    soundEnabled,
    soundVolume,
    hapticsEnabled,
  };

  const cancelPendingMotion = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (reducedTimerRef.current !== null) {
      window.clearTimeout(reducedTimerRef.current);
      reducedTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelPendingMotion();
    };
  }, [cancelPendingMotion]);

  const finishFlip = useCallback(
    (outcome: CoinSide) => {
      const label =
        outcome === 'heads' ? labelsRef.current.heads : labelsRef.current.tails;

      currentSideRef.current = outcome;
      isFlippingRef.current = false;
      activePlanRef.current = null;

      coinVisualRef.current?.applyFrame(createRestCoinFrame(outcome));
      setCurrentSide(outcome);
      setIsFlipping(false);

      seqRef.current += 1;
      setLastOutcome({ side: outcome, label, seq: seqRef.current });
      recordCoinFlip(outcome, label);
      setLiveAnnouncement(`Coin landed on ${label}`);
    },
    [recordCoinFlip],
  );

  const launchFlip = useCallback(
    (impulse = 0.36) => {
      if (isFlippingRef.current) return;

      cancelPendingMotion();
      audioEngine.unlock();

      const { soundEnabled: sEnabled, soundVolume: sVol, hapticsEnabled: hEnabled } =
        prefsRef.current;
      const plan = createCoinTossPlan(currentSideRef.current, impulse);
      activePlanRef.current = plan;
      landSoundPlayedRef.current = false;
      isFlippingRef.current = true;

      setIsFlipping(true);
      setIsPulling(false);
      setLiveAnnouncement('');

      audioEngine.playCoinToss(sEnabled, sVol);
      triggerHaptic(12, hEnabled);

      if (reducedMotion) {
        reducedTimerRef.current = window.setTimeout(() => {
          reducedTimerRef.current = null;
          const p = prefsRef.current;
          audioEngine.playCoinLand(p.soundEnabled, p.soundVolume);
          triggerHaptic([14, 34, 8], p.hapticsEnabled);
          finishFlip(plan.outcome);
        }, 230);
        return;
      }

      const startTs = performance.now();

      const step = (now: number) => {
        const elapsed = now - startTs;
        const t = Math.min(1, elapsed / plan.durationMs);
        const nextFrame = computeCoinFrame(t, plan);
        coinVisualRef.current?.applyFrame(nextFrame);

        if (!landSoundPlayedRef.current && t >= plan.bounceImpactT) {
          landSoundPlayedRef.current = true;
          const p = prefsRef.current;
          audioEngine.playCoinLand(p.soundEnabled, p.soundVolume);
          triggerHaptic([14, 34, 8], p.hapticsEnabled);
        }

        if (t < 1) {
          rafRef.current = window.requestAnimationFrame(step);
        } else {
          rafRef.current = null;
          finishFlip(plan.outcome);
        }
      };

      rafRef.current = window.requestAnimationFrame(step);
    },
    [cancelPendingMotion, finishFlip, reducedMotion],
  );

  // Spacebar shortcut (ignored when typing, focused on controls, or any modal dialog is open)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.code !== 'Space' && event.key !== ' ') return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (isEditableElement(event.target)) return;

      event.preventDefault();
      launchFlip(0.38);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [launchFlip]);

  // Pointer upward swipe/flick + tap handler scoped strictly to the coin medallion
  const handleStagePointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (isFlippingRef.current) return;
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    if (gestureRef.current.pointerId !== null) return; // Multi-touch protection

    gestureRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startTime: performance.now(),
    };
    setIsPulling(true);

    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture support
    }
  }, []);

  const handleStagePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (gestureRef.current.pointerId !== event.pointerId) return;
      if (isFlippingRef.current || reducedMotion) return;

      const dy = event.clientY - gestureRef.current.startY;
      const base = createRestCoinFrame(currentSideRef.current);

      if (dy < 0) {
        // Gentle upward thumb-cocking preview with progressive damping (imperative, 0 re-renders)
        const lift = Math.min(26, Math.pow(Math.abs(dy), 0.72) * 1.4);
        const tilt = Math.min(18, lift * 0.7);
        coinVisualRef.current?.applyFrame({
          ...base,
          translateY: -lift,
          scale: 1 + lift * 0.0025,
          rotateX: base.rotateX + tilt,
          altitude: lift / 128,
          shadowScaleX: 1 - lift * 0.004,
          shadowBlurPx: 11 + lift * 0.25,
        });
      } else if (dy > 0) {
        // Soft damped thumb press into the felt
        const press = Math.min(7, dy * 0.14);
        coinVisualRef.current?.applyFrame({
          ...base,
          translateY: press,
          scale: 0.97,
        });
      }
    },
    [reducedMotion],
  );

  const finishGesture = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
      if (gestureRef.current.pointerId !== event.pointerId) return;

      const { startX, startY, startTime } = gestureRef.current;
      gestureRef.current.pointerId = null;
      setIsPulling(false);

      try {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore if already released
      }

      // Never snap the coin back to rest if a flip is already in flight
      if (isFlippingRef.current) {
        return;
      }

      if (cancelled) {
        coinVisualRef.current?.applyFrame(createRestCoinFrame(currentSideRef.current));
        return;
      }

      const elapsedMs = Math.max(16, performance.now() - startTime);
      const upwardDist = startY - event.clientY;
      const totalMove = Math.hypot(event.clientX - startX, event.clientY - startY);
      const upwardVelocity = upwardDist / elapsedMs; // px/ms

      if (upwardDist >= 22 || upwardVelocity >= 0.28) {
        // High-energy upward flick boosts toss arc & revolutions
        const velocityScore = Math.min(1, Math.max(0, (upwardVelocity - 0.18) / 1.55));
        const distanceScore = Math.min(1, Math.max(0, upwardDist / 190));
        const impulse = Math.min(1, 0.42 + Math.max(velocityScore, distanceScore * 0.75) * 0.58);
        launchFlip(impulse);
        return;
      }

      if (totalMove < 16) {
        // Crisp tap / click toss
        launchFlip(0.36);
        return;
      }

      // Non-upward drag: settle gently back on the felt
      coinVisualRef.current?.applyFrame(createRestCoinFrame(currentSideRef.current));
    },
    [launchFlip],
  );

  const commitHeadsDraft = useCallback(() => {
    const next = headsDraft.trim() || 'YES';
    setHeadsDraft(next);
    if (next !== coinConfig.headsLabel) {
      updateCoinConfig({ headsLabel: next });
    }
  }, [headsDraft, coinConfig.headsLabel, updateCoinConfig]);

  const commitTailsDraft = useCallback(() => {
    const next = tailsDraft.trim() || 'NO';
    setTailsDraft(next);
    if (next !== coinConfig.tailsLabel) {
      updateCoinConfig({ tailsLabel: next });
    }
  }, [tailsDraft, coinConfig.tailsLabel, updateCoinConfig]);

  const toggleEditingLabels = () => {
    if (isEditingLabels) {
      const nextHeads = headsDraft.trim() || 'YES';
      const nextTails = tailsDraft.trim() || 'NO';
      setHeadsDraft(nextHeads);
      setTailsDraft(nextTails);
      if (nextHeads !== coinConfig.headsLabel || nextTails !== coinConfig.tailsLabel) {
        updateCoinConfig({ headsLabel: nextHeads, tailsLabel: nextTails });
      }
      setIsEditingLabels(false);
    } else {
      setHeadsDraft(coinConfig.headsLabel);
      setTailsDraft(coinConfig.tailsLabel);
      setIsEditingLabels(true);
    }
  };

  const applyPreset = (preset: CoinLabelPreset) => {
    setHeadsDraft(preset.heads);
    setTailsDraft(preset.tails);
    updateCoinConfig({ headsLabel: preset.heads, tailsLabel: preset.tails });
  };

  const swapLabels = () => {
    const nextHeads = tailsDraft.trim() || 'NO';
    const nextTails = headsDraft.trim() || 'YES';
    setHeadsDraft(nextHeads);
    setTailsDraft(nextTails);
    updateCoinConfig({
      headsLabel: nextHeads,
      tailsLabel: nextTails,
    });
  };

  const selectSkin = (skin: CoinSkinId) => {
    updateCoinConfig({ skin });
  };

  const activePresetId =
    COIN_PRESETS.find(
      (p) =>
        p.heads.toUpperCase() === safeHeads.toUpperCase() &&
        p.tails.toUpperCase() === safeTails.toUpperCase(),
    )?.id ?? null;

  const showSideSubTag =
    lastOutcome !== null &&
    lastOutcome.label.trim().toUpperCase() !== 'HEADS' &&
    lastOutcome.label.trim().toUpperCase() !== 'TAILS';

  const recentFlips = coinHistory.slice(0, 10);

  return (
    <section
      aria-label="Coin Flip"
      className="mx-auto flex w-full max-w-2xl flex-col items-center px-4 pt-3 pb-8 sm:px-6 sm:pt-5"
    >
      {/* Screen-reader live result announcement */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Stable-height top readout (prevents any layout shift during flips) */}
      <div className="flex min-h-[60px] w-full flex-col items-center justify-center text-center">
        {isFlipping ? (
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium tracking-wide text-[var(--text-secondary)]">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-[var(--accent)] opacity-85"
            />
            Tossing coin…
          </div>
        ) : lastOutcome ? (
          <div
            key={lastOutcome.seq}
            className={`flex items-center gap-2.5 ${reducedMotion ? '' : 'coin-result-reveal'}`}
          >
            <span className="font-display text-3xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-4xl">
              {lastOutcome.label}
            </span>
            {showSideSubTag && (
              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-2.5 py-0.5 text-[11px] font-medium tracking-wider uppercase text-[var(--text-secondary)]">
                {lastOutcome.side}
              </span>
            )}
          </div>
        ) : (
          <p className="text-sm text-[var(--text-secondary)]">
            Tap the coin or flick upward
            <span className="hidden sm:inline">
              , or press{' '}
              <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-primary)]">
                Space
              </kbd>
            </span>
          </p>
        )}
      </div>

      {/* Atmospheric 3D Coin Stage (scrollable outside the medallion hit-target) */}
      <div className="relative mt-1 flex min-h-[296px] w-full max-w-md flex-col items-center justify-end pb-10 select-none sm:min-h-[336px] sm:pb-12">
        {/* Subtle atmospheric parlor felt medallion halo */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-4 h-44 w-72 rounded-full opacity-75 sm:h-48 sm:w-80"
          style={{
            background:
              'radial-gradient(ellipse at center, var(--accent-soft) 0%, transparent 70%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-8 h-14 w-56 rounded-full border border-[var(--border-subtle)] opacity-45 sm:w-64"
          style={{
            transform: 'perspective(420px) rotateX(68deg)',
          }}
        />

        {/* Interactive Coin Medallion Hit-Target (touch-none scoped strictly here) */}
        <div
          role="button"
          tabIndex={0}
          aria-label={`Flip coin. Currently showing ${
            currentSide === 'heads' ? safeHeads : safeTails
          }. Swipe up or press to toss.`}
          aria-disabled={isFlipping}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={(e) => finishGesture(e, false)}
          onPointerCancel={(e) => finishGesture(e, true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              launchFlip(0.38);
            }
          }}
          className={`relative z-10 flex h-[220px] w-[220px] touch-none items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring,var(--accent))] focus-visible:ring-offset-4 focus-visible:ring-offset-transparent ${
            isFlipping ? 'cursor-default' : isPulling ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          <CoinVisual
            ref={coinVisualRef}
            skin={coinConfig.skin}
            headsLabel={safeHeads}
            tailsLabel={safeTails}
            activeSide={currentSide}
            size={212}
            reducedMotion={reducedMotion}
            isFlipping={isFlipping}
          />
        </div>
      </div>

      {/* Primary Flip Action */}
      <div className="mt-1 flex items-center justify-center">
        <button
          type="button"
          onClick={() => launchFlip(0.38)}
          disabled={isFlipping}
          className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-full bg-[var(--accent)] px-8 py-3 text-sm font-semibold tracking-wide text-[var(--text-on-accent)] shadow-lg transition-[transform,background-color,opacity,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--accent-hover)]"
          style={{
            boxShadow: '0 8px 24px -6px var(--accent-glow), inset 0 1px 0 rgba(255, 255, 255, 0.22)',
          }}
        >
          <span>{isFlipping ? 'Flipping…' : 'Flip Coin'}</span>
          <kbd className="hidden rounded bg-black/15 px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-normal opacity-80 sm:inline-block">
            Space
          </kbd>
        </button>
      </div>

      {/* Compact Unified Customization Strip (no nested tabs) */}
      <div className="mt-6 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 sm:p-4">
        {/* Row 1: Quick label presets + inline edit toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Coin label presets">
            {COIN_PRESETS.map((preset) => {
              const isSelected = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  aria-pressed={isSelected}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-[transform,background-color,border-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] ${
                    isSelected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] [@media(hover:hover)_and_(pointer:fine)]:hover:border-[var(--border-strong)] [@media(hover:hover)_and_(pointer:fine)]:hover:text-[var(--text-primary)]'
                  }`}
                >
                  {preset.heads} / {preset.tails}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={toggleEditingLabels}
            aria-expanded={isEditingLabels}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-[transform,background-color,border-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] ${
              isEditingLabels
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] bg-transparent text-[var(--text-secondary)] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--bg-surface-elevated)] [@media(hover:hover)_and_(pointer:fine)]:hover:text-[var(--text-primary)]'
            }`}
          >
            {isEditingLabels ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Done</span>
              </>
            ) : (
              <>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Custom</span>
              </>
            )}
          </button>
        </div>

        {/* Inline custom 2-side label inputs */}
        {isEditingLabels && (
          <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-end gap-2 border-t border-[var(--border-subtle)] pt-3">
            <div className="flex flex-col gap-1">
              <label
                htmlFor={headsInputId}
                className="text-[11px] font-medium tracking-wide uppercase text-[var(--text-secondary)]"
              >
                Heads
              </label>
              <input
                id={headsInputId}
                type="text"
                maxLength={MAX_LABEL_LENGTH}
                value={headsDraft}
                onChange={(e) => setHeadsDraft(e.target.value)}
                onBlur={commitHeadsDraft}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    commitHeadsDraft();
                    e.currentTarget.blur();
                  }
                }}
                placeholder="YES"
                className="h-9 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 text-sm font-medium text-[var(--text-primary)] transition-[border-color] duration-150 focus:border-[var(--accent)]"
              />
            </div>

            <button
              type="button"
              onClick={swapLabels}
              title="Swap sides"
              aria-label="Swap heads and tails labels"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] transition-[transform,border-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:border-[var(--border-strong)] [@media(hover:hover)_and_(pointer:fine)]:hover:text-[var(--text-primary)]"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <div className="flex flex-col gap-1">
              <label
                htmlFor={tailsInputId}
                className="text-[11px] font-medium tracking-wide uppercase text-[var(--text-secondary)]"
              >
                Tails
              </label>
              <input
                id={tailsInputId}
                type="text"
                maxLength={MAX_LABEL_LENGTH}
                value={tailsDraft}
                onChange={(e) => setTailsDraft(e.target.value)}
                onBlur={commitTailsDraft}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    commitTailsDraft();
                    e.currentTarget.blur();
                  }
                }}
                placeholder="NO"
                className="h-9 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 text-sm font-medium text-[var(--text-primary)] transition-[border-color] duration-150 focus:border-[var(--accent)]"
              />
            </div>
          </div>
        )}

        {/* Row 2: Wrapped Coin Skin selector pills (all 5 finishes visible without edge clipping) */}
        <div className="mt-3 border-t border-[var(--border-subtle)] pt-3">
          <div
            role="group"
            aria-label="Coin finish"
            className="flex flex-wrap gap-1.5"
          >
            {COIN_SKINS.map((skinMeta) => {
              const isSelected = coinConfig.skin === skinMeta.id;
              return (
                <button
                  key={skinMeta.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => selectSkin(skinMeta.id)}
                  title={skinMeta.tagline}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-[transform,background-color,border-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] ${
                    isSelected
                      ? 'border-[var(--accent)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-transparent text-[var(--text-secondary)] [@media(hover:hover)_and_(pointer:fine)]:hover:border-[var(--border-strong)] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--bg-surface-elevated)] [@media(hover:hover)_and_(pointer:fine)]:hover:text-[var(--text-primary)]'
                  }`}
                >
                  <CoinSkinSwatch skin={skinMeta.id} />
                  <span>{skinMeta.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Restrained, strictly informational Recent Flips strip */}
      {recentFlips.length > 0 && (
        <div className="mt-4 flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="shrink-0 text-[11px] font-medium tracking-wider uppercase text-[var(--text-secondary)]">
              Recent
            </span>
            <ul
              aria-label="Recent coin flips"
              className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {recentFlips.map((entry, idx) => {
                const isHeads = entry.side === 'heads';
                return (
                  <li
                    key={entry.id}
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                      isHeads
                        ? 'border-[var(--border-strong)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]'
                    }`}
                    style={{
                      opacity: idx === 0 ? 1 : Math.max(0.55, 0.92 - idx * 0.045),
                    }}
                  >
                    {entry.label}
                  </li>
                );
              })}
            </ul>
          </div>

          <button
            type="button"
            onClick={clearCoinHistory}
            aria-label="Clear recent flips"
            className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-[var(--text-secondary)] transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--bg-surface-elevated)] [@media(hover:hover)_and_(pointer:fine)]:hover:text-[var(--text-primary)]"
          >
            <X className="h-3 w-3" aria-hidden="true" />
            <span>Clear</span>
          </button>
        </div>
      )}
    </section>
  );
}
