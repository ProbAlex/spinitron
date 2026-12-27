import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ResolvedSlice,
  SlicePaletteId,
  ThemeId,
  WheelSkinId,
} from '../../core/types';
import { audioEngine, triggerHaptic } from '../../core/audio';
import {
  FlapperPhysics,
  POINTER_ANGLE_RAD,
  countPegCrossings,
  planSpinTrajectory,
  type SpinTrajectory,
} from '../../engine/physics';
import { WheelCanvasRenderer } from '../../engine/wheelCanvas';

export interface SpinCommand {
  id: number;
  winner: ResolvedSlice;
}

export interface WheelCanvasViewProps {
  slices: readonly ResolvedSlice[];
  skin: WheelSkinId;
  themeId: ThemeId;
  paletteId: SlicePaletteId;
  customAccent?: string;
  spinDurationSec: number;
  soundEnabled: boolean;
  soundVolume: number;
  hapticsEnabled: boolean;
  disabled?: boolean;
  isSpinning: boolean;
  spinCommand: SpinCommand | null;
  highlightedSliceId?: string | null;
  mysteryMode?: boolean;
  revealedOptionId?: string | null;
  wheelTitle: string;
  onSpinComplete: (winner: ResolvedSlice, commandId: number) => void;
  onRequestSpin: () => void;
}

function getPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Responsive High-DPI Wheel Canvas wrapper with ResizeObserver, offscreen rotor
 * caching, RAF spin animation synced with procedural peg audio & haptics,
 * damped spring flapper physics, and reduced-motion graceful reveal.
 */
