import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  CornerUpLeft,
  Dices,
  Grid2x2,
  Hash,
  History,
  Minus,
  Plus,
  RotateCcw,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { audioEngine, triggerHaptic } from '../../core/audio';
import { createDefaultDiceConfig } from '../../core/starterData';
import { DICE_SKINS, THEMES } from '../../core/themes';
import type { DiceKeepRule, DicePoolItem, DiceSkinId, DieKind } from '../../core/types';
import {
  clampCustomSides,
  createDiePoolItem,
  DICE_PRESETS,
  evaluateDiceRoll,
  formatDieNumericToken,
  formatPoolFormula,
  getDieBounds,
  getDieLabel,
  getDieSides,
  instantiatePresetPool,
  isDieNatMax,
  isDieNatMin,
  KEEP_RULE_META,
  matchesPreset,
  MAX_CUSTOM_SIDES,
  MAX_DICE_POOL,
  MAX_MODIFIER,
  MIN_CUSTOM_SIDES,
  MIN_MODIFIER,
  rollDie,
  STANDARD_DIE_KINDS,
  type DicePreset,
  type RolledDie,
} from '../../engine/diceEngine';
import { useSpinitronStore } from '../../store/useSpinitronStore';
import { DieShapeIcon, DieSkinSwatch, DieVisual } from './DieVisual';

interface RollHistoryEntry {
  id: string;
  formula: string;
  total: number;
  modifier: number;
  keepRule: DiceKeepRule;
  poolSnapshot: DicePoolItem[];
  rolledDice: RolledDie[];
  droppedIds: string[];
  minMaxBadge?: 'nat-max' | 'nat-min';
}

interface ActiveTumbleDie {
  id: string;
  kind: DieKind;
  sides: number;
  finalValue: number;
  settleAtMs: number;
  spinDir: number;
  spinTurns: number;
  hopHeightPx: number;
  driftXPx: number;
  phase: number;
  settled: boolean;
}

const MAX_HISTORY_ENTRIES = 12;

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

function getRestingFaceValue(item: DicePoolItem): number {
  return getDieBounds(item.kind, item.sides).max;
}

function getResponsiveDieSize(count: number): number {
  if (count <= 2) return 104;
  if (count <= 4) return 92;
  if (count <= 8) return 82;
  if (count <= 14) return 72;
  return 64;
}

function buildBreakdownText(
  rolled: readonly RolledDie[],
  keptIds: ReadonlySet<string>,
  droppedIds: ReadonlySet<string>,
  modifier: number,
  total: number,
): string {
  const keptTokens = rolled
    .filter((d) => keptIds.has(d.id))
    .map((d) => formatDieNumericToken(d.kind, d.value));
  const droppedTokens = rolled
    .filter((d) => droppedIds.has(d.id))
    .map((d) => formatDieNumericToken(d.kind, d.value));

  let expr = keptTokens.join(' + ');
  if (droppedTokens.length > 0) {
    expr += ` (dropped ${droppedTokens.join(', ')})`;
  }
  if (modifier > 0) {
    expr += ` + ${modifier}`;
  } else if (modifier < 0) {
    expr += ` - ${Math.abs(modifier)}`;
  }
  return `${expr} = ${total}`;
}

