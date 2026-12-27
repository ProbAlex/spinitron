import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  ChevronRight,
  CircleDot,
  Clock,
  CornerUpLeft,
  EyeOff,
  Flame,
  GitBranch,
  History,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  ResolvedSlice,
  SpinHistoryStep,
  Wheel,
} from '../../core/types';
import {
  computeLeafOdds,
  formatPercentage,
  pickWeightedSlice,
  resolveDisplaySlices,
  resolveWheelSlices,
} from '../../core/probability';
import { WHEEL_SKINS } from '../../core/themes';
import { audioEngine, triggerHaptic } from '../../core/audio';
import { useSpinitronStore } from '../../store/useSpinitronStore';
import { ConfettiOverlay } from './ConfettiOverlay';
import { WinnerBanner, type WinnerBannerData } from './WinnerBanner';
import { WheelCanvasView, type SpinCommand } from './WheelCanvasView';

export interface WheelStageProps {
  readOnly?: boolean;
  readOnlyWheelIds?: string[];
  overrideWheels?: Record<string, Wheel>;
  rootWheelId?: string;
  onOpenOptions?: () => void;
  onOpenLeafOdds?: () => void;
  onOpenHistory?: () => void;
  /** Kept optional for backwards caller compatibility; SharedWheelView renders Save Copy in its header. */
  onCloneShared?: () => void;
  onSessionDisabledChange?: (map: Record<string, string[]>) => void;
}

interface PendingManualCascade {
  optionId: string;
  optionLabel: string;
  targetWheelId: string;
  targetWheelTitle: string;
  sourceWheelId: string;
  sourceWheelTitle: string;
}

function getPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Primary interactive Spin Stage supporting single wheels, multi-level linked
 * sub-wheel cascades (automatic or manual CTA), breadcrumb trail navigation,
 * keyboard Space spinning, ARIA live winner announcements, and read-only shared
 * wheel viewing.
 */
