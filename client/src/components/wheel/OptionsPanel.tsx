import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowDownAZ,
  ArrowUp,
  Check,
  ClipboardPaste,
  Clock,
  CornerDownRight,
  Disc3,
  ExternalLink,
  Eye,
  EyeOff,
  Flame,
  GitBranch,
  GripVertical,
  Link2,
  Link2Off,
  Minus,
  PackagePlus,
  Palette,
  Plus,
  RotateCcw,
  Shuffle,
  Trash2,
} from 'lucide-react';
import { useSpinitronStore } from '../../store/useSpinitronStore';
import {
  computeWheelAutoLeafCount,
  cryptoShuffle,
  formatPercentage,
  resolveWheelSlices,
  wouldCreateCycle,
} from '../../core/probability';
import { parsePlainTextOptions } from '../../core/importExport';
import { resolveSliceColor, THEMES } from '../../core/themes';
import type { ResolvedSlice } from '../../core/types';

export interface OptionsPanelProps {
  wheelId: string;
  onOpenLeafOdds?: () => void;
  compact?: boolean;
}

interface WeightNumberInputProps {
  value: number;
  disabled: boolean;
  ariaLabel: string;
  onCommit: (nextValue: number) => void;
}

function WeightNumberInput({
  value,
  disabled,
  ariaLabel,
  onCommit,
}: WeightNumberInputProps) {
  const [draft, setDraft] = useState(() => String(value));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setDraft(String(value));
    }
  }, [value]);

  const commit = () => {
    const parsed = Number(draft.trim());
    if (Number.isFinite(parsed) && parsed > 0) {
      const clamped = Math.min(10000, Math.round(parsed * 1000) / 1000);
      setDraft(String(clamped));
      onCommit(clamped);
    } else {
      setDraft(String(value));
    }
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      disabled={disabled}
      value={draft}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onChange={(e) => {
        const next = e.target.value;
        // Allow empty, digits, and single decimal point while typing
        if (/^\d*\.?\d*$/.test(next)) {
          setDraft(next);
        }
      }}
      onBlur={() => {
        focusedRef.current = false;
        commit();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          setDraft(String(value));
          e.currentTarget.blur();
        }
      }}
      aria-label={ariaLabel}
      className="font-mono-num w-14 bg-transparent text-center text-xs font-medium py-1 disabled:opacity-45"
      style={{ color: 'var(--text-primary)' }}
    />
  );
}

