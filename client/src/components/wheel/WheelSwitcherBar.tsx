import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import {
  Check,
  ChevronDown,
  Disc3,
  Flame,
  GitBranch,
  History,
  Library,
  Pencil,
  PieChart,
  Plus,
  Share2,
  Star,
} from 'lucide-react';
import { useSpinitronStore } from '../../store/useSpinitronStore';
import { collectReachableWheelIds, computeWheelAutoLeafCount } from '../../core/probability';
import { createShareLink } from '../../core/api';
import type { ShareSnapshot, Wheel } from '../../core/types';

export interface WheelSwitcherBarProps {
  onOpenLeafOdds: () => void;
  onOpenHistory?: () => void;
  onToggleDesktopOptions?: () => void;
  desktopOptionsOpen?: boolean;
}

export function WheelSwitcherBar({
  onOpenLeafOdds,
  onOpenHistory,
  onToggleDesktopOptions,
  desktopOptionsOpen,
}: WheelSwitcherBarProps) {
  const wheels = useSpinitronStore((s) => s.workspace.wheels);
  const wheelOrder = useSpinitronStore((s) => s.workspace.wheelOrder);
  const activeWheelId = useSpinitronStore((s) => s.workspace.activeWheelId);
  const user = useSpinitronStore((s) => s.user);
  const setActiveWheel = useSpinitronStore((s) => s.setActiveWheel);
  const updateWheel = useSpinitronStore((s) => s.updateWheel);
  const toggleFavoriteWheel = useSpinitronStore((s) => s.toggleFavoriteWheel);
  const createWheel = useSpinitronStore((s) => s.createWheel);
  const createEliminationWheel = useSpinitronStore((s) => s.createEliminationWheel);
  const createRouletteWheel = useSpinitronStore((s) => s.createRouletteWheel);
  const setNav = useSpinitronStore((s) => s.setNav);
  const setStudioOpen = useSpinitronStore((s) => s.setStudioOpen);
  const pushToast = useSpinitronStore((s) => s.pushToast);

  const activeWheel = wheels[activeWheelId];
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState(activeWheel?.title ?? '');
  const [sharing, setSharing] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  const menuRef = useRef<HTMLDivElement | null>(null);
  const triggerBtnRef = useRef<HTMLButtonElement | null>(null);
  const listboxRef = useRef<HTMLDivElement | null>(null);
  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setDraftTitle(activeWheel?.title ?? '');
    setRenaming(false);
  }, [activeWheel?.id, activeWheel?.title]);

  useEffect(() => {
    if (renaming) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [renaming]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;

    // Focus the selected option (or first option) for keyboard navigation
    const raf = requestAnimationFrame(() => {
      const listbox = listboxRef.current;
      if (!listbox) return;
      const selected =
        listbox.querySelector<HTMLButtonElement>('[role="option"][aria-selected="true"]') ??
        listbox.querySelector<HTMLButtonElement>('[role="option"]');
      selected?.focus();
    });

    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        triggerBtnRef.current?.focus();
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const leafCountByWheel = useMemo(() => {
    const map: Record<string, number> = {};
    for (const id of wheelOrder) {
      if (wheels[id]) {
        map[id] = computeWheelAutoLeafCount(id, wheels).count;
      }
    }
    return map;
  }, [wheelOrder, wheels]);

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

  const { favoriteWheelIds, otherWheelIds } = useMemo(() => {
    const favs: string[] = [];
    const others: string[] = [];
    for (const id of wheelOrder) {
      const w = wheels[id];
      if (!w) continue;
      if (w.favorite) favs.push(id);
      else others.push(id);
    }
    return { favoriteWheelIds: favs, otherWheelIds: others };
  }, [wheelOrder, wheels]);

  if (!activeWheel) return null;

  const activeLeafCount = leafCountByWheel[activeWheel.id] ?? 0;
  const linkedCount = activeWheel.options.filter(
    (o) => o.kind === 'wheel' && o.linkedWheelId,
  ).length;

  const commitRename = () => {
    const trimmed = draftTitle.trim();
    if (trimmed && trimmed !== activeWheel.title) {
      updateWheel(activeWheel.id, { title: trimmed.slice(0, 120) });
    } else {
      setDraftTitle(activeWheel.title);
    }
    setRenaming(false);
  };

  const handleListboxKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const listbox = listboxRef.current;
    if (!listbox) return;
    const options = Array.from(listbox.querySelectorAll<HTMLButtonElement>('[role="option"]'));
    if (options.length === 0) return;

    const currentIndex = options.findIndex((el) => el === document.activeElement);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = currentIndex < 0 ? 0 : (currentIndex + 1) % options.length;
      options[next]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev =
        currentIndex <= 0 ? options.length - 1 : (currentIndex - 1 + options.length) % options.length;
      options[prev]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      options[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      options[options.length - 1]?.focus();
    }
  };

  const handleShare = async () => {
    if (!user) {
      pushToast('Sign in via Studio to create shareable public links.', {
        variant: 'default',
      });
      setStudioOpen(true);
      return;
    }
    if (sharing) return;
    setSharing(true);
    try {
      const prefs = useSpinitronStore.getState().workspace.preferences;
      const ids = collectReachableWheelIds(activeWheel.id, wheels);
      const subset: Record<string, Wheel> = {};
      for (const id of ids) {
        const w = wheels[id];
        if (w) subset[id] = w;
      }
      const snapshot: ShareSnapshot = {
        schemaVersion: 1,
        rootWheelId: activeWheel.id,
        wheels: subset,
        wheelOrder: ids,
        theme: prefs.theme,
        defaultWheelSkin: prefs.defaultWheelSkin,
        defaultPalette: prefs.defaultPalette,
      };
      const res = await createShareLink({ title: activeWheel.title, snapshot });
      const fullUrl = `${window.location.origin}/s/${res.slug}`;
      try {
        await navigator.clipboard.writeText(fullUrl);
        setCopiedShare(true);
        pushToast('Public share link copied to clipboard', { variant: 'success' });
        if (copyTimerRef.current !== null) {
          window.clearTimeout(copyTimerRef.current);
        }
        copyTimerRef.current = window.setTimeout(() => {
          copyTimerRef.current = null;
          setCopiedShare(false);
        }, 2400);
      } catch {
        pushToast(`Share link ready: ${fullUrl}`, { variant: 'success' });
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not create share link', {
        variant: 'danger',
      });
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2 px-1">
      {/* Left: Active wheel switcher & inline rename */}
      <div className="relative flex items-center gap-1.5 min-w-0 flex-1" ref={menuRef}>
        {renaming ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              commitRename();
            }}
            className="flex items-center gap-1.5 flex-1 min-w-0"
          >
            <input
              ref={renameInputRef}
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onBlur={commitRename}
              maxLength={120}
              aria-label="Wheel title"
              className="w-full min-w-0 rounded-full px-3.5 py-1.5 text-sm font-medium border"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            />
            <button
              type="submit"
              aria-label="Save wheel title"
              className="pressable inline-flex h-8 w-8 items-center justify-center rounded-full shrink-0 cursor-pointer"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--text-on-accent)',
              }}
            >
              <Check className="h-4 w-4" />
            </button>
          </form>
        ) : (
          <>
            <button
              ref={triggerBtnRef}
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-haspopup="listbox"
              aria-expanded={menuOpen}
              className="pressable surface-hover inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 max-w-full min-w-0 cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <span className="font-display text-[0.98rem] font-semibold tracking-[-0.015em] truncate">
                {activeWheel.title}
              </span>
              <span
                className="font-mono-num text-[11px] px-1.5 py-0.5 rounded-full shrink-0"
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  color: 'var(--text-secondary)',
                }}
              >
                {activeLeafCount}
              </span>
              <ChevronDown
                className="h-3.5 w-3.5 shrink-0 transition-transform duration-150"
                style={{
                  color: 'var(--text-muted)',
                  transform: menuOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                }}
              />
            </button>

            <button
              type="button"
              onClick={() => toggleFavoriteWheel(activeWheel.id)}
              aria-pressed={Boolean(activeWheel.favorite)}
              aria-label={
                activeWheel.favorite
                  ? `Unfavorite ${activeWheel.title}`
                  : `Favorite ${activeWheel.title}`
              }
              title={activeWheel.favorite ? 'Remove from favorites' : 'Pin to favorites'}
              className="pressable surface-hover inline-flex h-8 w-8 items-center justify-center rounded-full border shrink-0 cursor-pointer"
              style={{
                backgroundColor: activeWheel.favorite
                  ? 'var(--accent-soft)'
                  : 'var(--bg-surface)',
                borderColor: activeWheel.favorite
                  ? 'var(--border-strong)'
                  : 'var(--border-subtle)',
                color: activeWheel.favorite ? 'var(--accent-ink)' : 'var(--text-secondary)',
              }}
            >
              <Star
                className="h-3.5 w-3.5"
                fill={activeWheel.favorite ? 'currentColor' : 'none'}
              />
            </button>

            <button
              type="button"
              onClick={() => setRenaming(true)}
              aria-label="Rename active wheel"
              title="Rename wheel"
              className="pressable surface-hover inline-flex h-8 w-8 items-center justify-center rounded-full border shrink-0 cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          </>
        )}

        {/* Dropdown wheel picker */}
        {menuOpen && (
          <div
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              boxShadow: '0 14px 36px rgba(0, 0, 0, 0.45)',
              transformOrigin: 'top left',
            }}
            className="absolute left-0 top-full mt-2 z-40 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border p-1.5"
          >
            {/* Strict role="listbox" containing only wheel options (Favorites pinned on top) */}
            <div
              ref={listboxRef}
              role="listbox"
              aria-label="Switch wheel"
              onKeyDown={handleListboxKeyDown}
              className="max-h-72 overflow-y-auto space-y-0.5"
            >
              {[
                ...(favoriteWheelIds.length > 0
                  ? [{ kind: 'header' as const, label: 'Favorites' }]
                  : []),
                ...favoriteWheelIds.map((id) => ({ kind: 'item' as const, id })),
                ...(favoriteWheelIds.length > 0 && otherWheelIds.length > 0
                  ? [{ kind: 'header' as const, label: 'Other Wheels' }]
                  : []),
                ...otherWheelIds.map((id) => ({ kind: 'item' as const, id })),
              ].map((entry, idx) => {
                if (entry.kind === 'header') {
                  return (
                    <div
                      key={`hdr-${entry.label}-${idx}`}
                      role="presentation"
                      className="px-3 pt-2 pb-1 text-[11px] font-semibold"
                      style={{
                        color: 'var(--text-muted)',
                        borderTop:
                          idx > 0 ? '1px solid var(--border-subtle)' : undefined,
                      }}
                    >
                      {entry.label}
                    </div>
                  );
                }

                const id = entry.id;
                const w = wheels[id];
                if (!w) return null;
                const isSelected = id === activeWheel.id;
                const isFavorite = Boolean(w.favorite);
                const isSub = subWheelIds.has(id);
                const count = leafCountByWheel[id] ?? 0;
                const subLinks = w.options.filter(
                  (o) => o.kind === 'wheel' && o.linkedWheelId,
                ).length;

                return (
                  <button
                    key={id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      setActiveWheel(id);
                      setMenuOpen(false);
                      triggerBtnRef.current?.focus();
                    }}
                    className="pressable surface-hover flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm cursor-pointer"
                    style={{
                      backgroundColor: isSelected ? 'var(--accent-soft)' : 'transparent',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0 flex-1">
                      {isFavorite && (
                        <Star
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: 'var(--accent-ink)' }}
                          fill="currentColor"
                        />
                      )}
                      <span className="truncate font-medium">{w.title}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 shrink-0">
                      {w.eliminationMode && (
                        <Flame
                          className="h-3.5 w-3.5"
                          style={{ color: 'var(--accent-ink)' }}
                          aria-label="Elimination wheel"
                        />
                      )}
                      {(w.rouletteStyle || (w.staggerRepeat && w.staggerRepeat >= 2)) && (
                        <Disc3
                          className="h-3.5 w-3.5"
                          style={{ color: 'var(--accent-ink)' }}
                          aria-label={w.rouletteStyle ? 'True Roulette wheel' : 'Staggered wheel'}
                        />
                      )}
                      {isSub && !isFavorite && (
                        <span
                          className="text-[10px] rounded px-1.5 py-0.5"
                          style={{
                            backgroundColor: 'var(--bg-surface-elevated)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          Sub
                        </span>
                      )}
                      {subLinks > 0 && (
                        <GitBranch
                          className="h-3.5 w-3.5"
                          style={{ color: 'var(--metal-mid)' }}
                        />
                      )}
                      <span
                        className="font-mono-num text-xs"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {count}
                      </span>
                      {isSelected && (
                        <Check className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Footer actions outside role="listbox" — all 3 wheel types + Library */}
            <div
              className="mt-1.5 pt-2 space-y-1.5"
              style={{ borderTop: '1px solid var(--border-subtle)' }}
            >
              <div
                className="px-2 text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                New Wheel
              </div>
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    createWheel('New Wheel');
                    setMenuOpen(false);
                  }}
                  className="pressable surface-hover inline-flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-medium cursor-pointer"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Plus className="h-3 w-3 shrink-0" />
                  Standard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    createEliminationWheel('Elimination');
                    setMenuOpen(false);
                  }}
                  className="pressable surface-hover inline-flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-medium cursor-pointer"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Flame
                    className="h-3 w-3 shrink-0"
                    style={{ color: 'var(--accent-ink)' }}
                  />
                  Eliminate
                </button>
                <button
                  type="button"
                  onClick={() => {
                    createRouletteWheel('Roulette', 'european');
                    setMenuOpen(false);
                  }}
                  className="pressable surface-hover inline-flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-medium cursor-pointer"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Disc3
                    className="h-3 w-3 shrink-0"
                    style={{ color: 'var(--accent-ink)' }}
                  />
                  Roulette
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setNav('library');
                }}
                className="pressable surface-hover flex w-full items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Library className="h-3.5 w-3.5" />
                Manage Library &amp; Templates
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right: History & Cooldown, Outcome Odds (desktop), Share, and Desktop Options toggle */}
      <div className="flex items-center gap-1.5 shrink-0">
        {onOpenHistory && (
          <button
            type="button"
            onClick={onOpenHistory}
            aria-label="Open spin history and cooldown"
            className="hidden lg:inline-flex pressable surface-hover items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor:
                (activeWheel.cooldownCount ?? 0) > 0
                  ? 'var(--accent-soft)'
                  : 'var(--bg-surface)',
              borderColor:
                (activeWheel.cooldownCount ?? 0) > 0
                  ? 'var(--border-strong)'
                  : 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <History
              className="h-3.5 w-3.5"
              style={{
                color:
                  (activeWheel.cooldownCount ?? 0) > 0
                    ? 'var(--accent-ink)'
                    : 'var(--metal-mid)',
              }}
            />
            <span>History</span>
            {(activeWheel.recentSpins?.length ?? 0) > 0 && (
              <span
                className="font-mono-num text-[11px]"
                style={{ color: 'var(--text-muted)' }}
              >
                ({activeWheel.recentSpins!.length})
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onOpenLeafOdds}
          className="hidden lg:inline-flex pressable surface-hover items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <PieChart className="h-3.5 w-3.5" style={{ color: 'var(--metal-mid)' }} />
          <span>Outcome Odds</span>
          {linkedCount > 0 && (
            <span
              className="font-mono-num text-[11px]"
              style={{ color: 'var(--text-muted)' }}
            >
              ({activeLeafCount})
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={handleShare}
          disabled={sharing}
          title={user ? 'Create & copy public share link' : 'Sign in to share public wheel links'}
          className="pressable surface-hover inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-60"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          {copiedShare ? (
            <Check className="h-3.5 w-3.5" style={{ color: 'var(--status-success)' }} />
          ) : (
            <Share2 className="h-3.5 w-3.5" />
          )}
          <span className="hidden sm:inline">{copiedShare ? 'Copied' : 'Share'}</span>
        </button>

        {onToggleDesktopOptions && (
          <button
            type="button"
            onClick={onToggleDesktopOptions}
            aria-expanded={desktopOptionsOpen}
            className="hidden lg:inline-flex pressable surface-hover items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: desktopOptionsOpen ? 'var(--accent-soft)' : 'var(--bg-surface)',
              borderColor: desktopOptionsOpen ? 'var(--border-strong)' : 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            {desktopOptionsOpen ? 'Hide Options' : 'Edit Options'}
          </button>
        )}
      </div>
    </div>
  );
}
