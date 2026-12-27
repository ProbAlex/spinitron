import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Copy,
  Download,
  FolderInput,
  GitBranch,
  Layers,
  Play,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useSpinitronStore } from '../../store/useSpinitronStore';
import { MiniWheelThumb } from './MiniWheelThumb';
import { computeWheelAutoLeafCount } from '../../core/probability';
import { buildSingleWheelBackupJson, triggerFileDownload } from '../../core/importExport';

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
  const duplicateWheel = useSpinitronStore((s) => s.duplicateWheel);
  const deleteWheel = useSpinitronStore((s) => s.deleteWheel);
  const pushToast = useSpinitronStore((s) => s.pushToast);

  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');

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

  const filteredIds = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return wheelOrder;
    return wheelOrder.filter((id) => {
      const w = wheels[id];
      if (!w) return false;
      if (w.title.toLowerCase().includes(q)) return true;
      return w.options.some((o) => o.label.toLowerCase().includes(q));
    });
  }, [query, wheelOrder, wheels]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim() || 'New Wheel';
    createWheel(title);
    setNewTitle('');
    setCreating(false);
    setNav('spin');
  };

  const handleExportSingle = (wheelId: string, title: string) => {
    const json = buildSingleWheelBackupJson(wheelId, useSpinitronStore.getState().workspace);
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'wheel';
    triggerFileDownload(`${slug}.spinitron.json`, json);
    pushToast(`Exported "${title}"`, { variant: 'success' });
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
            {wheelOrder.length === 1 ? 'saved wheel' : 'saved wheels'} ready to spin or
            link as sub-wheels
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

      {/* Inline "+ New Wheel" creator */}
      {creating && (
        <form
          onSubmit={handleCreate}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 rounded-2xl border p-3.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <input
            type="text"
            autoFocus
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Name your new wheel (e.g. Friday Movies, Team Standup)..."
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
              Create &amp; Open
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      )}

      {/* Search bar */}
      <div className="relative">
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

      {/* Wheel cards grid */}
      {filteredIds.length === 0 ? (
        <div
          className="rounded-2xl border p-8 text-center text-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-muted)',
          }}
        >
          No wheels matched &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredIds.map((id) => {
            const wheel = wheels[id];
            if (!wheel) return null;
            const isActive = activeWheelId === id;
            const directItems = wheel.options.length;
            const subWheelCount = wheel.options.filter(
              (o) => o.kind === 'wheel' && Boolean(o.linkedWheelId),
            ).length;
            const leafCount = leafCountByWheel[id] ?? 0;

            return (
              <article
                key={id}
                className="flex flex-col justify-between gap-4 rounded-2xl border p-4"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: isActive ? 'var(--border-strong)' : 'var(--border-subtle)',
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
                    <div className="flex items-start justify-between gap-2">
                      <h2
                        className="font-display text-base font-semibold tracking-[-0.015em] leading-snug truncate"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {wheel.title}
                      </h2>
                      {isActive && (
                        <span
                          className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                          style={{
                            backgroundColor: 'var(--accent-soft)',
                            color: 'var(--accent-ink)',
                          }}
                        >
                          Active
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
                      <span className="font-mono-num font-medium" style={{ color: 'var(--text-secondary)' }}>
                        {leafCount}
                      </span>{' '}
                      total final {leafCount === 1 ? 'outcome' : 'outcomes'}
                    </div>
                  </div>
                </div>

                {/* Actions row */}
                <div
                  className="flex items-center gap-1.5 pt-3"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveWheel(id);
                      setNav('spin');
                    }}
                    className="pressable accent-hover flex-1 inline-flex items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: isActive ? 'var(--accent)' : 'var(--bg-surface-elevated)',
                      color: isActive ? 'var(--text-on-accent)' : 'var(--text-primary)',
                    }}
                  >
                    <Play className="h-3.5 w-3.5" />
                    Open &amp; Spin
                  </button>

                  <button
                    type="button"
                    onClick={() => duplicateWheel(id)}
                    aria-label={`Duplicate ${wheel.title}`}
                    title="Duplicate wheel"
                    className="pressable surface-hover inline-flex h-8 w-8 items-center justify-center rounded-full border cursor-pointer"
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
                    className="pressable surface-hover inline-flex h-8 w-8 items-center justify-center rounded-full border cursor-pointer"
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
                    className="pressable surface-hover inline-flex h-8 w-8 items-center justify-center rounded-full border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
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
          })}
        </div>
      )}
    </div>
  );
}