export function DiceStage() {
  const storedDice = useSpinitronStore((s) => s.workspace.dice);
  const soundEnabled = useSpinitronStore((s) => s.workspace.preferences.soundEnabled);
  const soundVolume = useSpinitronStore((s) => s.workspace.preferences.soundVolume);
  const hapticsEnabled = useSpinitronStore((s) => s.workspace.preferences.hapticsEnabled);
  const themeId = useSpinitronStore((s) => s.workspace.preferences.theme);
  const updateDiceConfig = useSpinitronStore((s) => s.updateDiceConfig);

  const diceConfig = useMemo(
    () => storedDice ?? createDefaultDiceConfig(),
    [storedDice],
  );
  const isLightTheme = (THEMES[themeId] ?? THEMES['fire-red']).isLight;
  const reducedMotion = usePrefersReducedMotion();
  const customSidesInputId = useId();

  // Per-die displayed face values (synced cleanly with pool membership)
  const [dieValues, setDieValues] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    for (const item of diceConfig.pool) {
      initial[item.id] = getRestingFaceValue(item);
    }
    return initial;
  });
  const [lockedIds, setLockedIds] = useState<Set<string>>(() => new Set());
  const [rollingIds, setRollingIds] = useState<Set<string>>(() => new Set());
  const [isRolling, setIsRolling] = useState(false);
  const [hasRolled, setHasRolled] = useState(false);
  const [rollSeq, setRollSeq] = useState(0);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [history, setHistory] = useState<RollHistoryEntry[]>([]);
  const [customSidesDraft, setCustomSidesDraft] = useState('30');

  // Imperative DOM refs for zero-re-render 60fps tumbling across up to 24 dice
  const dieNodeMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const rafRef = useRef<number | null>(null);
  const reducedTimerRef = useRef<number | null>(null);
  const isRollingRef = useRef(false);
  const historyIdRef = useRef(0);

  // Fresh refs for RAF / keyboard listeners
  const latestRef = useRef({
    diceConfig,
    dieValues,
    lockedIds,
    soundEnabled,
    soundVolume,
    hapticsEnabled,
    reducedMotion,
  });
  latestRef.current = {
    diceConfig,
    dieValues,
    lockedIds,
    soundEnabled,
    soundVolume,
    hapticsEnabled,
    reducedMotion,
  };

  const resetAllDieTransforms = useCallback(() => {
    for (const node of dieNodeMapRef.current.values()) {
      node.style.transform = '';
    }
  }, []);

  const cancelPendingRoll = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (reducedTimerRef.current !== null) {
      window.clearTimeout(reducedTimerRef.current);
      reducedTimerRef.current = null;
    }
    isRollingRef.current = false;
    resetAllDieTransforms();
  }, [resetAllDieTransforms]);

  useEffect(() => {
    return () => {
      cancelPendingRoll();
    };
  }, [cancelPendingRoll]);

  // Synchronize dieValues & lockedIds when the pool changes externally or via controls
  useEffect(() => {
    const validIds = new Set(diceConfig.pool.map((d) => d.id));
    setDieValues((prev) => {
      let changed = false;
      const next: Record<string, number> = {};
      for (const item of diceConfig.pool) {
        if (prev[item.id] !== undefined) {
          next[item.id] = prev[item.id]!;
        } else {
          next[item.id] = getRestingFaceValue(item);
          changed = true;
        }
      }
      if (!changed && Object.keys(prev).length === diceConfig.pool.length) {
        return prev;
      }
      return next;
    });

    setLockedIds((prev) => {
      let pruned = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (validIds.has(id)) {
          next.add(id);
        } else {
          pruned = true;
        }
      }
      return pruned ? next : prev;
    });
  }, [diceConfig.pool]);

  const registerDieNode = useCallback((id: string, node: HTMLDivElement | null) => {
    if (node) {
      dieNodeMapRef.current.set(id, node);
    } else {
      dieNodeMapRef.current.delete(id);
    }
  }, []);

  // Build current RolledDie list & live evaluation
  const rolledDice: RolledDie[] = useMemo(
    () =>
      diceConfig.pool.map((item) => ({
        id: item.id,
        kind: item.kind,
        sides: getDieSides(item.kind, item.sides),
        value: dieValues[item.id] ?? getRestingFaceValue(item),
        locked: lockedIds.has(item.id),
      })),
    [diceConfig.pool, dieValues, lockedIds],
  );

  const evaluation = useMemo(
    () => evaluateDiceRoll(rolledDice, diceConfig.keepRule, diceConfig.modifier),
    [rolledDice, diceConfig.keepRule, diceConfig.modifier],
  );

  const formulaText = useMemo(
    () => formatPoolFormula(diceConfig.pool, diceConfig.modifier, diceConfig.keepRule),
    [diceConfig.pool, diceConfig.modifier, diceConfig.keepRule],
  );

  const breakdownText = useMemo(
    () =>
      buildBreakdownText(
        rolledDice,
        evaluation.keptIds,
        evaluation.droppedIds,
        evaluation.modifier,
        evaluation.total,
      ),
    [rolledDice, evaluation],
  );

  const countsByKind = useMemo(() => {
    const map = new Map<DieKind, number>();
    for (const item of diceConfig.pool) {
      map.set(item.kind, (map.get(item.kind) ?? 0) + 1);
    }
    return map;
  }, [diceConfig.pool]);

  const hasD6InPool = (countsByKind.get('d6') ?? 0) > 0;
  const allDiceLocked =
    diceConfig.pool.length > 0 &&
    diceConfig.pool.every((item) => lockedIds.has(item.id));
  const dieSize = getResponsiveDieSize(diceConfig.pool.length);

  const commitSettledRoll = useCallback(
    (finalValuesMap: Record<string, number>, snapshotPool: DicePoolItem[]) => {
      const {
        diceConfig: cfg,
        lockedIds: curLocked,
        soundEnabled: sEnabled,
        soundVolume: sVol,
        hapticsEnabled: hEnabled,
      } = latestRef.current;

      const finalRolled: RolledDie[] = snapshotPool.map((item) => ({
        id: item.id,
        kind: item.kind,
        sides: getDieSides(item.kind, item.sides),
        value: finalValuesMap[item.id] ?? getRestingFaceValue(item),
        locked: curLocked.has(item.id),
      }));

      const finalEval = evaluateDiceRoll(finalRolled, cfg.keepRule, cfg.modifier);
      const finalFormula = formatPoolFormula(snapshotPool, cfg.modifier, cfg.keepRule);

      resetAllDieTransforms();
      isRollingRef.current = false;
      setDieValues(finalValuesMap);
      setRollingIds(new Set());
      setIsRolling(false);
      setHasRolled(true);
      setRollSeq((seq) => seq + 1);

      audioEngine.playDiceSettle(sEnabled, sVol);
      triggerHaptic([10, 22, 8], hEnabled);

      // Push to recent rolls history (last 12)
      historyIdRef.current += 1;
      const entry: RollHistoryEntry = {
        id: `roll-${Date.now()}-${historyIdRef.current}`,
        formula: finalFormula,
        total: finalEval.total,
        modifier: finalEval.modifier,
        keepRule: cfg.keepRule,
        poolSnapshot: snapshotPool.map((d) => ({ ...d })),
        rolledDice: finalRolled,
        droppedIds: Array.from(finalEval.droppedIds),
        ...(finalEval.minMaxBadge ? { minMaxBadge: finalEval.minMaxBadge } : {}),
      };
      setHistory((prev) => [entry, ...prev.slice(0, MAX_HISTORY_ENTRIES - 1)]);

      // Crisp screen-reader announcement
      const faceSummary = finalRolled
        .map((d) => {
          const tok = formatDieNumericToken(d.kind, d.value);
          return finalEval.droppedIds.has(d.id) ? `dropped ${tok}` : tok;
        })
        .join(', ');
      setLiveAnnouncement(
        `Rolled ${finalFormula}: ${faceSummary}. Total ${finalEval.total}.`,
      );
    },
    [resetAllDieTransforms],
  );

  const rollTray = useCallback(() => {
    const {
      diceConfig: cfg,
      dieValues: currentValues,
      lockedIds: currentLocked,
      soundEnabled: sEnabled,
      soundVolume: sVol,
      hapticsEnabled: hEnabled,
      reducedMotion: isReduced,
    } = latestRef.current;

    if (isRollingRef.current || cfg.pool.length === 0) return;

    const unlockedItems = cfg.pool.filter((item) => !currentLocked.has(item.id));
    if (unlockedItems.length === 0) {
      // Every die is held — gently notify via screen-reader announcement and avoid silent no-op
      setLiveAnnouncement('All dice are held. Unlock at least one die to roll.');
      return;
    }

    cancelPendingRoll();
    audioEngine.unlock();

    const snapshotPool = cfg.pool.map((d) => ({ ...d }));
    const finalValuesMap: Record<string, number> = {};
    for (const item of snapshotPool) {
      if (currentLocked.has(item.id) && currentValues[item.id] !== undefined) {
        finalValuesMap[item.id] = currentValues[item.id]!;
      } else {
        finalValuesMap[item.id] = rollDie(item.kind, item.sides);
      }
    }

    const activeSet = new Set(unlockedItems.map((d) => d.id));
    isRollingRef.current = true;
    setIsRolling(true);
    setRollingIds(activeSet);
    setLiveAnnouncement('');

    audioEngine.playDiceRoll(unlockedItems.length, sEnabled, sVol);
    triggerHaptic(12, hEnabled);

    if (isReduced) {
      reducedTimerRef.current = window.setTimeout(() => {
        reducedTimerRef.current = null;
        commitSettledRoll(finalValuesMap, snapshotPool);
      }, 160);
      return;
    }

    // Build staggered ~380ms..530ms tumble plans for unlocked dice
    const totalUnlocked = unlockedItems.length;
    const plans: ActiveTumbleDie[] = unlockedItems.map((item, idx) => {
      const stagger =
        totalUnlocked <= 1
          ? 0
          : Math.round((idx / Math.max(1, totalUnlocked - 1)) * 135);
      const spinDir = idx % 2 === 0 ? 1 : -1;
      return {
        id: item.id,
        kind: item.kind,
        sides: getDieSides(item.kind, item.sides),
        finalValue: finalValuesMap[item.id]!,
        settleAtMs: 390 + stagger,
        spinDir,
        spinTurns: 1.15 + (idx % 3) * 0.25,
        hopHeightPx: 14 + (idx % 4) * 3.5,
        driftXPx: spinDir * (5 + (idx % 3) * 2.5),
        phase: (idx * 1.37) % (Math.PI * 2),
        settled: false,
      };
    });

    const maxDurationMs = Math.max(...plans.map((p) => p.settleAtMs)) + 90;
    const startTs = performance.now();
    let lastFaceTickTs = startTs;

    const step = (now: number) => {
      const elapsed = now - startTs;
      const shouldCycleFaces = now - lastFaceTickTs >= 64;
      let faceUpdates: Record<string, number> | null = null;
      let settledDelta = false;

      for (const plan of plans) {
        const node = dieNodeMapRef.current.get(plan.id);
        const progress = Math.min(1, elapsed / plan.settleAtMs);

        if (progress < 1) {
          // Smooth multi-axis tumble with damped arc bounce
          const easeOut = 1 - Math.pow(1 - progress, 2.3);
          const hop = Math.abs(Math.sin(progress * Math.PI * 2.2)) * plan.hopHeightPx * (1 - progress * 0.65);
          const driftX = Math.sin(progress * Math.PI * 2 + plan.phase) * plan.driftXPx * (1 - progress);
          const rotZ = plan.spinDir * (1 - easeOut) * 360 * plan.spinTurns;
          const scale = 1 + Math.sin(progress * Math.PI) * 0.08;

          if (node) {
            node.style.transform = `translate3d(${driftX.toFixed(1)}px, ${(-hop).toFixed(1)}px, 0) rotate(${rotZ.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
          }

          if (shouldCycleFaces) {
            if (!faceUpdates) faceUpdates = {};
            faceUpdates[plan.id] = rollDie(plan.kind, plan.sides);
          }
        } else {
          // Crisp landing settle pop over 90ms after hitting final value
          const settleProgress = Math.min(1, (elapsed - plan.settleAtMs) / 90);
          const popScale = 1 + Math.sin(settleProgress * Math.PI) * 0.065 * (1 - settleProgress * 0.3);
          if (node) {
            node.style.transform =
              settleProgress >= 1 ? '' : `translate3d(0, 0, 0) scale(${popScale.toFixed(3)})`;
          }

          if (!plan.settled) {
            plan.settled = true;
            settledDelta = true;
            if (!faceUpdates) faceUpdates = {};
            faceUpdates[plan.id] = plan.finalValue;
          }
        }
      }

      if (shouldCycleFaces) {
        lastFaceTickTs = now;
      }

      if (faceUpdates) {
        const patch = faceUpdates;
        setDieValues((prev) => ({ ...prev, ...patch }));
      }

      if (settledDelta) {
        const stillRolling = new Set(plans.filter((p) => !p.settled).map((p) => p.id));
        setRollingIds(stillRolling);
      }

      if (elapsed < maxDurationMs) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        rafRef.current = null;
        commitSettledRoll(finalValuesMap, snapshotPool);
      }
    };

    rafRef.current = window.requestAnimationFrame(step);
  }, [cancelPendingRoll, commitSettledRoll]);

  // Global Space key shortcut (safely ignoring inputs, buttons, and open modals)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.code !== 'Space' && event.key !== ' ') return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (isEditableElement(event.target)) return;

      event.preventDefault();
      rollTray();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [rollTray]);

  const toggleDieLock = (id: string) => {
    if (isRolling) return;
    setLockedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const unlockAllDice = () => {
    setLockedIds(new Set());
  };

  const addDieToPool = (kind: DieKind, customSides?: number) => {
    if (isRolling || diceConfig.pool.length >= MAX_DICE_POOL) return;
    const item = createDiePoolItem(kind, customSides);
    const nextPool = [...diceConfig.pool, item];
    setDieValues((prev) => ({
      ...prev,
      [item.id]: hasRolled ? rollDie(item.kind, item.sides) : getRestingFaceValue(item),
    }));
    updateDiceConfig({ pool: nextPool });
  };

  const removeDieFromPool = (id: string) => {
    if (isRolling || diceConfig.pool.length <= 1) return;
    const nextPool = diceConfig.pool.filter((d) => d.id !== id);
    if (nextPool.length === 0) return;
    setLockedIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    updateDiceConfig({ pool: nextPool });
  };

  const applyPreset = (preset: DicePreset) => {
    if (isRolling) return;
    const nextPool = instantiatePresetPool(preset);
    const nextValues: Record<string, number> = {};
    for (const item of nextPool) {
      nextValues[item.id] = getRestingFaceValue(item);
    }
    setLockedIds(new Set());
    setDieValues(nextValues);
    setHasRolled(false);
    updateDiceConfig({
      pool: nextPool,
      keepRule: preset.keepRule,
      modifier: preset.modifier,
    });
  };

  const resetTray = () => {
    if (isRolling) return;
    const defaults = createDefaultDiceConfig();
    const freshPool = defaults.pool.map((d) => createDiePoolItem(d.kind, d.sides));
    const nextValues: Record<string, number> = {};
    for (const item of freshPool) {
      nextValues[item.id] = getRestingFaceValue(item);
    }
    setLockedIds(new Set());
    setDieValues(nextValues);
    setHasRolled(false);
    updateDiceConfig({
      pool: freshPool,
      keepRule: defaults.keepRule,
      modifier: defaults.modifier,
    });
  };

  const reloadHistoryPool = (entry: RollHistoryEntry) => {
    if (isRolling) return;
    const restoredPool = entry.poolSnapshot.map((d) =>
      createDiePoolItem(d.kind, d.sides),
    );
    const nextValues: Record<string, number> = {};
    for (let i = 0; i < restoredPool.length; i++) {
      const target = restoredPool[i]!;
      nextValues[target.id] = entry.rolledDice[i]?.value ?? getRestingFaceValue(target);
    }
    setLockedIds(new Set());
    setDieValues(nextValues);
    setHasRolled(true);
    updateDiceConfig({
      pool: restoredPool,
      keepRule: entry.keepRule,
      modifier: entry.modifier,
    });
  };

  const parsedCustomSides =
    customSidesDraft.trim() === ''
      ? 6
      : clampCustomSides(Number(customSidesDraft));
  const handleAddCustomDie = () => {
    setCustomSidesDraft(String(parsedCustomSides));
    addDieToPool('custom', parsedCustomSides);
  };

  const stepModifier = (delta: number) => {
    const next = Math.max(
      MIN_MODIFIER,
      Math.min(MAX_MODIFIER, diceConfig.modifier + delta),
    );
    updateDiceConfig({ modifier: next });
  };

  const setKeepRule = (rule: DiceKeepRule) => {
    updateDiceConfig({ keepRule: rule });
  };

  const setSkin = (skin: DiceSkinId) => {
    updateDiceConfig({ skin });
  };

  return (
    <section
      aria-label="Dice Tray"
      className="flex flex-1 flex-col lg:flex-row min-h-0 w-full overflow-x-clip"
    >
      {/* Screen-reader live result announcement */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Main Column: Top Preset Strip + Centerpiece Felt Rolling Tray */}
      <div className="flex flex-1 flex-col min-w-0 px-3 sm:px-6 pt-3 pb-4 lg:pb-8 gap-3.5">
        {/* Top Compact Header Strip: Formula Readout + Quick Presets + d6 Pips/Numbers Toggle */}
        <div
          className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {/* Left: Formula Readout */}
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono-num text-xs font-semibold tracking-tight"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <Dices className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--metal-mid)' }} aria-hidden="true" />
              <span className="truncate max-w-[200px] sm:max-w-[260px]">{formulaText}</span>
            </span>
          </div>

          {/* Center: Quick Preset Pills */}
          <div
            role="group"
            aria-label="Quick dice presets"
            className="flex flex-wrap items-center gap-1.5"
          >
            {DICE_PRESETS.map((preset) => {
              const isSelected = matchesPreset(
                diceConfig.pool,
                diceConfig.keepRule,
                diceConfig.modifier,
                preset,
              );
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  disabled={isRolling}
                  aria-pressed={isSelected}
                  title={preset.label}
                  className="pressable rounded-full border px-2.5 py-1 text-xs font-medium cursor-pointer disabled:opacity-50"
                  style={{
                    backgroundColor: isSelected
                      ? 'var(--accent-soft)'
                      : 'var(--bg-surface-elevated)',
                    borderColor: isSelected ? 'var(--accent)' : 'var(--border-subtle)',
                    color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                  }}
                >
                  {preset.shortLabel}
                </button>
              );
            })}
          </div>

          {/* Right: Pips / Numbers Toggle for d6 */}
          <div
            role="group"
            aria-label="d6 face style"
            className="inline-flex items-center rounded-full border p-0.5"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-subtle)',
              opacity: hasD6InPool ? 1 : 0.72,
            }}
          >
            <button
              type="button"
              onClick={() => updateDiceConfig({ usePipsOnD6: true })}
              aria-pressed={diceConfig.usePipsOnD6}
              title="Show casino pips on d6"
              className="pressable inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
              style={{
                backgroundColor: diceConfig.usePipsOnD6
                  ? 'var(--accent-soft)'
                  : 'transparent',
                color: diceConfig.usePipsOnD6
                  ? 'var(--text-primary)'
                  : 'var(--text-muted)',
              }}
            >
              <Grid2x2 className="h-3 w-3" aria-hidden="true" />
              <span>Pips</span>
            </button>
            <button
              type="button"
              onClick={() => updateDiceConfig({ usePipsOnD6: false })}
              aria-pressed={!diceConfig.usePipsOnD6}
              title="Show numerals on d6"
              className="pressable inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
              style={{
                backgroundColor: !diceConfig.usePipsOnD6
                  ? 'var(--accent-soft)'
                  : 'transparent',
                color: !diceConfig.usePipsOnD6
                  ? 'var(--text-primary)'
                  : 'var(--text-muted)',
              }}
            >
              <Hash className="h-3 w-3" aria-hidden="true" />
              <span>Numbers</span>
            </button>
          </div>
        </div>

        {/* Centerpiece Felt Rolling Tray */}
        <div
          className="relative flex flex-1 flex-col items-center justify-between rounded-[28px] border p-4 sm:p-6 min-h-[400px] lg:min-h-[520px] shadow-xl"
          style={{
            borderColor: 'var(--border-strong)',
            background: isLightTheme
              ? 'radial-gradient(ellipse 85% 75% at 50% 42%, var(--bg-surface) 0%, var(--bg-surface-elevated) 72%, color-mix(in srgb, var(--bg-surface-hover) 92%, var(--metal-mid) 8%) 100%)'
              : 'radial-gradient(ellipse 80% 72% at 50% 42%, color-mix(in srgb, var(--bg-radial) 78%, var(--bg-surface-elevated)) 0%, var(--bg-surface) 68%, color-mix(in srgb, var(--bg-base) 90%, black) 100%)',
            boxShadow: isLightTheme
              ? 'inset 0 2px 16px rgba(72, 49, 28, 0.08), 0 18px 42px -24px rgba(40, 24, 10, 0.25)'
              : 'inset 0 2px 24px rgba(0, 0, 0, 0.55), 0 22px 50px -24px rgba(0, 0, 0, 0.72)',
          }}
        >
          {/* Inner stitched brass rail */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-2.5 sm:inset-3.5 rounded-[20px] border border-dashed"
            style={{
              borderColor:
                'color-mix(in srgb, var(--metal-mid) 34%, var(--border-subtle))',
            }}
          />

          {/* Subtle corner brass pins */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-5 left-5 h-1.5 w-1.5 rounded-full opacity-55"
            style={{ backgroundColor: 'var(--metal-mid)' }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-5 right-5 h-1.5 w-1.5 rounded-full opacity-55"
            style={{ backgroundColor: 'var(--metal-mid)' }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-5 left-5 h-1.5 w-1.5 rounded-full opacity-55"
            style={{ backgroundColor: 'var(--metal-mid)' }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-5 right-5 h-1.5 w-1.5 rounded-full opacity-55"
            style={{ backgroundColor: 'var(--metal-mid)' }}
          />

          {/* Hero Grand Total + Breakdown Readout (stable height, zero shift) */}
          <div className="relative z-10 flex min-h-[104px] w-full flex-col items-center justify-center text-center pt-1">
            {isRolling ? (
              <div
                className="inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold tracking-wide"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full animate-pulse"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
                Rolling {formulaText}…
              </div>
            ) : hasRolled ? (
              <div
                key={rollSeq}
                className={`flex flex-col items-center gap-2 ${
                  reducedMotion ? '' : 'coin-result-reveal'
                }`}
              >
                <div className="flex items-center justify-center gap-2.5">
                  <span
                    className="font-display text-5xl sm:text-6xl font-semibold tracking-tight tabular-nums leading-none"
                    style={{ color: 'var(--text-primary)' }}
                    data-testid="dice-grand-total"
                  >
                    {evaluation.total}
                  </span>

                  {evaluation.minMaxBadge === 'nat-max' && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wider uppercase"
                      style={{
                        backgroundColor:
                          'color-mix(in srgb, var(--metal-mid) 18%, var(--bg-surface))',
                        borderColor: 'var(--metal-mid)',
                        color: 'var(--accent-ink)',
                      }}
                    >
                      <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden="true">
                        <path
                          d="M6 1L7.3 4.7L11 6L7.3 7.3L6 11L4.7 7.3L1 6L4.7 4.7Z"
                          fill="var(--metal-mid)"
                        />
                      </svg>
                      Natural Max
                    </span>
                  )}

                  {evaluation.minMaxBadge === 'nat-min' && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wider uppercase"
                      style={{
                        backgroundColor: 'var(--bg-surface-elevated)',
                        borderColor:
                          'color-mix(in srgb, var(--status-danger) 48%, var(--border-subtle))',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      Natural Min
                    </span>
                  )}
                </div>

                {/* Per-die breakdown pill */}
                <div
                  className="max-w-full rounded-2xl border px-3.5 py-1 font-mono-num text-xs font-medium break-words"
                  style={{
                    backgroundColor:
                      'color-mix(in srgb, var(--bg-surface) 84%, transparent)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {breakdownText}
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1.5">
                <span
                  className="font-display text-2xl sm:text-3xl font-semibold tracking-tight"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {formulaText}
                </span>
                <p className="text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
                  Ready on the felt · Roll to cast your pool
                </p>
              </div>
            )}
          </div>

          {/* Interactive Dice Grid */}
          <div className="relative z-10 my-4 flex w-full flex-1 items-center justify-center px-1 sm:px-4">
            <div className="flex flex-wrap items-center justify-center gap-3.5 sm:gap-5 max-w-2xl">
              {rolledDice.map((die) => {
                const isLocked = lockedIds.has(die.id);
                const isDieRolling = rollingIds.has(die.id);
                const isDropped = hasRolled && evaluation.droppedIds.has(die.id);
                const natMax = hasRolled && !isDieRolling && isDieNatMax(die);
                const natMin = hasRolled && !isDieRolling && isDieNatMin(die);
                const label = getDieLabel(die.kind, die.sides);

                return (
                  <div
                    key={die.id}
                    className="group relative flex flex-col items-center gap-1.5"
                  >
                    {/* Accessible die hold/lock toggle button */}
                    <button
                      type="button"
                      onClick={() => toggleDieLock(die.id)}
                      disabled={isRolling}
                      aria-pressed={isLocked}
                      aria-label={`${label} showing ${formatDieNumericToken(die.kind, die.value)}. ${
                        isLocked ? 'Held for next roll. Press to unlock.' : 'Press to hold for next roll.'
                      }${isDropped ? ' Dropped by keep rule.' : ''}`}
                      title={
                        isLocked
                          ? `Held (${label}) — tap to unlock`
                          : `Tap to hold ${label} for next roll`
                      }
                      className="pressable relative rounded-2xl p-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:cursor-default"
                    >
                      <div
                        ref={(node) => registerDieNode(die.id, node)}
                        className="will-change-transform"
                      >
                        <DieVisual
                          kind={die.kind}
                          sides={die.sides}
                          value={die.value}
                          skin={diceConfig.skin}
                          usePipsOnD6={diceConfig.usePipsOnD6}
                          size={dieSize}
                          rolling={isDieRolling}
                          locked={isLocked}
                          dropped={isDropped}
                          isNatMax={natMax}
                          isNatMin={natMin}
                          reducedMotion={reducedMotion}
                        />
                      </div>
                    </button>

                    {/* Sibling accessible Remove button (never nested inside the die button) */}
                    {diceConfig.pool.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeDieFromPool(die.id)}
                        disabled={isRolling}
                        aria-label={`Remove ${label} from tray`}
                        title={`Remove ${label}`}
                        className="pressable absolute -top-1.5 -left-1.5 z-30 inline-flex h-6 w-6 items-center justify-center rounded-full border shadow-sm cursor-pointer opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-150 disabled:opacity-0"
                        style={{
                          backgroundColor: 'var(--bg-surface-elevated)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    )}

                    {/* Compact die kind & status caption */}
                    <div className="flex items-center gap-1">
                      <span
                        className="font-mono-num text-[11px] font-medium"
                        style={{
                          color: isDropped
                            ? 'var(--text-muted)'
                            : isLocked
                              ? 'var(--accent-ink)'
                              : 'var(--text-secondary)',
                        }}
                      >
                        {label}
                      </span>
                      {isLocked && (
                        <span
                          className="rounded px-1 py-px text-[9px] font-semibold tracking-wider uppercase"
                          style={{
                            backgroundColor:
                              'color-mix(in srgb, var(--metal-mid) 22%, var(--bg-surface))',
                            color: 'var(--accent-ink)',
                          }}
                        >
                          Held
                        </span>
                      )}
                      {isDropped && !isLocked && (
                        <span
                          className="rounded px-1 py-px text-[9px] font-semibold tracking-wider uppercase"
                          style={{
                            backgroundColor: 'var(--bg-surface-elevated)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          Drop
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Primary Action Bar & Hold Tooltip */}
          <div className="relative z-10 flex w-full flex-col items-center gap-3 pb-1">
            <p className="text-xs text-center" style={{ color: 'var(--text-muted)' }}>
              Tap any die to hold
              <span className="hidden sm:inline">
                {' '}·{' '}
                <kbd
                  className="rounded border px-1.5 py-0.5 font-mono text-[10px]"
                  style={{
                    backgroundColor: 'var(--bg-surface-elevated)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Space
                </kbd>{' '}
                to roll
              </span>
            </p>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {/* Primary tactile Roll Dice CTA */}
              <button
                type="button"
                data-testid="dice-roll-cta"
                onClick={rollTray}
                disabled={isRolling || allDiceLocked}
                className="pressable accent-hover inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-full px-8 py-3 text-sm font-semibold tracking-wide shadow-lg cursor-pointer disabled:cursor-not-allowed disabled:opacity-55"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--text-on-accent)',
                  boxShadow:
                    '0 10px 26px -8px var(--accent-glow), inset 0 1px 0 rgba(255, 255, 255, 0.22)',
                }}
              >
                <Dices className="h-4.5 w-4.5" aria-hidden="true" />
                <span>
                  {isRolling
                    ? 'Rolling…'
                    : allDiceLocked
                      ? 'All Dice Held'
                      : 'Roll Dice'}
                </span>
                {!isRolling && !allDiceLocked && (
                  <kbd className="hidden rounded bg-black/15 px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-normal opacity-85 sm:inline-block">
                    Space
                  </kbd>
                )}
              </button>

              {/* Unlock All button (when any die is held) */}
              {lockedIds.size > 0 && (
                <button
                  type="button"
                  onClick={unlockAllDice}
                  disabled={isRolling}
                  className="pressable surface-hover inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--bg-surface-elevated)',
                    borderColor: 'var(--metal-mid)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Unlock className="h-3.5 w-3.5" style={{ color: 'var(--metal-mid)' }} aria-hidden="true" />
                  <span>Unlock All ({lockedIds.size})</span>
                </button>
              )}

              {/* Reset button */}
              <button
                type="button"
                onClick={resetTray}
                disabled={isRolling}
                title="Reset tray to default 2d6"
                className="pressable surface-hover inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-medium cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Right Side Panel (lg: desktop) / Stacked Control Surface (mobile & tablet) */}
      <aside
        aria-label="Dice rack and modifiers"
        className="w-full lg:w-[396px] xl:w-[424px] lg:shrink-0 lg:h-[calc(100dvh-57px)] lg:sticky lg:top-[57px] lg:overflow-y-auto px-3 sm:px-6 lg:px-4 pt-1 pb-[calc(6.5rem+var(--safe-bottom))] lg:py-4 flex flex-col gap-3.5 lg:border-l"
        style={{
          borderColor: 'var(--border-subtle)',
          backgroundColor: 'color-mix(in srgb, var(--bg-surface) 72%, transparent)',
        }}
      >
        {/* 1. Dice Rack: Add Standard & Custom Dice */}
        <div
          className="rounded-2xl border p-3.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <h2
              className="text-xs font-semibold tracking-wider uppercase"
              style={{ color: 'var(--text-secondary)' }}
            >
              Add Dice
            </h2>
            <span
              className="font-mono-num text-[11px] font-medium rounded-full border px-2 py-0.5"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                borderColor: 'var(--border-subtle)',
                color:
                  diceConfig.pool.length >= MAX_DICE_POOL
                    ? 'var(--status-warning)'
                    : 'var(--text-muted)',
              }}
            >
              {diceConfig.pool.length} / {MAX_DICE_POOL}
            </span>
          </div>

          {/* 3-column rack of all 9 standard die kinds */}
          <div className="grid grid-cols-3 gap-1.5">
            {STANDARD_DIE_KINDS.map((kind) => {
              const count = countsByKind.get(kind) ?? 0;
              const atCap = diceConfig.pool.length >= MAX_DICE_POOL;
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => addDieToPool(kind)}
                  disabled={isRolling || atCap}
                  aria-label={`Add ${kind} die${count > 0 ? ` (${count} in tray)` : ''}`}
                  className="pressable surface-hover relative flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  style={{
                    backgroundColor:
                      count > 0 ? 'var(--accent-soft)' : 'var(--bg-surface-elevated)',
                    borderColor:
                      count > 0 ? 'var(--border-strong)' : 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <DieShapeIcon
                      kind={kind}
                      className="h-4 w-4 shrink-0 opacity-85"
                    />
                    <span className="font-mono-num">{kind}</span>
                  </span>

                  {count > 0 ? (
                    <span
                      className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1 font-mono-num text-[10px] font-bold"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--text-on-accent)',
                      }}
                    >
                      {count}
                    </span>
                  ) : (
                    <Plus
                      className="h-3.5 w-3.5 shrink-0 opacity-55"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Inline Custom dN Builder (sides 2..1000) */}
          <div
            className="mt-2.5 pt-2.5 border-t flex items-center gap-2"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <label
              htmlFor={customSidesInputId}
              className="text-[11px] font-semibold tracking-wide uppercase shrink-0"
              style={{ color: 'var(--text-secondary)' }}
            >
              Custom
            </label>
            <div className="relative flex-1 min-w-0">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono-num text-xs font-semibold"
                style={{ color: 'var(--text-muted)' }}
              >
                d
              </span>
              <input
                id={customSidesInputId}
                type="number"
                inputMode="numeric"
                min={MIN_CUSTOM_SIDES}
                max={MAX_CUSTOM_SIDES}
                value={customSidesDraft}
                onChange={(e) => setCustomSidesDraft(e.target.value)}
                onBlur={() => setCustomSidesDraft(String(parsedCustomSides))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomDie();
                  }
                }}
                aria-label="Custom die sides (2 to 1000)"
                className="h-9 w-full rounded-xl border pl-6 pr-2.5 font-mono-num text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
            <button
              type="button"
              onClick={handleAddCustomDie}
              disabled={isRolling || diceConfig.pool.length >= MAX_DICE_POOL}
              className="pressable surface-hover inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border px-3 text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="font-mono-num">Add d{parsedCustomSides}</span>
            </button>
          </div>
        </div>

        {/* 2. Keep Rule & Modifier */}
        <div
          className="rounded-2xl border p-3.5 flex flex-col gap-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {/* Keep Rule Selector */}
          <div>
            <span
              className="block text-xs font-semibold tracking-wider uppercase mb-2"
              style={{ color: 'var(--text-secondary)' }}
            >
              Keep Rule
            </span>
            <div
              role="group"
              aria-label="Keep rule"
              className="flex flex-wrap gap-1.5"
            >
              {KEEP_RULE_META.map((rule) => {
                const isSelected = diceConfig.keepRule === rule.id;
                return (
                  <button
                    key={rule.id}
                    type="button"
                    onClick={() => setKeepRule(rule.id)}
                    aria-pressed={isSelected}
                    title={rule.description}
                    className="pressable rounded-full border px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                    style={{
                      backgroundColor: isSelected
                        ? 'var(--accent-soft)'
                        : 'var(--bg-surface-elevated)',
                      borderColor: isSelected ? 'var(--accent)' : 'var(--border-subtle)',
                      color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {rule.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Flat Modifier Stepper (-50..+50) */}
          <div
            className="flex items-center justify-between gap-3 pt-2.5 border-t"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="min-w-0">
              <span
                className="block text-xs font-semibold tracking-wider uppercase"
                style={{ color: 'var(--text-secondary)' }}
              >
                Modifier
              </span>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Flat bonus or penalty
              </span>
            </div>

            <div
              className="inline-flex items-center rounded-full border p-0.5"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <button
                type="button"
                onClick={() => stepModifier(-1)}
                disabled={diceConfig.modifier <= MIN_MODIFIER}
                aria-label="Decrease modifier"
                className="pressable surface-hover inline-flex h-8 w-8 items-center justify-center rounded-full cursor-pointer disabled:opacity-35"
                style={{ color: 'var(--text-primary)' }}
              >
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => updateDiceConfig({ modifier: 0 })}
                title={
                  diceConfig.modifier === 0
                    ? 'Modifier is +0'
                    : 'Tap to reset modifier to +0'
                }
                aria-label={`Modifier ${
                  diceConfig.modifier >= 0
                    ? `+${diceConfig.modifier}`
                    : String(diceConfig.modifier)
                }. Press to reset to 0.`}
                className="min-w-[48px] px-1.5 text-center font-mono-num text-xs font-bold cursor-pointer"
                style={{
                  color:
                    diceConfig.modifier === 0
                      ? 'var(--text-secondary)'
                      : 'var(--text-primary)',
                }}
              >
                {diceConfig.modifier >= 0
                  ? `+${diceConfig.modifier}`
                  : diceConfig.modifier}
              </button>

              <button
                type="button"
                onClick={() => stepModifier(1)}
                disabled={diceConfig.modifier >= MAX_MODIFIER}
                aria-label="Increase modifier"
                className="pressable surface-hover inline-flex h-8 w-8 items-center justify-center rounded-full cursor-pointer disabled:opacity-35"
                style={{ color: 'var(--text-primary)' }}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* 3. Dice Material / Skin Picker */}
        <div
          className="rounded-2xl border p-3.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <span
            className="block text-xs font-semibold tracking-wider uppercase mb-2"
            style={{ color: 'var(--text-secondary)' }}
          >
            Dice Material
          </span>
          <div
            role="group"
            aria-label="Dice material finish"
            className="flex flex-wrap gap-1.5"
          >
            {DICE_SKINS.map((skinMeta) => {
              const isSelected = diceConfig.skin === skinMeta.id;
              return (
                <button
                  key={skinMeta.id}
                  type="button"
                  onClick={() => setSkin(skinMeta.id)}
                  aria-pressed={isSelected}
                  title={skinMeta.tagline}
                  className="pressable inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: isSelected
                      ? 'var(--bg-surface-elevated)'
                      : 'transparent',
                    borderColor: isSelected ? 'var(--accent)' : 'var(--border-subtle)',
                    color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                  }}
                >
                  <DieSkinSwatch skin={skinMeta.id} />
                  <span>{skinMeta.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 4. Recent Rolls History (Last 12) */}
        <div
          className="rounded-2xl border p-3.5 flex flex-col gap-2.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5">
              <History
                className="h-3.5 w-3.5"
                style={{ color: 'var(--metal-mid)' }}
                aria-hidden="true"
              />
              <h2
                className="text-xs font-semibold tracking-wider uppercase"
                style={{ color: 'var(--text-secondary)' }}
              >
                Recent Rolls
              </h2>
            </div>

            {history.length > 0 && (
              <button
                type="button"
                onClick={() => setHistory([])}
                aria-label="Clear recent rolls"
                className="pressable inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                <span>Clear</span>
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <p className="text-xs py-1" style={{ color: 'var(--text-muted)' }}>
              Your last {MAX_HISTORY_ENTRIES} rolls appear here with one-click pool reload.
            </p>
          ) : (
            <ul
              aria-label="Recent dice rolls"
              className="flex flex-col gap-1.5 max-h-[260px] overflow-y-auto pr-0.5"
            >
              {history.map((entry) => {
                const droppedSet = new Set(entry.droppedIds);
                return (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2"
                    style={{
                      backgroundColor: 'var(--bg-surface-elevated)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="font-mono-num text-[11px] font-semibold truncate"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {entry.formula}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        {entry.rolledDice.map((d) => {
                          const isDropped = droppedSet.has(d.id);
                          return (
                            <span
                              key={d.id}
                              className={`inline-flex items-center rounded px-1.5 py-px font-mono-num text-[10px] font-semibold ${
                                isDropped ? 'line-through opacity-45' : ''
                              }`}
                              style={{
                                backgroundColor: 'var(--bg-surface)',
                                color: isDropped
                                  ? 'var(--text-muted)'
                                  : 'var(--text-secondary)',
                              }}
                            >
                              {formatDieNumericToken(d.kind, d.value)}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className="font-display text-lg font-semibold tabular-nums"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {entry.total}
                      </span>

                      <button
                        type="button"
                        onClick={() => reloadHistoryPool(entry)}
                        disabled={isRolling}
                        title={`Reload ${entry.formula}`}
                        aria-label={`Reload ${entry.formula} into tray`}
                        className="pressable surface-hover inline-flex h-7 w-7 items-center justify-center rounded-lg border cursor-pointer disabled:opacity-45"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <CornerUpLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </section>
  );
}
