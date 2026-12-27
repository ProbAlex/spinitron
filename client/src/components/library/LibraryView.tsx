import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Copy,
  Disc3,
  Download,
  EyeOff,
  Flame,
  FolderInput,
  GitBranch,
  Layers,
  LayoutGrid,
  Play,
  Plus,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { useSpinitronStore } from '../../store/useSpinitronStore';
import { MiniWheelThumb } from './MiniWheelThumb';
import { computeWheelAutoLeafCount } from '../../core/probability';
import { buildSingleWheelBackupJson, triggerFileDownload } from '../../core/importExport';
import { WHEEL_TEMPLATES } from '../../core/templates';
import type { RouletteStyle, WheelCreationType } from '../../core/types';

type LibraryFilter = 'all' | 'favorites' | 'top-level';

export function LibraryView() {
  const wheels = useSpinitronStore((s) => s.workspace.wheels);
  const wheelOrder = useSpinitronStore((s) => s.workspace.wheelOrder);
  const activeWheelId = useSpinitronStore((s) => s.workspace.activeWheelId);
  const themeId = useSpinitronStore((s) => s.workspace.preferences.theme);
  const defaultPalette = useSpinitronStore((s) => s.workspace.preferences.defaultPalette);
  const setActiveWheel = useSpinitronStore((s) => s.setActiveWheel);
  const setNav = useSpinitronStore((s) => s.setNav);
  const setImportExportOpen = useSpinitronStore((s) => s.setImportExportOpen);
  const createWheel = useSpinitronStore((s) => s.createWheel);
  const createEliminationWheel = useSpinitronStore((s) => s.createEliminationWheel);
  const createRouletteWheel = useSpinitronStore((s) => s.createRouletteWheel);
  const createWheelFromTemplate = useSpinitronStore((s) => s.createWheelFromTemplate);
  const duplicateWheel = useSpinitronStore((s) => s.duplicateWheel);
  const deleteWheel = useSpinitronStore((s) => s.deleteWheel);
  const toggleFavoriteWheel = useSpinitronStore((s) => s.toggleFavoriteWheel);
  const reorderWheels = useSpinitronStore((s) => s.reorderWheels);
  const pushToast = useSpinitronStore((s) => s.pushToast);

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newWheelKind, setNewWheelKind] = useState<WheelCreationType>('standard');
  const [newRouletteStyle, setNewRouletteStyle] = useState<RouletteStyle>('european');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  // Detect which wheels are referenced as a linked sub-wheel of another wheel
  const subWheelIds = useMemo(() => {
    const linked = new Set<string>();
    for (const id of wheelOrder) {
      const w = wheels[id];
      if (!w) continue;
      for (const opt of w.options) {
        if (opt.kind === 'wheel' && opt.linkedWheelId && opt.linkedWheelId !== id) {
          linked.add(opt.linkedWheelId);
        }
      }
    }
    return linked;
  }, [wheelOrder, wheels]);

  // Memoize recursive leaf counts keyed by wheels so search typing stays instant
  const leafCountByWheel = useMemo(() => {
    const map: Record<string, number> = {};
    for (const id of wheelOrder) {
      if (wheels[id]) {
        map[id] = computeWheelAutoLeafCount(id, wheels).count;
      }
    }
    return map;
  }, [wheelOrder, wheels]);

  const favoriteCount = useMemo(
    () => wheelOrder.filter((id) => Boolean(wheels[id]?.favorite)).length,
    [wheelOrder, wheels],
  );

  const topLevelCount = useMemo(
    () => wheelOrder.filter((id) => Boolean(wheels[id]) && !subWheelIds.has(id)).length,
    [wheelOrder, wheels, subWheelIds],
  );

  const trimmedQuery = query.trim().toLowerCase();
  const canReorder = trimmedQuery.length === 0;

  const filteredIds = useMemo(() => {
    return wheelOrder.filter((id) => {
      const w = wheels[id];
      if (!w) return false;
      if (filter === 'favorites' && !w.favorite) return false;
      if (filter === 'top-level' && subWheelIds.has(id)) return false;
      if (!trimmedQuery) return true;
      if (w.title.toLowerCase().includes(trimmedQuery)) return true;
      return w.options.some((o) => o.label.toLowerCase().includes(trimmedQuery));
    });
  }, [trimmedQuery, filter, wheelOrder, wheels, subWheelIds]);

  const favoriteIds = useMemo(
    () => filteredIds.filter((id) => Boolean(wheels[id]?.favorite)),
    [filteredIds, wheels],
  );

  const otherIds = useMemo(
    () => filteredIds.filter((id) => !wheels[id]?.favorite),
    [filteredIds, wheels],
  );

  const showGroupedSections =
    filter === 'all' && trimmedQuery.length === 0 && favoriteIds.length > 0;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (newWheelKind === 'roulette') {
      createRouletteWheel(newTitle.trim() || 'Roulette', newRouletteStyle);
    } else if (newWheelKind === 'elimination') {
      createEliminationWheel(newTitle.trim() || 'Elimination');
    } else {
      createWheel(newTitle.trim() || 'New Wheel');
    }
    setNewTitle('');
    setNewWheelKind('standard');
    setCreating(false);
    setNav('spin');
  };

  const handleExportSingle = (wheelId: string, title: string) => {
    const json = buildSingleWheelBackupJson(wheelId, useSpinitronStore.getState().workspace);
    const slug =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'wheel';
    triggerFileDownload(`${slug}.spinitron.json`, json);
    pushToast(`Exported "${title}"`, { variant: 'success' });
  };

  const renderWheelCard = (id: string, groupIds: string[], indexInGroup: number) => {
    const wheel = wheels[id];
    if (!wheel) return null;

    const isActive = activeWheelId === id;
    const isFavorite = Boolean(wheel.favorite);
    const isSubWheel = subWheelIds.has(id);
    const directItems = wheel.options.length;
    const subWheelCount = wheel.options.filter(
      (o) => o.kind === 'wheel' && Boolean(o.linkedWheelId),
    ).length;
    const leafCount = leafCountByWheel[id] ?? 0;

    const prevId = indexInGroup > 0 ? groupIds[indexInGroup - 1] : undefined;
    const nextId = indexInGroup < groupIds.length - 1 ? groupIds[indexInGroup + 1] : undefined;
    const isDragging = draggedId === id;
    const isDragOver = dragOverId === id && draggedId !== null && draggedId !== id;

    // Only allow dropping onto a card in the same visual section so items don't jump sections unexpectedly
    const draggedInSameGroup = draggedId !== null && groupIds.includes(draggedId);

    return (
      <article
        key={id}
        data-wheel-id={id}
        draggable={canReorder && groupIds.length > 1}
        onDragStart={(e) => {
          if (!canReorder || groupIds.length <= 1) return;
          setDraggedId(id);
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', id);
        }}
        onDragOver={(e) => {
          if (!canReorder || !draggedInSameGroup || draggedId === id) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (dragOverId !== id) setDragOverId(id);
        }}
        onDragLeave={() => {
          if (dragOverId === id) setDragOverId(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          if (canReorder && draggedInSameGroup && draggedId && draggedId !== id) {
            reorderWheels(draggedId, id);
          }
          setDraggedId(null);
          setDragOverId(null);
        }}
        onDragEnd={() => {
          setDraggedId(null);
          setDragOverId(null);
        }}
        className="flex flex-col justify-between gap-4 rounded-2xl border p-4 transition-[border-color,opacity,transform] duration-150"
        style={{
          backgroundColor: isDragOver ? 'var(--bg-surface-elevated)' : 'var(--bg-surface)',
          borderColor: isDragOver
            ? 'var(--accent)'
            : isActive
              ? 'var(--border-strong)'
              : 'var(--border-subtle)',
          opacity: isDragging ? 0.52 : 1,
        }}
      >
        <div className="flex items-start gap-3.5 min-w-0">
          <MiniWheelThumb
            wheelId={id}
            wheels={wheels}
            themeId={themeId}
            defaultPalette={defaultPalette}
            size={68}
          />

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-start justify-between gap-1.5">
              <div className="min-w-0 flex-1">
                <h2
                  className="font-display text-base font-semibold tracking-[-0.015em] leading-snug truncate"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {wheel.title}
                </h2>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleFavoriteWheel(id)}
                  aria-pressed={isFavorite}
                  aria-label={
                    isFavorite ? `Unfavorite ${wheel.title}` : `Favorite ${wheel.title}`
                  }
                  title={isFavorite ? 'Remove from favorites' : 'Pin to favorites'}
                  className="pressable surface-hover inline-flex h-8 w-8 items-center justify-center rounded-full border cursor-pointer"
                  style={{
                    backgroundColor: isFavorite
                      ? 'var(--accent-soft)'
                      : 'var(--bg-surface-elevated)',
                    borderColor: isFavorite ? 'var(--border-strong)' : 'var(--border-subtle)',
                    color: isFavorite ? 'var(--accent-ink)' : 'var(--text-muted)',
                  }}
                >
                  <Star
                    className="h-3.5 w-3.5"
                    fill={isFavorite ? 'currentColor' : 'none'}
                  />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {isActive && (
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent-ink)',
                  }}
                >
                  Active
                </span>
              )}
              {wheel.eliminationMode && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor: 'var(--bg-surface-elevated)',
                    color: 'var(--accent-ink)',
                  }}
                >
                  <Flame className="h-2.5 w-2.5" aria-hidden="true" />
                  Elimination
                </span>
              )}
              {wheel.rouletteStyle ? (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor: 'var(--bg-surface-elevated)',
                    color: 'var(--accent-ink)',
                  }}
                >
                  <Disc3 className="h-2.5 w-2.5" aria-hidden="true" />
                  Roulette ({wheel.rouletteStyle === 'american' ? '38' : '37'})
                </span>
              ) : wheel.staggerRepeat && wheel.staggerRepeat >= 2 ? (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor: 'var(--bg-surface-elevated)',
                    color: 'var(--accent-ink)',
                  }}
                >
                  <Disc3 className="h-2.5 w-2.5" aria-hidden="true" />
                  Staggered {wheel.staggerRepeat}x
                </span>
              ) : null}
              {wheel.mysteryMode && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium"
                  style={{
                    backgroundColor: 'var(--bg-surface-elevated)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <EyeOff className="h-2.5 w-2.5" aria-hidden="true" />
                  Mystery
                </span>
              )}
              {isSubWheel && (
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                  style={{
                    backgroundColor: 'var(--bg-surface-elevated)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Sub-wheel
                </span>
              )}
            </div>

            <div
              className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span className="inline-flex items-center gap-1 font-mono-num">
                <Layers className="h-3 w-3" style={{ color: 'var(--text-muted)' }} />
                {directItems} {directItems === 1 ? 'slice' : 'slices'}
              </span>

              {subWheelCount > 0 && (
                <span className="inline-flex items-center gap-1 font-mono-num">
                  <GitBranch className="h-3 w-3" style={{ color: 'var(--metal-mid)' }} />
                  {subWheelCount} linked
                </span>
              )}
            </div>

            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <span
                className="font-mono-num font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                {leafCount}
              </span>{' '}
              total final {leafCount === 1 ? 'outcome' : 'outcomes'}
            </div>
          </div>
        </div>

        {/* Actions row (fits cleanly on a single line across mobile and desktop) */}
        <div
          className="flex items-center gap-1 pt-3"
          style={{ borderTop: '1px solid var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={() => {
              setActiveWheel(id);
              setNav('spin');
            }}
            className="pressable accent-hover flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: isActive ? 'var(--accent)' : 'var(--bg-surface-elevated)',
              color: isActive ? 'var(--text-on-accent)' : 'var(--text-primary)',
            }}
          >
            <Play className="h-3.5 w-3.5 shrink-0" />
            <span>Open &amp; Spin</span>
          </button>

          {/* Accessible touch & keyboard reorder controls */}
          {canReorder && groupIds.length > 1 && (
            <>
              <button
                type="button"
                disabled={!prevId}
                onClick={() => {
                  if (prevId) reorderWheels(id, prevId);
                }}
                aria-label={`Move ${wheel.title} earlier`}
                title="Move earlier"
                className="pressable surface-hover inline-flex h-8 w-8 xl:h-7 xl:w-7 shrink-0 items-center justify-center rounded-full border cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={!nextId}
                onClick={() => {
                  if (nextId) reorderWheels(id, nextId);
                }}
                aria-label={`Move ${wheel.title} later`}
                title="Move later"
                className="pressable surface-hover inline-flex h-8 w-8 xl:h-7 xl:w-7 shrink-0 items-center justify-center rounded-full border cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => duplicateWheel(id)}
            aria-label={`Duplicate ${wheel.title}`}
            title="Duplicate wheel"
            className="pressable surface-hover inline-flex h-8 w-8 xl:h-7 xl:w-7 shrink-0 items-center justify-center rounded-full border cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <Copy className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => handleExportSingle(id, wheel.title)}
            aria-label={`Export ${wheel.title}`}
            title="Export wheel JSON"
            className="pressable surface-hover inline-flex h-8 w-8 xl:h-7 xl:w-7 shrink-0 items-center justify-center rounded-full border cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <Download className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => deleteWheel(id)}
            disabled={wheelOrder.length <= 1}
            aria-label={`Delete ${wheel.title}`}
            title="Delete wheel"
            className="pressable surface-hover inline-flex h-8 w-8 xl:h-7 xl:w-7 shrink-0 items-center justify-center rounded-full border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-muted)',
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </article>
    );
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-5 pb-[calc(6.5rem+var(--safe-bottom))] lg:pb-10 space-y-5">
      {/* Header & actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1
            className="font-display text-2xl sm:text-[1.75rem] font-semibold tracking-[-0.025em]"
            style={{ color: 'var(--text-primary)' }}
          >
            Wheel Library
          </h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            <span className="font-mono-num">{wheelOrder.length}</span>{' '}
            {wheelOrder.length === 1 ? 'saved wheel' : 'saved wheels'} · Star top-level wheels
            to keep them pinned above sub-wheels
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setImportExportOpen(true)}
            className="pressable surface-hover inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <FolderInput className="h-3.5 w-3.5" />
            Import / Export
          </button>

          <button
            type="button"
            onClick={() => setCreating((c) => !c)}
            className="pressable accent-hover inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--text-on-accent)',
            }}
          >
            <Plus className="h-4 w-4" />
            New Wheel
          </button>
        </div>
      </div>

      {/* Inline "+ New Wheel" creator: 3 Wheel Types + separate Templates section below */}
      {creating && (
        <div
          className="space-y-4 rounded-2xl border p-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <form onSubmit={handleCreate} className="space-y-3">
            {/* Wheel Type selector: Standard, Elimination, True Roulette */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label="New wheel type"
                className="inline-flex flex-wrap rounded-xl border p-0.5 gap-0.5"
                style={{
                  backgroundColor: 'var(--bg-base)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <button
                  type="button"
                  aria-pressed={newWheelKind === 'standard'}
                  onClick={() => setNewWheelKind('standard')}
                  className="pressable rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor:
                      newWheelKind === 'standard' ? 'var(--bg-surface-elevated)' : 'transparent',
                    color:
                      newWheelKind === 'standard' ? 'var(--text-primary)' : 'var(--text-muted)',
                    border:
                      newWheelKind === 'standard'
                        ? '1px solid var(--border-strong)'
                        : '1px solid transparent',
                  }}
                >
                  Standard
                </button>
                <button
                  type="button"
                  aria-pressed={newWheelKind === 'elimination'}
                  onClick={() => setNewWheelKind('elimination')}
                  className="pressable inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor:
                      newWheelKind === 'elimination' ? 'var(--bg-surface-elevated)' : 'transparent',
                    color:
                      newWheelKind === 'elimination' ? 'var(--text-primary)' : 'var(--text-muted)',
                    border:
                      newWheelKind === 'elimination'
                        ? '1px solid var(--border-strong)'
                        : '1px solid transparent',
                  }}
                >
                  <Flame className="h-3.5 w-3.5" style={{ color: 'var(--accent-ink)' }} />
                  Elimination
                </button>
                <button
                  type="button"
                  aria-pressed={newWheelKind === 'roulette'}
                  onClick={() => setNewWheelKind('roulette')}
                  className="pressable inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor:
                      newWheelKind === 'roulette' ? 'var(--bg-surface-elevated)' : 'transparent',
                    color:
                      newWheelKind === 'roulette' ? 'var(--text-primary)' : 'var(--text-muted)',
                    border:
                      newWheelKind === 'roulette'
                        ? '1px solid var(--border-strong)'
                        : '1px solid transparent',
                  }}
                >
                  <Disc3 className="h-3.5 w-3.5" style={{ color: 'var(--accent-ink)' }} />
                  True Roulette
                </button>
              </div>

              {newWheelKind === 'roulette' && (
                <div
                  role="group"
                  aria-label="Roulette table layout"
                  className="inline-flex items-center gap-1.5"
                >
                  <button
                    type="button"
                    aria-pressed={newRouletteStyle === 'european'}
                    onClick={() => setNewRouletteStyle('european')}
                    className="pressable surface-hover rounded-full border px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                    style={{
                      backgroundColor:
                        newRouletteStyle === 'european'
                          ? 'var(--accent-soft)'
                          : 'var(--bg-base)',
                      borderColor:
                        newRouletteStyle === 'european'
                          ? 'var(--border-strong)'
                          : 'var(--border-subtle)',
                      color:
                        newRouletteStyle === 'european'
                          ? 'var(--text-primary)'
                          : 'var(--text-secondary)',
                    }}
                  >
                    Single Zero (37)
                  </button>
                  <button
                    type="button"
                    aria-pressed={newRouletteStyle === 'american'}
                    onClick={() => setNewRouletteStyle('american')}
                    className="pressable surface-hover rounded-full border px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                    style={{
                      backgroundColor:
                        newRouletteStyle === 'american'
                          ? 'var(--accent-soft)'
                          : 'var(--bg-base)',
                      borderColor:
                        newRouletteStyle === 'american'
                          ? 'var(--border-strong)'
                          : 'var(--border-subtle)',
                      color:
                        newRouletteStyle === 'american'
                          ? 'var(--text-primary)'
                          : 'var(--text-secondary)',
                    }}
                  >
                    Double Zero (38)
                  </button>
                </div>
              )}
            </div>

            {newWheelKind === 'elimination' && (
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Knocks out the landed slice each round until only{' '}
                <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                  one last survivor
                </span>{' '}
                remains. You can also toggle Elimination or Staggered pockets anytime in Configure Wheel.
              </p>
            )}

            {newWheelKind === 'roulette' && (
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                3 editable options with authentic staggered pockets:{' '}
                <span className="font-mono-num font-medium" style={{ color: 'var(--text-primary)' }}>
                  Red 18 ({newRouletteStyle === 'american' ? '47.4%' : '48.6%'})
                </span>
                {' · '}
                <span className="font-mono-num font-medium" style={{ color: 'var(--text-primary)' }}>
                  Black 18 ({newRouletteStyle === 'american' ? '47.4%' : '48.6%'})
                </span>
                {' · '}
                <span className="font-mono-num font-medium" style={{ color: 'var(--text-primary)' }}>
                  Green {newRouletteStyle === 'american' ? '2 (5.3%)' : '1 (2.7%)'}
                </span>
                .
              </p>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <input
                type="text"
                autoFocus
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={
                  newWheelKind === 'roulette'
                    ? 'Name your roulette wheel (defaults to "Roulette")...'
                    : newWheelKind === 'elimination'
                      ? 'Name your elimination wheel (e.g. Movie Knockout)...'
                      : 'Name your new wheel (e.g. Friday Movies, Team Standup)...'
                }
                aria-label="New wheel title"
                maxLength={120}
                className="flex-1 min-w-0 rounded-xl border px-3.5 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-base)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              <div className="flex items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setCreating(false);
                    setNewTitle('');
                    setNewWheelKind('standard');
                  }}
                  className="pressable surface-hover rounded-full border px-3.5 py-2 text-xs font-medium cursor-pointer"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="pressable accent-hover inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--text-on-accent)',
                  }}
                >
                  {newWheelKind === 'roulette'
                    ? 'Create Roulette'
                    : newWheelKind === 'elimination'
                      ? 'Create Elimination'
                      : 'Create & Open'}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </form>

          {/* Dedicated Templates section under New Wheel */}
          <div
            aria-label="Starter wheel templates"
            className="pt-3.5 space-y-2.5"
            style={{ borderTop: '1px solid var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5">
                <LayoutGrid
                  className="h-3.5 w-3.5"
                  style={{ color: 'var(--metal-mid)' }}
                  aria-hidden="true"
                />
                <span
                  className="text-xs font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Templates
                </span>
              </div>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Pre-filled starter lists you can edit anytime
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {WHEEL_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    createWheelFromTemplate(tpl);
                    setCreating(false);
                    setNewTitle('');
                    setNewWheelKind('standard');
                    setNav('spin');
                  }}
                  className="pressable surface-hover flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="min-w-0">
                    <div
                      className="text-xs font-semibold truncate"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {tpl.title}
                    </div>
                    <div
                      className="text-[11px] truncate"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {tpl.subtitle}
                    </div>
                  </div>
                  <ArrowUpRight
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--text-muted)' }}
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Search + compact filter pills (not tabs) */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="relative flex-1 min-w-0">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search wheels or options..."
            aria-label="Search saved wheels"
            className="w-full rounded-2xl border pl-10 pr-4 py-2.5 text-sm"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          />
        </div>

        <div
          role="group"
          aria-label="Filter library wheels"
          className="flex flex-wrap items-center gap-1.5 shrink-0"
        >
          {(
            [
              { id: 'all', label: 'All', count: wheelOrder.length },
              { id: 'favorites', label: 'Favorites', count: favoriteCount },
              { id: 'top-level', label: 'Top-Level', count: topLevelCount },
            ] as const
          ).map((item) => {
            const selected = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={selected}
                onClick={() => setFilter(item.id)}
                className="pressable surface-hover inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  borderColor: selected ? 'var(--border-strong)' : 'var(--border-subtle)',
                  color: selected ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                {item.id === 'favorites' && (
                  <Star
                    className="h-3.5 w-3.5"
                    style={{ color: 'var(--accent-ink)' }}
                    fill={selected ? 'currentColor' : 'none'}
                  />
                )}
                <span>{item.label}</span>
                <span
                  className="font-mono-num text-[11px]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Wheel cards */}
      {filteredIds.length === 0 ? (
        <div
          className="rounded-2xl border p-8 text-center text-sm space-y-2"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-muted)',
          }}
        >
          <p>
            {trimmedQuery
              ? `No wheels matched "${query}".`
              : filter === 'favorites'
                ? 'No favorite wheels yet. Star any wheel to keep it pinned at the top.'
                : 'No top-level wheels found.'}
          </p>
          {filter !== 'all' && !trimmedQuery && (
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="pressable surface-hover inline-flex items-center rounded-full border px-3.5 py-1.5 text-xs font-medium cursor-pointer"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              Show All Wheels
            </button>
          )}
        </div>
      ) : showGroupedSections ? (
        <div className="space-y-6">
          {/* Pinned Favorites section */}
          <section aria-label="Favorite wheels" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2
                className="inline-flex items-center gap-2 text-sm font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                <Star
                  className="h-4 w-4"
                  style={{ color: 'var(--accent-ink)' }}
                  fill="currentColor"
                />
                <span>Favorites</span>
                <span
                  className="font-mono-num text-xs font-normal"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {favoriteIds.length}
                </span>
              </h2>
              {favoriteIds.length > 1 && (
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Drag or use arrows to reorder
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {favoriteIds.map((id, idx) => renderWheelCard(id, favoriteIds, idx))}
            </div>
          </section>

          {/* Remaining wheels section */}
          {otherIds.length > 0 && (
            <section aria-label="All other wheels" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2
                  className="inline-flex items-center gap-2 text-sm font-semibold"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <span>Other Wheels</span>
                  <span
                    className="font-mono-num text-xs font-normal"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {otherIds.length}
                  </span>
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {otherIds.map((id, idx) => renderWheelCard(id, otherIds, idx))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredIds.map((id, idx) => renderWheelCard(id, filteredIds, idx))}
        </div>
      )}
    </div>
  );
}