export function WheelStage({
  readOnly = false,
  readOnlyWheelIds,
  overrideWheels,
  rootWheelId,
  onOpenOptions,
  onOpenLeafOdds,
  onOpenHistory,
  onSessionDisabledChange,
}: WheelStageProps) {
  // Narrow Zustand selectors to prevent unnecessary re-renders on unrelated workspace edits
  const storeWheels = useSpinitronStore((s) => s.workspace.wheels);
  const activeWheelId = useSpinitronStore((s) => s.workspace.activeWheelId);
  const theme = useSpinitronStore((s) => s.workspace.preferences.theme);
  const defaultWheelSkin = useSpinitronStore((s) => s.workspace.preferences.defaultWheelSkin);
  const defaultPalette = useSpinitronStore((s) => s.workspace.preferences.defaultPalette);
  const soundEnabled = useSpinitronStore((s) => s.workspace.preferences.soundEnabled);
  const soundVolume = useSpinitronStore((s) => s.workspace.preferences.soundVolume);
  const hapticsEnabled = useSpinitronStore((s) => s.workspace.preferences.hapticsEnabled);
  const celebrationEffects = useSpinitronStore((s) => s.workspace.preferences.celebrationEffects);
  const autoCascadeSubWheels = useSpinitronStore(
    (s) => s.workspace.preferences.autoCascadeSubWheels,
  );
  const updateOption = useSpinitronStore((s) => s.updateOption);
  const enableAllOptions = useSpinitronStore((s) => s.enableAllOptions);
  const recordWheelSpin = useSpinitronStore((s) => s.recordWheelSpin);
  const pushToast = useSpinitronStore((s) => s.pushToast);
  const setWheelSpinning = useSpinitronStore((s) => s.setWheelSpinning);

  const effectiveRootWheelId = rootWheelId ?? activeWheelId;

  // Temporary local disabled options when in read-only / shared viewer mode
  const [sessionDisabledByWheel, setSessionDisabledByWheel] = useState<
    Record<string, string[]>
  >({});

  // Multi-level cascade navigation stack
  const [cascadePath, setCascadePath] = useState<SpinHistoryStep[]>([]);
  const [currentWheelId, setCurrentWheelId] = useState<string>(effectiveRootWheelId);

  // Spin lifecycle state
  const [isSpinning, setIsSpinning] = useState(false);
  const [spinCommand, setSpinCommand] = useState<SpinCommand | null>(null);
  const [highlightedSliceId, setHighlightedSliceId] = useState<string | null>(null);
  const [revealedOptionId, setRevealedOptionId] = useState<string | null>(null);
  const [cascadeBannerLabel, setCascadeBannerLabel] = useState<string | null>(null);
  const [pendingManualCascade, setPendingManualCascade] =
    useState<PendingManualCascade | null>(null);
  const [winnerBanner, setWinnerBanner] = useState<WinnerBannerData | null>(null);
  const [confettiTriggerId, setConfettiTriggerId] = useState(0);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const commandCounterRef = useRef(0);
  const cascadeTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const clearCascadeTimer = useCallback(() => {
    if (cascadeTimerRef.current !== null) {
      window.clearTimeout(cascadeTimerRef.current);
      cascadeTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearCascadeTimer();
      setWheelSpinning(false);
    };
  }, [clearCascadeTimer, setWheelSpinning]);

  // Keep global wheelSpinning flag synced with active spin or pending auto-cascade
  useEffect(() => {
    setWheelSpinning(isSpinning || cascadeBannerLabel !== null);
  }, [isSpinning, cascadeBannerLabel, setWheelSpinning]);

  // Notify parent (e.g. SharedWheelView LeafOddsDrawer) when session-disabled options change
  useEffect(() => {
    onSessionDisabledChange?.(sessionDisabledByWheel);
  }, [sessionDisabledByWheel, onSessionDisabledChange]);

  // Abort active spin & reset navigation cleanly whenever root wheel changes
  useEffect(() => {
    commandCounterRef.current += 1;
    clearCascadeTimer();
    setSpinCommand(null);
    setCascadePath([]);
    setCurrentWheelId(effectiveRootWheelId);
    setIsSpinning(false);
    setHighlightedSliceId(null);
    setRevealedOptionId(null);
    setCascadeBannerLabel(null);
    setPendingManualCascade(null);
    setWinnerBanner(null);
    setSessionDisabledByWheel({});
  }, [effectiveRootWheelId, clearCascadeTimer]);

  const isWheelReadOnly = useCallback(
    (wheelId: string): boolean => {
      if (readOnly || overrideWheels) return true;
      return Boolean(readOnlyWheelIds && readOnlyWheelIds.includes(wheelId));
    },
    [readOnly, overrideWheels, readOnlyWheelIds],
  );

  // Apply session-level temporary disables in read-only mode so Remove & Spin Again works seamlessly
  const effectiveWheels = useMemo<Record<string, Wheel>>(() => {
    const source = overrideWheels ?? storeWheels;
    const disabledEntries = Object.entries(sessionDisabledByWheel);
    if (disabledEntries.length === 0) return source;

    const patched: Record<string, Wheel> = { ...source };
    for (const [wId, optIds] of disabledEntries) {
      const w = patched[wId];
      if (!w || optIds.length === 0) continue;
      const hidden = new Set(optIds);
      patched[wId] = {
        ...w,
        options: w.options.map((o) =>
          hidden.has(o.id) ? { ...o, enabled: false } : o,
        ),
      };
    }
    return patched;
  }, [overrideWheels, storeWheels, sessionDisabledByWheel]);

  // Keep fresh refs so auto-cascade timers never read stale wheels or path closures
  const effectiveWheelsRef = useRef(effectiveWheels);
  effectiveWheelsRef.current = effectiveWheels;
  const cascadePathRef = useRef(cascadePath);
  cascadePathRef.current = cascadePath;

  const ancestorWheelIds = useMemo(
    () => new Set(cascadePath.map((s) => s.wheelId)),
    [cascadePath],
  );

  const currentWheel =
    effectiveWheels[currentWheelId] ?? effectiveWheels[effectiveRootWheelId];
  const rootWheel = effectiveWheels[effectiveRootWheelId];

  const slices = useMemo(
    () =>
      currentWheel
        ? resolveWheelSlices(currentWheel.id, effectiveWheels, ancestorWheelIds)
        : [],
    [currentWheel, effectiveWheels, ancestorWheelIds],
  );

  const activeSlices = useMemo(
    () => slices.filter((s) => s.status === 'active' && s.effectiveWeight > 0),
    [slices],
  );

  const displaySlices = useMemo(
    () =>
      currentWheel
        ? resolveDisplaySlices(currentWheel.id, effectiveWheels, ancestorWheelIds)
        : [],
    [currentWheel, effectiveWheels, ancestorWheelIds],
  );

  const activeDisplaySlices = useMemo(
    () => displaySlices.filter((s) => s.status === 'active' && s.effectiveWeight > 0),
    [displaySlices],
  );

  const leafOdds = useMemo(
    () =>
      rootWheel ? computeLeafOdds(rootWheel.id, effectiveWheels) : [],
    [rootWheel, effectiveWheels],
  );

  const activeSkin = currentWheel?.skin ?? defaultWheelSkin;
  const activePalette = currentWheel?.paletteId ?? defaultPalette;
  const activeSkinMeta = useMemo(
    () => WHEEL_SKINS.find((s) => s.id === activeSkin) ?? WHEEL_SKINS[0],
    [activeSkin],
  );

  // Trigger a spin on a specific wheelId using freshly resolved cycle-safe slices
  const triggerSpinOnWheel = useCallback(
    (
      targetWheelId: string,
      wheelsMap: Record<string, Wheel>,
      ancestors?: ReadonlySet<string>,
    ) => {
      const targetSlices = resolveDisplaySlices(targetWheelId, wheelsMap, ancestors);
      const winner = pickWeightedSlice(targetSlices);
      if (!winner) {
        setIsSpinning(false);
        return false;
      }

      audioEngine.unlock();
      clearCascadeTimer();
      setWinnerBanner(null);
      setPendingManualCascade(null);
      setCascadeBannerLabel(null);
      setHighlightedSliceId(null);
      setRevealedOptionId(null);

      commandCounterRef.current += 1;
      setIsSpinning(true);
      setSpinCommand({
        id: commandCounterRef.current,
        winner,
      });
      return true;
    },
    [clearCascadeTimer],
  );

  const handleSpinClick = useCallback(() => {
    if (!currentWheel || isSpinning || cascadeBannerLabel !== null) return;
    if (activeSlices.length === 0) return;
    triggerSpinOnWheel(currentWheel.id, effectiveWheels, ancestorWheelIds);
  }, [
    currentWheel,
    isSpinning,
    cascadeBannerLabel,
    activeSlices.length,
    triggerSpinOnWheel,
    effectiveWheels,
    ancestorWheelIds,
  ]);

  // Navigate back to root or a specific step in the breadcrumb trail
  const handleJumpToRoot = useCallback(() => {
    if (isSpinning) return;
    clearCascadeTimer();
    setCascadePath([]);
    setCurrentWheelId(effectiveRootWheelId);
    setHighlightedSliceId(null);
    setCascadeBannerLabel(null);
    setPendingManualCascade(null);
    setWinnerBanner(null);
  }, [isSpinning, clearCascadeTimer, effectiveRootWheelId]);

  const handleJumpToStep = useCallback(
    (stepIndex: number) => {
      if (isSpinning) return;
      const target = cascadePath[stepIndex];
      if (!target) return;
      clearCascadeTimer();
      setCascadePath((prev) => prev.slice(0, stepIndex));
      setCurrentWheelId(target.wheelId);
      setHighlightedSliceId(null);
      setCascadeBannerLabel(null);
      setPendingManualCascade(null);
      setWinnerBanner(null);
    },
    [isSpinning, cascadePath, clearCascadeTimer],
  );

  // Descend into a linked sub-wheel and spin it immediately (reads fresh wheels ref & validates active slices first)
  const descendAndSpin = useCallback(
    (
      sourceWheelId: string,
      sourceWheelTitle: string,
      optionId: string,
      optionLabel: string,
      targetWheelId: string,
    ) => {
      if (!mountedRef.current) return;

      const latestWheels = effectiveWheelsRef.current;
      const nextAncestors = new Set<string>([
        ...cascadePathRef.current.map((s) => s.wheelId),
        sourceWheelId,
      ]);

      const targetSlices = resolveWheelSlices(
        targetWheelId,
        latestWheels,
        nextAncestors,
      );
      const hasActiveTarget = targetSlices.some(
        (s) => s.status === 'active' && s.effectiveWeight > 0,
      );

      if (!latestWheels[targetWheelId] || !hasActiveTarget) {
        setPendingManualCascade(null);
        setCascadeBannerLabel(null);
        setIsSpinning(false);
        return;
      }

      const step: SpinHistoryStep = {
        wheelId: sourceWheelId,
        wheelTitle: sourceWheelTitle,
        optionId,
        optionLabel,
        kind: 'wheel',
      };
      setCascadePath((prev) => [...prev, step]);
      setCurrentWheelId(targetWheelId);
      setPendingManualCascade(null);
      setCascadeBannerLabel(null);
      setHighlightedSliceId(null);

      // Kick off spin on the newly entered sub-wheel with cycle-safe ancestor set
      triggerSpinOnWheel(targetWheelId, latestWheels, nextAncestors);
    },
    [triggerSpinOnWheel],
  );

  // Called when WheelCanvasView finishes a spin trajectory
  const handleSpinComplete = useCallback(
    (winner: ResolvedSlice, commandId: number) => {
      if (!mountedRef.current || commandId !== commandCounterRef.current) return;
      if (!currentWheel) {
        setIsSpinning(false);
        return;
      }

      setIsSpinning(false);
      setHighlightedSliceId(winner.pocketKey ?? winner.option.id);
      setRevealedOptionId(winner.option.id);

      const winPercentage = winner.logicalPercentage ?? winner.percentage;

      // Elimination Mode ("Last One Standing"): knock out each landed option until 1 survivor remains
      if (currentWheel.eliminationMode && activeSlices.length > 1) {
        if (isWheelReadOnly(currentWheel.id)) {
          setSessionDisabledByWheel((prev) => ({
            ...prev,
            [currentWheel.id]: [...(prev[currentWheel.id] ?? []), winner.option.id],
          }));
        } else {
          updateOption(
            currentWheel.id,
            winner.option.id,
            { enabled: false },
            { recordUndo: true },
          );
          recordWheelSpin(currentWheel.id, {
            optionId: winner.option.id,
            optionLabel: winner.option.label,
            eliminated: true,
          });
        }

        const remaining = activeSlices.filter((s) => s.option.id !== winner.option.id);
        const breadcrumbs = [
          ...cascadePath.map((s) => s.wheelTitle),
          currentWheel.title,
        ];

        if (remaining.length === 1) {
          const champion = remaining[0]!;
          setRevealedOptionId(champion.option.id);
          audioEngine.playWinnerChime(soundEnabled, soundVolume);
          triggerHaptic([16, 45, 28], hapticsEnabled);
          setConfettiTriggerId((c) => c + 1);

          if (!isWheelReadOnly(currentWheel.id)) {
            recordWheelSpin(currentWheel.id, {
              optionId: champion.option.id,
              optionLabel: champion.option.label,
            });
          }

          setLiveAnnouncement(
            `Eliminated ${winner.option.label}. Last one standing: ${champion.option.label}.`,
          );
          setWinnerBanner({
            optionId: champion.option.id,
            optionLabel: champion.option.label,
            wheelId: currentWheel.id,
            wheelTitle: currentWheel.title,
            breadcrumbs,
            localPercentage: winPercentage,
            localOutcomeCount: currentWheel.options.length,
            mode: 'survivor',
            eliminatedLabel: winner.option.label,
          });
          return;
        }

        audioEngine.playCascadeWhoosh(soundEnabled, soundVolume);
        triggerHaptic([14, 34], hapticsEnabled);
        setLiveAnnouncement(
          `Eliminated ${winner.option.label}. ${remaining.length} contenders remaining.`,
        );
        setWinnerBanner({
          optionId: winner.option.id,
          optionLabel: winner.option.label,
          wheelId: currentWheel.id,
          wheelTitle: currentWheel.title,
          breadcrumbs,
          localPercentage: winPercentage,
          localOutcomeCount: activeSlices.length,
          mode: 'eliminated',
          remainingSurvivors: remaining.length,
        });
        return;
      }

      // Check if winner is a valid, non-cyclic, non-empty linked sub-wheel
      if (winner.option.kind === 'wheel' && winner.option.linkedWheelId) {
        const targetId = winner.option.linkedWheelId;
        const targetWheel = effectiveWheels[targetId];
        const visitedWheelIds = new Set<string>([
          ...cascadePath.map((s) => s.wheelId),
          currentWheel.id,
        ]);

        const targetActiveCount = targetWheel
          ? resolveWheelSlices(targetId, effectiveWheels, visitedWheelIds).filter(
              (s) => s.status === 'active' && s.effectiveWeight > 0,
            ).length
          : 0;

        if (targetWheel && !visitedWheelIds.has(targetId) && targetActiveCount > 0) {
          if (autoCascadeSubWheels) {
            setCascadeBannerLabel(winner.option.label);
            setLiveAnnouncement(
              `Landed on ${winner.option.label}. Descending into ${targetWheel.title}.`,
            );
            audioEngine.playCascadeWhoosh(soundEnabled, soundVolume);
            triggerHaptic([12, 42, 16], hapticsEnabled);

            const delayMs = getPrefersReducedMotion() ? 360 : 880;
            clearCascadeTimer();
            cascadeTimerRef.current = window.setTimeout(() => {
              cascadeTimerRef.current = null;
              descendAndSpin(
                currentWheel.id,
                currentWheel.title,
                winner.option.id,
                winner.option.label,
                targetId,
              );
            }, delayMs);
            return;
          }

          // Manual sub-wheel cascade CTA
          audioEngine.playCascadeWhoosh(soundEnabled, soundVolume);
          triggerHaptic([10, 35], hapticsEnabled);
          setLiveAnnouncement(
            `Landed on ${winner.option.label}. Press Spin ${winner.option.label} to continue.`,
          );
          setPendingManualCascade({
            optionId: winner.option.id,
            optionLabel: winner.option.label,
            targetWheelId: targetId,
            targetWheelTitle: targetWheel.title,
            sourceWheelId: currentWheel.id,
            sourceWheelTitle: currentWheel.title,
          });
          return;
        }
      }

      // Final leaf decision reached!
      audioEngine.playWinnerChime(soundEnabled, soundVolume);
      triggerHaptic([16, 45, 28], hapticsEnabled);
      setConfettiTriggerId((c) => c + 1);

      const breadcrumbs = [
        ...cascadePath.map((s) => s.wheelTitle),
        currentWheel.title,
      ];

      // Find exact end-to-end odds when reached via cascade (key format: wheelId:optionId joined by /)
      let endToEndPercentage: number | undefined;
      let totalLeafCount: number | undefined;
      if (cascadePath.length > 0 && leafOdds.length > 0) {
        const matchKey = [
          ...cascadePath.map((s) => `${s.wheelId}:${s.optionId}`),
          `${currentWheel.id}:${winner.option.id}`,
        ].join('/');
        const matched = leafOdds.find((entry) => entry.key === matchKey);
        if (matched) {
          endToEndPercentage = matched.percentage;
          totalLeafCount = leafOdds.length;
        }
      }

      // Respect wheel's automatic removeWinnerAfterSpin setting (if >1 active option remains)
      let autoRemoved = false;
      if (currentWheel.removeWinnerAfterSpin && activeSlices.length > 1) {
        if (isWheelReadOnly(currentWheel.id)) {
          setSessionDisabledByWheel((prev) => ({
            ...prev,
            [currentWheel.id]: [
              ...(prev[currentWheel.id] ?? []),
              winner.option.id,
            ],
          }));
        } else {
          updateOption(
            currentWheel.id,
            winner.option.id,
            { enabled: false },
            { recordUndo: true },
          );
        }
        autoRemoved = true;
      }

      // Record spin history on the landed wheel (and root wheel if arrived via sub-wheel cascade)
      if (!isWheelReadOnly(currentWheel.id)) {
        recordWheelSpin(currentWheel.id, {
          optionId: winner.option.id,
          optionLabel: winner.option.label,
        });
        if (
          cascadePath.length > 0 &&
          rootWheel &&
          rootWheel.id !== currentWheel.id &&
          !isWheelReadOnly(rootWheel.id)
        ) {
          recordWheelSpin(rootWheel.id, {
            optionId: cascadePath[0]!.optionId,
            optionLabel: winner.option.label,
            pathLabels: [...cascadePath.map((s) => s.optionLabel), winner.option.label],
          });
        }
      }

      const oddsText =
        endToEndPercentage !== undefined
          ? `${formatPercentage(endToEndPercentage)} overall odds`
          : `${formatPercentage(winPercentage)} odds`;

      setLiveAnnouncement(`Selected outcome: ${winner.option.label}. ${oddsText}.`);

      setWinnerBanner({
        optionId: winner.option.id,
        optionLabel: winner.option.label,
        wheelId: currentWheel.id,
        wheelTitle: currentWheel.title,
        breadcrumbs,
        localPercentage: winPercentage,
        localOutcomeCount: activeSlices.length,
        endToEndPercentage,
        totalLeafCount,
        autoRemoved,
        mode: 'standard',
      });
    },
    [
      currentWheel,
      rootWheel,
      effectiveWheels,
      cascadePath,
      autoCascadeSubWheels,
      soundEnabled,
      soundVolume,
      hapticsEnabled,
      clearCascadeTimer,
      descendAndSpin,
      leafOdds,
      activeSlices,
      isWheelReadOnly,
      updateOption,
      recordWheelSpin,
    ],
  );

  // WinnerBanner action: Spin Again (returns to root if cascaded; patches out just-eliminated slice cleanly)
  const handleSpinAgainFromBanner = useCallback(() => {
    const prevBanner = winnerBanner;
    setWinnerBanner(null);

    if (prevBanner?.mode === 'eliminated' && currentWheel) {
      const patchedWheels: Record<string, Wheel> = {
        ...effectiveWheels,
        [currentWheel.id]: {
          ...currentWheel,
          options: currentWheel.options.map((o) =>
            o.id === prevBanner.optionId ? { ...o, enabled: false } : o,
          ),
        },
      };
      triggerSpinOnWheel(currentWheel.id, patchedWheels, ancestorWheelIds);
      return;
    }

    if (cascadePath.length > 0 && rootWheel) {
      setCascadePath([]);
      setCurrentWheelId(rootWheel.id);
      triggerSpinOnWheel(rootWheel.id, effectiveWheels);
    } else if (currentWheel) {
      triggerSpinOnWheel(currentWheel.id, effectiveWheels, ancestorWheelIds);
    }
  }, [
    winnerBanner,
    cascadePath.length,
    rootWheel,
    currentWheel,
    effectiveWheels,
    ancestorWheelIds,
    triggerSpinOnWheel,
  ]);

  // WinnerBanner action: Temporarily disable winning option & re-spin
  const handleRemoveAndSpinAgain = useCallback(() => {
    if (!winnerBanner) return;
    const { wheelId, optionId, optionLabel } = winnerBanner;

    // Build an immediately patched wheels map for the instant re-spin
    const patchedWheels: Record<string, Wheel> = { ...effectiveWheels };
    const targetWheel = patchedWheels[wheelId];
    if (targetWheel) {
      patchedWheels[wheelId] = {
        ...targetWheel,
        options: targetWheel.options.map((o) =>
          o.id === optionId ? { ...o, enabled: false } : o,
        ),
      };
    }

    if (isWheelReadOnly(wheelId)) {
      setSessionDisabledByWheel((prev) => ({
        ...prev,
        [wheelId]: [...(prev[wheelId] ?? []), optionId],
      }));
    } else {
      updateOption(wheelId, optionId, { enabled: false }, { recordUndo: true });
      pushToast(`Disabled "${optionLabel}" for now`, {
        variant: 'default',
        canUndo: true,
      });
    }

    setWinnerBanner(null);

    // Re-spin the current wheel if it still has active options; otherwise fall back to root
    const remainingLocal = resolveWheelSlices(
      wheelId,
      patchedWheels,
      ancestorWheelIds,
    ).filter((s) => s.status === 'active' && s.effectiveWeight > 0);

    if (remainingLocal.length > 0) {
      triggerSpinOnWheel(wheelId, patchedWheels, ancestorWheelIds);
    } else if (rootWheel) {
      setCascadePath([]);
      setCurrentWheelId(rootWheel.id);
      triggerSpinOnWheel(rootWheel.id, patchedWheels);
    }
  }, [
    winnerBanner,
    effectiveWheels,
    isWheelReadOnly,
    updateOption,
    pushToast,
    ancestorWheelIds,
    triggerSpinOnWheel,
    rootWheel,
  ]);

  // Restore any temporarily disabled options on the current wheel (helpful in Elimination & empty state)
  const handleRestoreDisabledOptions = useCallback(() => {
    if (!currentWheel) return;
    setWinnerBanner(null);
    setHighlightedSliceId(null);
    setRevealedOptionId(null);
    if (isWheelReadOnly(currentWheel.id)) {
      setSessionDisabledByWheel((prev) => {
        const next = { ...prev };
        delete next[currentWheel.id];
        return next;
      });
      return;
    }
    enableAllOptions(currentWheel.id);
    pushToast('Restored all options on this wheel', { variant: 'success', canUndo: true });
  }, [currentWheel, isWheelReadOnly, enableAllOptions, pushToast]);

  // Global keyboard Space shortcut to spin (safely ignores inputs, buttons, and any open modal dialog)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }
      if (winnerBanner) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) {
        return;
      }

      const activeEl = document.activeElement;
      if (activeEl instanceof HTMLElement) {
        const tag = activeEl.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          tag === 'BUTTON' ||
          tag === 'A' ||
          activeEl.isContentEditable ||
          activeEl.closest('[role="dialog"]')
        ) {
          return;
        }
      }

      if (pendingManualCascade) {
        e.preventDefault();
        descendAndSpin(
          pendingManualCascade.sourceWheelId,
          pendingManualCascade.sourceWheelTitle,
          pendingManualCascade.optionId,
          pendingManualCascade.optionLabel,
          pendingManualCascade.targetWheelId,
        );
        return;
      }

      if (!isSpinning && cascadeBannerLabel === null && activeSlices.length > 0) {
        e.preventDefault();
        handleSpinClick();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    winnerBanner,
    pendingManualCascade,
    descendAndSpin,
    isSpinning,
    cascadeBannerLabel,
    activeSlices.length,
    handleSpinClick,
  ]);

  if (!currentWheel) {
    return (
      <div
        className="flex min-h-[360px] flex-col items-center justify-center rounded-2xl border p-8 text-center"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-secondary)',
        }}
      >
        <p className="text-sm">No wheel selected.</p>
      </div>
    );
  }

  const disabledOptionsCount = currentWheel.options.filter((o) => !o.enabled).length;
  const hasDisabledOptions = disabledOptionsCount > 0;
  const cooledDownCount = slices.filter((s) => s.status === 'cooldown').length;
  const canRemoveWinner = winnerBanner !== null && leafOdds.length > 1;
  const isBusy = isSpinning || cascadeBannerLabel !== null;
  const showMobileOptionsBtn = Boolean(onOpenOptions && !isWheelReadOnly(currentWheel.id));
  const weightModeLabel = currentWheel.rouletteStyle
    ? `True Roulette · ${activeDisplaySlices.length} pockets`
    : currentWheel.staggerRepeat && currentWheel.staggerRepeat >= 2
      ? `Staggered ${currentWheel.staggerRepeat}x · ${activeDisplaySlices.length} pockets`
      : currentWheel.eliminationMode
        ? `Elimination · ${activeSlices.length} left`
        : currentWheel.autoNormalize
          ? 'Auto-Normalized'
          : 'Custom Weights';

  return (
    <section
      aria-label="Wheel spin stage"
      className="relative flex w-full flex-col items-center gap-3.5 px-2 py-2 sm:gap-4 sm:px-4"
    >
      {/* Screen-reader live region announcing spin results & cascades */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Confetti celebration canvas overlay */}
      <ConfettiOverlay
        triggerId={confettiTriggerId}
        themeId={theme}
        enabled={celebrationEffects}
        accentOverride={currentWheel.customAccent}
      />

      {/* Sub-wheel Cascade Breadcrumb Bar (visible whenever inside a nested wheel) */}
      {cascadePath.length > 0 && (
        <div
          className="flex w-full max-w-xl flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs shadow-sm"
          style={{
            backgroundColor: 'var(--bg-surface-elevated)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <nav
            aria-label="Sub-wheel navigation trail"
            className="flex min-w-0 flex-wrap items-center gap-1"
          >
            {cascadePath.map((step, idx) => (
              <span
                key={`${step.wheelId}-${idx}`}
                className="inline-flex items-center gap-1"
              >
                {idx > 0 && (
                  <ChevronRight
                    className="h-3.5 w-3.5 shrink-0 opacity-60"
                    style={{ color: 'var(--text-muted)' }}
                    aria-hidden="true"
                  />
                )}
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleJumpToStep(idx)}
                  className="max-w-[140px] truncate rounded px-1.5 py-0.5 font-medium transition-[background-color,color] duration-150 hover:bg-[var(--bg-surface-hover)] disabled:opacity-50"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {step.wheelTitle}
                </button>
              </span>
            ))}
            <ChevronRight
              className="h-3.5 w-3.5 shrink-0 opacity-60"
              style={{ color: 'var(--text-muted)' }}
              aria-hidden="true"
            />
            <span
              className="max-w-[170px] truncate px-1 font-semibold"
              style={{ color: 'var(--text-primary)' }}
            >
              {currentWheel.title}
            </span>
          </nav>

          <button
            type="button"
            disabled={isBusy}
            onClick={handleJumpToRoot}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-[transform,background-color,border-color] duration-150 hover:bg-[var(--bg-surface-hover)] active:scale-[0.97] disabled:opacity-50"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <CornerUpLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Root</span>
          </button>
        </div>
      )}

      {/* Compact Wheel Status Chip (title already lives in WheelSwitcherBar / SharedWheelView header) */}
      <div
        className="inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full border px-3 py-1 text-xs"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-secondary)',
        }}
      >
        <CircleDot
          className="h-3 w-3 shrink-0"
          style={{ color: 'var(--accent-ink)' }}
          aria-hidden="true"
        />
        <span className="font-medium">{weightModeLabel}</span>
        {currentWheel.eliminationMode &&
          Boolean(currentWheel.rouletteStyle || (currentWheel.staggerRepeat && currentWheel.staggerRepeat >= 2)) && (
            <>
              <span aria-hidden="true" style={{ color: 'var(--text-muted)' }}>
                ·
              </span>
              <span className="inline-flex items-center gap-1 font-medium" style={{ color: 'var(--accent-ink)' }}>
                <Flame className="h-3 w-3 shrink-0" aria-hidden="true" />
                Elimination
              </span>
            </>
          )}
        {currentWheel.mysteryMode && (
          <>
            <span aria-hidden="true" style={{ color: 'var(--text-muted)' }}>
              ·
            </span>
            <span className="inline-flex items-center gap-1 font-medium" style={{ color: 'var(--accent-ink)' }}>
              <EyeOff className="h-3 w-3 shrink-0" aria-hidden="true" />
              Mystery
            </span>
          </>
        )}
        {cooledDownCount > 0 && (
          <>
            <span aria-hidden="true" style={{ color: 'var(--text-muted)' }}>
              ·
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
              {cooledDownCount} on cooldown
            </span>
          </>
        )}
        <span aria-hidden="true" style={{ color: 'var(--text-muted)' }}>
          ·
        </span>
        <span className="tabular-nums">
          {activeSlices.length} outcome{activeSlices.length === 1 ? '' : 's'}
        </span>
        {leafOdds.length > activeSlices.length && (
          <>
            <span aria-hidden="true" style={{ color: 'var(--text-muted)' }}>
              ·
            </span>
            <span className="tabular-nums">{leafOdds.length} total</span>
          </>
        )}
        {activeSkinMeta && (
          <>
            <span aria-hidden="true" style={{ color: 'var(--text-muted)' }}>
              ·
            </span>
            <span style={{ color: 'var(--text-muted)' }}>{activeSkinMeta.name}</span>
          </>
        )}
      </div>

      {/* Wheel Canvas Container + Floating Cascade Pill / Empty Overlay */}
      <div className="relative flex w-full max-w-[540px] flex-col items-center justify-center">
        <WheelCanvasView
          slices={displaySlices}
          skin={activeSkin}
          themeId={theme}
          paletteId={activePalette}
          customAccent={currentWheel.customAccent}
          spinDurationSec={currentWheel.spinDurationSec}
          soundEnabled={soundEnabled}
          soundVolume={soundVolume}
          hapticsEnabled={hapticsEnabled}
          disabled={cascadeBannerLabel !== null || pendingManualCascade !== null}
          isSpinning={isSpinning}
          spinCommand={spinCommand}
          highlightedSliceId={highlightedSliceId}
          mysteryMode={Boolean(currentWheel.mysteryMode)}
          revealedOptionId={revealedOptionId}
          wheelTitle={currentWheel.title}
          onSpinComplete={handleSpinComplete}
          onRequestSpin={handleSpinClick}
        />

        {/* Auto-Cascade Descending Toast Pill */}
        {cascadeBannerLabel && (
          <div
            role="status"
            className="pointer-events-none absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2"
          >
            <div
              className="flex items-center gap-2.5 rounded-full border px-5 py-2.5 text-sm font-semibold shadow-2xl backdrop-blur-md transition-[transform,opacity] duration-200"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
                boxShadow: '0 16px 40px -10px rgba(0,0,0,0.65)',
              }}
            >
              <GitBranch
                className="h-4 w-4 shrink-0"
                style={{ color: 'var(--accent)' }}
                aria-hidden="true"
              />
              <span>Descending into {cascadeBannerLabel}…</span>
            </div>
          </div>
        )}

        {/* Empty Wheel Helpful State Overlay */}
        {activeSlices.length === 0 && (
          <div className="absolute inset-0 z-20 flex items-center justify-center p-6">
            <div
              className="w-full max-w-xs rounded-2xl border p-5 text-center shadow-xl backdrop-blur-sm"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <p
                className="text-sm font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                Add at least one active option to spin
              </p>
              <p
                className="mt-1.5 text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                {hasDisabledOptions
                  ? 'All options on this wheel are currently disabled.'
                  : 'This wheel has no active options yet.'}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {hasDisabledOptions && (
                  <button
                    type="button"
                    onClick={handleRestoreDisabledOptions}
                    className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-[transform,background-color] duration-150 active:scale-[0.97]"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--text-on-accent)',
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Re-enable Options</span>
                  </button>
                )}
                {onOpenOptions && !isWheelReadOnly(currentWheel.id) && (
                  <button
                    type="button"
                    onClick={onOpenOptions}
                    className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-[transform,background-color] duration-150 hover:bg-[var(--bg-surface-hover)] active:scale-[0.97]"
                    style={{
                      backgroundColor: 'var(--bg-surface-elevated)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit Options</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Manual Sub-Wheel Cascade Inline CTA (when autoCascadeSubWheels is OFF) */}
      {pendingManualCascade && (
        <div
          role="region"
          aria-label="Next sub-wheel action"
          className="flex w-full max-w-md flex-col items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 shadow-lg sm:flex-row"
          style={{
            backgroundColor: 'var(--bg-surface-elevated)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <div className="flex min-w-0 items-center gap-2.5 text-left">
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-ink)',
              }}
            >
              <GitBranch className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                {pendingManualCascade.optionLabel}
              </p>
              <p className="truncate text-xs" style={{ color: 'var(--text-secondary)' }}>
                Continues to {pendingManualCascade.targetWheelTitle}
              </p>
            </div>
          </div>

          <div className="flex w-full items-center gap-2 sm:w-auto">
            <button
              type="button"
              onClick={() =>
                descendAndSpin(
                  pendingManualCascade.sourceWheelId,
                  pendingManualCascade.sourceWheelTitle,
                  pendingManualCascade.optionId,
                  pendingManualCascade.optionLabel,
                  pendingManualCascade.targetWheelId,
                )
              }
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition-[transform,background-color] duration-150 active:scale-[0.97] sm:flex-none"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--text-on-accent)',
              }}
            >
              <span>Spin {pendingManualCascade.optionLabel}</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                setPendingManualCascade(null);
                setHighlightedSliceId(null);
              }}
              aria-label="Dismiss sub-wheel prompt"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-[background-color,color] duration-150 hover:bg-[var(--bg-surface-hover)]"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Primary Spin Action + Clean Compact Secondary Pill Row */}
      <div className="flex flex-col items-center gap-2.5">
        <button
          type="button"
          data-testid="spin-cta"
          onClick={handleSpinClick}
          disabled={isBusy || activeSlices.length === 0 || pendingManualCascade !== null}
          className="inline-flex min-w-[176px] items-center justify-center gap-2.5 rounded-full px-8 py-3 text-base font-semibold shadow-lg transition-[transform,background-color,box-shadow,opacity] duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--text-on-accent)',
            boxShadow: isBusy
              ? 'none'
              : '0 10px 28px -8px var(--accent-glow), inset 0 1px 0 rgba(255,255,255,0.22)',
          }}
        >
          <RotateCw
            className={`h-4.5 w-4.5 ${isSpinning ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>{isSpinning ? 'Spinning…' : 'Spin'}</span>
          {!isBusy && activeSlices.length > 0 && (
            <kbd
              className="hidden rounded border px-1.5 py-0.5 text-[10px] font-medium tracking-wide uppercase opacity-80 sm:inline-block"
              style={{
                borderColor: 'currentColor',
              }}
            >
              Space
            </kbd>
          )}
        </button>

        {(showMobileOptionsBtn ||
          onOpenLeafOdds ||
          onOpenHistory ||
          (currentWheel.eliminationMode && hasDisabledOptions)) && (
          <div className="flex flex-wrap items-center justify-center gap-2">
            {currentWheel.eliminationMode && hasDisabledOptions && (
              <button
                type="button"
                disabled={isBusy}
                onClick={handleRestoreDisabledOptions}
                className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-[transform,background-color,border-color] duration-150 hover:bg-[var(--bg-surface-hover)] active:scale-[0.97] disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="tabular-nums">Restore All ({disabledOptionsCount} out)</span>
              </button>
            )}

            {showMobileOptionsBtn && (
              <button
                type="button"
                onClick={onOpenOptions}
                className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-[transform,background-color,border-color] duration-150 hover:bg-[var(--bg-surface-hover)] active:scale-[0.97] lg:hidden"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="tabular-nums">Options ({currentWheel.options.length})</span>
              </button>
            )}

            {onOpenHistory && (
              <button
                type="button"
                onClick={onOpenHistory}
                className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-[transform,background-color,border-color] duration-150 hover:bg-[var(--bg-surface-hover)] active:scale-[0.97] lg:hidden"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <History className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="tabular-nums">
                  History{(currentWheel.recentSpins?.length ?? 0) > 0 ? ` (${currentWheel.recentSpins!.length})` : ''}
                </span>
              </button>
            )}

            {onOpenLeafOdds && (
              <button
                type="button"
                onClick={onOpenLeafOdds}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-[transform,background-color,border-color] duration-150 hover:bg-[var(--bg-surface-hover)] active:scale-[0.97] ${
                  readOnly ? '' : 'lg:hidden'
                }`}
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Outcome Odds</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Winner Celebration Modal */}
      <WinnerBanner
        winner={winnerBanner}
        canRemoveAndSpin={canRemoveWinner}
        onSpinAgain={handleSpinAgainFromBanner}
        onRemoveAndSpinAgain={handleRemoveAndSpinAgain}
        onRestoreAll={handleRestoreDisabledOptions}
        onDismiss={() => {
          setWinnerBanner(null);
          setHighlightedSliceId(null);
        }}
      />
    </section>
  );
}