export function WheelCanvasView({
  slices,
  skin,
  themeId,
  paletteId,
  customAccent,
  spinDurationSec,
  soundEnabled,
  soundVolume,
  hapticsEnabled,
  disabled = false,
  isSpinning,
  spinCommand,
  highlightedSliceId = null,
  mysteryMode = false,
  revealedOptionId = null,
  wheelTitle,
  onSpinComplete,
  onRequestSpin,
}: WheelCanvasViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<WheelCanvasRenderer | null>(null);
  const flapperRef = useRef<FlapperPhysics>(new FlapperPhysics());

  const [cssSize, setCssSize] = useState<number>(380);
  const [reducedMotion, setReducedMotion] = useState<boolean>(getPrefersReducedMotion);

  // Live animation refs (never trigger React re-renders per frame)
  const rotationRef = useRef<number>(0);
  const velocityNormRef = useRef<number>(0);
  const spinStateRef = useRef<'idle' | 'spinning' | 'won'>('idle');
  const activeSpinRef = useRef<{
    commandId: number;
    winner: ResolvedSlice;
    trajectory: SpinTrajectory;
    startTimeMs: number;
    prevRotation: number;
    slicesSnapshot: readonly ResolvedSlice[];
    pegAnglesSnapshot: readonly number[];
  } | null>(null);
  const handledCommandIdRef = useRef<number>(0);
  const lastHapticAtRef = useRef<number>(0);
  const highlightStartMsRef = useRef<number | null>(null);
  const rafIdRef = useRef<number | null>(null);

  const activeSlices = useMemo(
    () => slices.filter((s) => s.status === 'active' && s.endAngle > s.startAngle),
    [slices],
  );
  const pegAngles = useMemo(
    () => activeSlices.map((s) => s.startAngle),
    [activeSlices],
  );

  // Keep fresh props accessible inside the RAF loop without restarting animations
  const latestPropsRef = useRef({
    slices,
    pegAngles,
    skin,
    themeId,
    paletteId,
    customAccent,
    soundEnabled,
    soundVolume,
    hapticsEnabled,
    highlightedSliceId,
    mysteryMode,
    revealedOptionId,
    reducedMotion,
    cssSize,
    onSpinComplete,
  });

  latestPropsRef.current = {
    slices,
    pegAngles,
    skin,
    themeId,
    paletteId,
    customAccent,
    soundEnabled,
    soundVolume,
    hapticsEnabled,
    highlightedSliceId,
    mysteryMode,
    revealedOptionId,
    reducedMotion,
    cssSize,
    onSpinComplete,
  };

  // Track when winner highlight started so pulse fades cleanly after 2.6s -> 0fps idle
  useEffect(() => {
    if (highlightedSliceId) {
      highlightStartMsRef.current = performance.now();
    } else {
      highlightStartMsRef.current = null;
    }
  }, [highlightedSliceId]);

  // Watch prefers-reduced-motion media query
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Initialize & dispose offscreen renderer + release canvas backing store on unmount
  useEffect(() => {
    const renderer = new WheelCanvasRenderer();
    rendererRef.current = renderer;
    return () => {
      renderer.dispose();
      rendererRef.current = null;
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    };
  }, []);

  // Responsive ResizeObserver keeping the wheel crisp square
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = (w: number, h: number) => {
      const next = Math.max(180, Math.floor(Math.min(w, h || w)));
      setCssSize((prev) => (Math.abs(prev - next) >= 1 ? next : prev));
    };

    updateSize(el.clientWidth, el.clientHeight);

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        updateSize(entry.contentRect.width, entry.contentRect.height);
      });
      observer.observe(el);
      return () => observer.disconnect();
    }

    const onResize = () => updateSize(el.clientWidth, el.clientHeight);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const drawFrame = useCallback((timeMs: number) => {
    const canvas = canvasRef.current;
    const renderer = rendererRef.current;
    if (!canvas || !renderer) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const p = latestPropsRef.current;
    const active = activeSpinRef.current;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const targetPx = Math.max(1, Math.round(p.cssSize * dpr));
    if (canvas.width !== targetPx || canvas.height !== targetPx) {
      canvas.width = targetPx;
      canvas.height = targetPx;
    }

    // Fade out winner highlight pulse after 2.6 seconds so static skins return to 0fps
    let effectiveHighlightId = p.highlightedSliceId;
    let highlightFade = 1;
    if (effectiveHighlightId && !p.reducedMotion && highlightStartMsRef.current !== null) {
      const elapsed = timeMs - highlightStartMsRef.current;
      if (elapsed >= 2600) {
        effectiveHighlightId = null;
        highlightFade = 0;
      } else if (elapsed > 2000) {
        highlightFade = Math.max(0, 1 - (elapsed - 2000) / 600);
      }
    }

    renderer.render(ctx, p.cssSize, dpr, {
      slices: active ? active.slicesSnapshot : p.slices,
      skin: p.skin,
      themeId: p.themeId,
      paletteId: p.paletteId,
      customAccent: p.customAccent,
      rotationRad: rotationRef.current,
      flapperAngleRad: flapperRef.current.angle,
      timeSec: timeMs / 1000,
      spinState: spinStateRef.current,
      velocityNorm: velocityNormRef.current,
      highlightedSliceId: effectiveHighlightId,
      highlightFade,
      reducedMotion: p.reducedMotion,
      mysteryMode: p.mysteryMode,
      revealedOptionId: p.revealedOptionId,
    });
  }, []);

  // Re-render crisp webfont labels once fonts finish loading
  useEffect(() => {
    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (cancelled) return;
        rendererRef.current?.invalidateCache();
        drawFrame(performance.now());
      });
    }
    return () => {
      cancelled = true;
    };
  }, [drawFrame]);

  const stopLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const ensureLoopRunning = useCallback(() => {
    if (rafIdRef.current !== null) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }

    let lastFrameMs = performance.now();
    let lastIdleDrawMs = 0;

    const loop = (nowMs: number) => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        rafIdRef.current = null;
        return;
      }

      const dtSec = Math.min(Math.max((nowMs - lastFrameMs) / 1000, 0), 0.05);
      lastFrameMs = nowMs;

      const p = latestPropsRef.current;
      const active = activeSpinRef.current;

      if (active) {
        const elapsedSec = (nowMs - active.startTimeMs) / 1000;
        const progress = Math.min(Math.max(elapsedSec / active.trajectory.durationSec, 0), 1);

        const nextRotation = active.trajectory.angleAt(progress);
        const instVelocity = active.trajectory.velocityAt(progress);
        const velNorm = active.trajectory.velocityNormAt(progress);

        rotationRef.current = nextRotation;
        velocityNormRef.current = velNorm;

        // Detect slice boundary peg crossings against the frozen spin snapshot
        const crossings = countPegCrossings(
          active.pegAnglesSnapshot,
          active.prevRotation,
          nextRotation,
          POINTER_ANGLE_RAD,
        );
        active.prevRotation = nextRotation;

        if (crossings > 0 && !p.reducedMotion) {
          flapperRef.current.strike(instVelocity);
          audioEngine.playPegTick(p.skin, velNorm, p.soundEnabled, p.soundVolume);

          if (p.hapticsEnabled && nowMs - lastHapticAtRef.current >= 46) {
            lastHapticAtRef.current = nowMs;
            triggerHaptic(5, true);
          }
        }

        if (progress >= 1) {
          rotationRef.current = active.trajectory.endRotation;
          velocityNormRef.current = 0;
          spinStateRef.current = 'won';
          const completedWinner = active.winner;
          const completedId = active.commandId;
          activeSpinRef.current = null;
          p.onSpinComplete(completedWinner, completedId);
        }
      }

      // Advance spring flapper physics
      const flapperWasActive = !flapperRef.current.isSettled();
      if (flapperWasActive) {
        flapperRef.current.step(dtSec);
      }

      const highlightPulsing =
        !p.reducedMotion &&
        Boolean(p.highlightedSliceId) &&
        highlightStartMsRef.current !== null &&
        nowMs - highlightStartMsRef.current < 2600;

      const isAnimatedSkin =
        !p.reducedMotion &&
        (p.skin === 'marquee-vegas' || p.skin === 'cyber-neon');

      const isHighRateFrame =
        Boolean(activeSpinRef.current) ||
        flapperWasActive ||
        !flapperRef.current.isSettled() ||
        highlightPulsing;

      // Throttle idle ambient skins (marquee-vegas / cyber-neon) to ~24fps (~42ms)
      if (isHighRateFrame || nowMs - lastIdleDrawMs >= 42) {
        lastIdleDrawMs = nowMs;
        drawFrame(nowMs);
      }

      if (isHighRateFrame || isAnimatedSkin) {
        rafIdRef.current = window.requestAnimationFrame(loop);
      } else {
        // Draw one clean final frame if highlight just faded out
        drawFrame(nowMs);
        rafIdRef.current = null;
      }
    };

    rafIdRef.current = window.requestAnimationFrame(loop);
  }, [drawFrame]);

  // Pause ambient RAF when tab is hidden; resume seamlessly when visible
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        stopLoop();
      } else {
        const p = latestPropsRef.current;
        const highlightPulsing =
          !p.reducedMotion &&
          Boolean(p.highlightedSliceId) &&
          highlightStartMsRef.current !== null &&
          performance.now() - highlightStartMsRef.current < 2600;
        const needsLoop =
          Boolean(activeSpinRef.current) ||
          !flapperRef.current.isSettled() ||
          highlightPulsing ||
          (!p.reducedMotion && (p.skin === 'marquee-vegas' || p.skin === 'cyber-neon'));
        drawFrame(performance.now());
        if (needsLoop) {
          ensureLoopRunning();
        }
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [stopLoop, drawFrame, ensureLoopRunning]);

  // Cancel RAF cleanly on unmount
  useEffect(() => {
    return () => {
      stopLoop();
    };
  }, [stopLoop]);

  // Trigger a new spin whenever spinCommand.id advances, or abort cleanly when cleared
  useEffect(() => {
    if (spinCommand === null) {
      if (activeSpinRef.current || !flapperRef.current.isSettled() || velocityNormRef.current !== 0) {
        activeSpinRef.current = null;
        flapperRef.current.reset();
        velocityNormRef.current = 0;
        spinStateRef.current = 'idle';
        drawFrame(performance.now());
      }
      return;
    }

    if (spinCommand.id === handledCommandIdRef.current) return;
    handledCommandIdRef.current = spinCommand.id;

    const trajectory = planSpinTrajectory({
      startRotationRad: rotationRef.current,
      winner: spinCommand.winner,
      durationSec: spinDurationSec,
      pointerAngleRad: POINTER_ANGLE_RAD,
      reducedMotion,
    });

    spinStateRef.current = 'spinning';
    activeSpinRef.current = {
      commandId: spinCommand.id,
      winner: spinCommand.winner,
      trajectory,
      startTimeMs: performance.now(),
      prevRotation: rotationRef.current,
      slicesSnapshot: latestPropsRef.current.slices,
      pegAnglesSnapshot: latestPropsRef.current.pegAngles,
    };

    ensureLoopRunning();
  }, [spinCommand, spinDurationSec, reducedMotion, ensureLoopRunning, drawFrame]);

  // Reset won glow state when highlight clears while idle
  useEffect(() => {
    if (!isSpinning && !highlightedSliceId && !activeSpinRef.current) {
      spinStateRef.current = 'idle';
    }
  }, [isSpinning, highlightedSliceId]);

  // Re-render immediately whenever visual inputs change
  useEffect(() => {
    const now = performance.now();
    drawFrame(now);
    const highlightPulsing =
      !reducedMotion &&
      Boolean(highlightedSliceId) &&
      highlightStartMsRef.current !== null &&
      now - highlightStartMsRef.current < 2600;
    const needsAmbient =
      !reducedMotion &&
      (skin === 'marquee-vegas' || skin === 'cyber-neon' || highlightPulsing);
    if (needsAmbient || activeSpinRef.current) {
      ensureLoopRunning();
    }
  }, [
    slices,
    skin,
    themeId,
    paletteId,
    customAccent,
    cssSize,
    highlightedSliceId,
    mysteryMode,
    revealedOptionId,
    reducedMotion,
    drawFrame,
    ensureLoopRunning,
  ]);

  const handleCanvasClick = () => {
    if (disabled || isSpinning || activeSlices.length === 0) return;
    onRequestSpin();
  };

  return (
    <div
      ref={containerRef}
      className="relative mx-auto aspect-square w-full max-w-[min(520px,56svh)] select-none"
    >
      <canvas
        ref={canvasRef}
        onClick={handleCanvasClick}
        role="img"
        aria-label={
          mysteryMode
            ? `${wheelTitle} mystery wheel with ${activeSlices.length} hidden slice${activeSlices.length === 1 ? '' : 's'}`
            : `${wheelTitle} wheel with ${activeSlices.length} active option${activeSlices.length === 1 ? '' : 's'}`
        }
        style={{ width: cssSize, height: cssSize }}
        className={`mx-auto block rounded-full ${
          disabled || isSpinning || activeSlices.length === 0
            ? 'cursor-default'
            : 'cursor-pointer'
        }`}
      />
    </div>
  );
}