export function OptionsPanel({
  wheelId,
  compact = false,
}: OptionsPanelProps) {
  const spinDurationId = useId();

  const wheel = useSpinitronStore((s) => s.workspace.wheels[wheelId]);
  const wheels = useSpinitronStore((s) => s.workspace.wheels);
  const wheelOrder = useSpinitronStore((s) => s.workspace.wheelOrder);
  const themeId = useSpinitronStore((s) => s.workspace.preferences.theme);
  const defaultPalette = useSpinitronStore((s) => s.workspace.preferences.defaultPalette);
  const isWheelSpinning = useSpinitronStore((s) => s.isWheelSpinning);

  const setActiveWheel = useSpinitronStore((s) => s.setActiveWheel);
  const updateWheel = useSpinitronStore((s) => s.updateWheel);
  const addOption = useSpinitronStore((s) => s.addOption);
  const addOptionsBulk = useSpinitronStore((s) => s.addOptionsBulk);
  const updateOption = useSpinitronStore((s) => s.updateOption);
  const deleteOption = useSpinitronStore((s) => s.deleteOption);
  const reorderOptions = useSpinitronStore((s) => s.reorderOptions);
  const shuffleOptions = useSpinitronStore((s) => s.shuffleOptions);
  const sortOptions = useSpinitronStore((s) => s.sortOptions);
  const toggleAutoNormalize = useSpinitronStore((s) => s.toggleAutoNormalize);
  const setWheelRouletteStyle = useSpinitronStore((s) => s.setWheelRouletteStyle);
  const setWheelStaggerRepeat = useSpinitronStore((s) => s.setWheelStaggerRepeat);
  const setWheelEliminationMode = useSpinitronStore((s) => s.setWheelEliminationMode);
  const setWheelMysteryMode = useSpinitronStore((s) => s.setWheelMysteryMode);
  const resetWeightsToAuto = useSpinitronStore((s) => s.resetWeightsToAuto);
  const harmonizeSliceColors = useSpinitronStore((s) => s.harmonizeSliceColors);
  const createAndLinkSubWheel = useSpinitronStore((s) => s.createAndLinkSubWheel);
  const extractOptionsToSubWheel = useSpinitronStore((s) => s.extractOptionsToSubWheel);

  const paletteId = wheel?.paletteId ?? defaultPalette;
  const themeSwatches = useMemo(() => {
    const t = THEMES[themeId] ?? THEMES['fire-red'];
    return t.palettes[paletteId] ?? t.palettes['theme-harmony'];
  }, [themeId, paletteId]);

  const resolvedSlices = useMemo(
    () => resolveWheelSlices(wheelId, wheels),
    [wheelId, wheels],
  );

  // Memoize cycle checks and leaf counts for candidate sub-wheels once per wheel graph change
  const otherWheelMeta = useMemo(() => {
    return wheelOrder
      .filter((id) => id !== wheelId)
      .map((targetId) => {
        const target = wheels[targetId];
        if (!target) return null;
        return {
          id: targetId,
          title: target.title,
          cyclic: wouldCreateCycle(wheelId, targetId, wheels),
          leafCount: computeWheelAutoLeafCount(targetId, wheels).count,
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  }, [wheelId, wheelOrder, wheels]);

  // Quick add + bulk paste
  const [newLabel, setNewLabel] = useState('');
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');

  // Quick "+ Link Sub-Wheel" panel at top
  const [quickLinkOpen, setQuickLinkOpen] = useState(false);
  const [quickNewSubTitle, setQuickNewSubTitle] = useState('');

  // Inline "Extract to Sub-Wheel" multi-select mode
  const [extractMode, setExtractMode] = useState(false);
  const [extractSelectedIds, setExtractSelectedIds] = useState<string[]>([]);
  const [extractTitle, setExtractTitle] = useState('');

  // Inline popovers per option row
  const [colorPickerOptionId, setColorPickerOptionId] = useState<string | null>(null);
  const [linkPickerOptionId, setLinkPickerOptionId] = useState<string | null>(null);
  const [rowNewSubTitle, setRowNewSubTitle] = useState('');

  // Drag-and-drop reorder state
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const popoverHostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setColorPickerOptionId(null);
    setLinkPickerOptionId(null);
    setQuickLinkOpen(false);
    setExtractMode(false);
    setExtractSelectedIds([]);
    setExtractTitle('');
  }, [wheelId]);

  useEffect(() => {
    if (isWheelSpinning) {
      setColorPickerOptionId(null);
      setLinkPickerOptionId(null);
      setQuickLinkOpen(false);
      setExtractMode(false);
    }
  }, [isWheelSpinning]);

  useEffect(() => {
    if (!colorPickerOptionId && !linkPickerOptionId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setColorPickerOptionId(null);
        setLinkPickerOptionId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [colorPickerOptionId, linkPickerOptionId]);

  if (!wheel) return null;

  const activeCount = resolvedSlices.filter((s) => s.status === 'active').length;
  const validExtractIds = extractSelectedIds.filter((id) =>
    wheel.options.some((o) => o.id === id),
  );

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (isWheelSpinning) return;
    const trimmed = newLabel.trim();
    if (!trimmed) return;
    addOption(wheelId, trimmed);
    setNewLabel('');
  };

  const handleBulkAdd = (randomize: boolean) => {
    if (isWheelSpinning) return;
    const parsed = parsePlainTextOptions(bulkText);
    if (parsed.options.length === 0) return;
    const finalOptions = randomize ? cryptoShuffle(parsed.options) : parsed.options;
    addOptionsBulk(wheelId, finalOptions, parsed.hasCustomWeights);
    setBulkText('');
    setBulkOpen(false);
  };

  const handleStepWeight = (slice: ResolvedSlice, delta: number) => {
    if (isWheelSpinning || slice.status !== 'active') return;
    const base =
      slice.option.weightMode === 'manual'
        ? slice.option.manualWeight
        : Math.max(1, slice.autoWeight);
    const next = Math.max(0.5, Math.min(10000, Math.round((base + delta) * 100) / 100));
    updateOption(wheelId, slice.option.id, {
      weightMode: 'manual',
      manualWeight: next,
    });
  };

  return (
    <div
      ref={popoverHostRef}
      className={`flex flex-col ${compact ? 'gap-3' : 'gap-3.5'} min-h-0 h-full`}
    >
      {/* Subtle notice when edits are temporarily paused during an active spin */}
      {isWheelSpinning && (
        <div
          role="status"
          className="rounded-xl border px-3 py-1.5 text-xs font-medium text-center shrink-0"
          style={{
            backgroundColor: 'var(--bg-surface-elevated)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-secondary)',
          }}
        >
          Spin in progress — option editing paused
        </div>
      )}

      {/* Quick add single option + Bulk paste toggle */}
      <div className="space-y-2 shrink-0">
        <form onSubmit={handleQuickAdd} className="flex items-center gap-2">
          <input
            type="text"
            value={newLabel}
            disabled={isWheelSpinning}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Add an option and press Enter..."
            maxLength={120}
            aria-label="New option name"
            className="flex-1 min-w-0 rounded-xl border px-3.5 py-2.5 text-sm placeholder:text-[var(--text-muted)] disabled:opacity-50"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          />
          <button
            type="submit"
            disabled={isWheelSpinning || !newLabel.trim()}
            aria-label="Add option"
            className="pressable accent-hover inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--text-on-accent)',
            }}
          >
            <Plus className="h-4 w-4" />
            <span>Add</span>
          </button>
          <button
            type="button"
            disabled={isWheelSpinning}
            onClick={() => setBulkOpen((o) => !o)}
            aria-label="Bulk paste options"
            aria-expanded={bulkOpen}
            title="Bulk paste options"
            className="pressable surface-hover inline-flex h-10 w-10 items-center justify-center rounded-xl border shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            style={{
              backgroundColor: bulkOpen ? 'var(--accent-soft)' : 'var(--bg-surface-elevated)',
              borderColor: bulkOpen ? 'var(--border-strong)' : 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <ClipboardPaste className="h-4 w-4" />
          </button>
        </form>

        {/* Expandable Bulk Paste drawer */}
        {bulkOpen && (
          <div
            className="rounded-2xl border p-3 space-y-2.5"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <textarea
              value={bulkText}
              disabled={isWheelSpinning}
              onChange={(e) => setBulkText(e.target.value)}
              rows={4}
              placeholder={'One per line:\nRamen\nSushi, 2\nTacos x3'}
              aria-label="Bulk paste options"
              className="w-full resize-y rounded-xl border p-2.5 text-sm leading-relaxed disabled:opacity-50"
              style={{
                backgroundColor: 'var(--bg-base)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Supports plain lines, Name, Weight, or Name x3
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isWheelSpinning || !bulkText.trim()}
                  onClick={() => handleBulkAdd(true)}
                  className="pressable surface-hover inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  Paste &amp; Randomize
                </button>
                <button
                  type="button"
                  disabled={isWheelSpinning || !bulkText.trim()}
                  onClick={() => handleBulkAdd(false)}
                  className="pressable accent-hover inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--text-on-accent)',
                  }}
                >
                  Add Lines
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Mode segmented binary switch: Auto-Normalize vs Custom Weights */}
      <div className="space-y-2 shrink-0">
        <div
          role="group"
          aria-label="Weight calculation mode"
          className="grid grid-cols-2 rounded-xl border p-1"
          style={{
            backgroundColor: 'var(--bg-base)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <button
            type="button"
            disabled={isWheelSpinning}
            aria-pressed={wheel.autoNormalize}
            onClick={() => {
              if (!wheel.autoNormalize) toggleAutoNormalize(wheelId);
            }}
            className="pressable rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            style={{
              backgroundColor: wheel.autoNormalize ? 'var(--bg-surface-elevated)' : 'transparent',
              color: wheel.autoNormalize ? 'var(--text-primary)' : 'var(--text-muted)',
              border: wheel.autoNormalize ? '1px solid var(--border-strong)' : '1px solid transparent',
            }}
          >
            Auto-Normalize
          </button>
          <button
            type="button"
            disabled={isWheelSpinning}
            aria-pressed={!wheel.autoNormalize}
            onClick={() => {
              if (wheel.autoNormalize) toggleAutoNormalize(wheelId);
            }}
            className="pressable rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            style={{
              backgroundColor: !wheel.autoNormalize ? 'var(--bg-surface-elevated)' : 'transparent',
              color: !wheel.autoNormalize ? 'var(--text-primary)' : 'var(--text-muted)',
              border: !wheel.autoNormalize ? '1px solid var(--border-strong)' : '1px solid transparent',
            }}
          >
            Custom Weights
          </button>
        </div>

        {/* Action toolbar */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => shuffleOptions(wheelId)}
            disabled={isWheelSpinning || wheel.options.length < 2}
            className="pressable surface-hover inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <Shuffle className="h-3.5 w-3.5" />
            Shuffle
          </button>

          <button
            type="button"
            onClick={() => sortOptions(wheelId)}
            disabled={isWheelSpinning || wheel.options.length < 2}
            className="pressable surface-hover inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <ArrowDownAZ className="h-3.5 w-3.5" />
            A–Z
          </button>

          <button
            type="button"
            disabled={isWheelSpinning}
            onClick={() => {
              setExtractMode(false);
              setQuickLinkOpen((o) => !o);
            }}
            aria-expanded={quickLinkOpen}
            className="pressable surface-hover inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            style={{
              backgroundColor: quickLinkOpen ? 'var(--accent-soft)' : 'var(--bg-surface-elevated)',
              borderColor: quickLinkOpen ? 'var(--border-strong)' : 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <GitBranch className="h-3.5 w-3.5" style={{ color: 'var(--metal-mid)' }} />
            Link Sub-Wheel
          </button>

          <button
            type="button"
            disabled={isWheelSpinning || wheel.options.length < 2}
            onClick={() => {
              setQuickLinkOpen(false);
              setExtractMode((prev) => {
                if (prev) {
                  setExtractSelectedIds([]);
                  setExtractTitle('');
                }
                return !prev;
              });
            }}
            aria-expanded={extractMode}
            title="Select options and bundle them into a new linked sub-wheel"
            className="pressable surface-hover inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            style={{
              backgroundColor: extractMode ? 'var(--accent-soft)' : 'var(--bg-surface-elevated)',
              borderColor: extractMode ? 'var(--border-strong)' : 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <PackagePlus className="h-3.5 w-3.5" style={{ color: 'var(--metal-mid)' }} />
            Extract
          </button>
        </div>

        {/* Inline "Extract to Sub-Wheel" selection bar */}
        {extractMode && !isWheelSpinning && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (validExtractIds.length === 0) return;
              const title = extractTitle.trim() || 'Sub-Wheel';
              extractOptionsToSubWheel(wheelId, validExtractIds, title);
              setExtractMode(false);
              setExtractSelectedIds([]);
              setExtractTitle('');
            }}
            className="rounded-2xl border p-3 space-y-2"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                Extract to Sub-Wheel
              </span>
              <span className="font-mono-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {validExtractIds.length} selected
              </span>
            </div>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Pick options below to move into a new linked sub-wheel with auto-normalized odds.
            </p>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={extractTitle}
                onChange={(e) => setExtractTitle(e.target.value)}
                placeholder="New sub-wheel name..."
                aria-label="Extracted sub-wheel name"
                maxLength={120}
                className="flex-1 min-w-0 rounded-xl border px-3 py-1.5 text-xs"
                style={{
                  backgroundColor: 'var(--bg-base)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="submit"
                disabled={validExtractIds.length === 0}
                className="pressable accent-hover inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-45"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--text-on-accent)',
                }}
              >
                Extract ({validExtractIds.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setExtractMode(false);
                  setExtractSelectedIds([]);
                  setExtractTitle('');
                }}
                className="pressable surface-hover rounded-xl border px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Inline quick "+ Link Sub-Wheel" drawer */}
        {quickLinkOpen && !isWheelSpinning && (
          <div
            className="rounded-2xl border p-3 space-y-2.5"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                Add a Linked Sub-Wheel Slice
              </span>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Auto-weighted by leaf count
              </span>
            </div>

            {otherWheelMeta.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {otherWheelMeta.map((target) => (
                  <button
                    key={target.id}
                    type="button"
                    disabled={target.cyclic}
                    title={
                      target.cyclic
                        ? 'Cannot link because it would create a circular loop'
                        : `Link ${target.title} (${target.leafCount} outcomes)`
                    }
                    onClick={() => {
                      addOption(wheelId, target.title, 'wheel', target.id);
                      setQuickLinkOpen(false);
                    }}
                    className="pressable surface-hover inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <GitBranch className="h-3 w-3" style={{ color: 'var(--metal-mid)' }} />
                    <span className="truncate max-w-[140px]">{target.title}</span>
                    <span
                      className="font-mono-num text-[10px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {target.cyclic ? 'Cycle' : target.leafCount}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!quickNewSubTitle.trim()) return;
                createAndLinkSubWheel(wheelId, quickNewSubTitle);
                setQuickNewSubTitle('');
                setQuickLinkOpen(false);
              }}
              className="flex items-center gap-2 pt-1"
            >
              <input
                type="text"
                value={quickNewSubTitle}
                onChange={(e) => setQuickNewSubTitle(e.target.value)}
                placeholder="Or create new sub-wheel..."
                aria-label="New sub-wheel name"
                maxLength={120}
                className="flex-1 min-w-0 rounded-xl border px-3 py-1.5 text-xs"
                style={{
                  backgroundColor: 'var(--bg-base)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="submit"
                disabled={!quickNewSubTitle.trim()}
                className="pressable accent-hover inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--text-on-accent)',
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Create &amp; Link
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Options list */}
      <div
        className="flex-1 min-h-[160px] overflow-y-auto rounded-2xl border divide-y"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {resolvedSlices.length === 0 ? (
          <div className="p-6 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            Add at least two options above to start spinning.
          </div>
        ) : (
          resolvedSlices.map((slice, index) => {
            const opt = slice.option;
            const resolvedColor = resolveSliceColor(
              themeId,
              paletteId,
              index,
              resolvedSlices.length,
              opt.color,
            );
            const isLinked = opt.kind === 'wheel' && Boolean(opt.linkedWheelId);
            const linkedWheel =
              isLinked && opt.linkedWheelId ? wheels[opt.linkedWheelId] : undefined;
            const hasWarning =
              slice.status === 'empty-subwheel' ||
              slice.status === 'missing-subwheel' ||
              slice.status === 'cycle';

            const colorOpen = colorPickerOptionId === opt.id;
            const linkOpen = linkPickerOptionId === opt.id;
            const weightControlsDisabled = isWheelSpinning || slice.status !== 'active';
            const isExtractSelected = extractSelectedIds.includes(opt.id);
            const isCooldown = slice.status === 'cooldown';

            return (
              <div
                key={opt.id}
                draggable={!isWheelSpinning}
                onDragStart={() => {
                  if (!isWheelSpinning) setDragIndex(index);
                }}
                onDragOver={(e) => {
                  if (isWheelSpinning) return;
                  e.preventDefault();
                  if (dragIndex !== null && dragIndex !== index) {
                    setDragOverIndex(index);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverIndex === index) setDragOverIndex(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!isWheelSpinning && dragIndex !== null && dragIndex !== index) {
                    reorderOptions(wheelId, dragIndex, index);
                  }
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                onDragEnd={() => {
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                className="px-2.5 sm:px-3 py-2.5 transition-colors duration-150"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor:
                    dragOverIndex === index || (extractMode && isExtractSelected)
                      ? 'var(--accent-soft)'
                      : !opt.enabled || isCooldown
                        ? 'var(--bg-base)'
                        : 'transparent',
                  opacity: opt.enabled && !isCooldown ? 1 : 0.65,
                }}
              >
                {/* Clean 2-line responsive row: Line 1 = reorder/select + swatch + full label + %; Line 2 = meta/link badge + actions */}
                <div className="flex items-center gap-1.5 sm:gap-2">
                  {extractMode ? (
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={isExtractSelected}
                      aria-label={`Select ${opt.label} to extract`}
                      onClick={() =>
                        setExtractSelectedIds((prev) =>
                          prev.includes(opt.id)
                            ? prev.filter((id) => id !== opt.id)
                            : [...prev, opt.id],
                        )
                      }
                      className="pressable inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border cursor-pointer"
                      style={{
                        backgroundColor: isExtractSelected
                          ? 'var(--accent)'
                          : 'var(--bg-base)',
                        borderColor: isExtractSelected
                          ? 'var(--accent)'
                          : 'var(--border-strong)',
                        color: 'var(--text-on-accent)',
                      }}
                    >
                      {isExtractSelected && <Check className="h-3.5 w-3.5" />}
                    </button>
                  ) : (
                    /* Drag grip + ALWAYS-AVAILABLE accessible up/down reorder buttons */
                    <div className="flex items-center gap-0.5 shrink-0">
                      <GripVertical
                        className="h-3.5 w-3.5 cursor-grab hidden sm:block shrink-0"
                        style={{ color: 'var(--text-muted)' }}
                        aria-hidden="true"
                      />
                      <div className="flex flex-col">
                        <button
                          type="button"
                          disabled={isWheelSpinning || index === 0}
                          onClick={() => reorderOptions(wheelId, index, index - 1)}
                          aria-label={`Move ${opt.label} up`}
                          title="Move up"
                          className="pressable surface-hover inline-flex h-7 w-7 sm:h-6 sm:w-6 items-center justify-center rounded-md disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <ArrowUp className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={isWheelSpinning || index === resolvedSlices.length - 1}
                          onClick={() => reorderOptions(wheelId, index, index + 1)}
                          aria-label={`Move ${opt.label} down`}
                          title="Move down"
                          className="pressable surface-hover inline-flex h-7 w-7 sm:h-6 sm:w-6 items-center justify-center rounded-md disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <ArrowDown className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Color swatch button */}
                  <button
                    type="button"
                    disabled={isWheelSpinning}
                    onClick={() => {
                      setLinkPickerOptionId(null);
                      setColorPickerOptionId(colorOpen ? null : opt.id);
                    }}
                    aria-label={`Choose color for ${opt.label}`}
                    aria-expanded={colorOpen}
                    className="pressable surface-hover inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-lg shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <span
                      className="h-5 w-5 rounded-full border"
                      style={{
                        backgroundColor: resolvedColor,
                        borderColor: opt.color ? 'var(--accent-ink)' : 'var(--border-strong)',
                      }}
                    />
                  </button>

                  {/* Full-width editable label */}
                  <input
                    type="text"
                    disabled={isWheelSpinning}
                    value={opt.label}
                    onChange={(e) =>
                      updateOption(wheelId, opt.id, { label: e.target.value.slice(0, 120) })
                    }
                    aria-label={`Option ${index + 1} label`}
                    className="min-w-0 flex-1 bg-transparent text-sm font-medium rounded px-1.5 py-1 disabled:opacity-70"
                    style={{ color: 'var(--text-primary)' }}
                  />

                  {/* Crisp right-aligned percentage */}
                  <span
                    className="font-mono-num text-xs font-semibold shrink-0 px-1"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {formatPercentage(slice.percentage)}
                  </span>
                </div>

                {/* Line 2: sub-wheel badge / weight info on left, clean row actions on right */}
                <div className="mt-1.5 pl-9 sm:pl-12 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    {isLinked && (
                      <>
                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                          style={{
                            backgroundColor: 'var(--bg-surface-elevated)',
                            color: 'var(--accent-ink)',
                          }}
                        >
                          <CornerDownRight className="h-3 w-3 shrink-0" />
                          <span className="truncate max-w-[140px]">
                            {linkedWheel?.title ?? 'Missing wheel'}
                          </span>
                          <span className="font-mono-num opacity-80">
                            · {slice.leafCount}
                          </span>
                        </span>

                        {linkedWheel && (
                          <button
                            type="button"
                            disabled={isWheelSpinning}
                            onClick={() => setActiveWheel(linkedWheel.id)}
                            className="pressable inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-medium underline underline-offset-2 cursor-pointer disabled:opacity-45"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            <span>Open</span>
                            <ExternalLink className="h-2.5 w-2.5" />
                          </button>
                        )}
                      </>
                    )}

                    <span
                      className="font-mono-num text-[11px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {wheel.autoNormalize
                        ? `Auto · ${slice.autoWeight}`
                        : opt.weightMode === 'manual'
                          ? `Wt ${opt.manualWeight}`
                          : `Auto · ${slice.autoWeight}`}
                    </span>

                    {isCooldown && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent-ink)',
                        }}
                      >
                        <Clock className="h-3 w-3 shrink-0" />
                        <span>Cooldown</span>
                      </span>
                    )}

                    {hasWarning && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                        style={{
                          backgroundColor: 'rgba(245, 184, 65, 0.14)',
                          color: 'var(--status-warning)',
                        }}
                      >
                        <AlertTriangle className="h-3 w-3 shrink-0" />
                        <span>
                          {slice.status === 'empty-subwheel'
                            ? 'Empty sub-wheel'
                            : slice.status === 'cycle'
                              ? 'Circular link'
                              : 'Missing sub-wheel'}
                        </span>
                      </span>
                    )}
                  </div>

                  {/* Row controls: link, enable, delete (cleanly spaced) */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={isWheelSpinning}
                      onClick={() => {
                        setColorPickerOptionId(null);
                        setLinkPickerOptionId(linkOpen ? null : opt.id);
                      }}
                      aria-label={
                        isLinked
                          ? `Manage linked sub-wheel for ${opt.label}`
                          : `Link ${opt.label} to a sub-wheel`
                      }
                      aria-expanded={linkOpen}
                      title={isLinked ? 'Change or unlink sub-wheel' : 'Link to sub-wheel'}
                      className="pressable surface-hover inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-lg cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      style={{
                        color: isLinked ? 'var(--accent-ink)' : 'var(--text-muted)',
                        backgroundColor: linkOpen ? 'var(--accent-soft)' : 'transparent',
                      }}
                    >
                      {isLinked ? (
                        <Link2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                      ) : (
                        <GitBranch className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isWheelSpinning}
                      onClick={() => updateOption(wheelId, opt.id, { enabled: !opt.enabled })}
                      aria-label={opt.enabled ? `Hide ${opt.label}` : `Enable ${opt.label}`}
                      aria-pressed={opt.enabled}
                      title={opt.enabled ? 'Disable option' : 'Enable option'}
                      className="pressable surface-hover inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-lg cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      style={{ color: opt.enabled ? 'var(--text-secondary)' : 'var(--text-muted)' }}
                    >
                      {opt.enabled ? (
                        <Eye className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                      ) : (
                        <EyeOff className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isWheelSpinning}
                      onClick={() => deleteOption(wheelId, opt.id)}
                      aria-label={`Delete ${opt.label}`}
                      title="Delete option"
                      className="pressable surface-hover ml-1 inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-lg cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Custom Weights stepper row (shown only in Custom Weights mode) */}
                {!wheel.autoNormalize && opt.enabled && (
                  <div className="mt-2 ml-10 flex flex-wrap items-center gap-1.5">
                    <div
                      className="inline-flex items-center rounded-lg border"
                      style={{
                        backgroundColor: 'var(--bg-base)',
                        borderColor: 'var(--border-subtle)',
                        opacity: weightControlsDisabled ? 0.55 : 1,
                      }}
                    >
                      <button
                        type="button"
                        disabled={weightControlsDisabled}
                        onClick={() => handleStepWeight(slice, -1)}
                        aria-label={`Decrease weight for ${opt.label}`}
                        className="pressable inline-flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <WeightNumberInput
                        value={
                          opt.weightMode === 'manual' ? opt.manualWeight : slice.autoWeight
                        }
                        disabled={weightControlsDisabled}
                        ariaLabel={`Weight for ${opt.label}`}
                        onCommit={(val) =>
                          updateOption(wheelId, opt.id, {
                            weightMode: 'manual',
                            manualWeight: val,
                          })
                        }
                      />
                      <button
                        type="button"
                        disabled={weightControlsDisabled}
                        onClick={() => handleStepWeight(slice, 1)}
                        aria-label={`Increase weight for ${opt.label}`}
                        className="pressable inline-flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>

                    {opt.weightMode === 'manual' && (
                      <button
                        type="button"
                        disabled={weightControlsDisabled}
                        onClick={() =>
                          updateOption(wheelId, opt.id, { weightMode: 'auto', manualWeight: 1 })
                        }
                        className="pressable rounded-full border px-2 py-0.5 text-[11px] font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-muted)',
                        }}
                      >
                        Auto ({slice.autoWeight})
                      </button>
                    )}
                  </div>
                )}

                {/* Inline color picker popover */}
                {colorOpen && !isWheelSpinning && (
                  <div
                    className="mt-2.5 ml-8 rounded-xl border p-2.5 space-y-2"
                    style={{
                      backgroundColor: 'var(--bg-surface-elevated)',
                      borderColor: 'var(--border-strong)',
                    }}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      {themeSwatches.map((hex, sIdx) => (
                        <button
                          key={`${opt.id}-sw-${sIdx}`}
                          type="button"
                          onClick={() => {
                            updateOption(wheelId, opt.id, { color: hex });
                            setColorPickerOptionId(null);
                          }}
                          aria-label={`Set color to ${hex}`}
                          className="pressable h-7 w-7 rounded-full border cursor-pointer"
                          style={{
                            backgroundColor: hex,
                            borderColor:
                              opt.color?.toLowerCase() === hex.toLowerCase()
                                ? 'var(--accent-ink)'
                                : 'var(--border-subtle)',
                          }}
                        />
                      ))}

                      <label
                        className="pressable inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-base)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <input
                          type="color"
                          aria-label={`Custom color for ${opt.label}`}
                          value={resolvedColor}
                          onChange={(e) =>
                            updateOption(wheelId, opt.id, { color: e.target.value })
                          }
                          className="h-4 w-4 cursor-pointer bg-transparent border-0 p-0"
                        />
                        <span>Custom</span>
                      </label>

                      {opt.color && (
                        <button
                          type="button"
                          onClick={() => {
                            updateOption(wheelId, opt.id, { color: undefined });
                            setColorPickerOptionId(null);
                          }}
                          className="pressable ml-auto text-[11px] font-medium underline underline-offset-2 cursor-pointer"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          Reset to palette
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Inline sub-wheel link selector */}
                {linkOpen && !isWheelSpinning && (
                  <div
                    className="mt-2.5 ml-8 rounded-xl border p-2.5 space-y-2"
                    style={{
                      backgroundColor: 'var(--bg-surface-elevated)',
                      borderColor: 'var(--border-strong)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-xs font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        Link slice to a Sub-Wheel
                      </span>
                      {isLinked && (
                        <button
                          type="button"
                          onClick={() => {
                            updateOption(wheelId, opt.id, {
                              kind: 'item',
                              linkedWheelId: undefined,
                            });
                            setLinkPickerOptionId(null);
                          }}
                          className="pressable inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer"
                          style={{ color: 'var(--status-danger)' }}
                        >
                          <Link2Off className="h-3 w-3" />
                          Unlink
                        </button>
                      )}
                    </div>

                    {otherWheelMeta.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {otherWheelMeta.map((target) => {
                          const selected = opt.linkedWheelId === target.id;
                          return (
                            <button
                              key={target.id}
                              type="button"
                              disabled={target.cyclic}
                              onClick={() => {
                                updateOption(wheelId, opt.id, {
                                  kind: 'wheel',
                                  linkedWheelId: target.id,
                                  label: opt.label || target.title,
                                });
                                setLinkPickerOptionId(null);
                              }}
                              className="pressable surface-hover inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              style={{
                                backgroundColor: selected
                                  ? 'var(--accent-soft)'
                                  : 'var(--bg-base)',
                                borderColor: selected
                                  ? 'var(--border-strong)'
                                  : 'var(--border-subtle)',
                                color: 'var(--text-primary)',
                              }}
                            >
                              <span className="truncate max-w-[130px]">{target.title}</span>
                              <span
                                className="font-mono-num text-[10px]"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                {target.cyclic ? 'Cycle' : target.leafCount}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const title = rowNewSubTitle.trim() || opt.label || 'Sub-Wheel';
                        createAndLinkSubWheel(wheelId, title, opt.id);
                        setRowNewSubTitle('');
                        setLinkPickerOptionId(null);
                      }}
                      className="flex items-center gap-1.5 pt-1"
                    >
                      <input
                        type="text"
                        value={rowNewSubTitle}
                        onChange={(e) => setRowNewSubTitle(e.target.value)}
                        placeholder={`New sub-wheel (${opt.label})...`}
                        aria-label={`New sub-wheel name for ${opt.label}`}
                        maxLength={120}
                        className="flex-1 min-w-0 rounded-lg border px-2.5 py-1 text-xs"
                        style={{
                          backgroundColor: 'var(--bg-base)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      />
                      <button
                        type="submit"
                        className="pressable accent-hover inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold shrink-0 cursor-pointer"
                        style={{
                          backgroundColor: 'var(--accent)',
                          color: 'var(--text-on-accent)',
                        }}
                      >
                        <Plus className="h-3 w-3" />
                        Create &amp; Link
                      </button>
                    </form>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Configure Wheel footer (modes, stagger/roulette, mystery, spin duration) */}
      <div
        aria-label="Configure wheel"
        className="rounded-2xl border p-3 space-y-2.5 shrink-0"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Header + quick utilities */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className="text-xs font-semibold mr-1"
            style={{ color: 'var(--text-primary)' }}
          >
            Configure Wheel
          </span>

          <button
            type="button"
            disabled={isWheelSpinning}
            onClick={() => harmonizeSliceColors(wheelId)}
            title="Apply harmonious slice colors from current palette"
            className="pressable surface-hover inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <Palette className="h-3 w-3" />
            Harmonize
          </button>

          <button
            type="button"
            disabled={isWheelSpinning}
            onClick={() => resetWeightsToAuto(wheelId)}
            title="Reset all option weights back to auto"
            className="pressable surface-hover inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <RotateCcw className="h-3 w-3" />
            Reset Wt
          </button>

          <span
            className="ml-auto font-mono-num text-[11px]"
            style={{ color: 'var(--text-muted)' }}
          >
            {activeCount}/{wheel.options.length} active
          </span>
        </div>

        {/* 3 Wheel Mode Toggles: Elimination, Staggered Pockets, Mystery Mode */}
        {(() => {
          const isStaggered =
            Boolean(wheel.rouletteStyle) ||
            Boolean(wheel.staggerRepeat && wheel.staggerRepeat >= 2);
          return (
            <div className="space-y-2">
              <div
                role="group"
                aria-label="Wheel behavior modes"
                className="grid grid-cols-3 gap-1.5"
              >
                <button
                  type="button"
                  disabled={isWheelSpinning}
                  aria-pressed={Boolean(wheel.eliminationMode)}
                  onClick={() =>
                    setWheelEliminationMode(wheelId, !wheel.eliminationMode)
                  }
                  title="Knock out landed slices each round until 1 survivor remains"
                  className="pressable surface-hover inline-flex items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45"
                  style={{
                    backgroundColor: wheel.eliminationMode
                      ? 'var(--accent-soft)'
                      : 'var(--bg-surface-elevated)',
                    borderColor: wheel.eliminationMode
                      ? 'var(--border-strong)'
                      : 'var(--border-subtle)',
                    color: wheel.eliminationMode
                      ? 'var(--text-primary)'
                      : 'var(--text-secondary)',
                  }}
                >
                  <Flame
                    className="h-3.5 w-3.5 shrink-0"
                    style={{
                      color: wheel.eliminationMode
                        ? 'var(--accent-ink)'
                        : 'var(--text-muted)',
                    }}
                  />
                  <span>Elimination</span>
                </button>

                <button
                  type="button"
                  disabled={isWheelSpinning}
                  aria-pressed={isStaggered}
                  onClick={() => {
                    if (isStaggered) {
                      setWheelStaggerRepeat(wheelId, undefined);
                    } else {
                      setWheelStaggerRepeat(wheelId, 4);
                    }
                  }}
                  title="Distribute options into staggered pockets around the rim (generalized roulette)"
                  className="pressable surface-hover inline-flex items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45"
                  style={{
                    backgroundColor: isStaggered
                      ? 'var(--accent-soft)'
                      : 'var(--bg-surface-elevated)',
                    borderColor: isStaggered
                      ? 'var(--border-strong)'
                      : 'var(--border-subtle)',
                    color: isStaggered
                      ? 'var(--text-primary)'
                      : 'var(--text-secondary)',
                  }}
                >
                  <Disc3
                    className="h-3.5 w-3.5 shrink-0"
                    style={{
                      color: isStaggered
                        ? 'var(--accent-ink)'
                        : 'var(--text-muted)',
                    }}
                  />
                  <span>Stagger</span>
                </button>

                <button
                  type="button"
                  disabled={isWheelSpinning}
                  aria-pressed={Boolean(wheel.mysteryMode)}
                  onClick={() => setWheelMysteryMode(wheelId, !wheel.mysteryMode)}
                  title="Hide slice labels as ? until the wheel stops"
                  className="pressable surface-hover inline-flex items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45"
                  style={{
                    backgroundColor: wheel.mysteryMode
                      ? 'var(--accent-soft)'
                      : 'var(--bg-surface-elevated)',
                    borderColor: wheel.mysteryMode
                      ? 'var(--border-strong)'
                      : 'var(--border-subtle)',
                    color: wheel.mysteryMode
                      ? 'var(--text-primary)'
                      : 'var(--text-secondary)',
                  }}
                >
                  <EyeOff
                    className="h-3.5 w-3.5 shrink-0"
                    style={{
                      color: wheel.mysteryMode
                        ? 'var(--accent-ink)'
                        : 'var(--text-muted)',
                    }}
                  />
                  <span>Mystery</span>
                </button>
              </div>

              {/* Staggered Pocket Pattern Selector (appears whenever Stagger / Roulette is ON) */}
              {isStaggered && (
                <div
                  role="group"
                  aria-label="Staggered pocket pattern"
                  className="grid grid-cols-6 rounded-xl border p-0.5 gap-0.5"
                  style={{
                    backgroundColor: 'var(--bg-base)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {([2, 3, 4, 6] as const).map((rep) => {
                    const active = !wheel.rouletteStyle && wheel.staggerRepeat === rep;
                    return (
                      <button
                        key={rep}
                        type="button"
                        disabled={isWheelSpinning}
                        aria-pressed={active}
                        onClick={() => setWheelStaggerRepeat(wheelId, rep)}
                        className="pressable rounded-lg px-1 py-1 font-mono-num text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                        style={{
                          backgroundColor: active
                            ? 'var(--bg-surface-elevated)'
                            : 'transparent',
                          color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                          border: active
                            ? '1px solid var(--border-strong)'
                            : '1px solid transparent',
                        }}
                      >
                        {rep}x
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    disabled={isWheelSpinning}
                    aria-pressed={wheel.rouletteStyle === 'european'}
                    aria-label="Single Zero (37 pockets)"
                    onClick={() => setWheelRouletteStyle(wheelId, 'european')}
                    title="Single Zero (37 pockets)"
                    className="pressable rounded-lg px-1 py-1 font-mono-num text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                    style={{
                      backgroundColor:
                        wheel.rouletteStyle === 'european'
                          ? 'var(--bg-surface-elevated)'
                          : 'transparent',
                      color:
                        wheel.rouletteStyle === 'european'
                          ? 'var(--text-primary)'
                          : 'var(--text-muted)',
                      border:
                        wheel.rouletteStyle === 'european'
                          ? '1px solid var(--border-strong)'
                          : '1px solid transparent',
                    }}
                  >
                    0 (37)
                  </button>
                  <button
                    type="button"
                    disabled={isWheelSpinning}
                    aria-pressed={wheel.rouletteStyle === 'american'}
                    aria-label="Double Zero (38 pockets)"
                    onClick={() => setWheelRouletteStyle(wheelId, 'american')}
                    title="Double Zero (38 pockets)"
                    className="pressable rounded-lg px-1 py-1 font-mono-num text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                    style={{
                      backgroundColor:
                        wheel.rouletteStyle === 'american'
                          ? 'var(--bg-surface-elevated)'
                          : 'transparent',
                      color:
                        wheel.rouletteStyle === 'american'
                          ? 'var(--text-primary)'
                          : 'var(--text-muted)',
                      border:
                        wheel.rouletteStyle === 'american'
                          ? '1px solid var(--border-strong)'
                          : '1px solid transparent',
                    }}
                  >
                    00 (38)
                  </button>
                </div>
              )}
            </div>
          );
        })()}

        {/* Remove Winner toggle (when not in Elimination Mode) + Spin duration slider */}
        <div
          className="flex flex-col gap-2 pt-1.5"
          style={{ borderTop: '1px solid var(--border-subtle)' }}
        >
          {!wheel.eliminationMode && (
            <div className="flex items-center justify-between gap-3 select-none">
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Remove winner after spin
              </span>
              <button
                type="button"
                role="switch"
                disabled={isWheelSpinning}
                aria-checked={wheel.removeWinnerAfterSpin}
                aria-label="Remove winner after spin"
                onClick={() =>
                  updateWheel(wheelId, {
                    removeWinnerAfterSpin: !wheel.removeWinnerAfterSpin,
                  })
                }
                className="pressable relative inline-flex h-6 w-11 items-center rounded-full border p-0.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: wheel.removeWinnerAfterSpin
                    ? 'var(--accent)'
                    : 'var(--bg-surface-elevated)',
                  borderColor: wheel.removeWinnerAfterSpin
                    ? 'var(--accent)'
                    : 'var(--border-strong)',
                }}
              >
                <span
                  className="inline-block h-4 w-4 rounded-full transition-transform duration-150"
                  style={{
                    backgroundColor: wheel.removeWinnerAfterSpin
                      ? 'var(--text-on-accent)'
                      : 'var(--text-secondary)',
                    transform: wheel.removeWinnerAfterSpin
                      ? 'translateX(20px)'
                      : 'translateX(0px)',
                  }}
                />
              </button>
            </div>
          )}

          <div className="flex items-center gap-3">
            <label
              htmlFor={spinDurationId}
              className="text-xs font-medium shrink-0"
              style={{ color: 'var(--text-secondary)' }}
            >
              Spin duration
            </label>
            <input
              id={spinDurationId}
              type="range"
              disabled={isWheelSpinning}
              min={2}
              max={12}
              step={0.2}
              value={Math.min(12, Math.max(2, wheel.spinDurationSec))}
              onChange={(e) =>
                updateWheel(wheelId, { spinDurationSec: Number(e.target.value) })
              }
              className="spinitron-range flex-1 disabled:opacity-45"
            />
            <span
              className="font-mono-num text-xs w-10 text-right shrink-0"
              style={{ color: 'var(--text-primary)' }}
            >
              {wheel.spinDurationSec.toFixed(1)}s
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
