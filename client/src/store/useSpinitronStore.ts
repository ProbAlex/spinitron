import { create } from 'zustand';
import { get as idbGet, set as idbSet } from 'idb-keyval';
import type {
  AuthUser,
  CoinConfig,
  CoinFlipRecord,
  DiceConfig,
  DrawConfig,
  NavDestination,
  RouletteStyle,
  SlicePaletteId,
  SpinRecord,
  ThemeId,
  Wheel,
  WheelOption,
  WheelSkinId,
  WorkspaceData,
  WorkspacePreferences,
} from '../core/types';
import type { WheelTemplate } from '../core/templates';
import {
  createDefaultDiceConfig,
  createDefaultDrawConfig,
  createStarterWorkspace,
} from '../core/starterData';
import { applyThemeToDocument, resolveSliceColor } from '../core/themes';
import { cryptoShuffle, wouldCreateCycle } from '../core/probability';
import { makeId, sanitizeWorkspaceData } from '../core/importExport';
import {
  ApiError,
  fetchCloudWorkspace,
  getMe,
  loginAccount,
  logoutAccount,
  registerAccount,
  saveCloudWorkspace,
} from '../core/api';

const STORAGE_KEY = 'spinitron-workspace-v1';
const MAX_UNDO = 25;
const MAX_WHEELS = 200;
const LOCAL_WRITE_DEBOUNCE_MS = 300;

export interface ToastItem {
  id: string;
  message: string;
  variant: 'default' | 'success' | 'warning' | 'danger';
  canUndo?: boolean;
}

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'offline' | 'error';

interface SpinitronState {
  workspace: WorkspaceData;
  hydrated: boolean;
  nav: NavDestination;
  isStudioOpen: boolean;
  isImportExportOpen: boolean;
  isWheelSpinning: boolean;
  coinHistory: CoinFlipRecord[];
  undoStack: WorkspaceData[];
  toasts: ToastItem[];
  user: AuthUser | null;
  cloudRevision: number | null;
  syncStatus: SyncStatus;
  syncError: string | null;

  // Navigation & UI panels
  setNav: (nav: NavDestination) => void;
  setStudioOpen: (open: boolean) => void;
  setImportExportOpen: (open: boolean) => void;
  setWheelSpinning: (spinning: boolean) => void;

  // Lifecycle & persistence
  bootstrap: () => Promise<void>;
  pushToast: (message: string, opts?: { variant?: ToastItem['variant']; canUndo?: boolean }) => void;
  dismissToast: (id: string) => void;
  undo: () => void;

  // Wheel CRUD
  setActiveWheel: (wheelId: string) => void;
  createWheel: (title: string, initialOptions?: WheelOption[]) => string;
  createEliminationWheel: (title?: string, initialOptions?: WheelOption[]) => string;
  createRouletteWheel: (title?: string, style?: RouletteStyle) => string;
  createWheelFromTemplate: (template: WheelTemplate) => string;
  setWheelRouletteStyle: (wheelId: string, style: RouletteStyle | undefined) => void;
  setWheelStaggerRepeat: (wheelId: string, repeat: number | undefined) => void;
  setWheelEliminationMode: (wheelId: string, enabled: boolean) => void;
  setWheelMysteryMode: (wheelId: string, enabled: boolean) => void;
  setWheelCooldownCount: (wheelId: string, count: number) => void;
  recordWheelSpin: (
    wheelId: string,
    record: Omit<SpinRecord, 'id' | 'wheelId' | 'timestamp'>,
  ) => void;
  clearWheelSpinHistory: (wheelId: string) => void;
  enableAllOptions: (wheelId: string) => void;
  duplicateWheel: (wheelId: string) => string | null;
  deleteWheel: (wheelId: string) => void;
  updateWheel: (wheelId: string, patch: Partial<Omit<Wheel, 'id' | 'options'>>) => void;
  toggleFavoriteWheel: (wheelId: string) => void;
  reorderWheels: (fromWheelId: string, toWheelId: string) => void;

  // Option CRUD
  addOption: (wheelId: string, label: string, kind?: 'item' | 'wheel', linkedWheelId?: string) => void;
  addOptionsBulk: (wheelId: string, options: WheelOption[], switchToCustomWeights?: boolean) => void;
  updateOption: (
    wheelId: string,
    optionId: string,
    patch: Partial<WheelOption>,
    opts?: { recordUndo?: boolean },
  ) => void;
  deleteOption: (wheelId: string, optionId: string) => void;
  reorderOptions: (wheelId: string, fromIndex: number, toIndex: number) => void;
  shuffleOptions: (wheelId: string) => void;
  sortOptions: (wheelId: string) => void;
  toggleAutoNormalize: (wheelId: string) => void;
  resetWeightsToAuto: (wheelId: string) => void;
  clearSliceCustomColors: (wheelId: string) => void;
  harmonizeSliceColors: (wheelId: string) => void;
  createAndLinkSubWheel: (parentWheelId: string, title: string, existingOptionId?: string) => string | null;
  extractOptionsToSubWheel: (
    parentWheelId: string,
    optionIds: readonly string[],
    subWheelTitle: string,
  ) => string | null;

  // Import & backup
  importWheels: (wheels: Wheel[], mode?: 'merge' | 'replace') => void;
  restoreBackup: (backup: WorkspaceData, mode: 'merge' | 'replace') => string;

  // Coin
  updateCoinConfig: (patch: Partial<CoinConfig>) => void;
  recordCoinFlip: (side: 'heads' | 'tails', label: string) => void;
  clearCoinHistory: () => void;

  // Dice & Draw
  updateDiceConfig: (patch: Partial<DiceConfig>) => void;
  updateDrawConfig: (patch: Partial<DrawConfig>) => void;

  // Preferences & themes
  setTheme: (theme: ThemeId) => void;
  setDefaultWheelSkin: (skin: WheelSkinId) => void;
  setDefaultPalette: (palette: SlicePaletteId) => void;
  updatePreferences: (patch: Partial<WorkspacePreferences>) => void;

  // Multi-user Auth & Cloud Sync
  signUp: (username: string, password: string, displayName?: string) => Promise<void>;
  signIn: (username: string, password: string, mergeLocal?: boolean) => Promise<void>;
  signOut: (allDevices?: boolean) => Promise<void>;
  clearAuthState: () => void;
  setUser: (user: AuthUser | null) => void;
  syncNow: () => Promise<void>;
}

let syncTimer: number | null = null;
let localWriteTimer: number | null = null;
let pendingLocalWorkspace: WorkspaceData | null = null;
let mutationVersion = 0;
let cloudReady = false;
let inFlightSync = false;
let pendingSync = false;
const recentlyDeletedWheelIds = new Set<string>();
const toastTimers = new Map<string, number>();

async function readLocalWorkspace(): Promise<WorkspaceData | null> {
  try {
    const raw = await idbGet<unknown>(STORAGE_KEY);
    const parsed = sanitizeWorkspaceData(raw);
    if (parsed) return parsed;
  } catch {
    // Fallback to localStorage below
  }
  try {
    const text = window.localStorage.getItem(STORAGE_KEY);
    if (text) {
      return sanitizeWorkspaceData(JSON.parse(text));
    }
  } catch {
    // Ignore storage quota / private mode failures
  }
  return null;
}

async function writeLocalWorkspace(workspace: WorkspaceData): Promise<void> {
  try {
    await idbSet(STORAGE_KEY, workspace);
    return;
  } catch {
    // Fallback to localStorage only if IndexedDB write fails
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
  } catch {
    // Ignore quota errors
  }
}

export function flushLocalWorkspace(): void {
  if (localWriteTimer !== null) {
    window.clearTimeout(localWriteTimer);
    localWriteTimer = null;
  }
  if (pendingLocalWorkspace) {
    const ws = pendingLocalWorkspace;
    pendingLocalWorkspace = null;
    void writeLocalWorkspace(ws);
  }
}

function scheduleLocalWorkspaceWrite(workspace: WorkspaceData): void {
  pendingLocalWorkspace = workspace;
  if (typeof window === 'undefined') {
    void writeLocalWorkspace(workspace);
    pendingLocalWorkspace = null;
    return;
  }
  if (localWriteTimer !== null) {
    window.clearTimeout(localWriteTimer);
  }
  localWriteTimer = window.setTimeout(() => {
    localWriteTimer = null;
    if (pendingLocalWorkspace) {
      const ws = pendingLocalWorkspace;
      pendingLocalWorkspace = null;
      void writeLocalWorkspace(ws);
    }
  }, LOCAL_WRITE_DEBOUNCE_MS);
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    flushLocalWorkspace();
  });
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        flushLocalWorkspace();
      }
    });
  }
}

function areWheelsStructurallyEqual(a: Wheel, b: Wheel): boolean {
  if (
    a.title !== b.title ||
    (a.description ?? '') !== (b.description ?? '') ||
    Boolean(a.favorite) !== Boolean(b.favorite) ||
    (a.rouletteStyle ?? '') !== (b.rouletteStyle ?? '') ||
    (a.staggerRepeat ?? 0) !== (b.staggerRepeat ?? 0) ||
    Boolean(a.eliminationMode) !== Boolean(b.eliminationMode) ||
    Boolean(a.mysteryMode) !== Boolean(b.mysteryMode) ||
    (a.cooldownCount ?? 0) !== (b.cooldownCount ?? 0) ||
    a.autoNormalize !== b.autoNormalize ||
    (a.skin ?? '') !== (b.skin ?? '') ||
    (a.paletteId ?? '') !== (b.paletteId ?? '') ||
    (a.customAccent ?? '') !== (b.customAccent ?? '') ||
    a.spinDurationSec !== b.spinDurationSec ||
    a.removeWinnerAfterSpin !== b.removeWinnerAfterSpin ||
    a.options.length !== b.options.length
  ) {
    return false;
  }
  for (let i = 0; i < a.options.length; i++) {
    const oA = a.options[i]!;
    const oB = b.options[i]!;
    if (
      oA.label !== oB.label ||
      oA.kind !== oB.kind ||
      (oA.linkedWheelId ?? '') !== (oB.linkedWheelId ?? '') ||
      oA.enabled !== oB.enabled ||
      oA.weightMode !== oB.weightMode ||
      oA.manualWeight !== oB.manualWeight ||
      (oA.color ?? '') !== (oB.color ?? '')
    ) {
      return false;
    }
  }
  return true;
}

function enforceWheelCap(ws: WorkspaceData): WorkspaceData {
  const dedupedOrder = Array.from(new Set(ws.wheelOrder)).filter((id) => Boolean(ws.wheels[id]));
  const cappedOrder = dedupedOrder.slice(0, MAX_WHEELS);
  const allowed = new Set(cappedOrder);
  const cappedWheels: Record<string, Wheel> = {};
  for (const id of cappedOrder) {
    cappedWheels[id] = ws.wheels[id]!;
  }
  const activeWheelId = allowed.has(ws.activeWheelId)
    ? ws.activeWheelId
    : cappedOrder[0] ?? ws.activeWheelId;
  return {
    ...ws,
    activeWheelId,
    wheels: cappedWheels,
    wheelOrder: cappedOrder,
  };
}

function stripDeletedWheels(
  ws: WorkspaceData,
  deletedIds: ReadonlySet<string>,
): WorkspaceData | null {
  if (deletedIds.size === 0) return ws;
  const remainingOrder = ws.wheelOrder.filter((id) => !deletedIds.has(id) && Boolean(ws.wheels[id]));
  if (remainingOrder.length === 0) return null;
  const remainingWheels: Record<string, Wheel> = {};
  for (const id of remainingOrder) {
    remainingWheels[id] = ws.wheels[id]!;
  }
  return {
    ...ws,
    activeWheelId: remainingWheels[ws.activeWheelId] ? ws.activeWheelId : remainingOrder[0]!,
    wheels: remainingWheels,
    wheelOrder: remainingOrder,
  };
}

function mergeWorkspaces(
  base: WorkspaceData,
  incoming: WorkspaceData,
): { workspace: WorkspaceData; idMap: Map<string, string>; changed: boolean } {
  const wheels: Record<string, Wheel> = { ...base.wheels };
  const idMap = new Map<string, string>();
  const usedIds = new Set<string>(Object.keys(wheels));
  let changed = false;

  // Assign unique IDs for colliding wheel IDs that differ structurally
  for (const oldId of incoming.wheelOrder) {
    const w = incoming.wheels[oldId];
    if (!w) continue;
    if (wheels[oldId]) {
      if (areWheelsStructurallyEqual(wheels[oldId]!, w)) {
        idMap.set(oldId, oldId);
      } else {
        let nextId = makeId('wheel');
        while (usedIds.has(nextId)) {
          nextId = makeId('wheel');
        }
        usedIds.add(nextId);
        idMap.set(oldId, nextId);
      }
    } else {
      usedIds.add(oldId);
      idMap.set(oldId, oldId);
    }
  }

  const newOrder = Array.from(new Set(base.wheelOrder)).filter((id) => Boolean(wheels[id]));
  for (const oldId of incoming.wheelOrder) {
    if (newOrder.length >= MAX_WHEELS) break;
    const w = incoming.wheels[oldId];
    if (!w) continue;
    const targetId = idMap.get(oldId) ?? oldId;
    if (wheels[targetId] && targetId === oldId) continue;
    const remapped: Wheel = {
      ...w,
      id: targetId,
      options: w.options.map((o) => ({
        ...o,
        id: makeId('opt'),
        ...(o.kind === 'wheel' && o.linkedWheelId
          ? { linkedWheelId: idMap.get(o.linkedWheelId) ?? o.linkedWheelId }
          : {}),
      })),
    };
    wheels[targetId] = remapped;
    if (!newOrder.includes(targetId)) {
      newOrder.push(targetId);
    }
    changed = true;
  }

  const workspace = enforceWheelCap({
    ...base,
    wheels,
    wheelOrder: newOrder,
  });

  return { workspace, idMap, changed };
}

export const useSpinitronStore = create<SpinitronState>((set, get) => {
  const scheduleSync = () => {
    const state = get();
    scheduleLocalWorkspaceWrite(state.workspace);
    if (!state.user || !cloudReady) return;
    if (syncTimer !== null) {
      window.clearTimeout(syncTimer);
    }
    set({ syncStatus: 'syncing', syncError: null });
    syncTimer = window.setTimeout(() => {
      syncTimer = null;
      void get().syncNow();
    }, 600);
  };

  const commitWorkspace = (
    updater: (prev: WorkspaceData) => WorkspaceData,
    opts?: { recordUndo?: boolean },
  ) => {
    const prev = get().workspace;
    const next = updater(prev);
    if (next === prev) return;

    mutationVersion += 1;
    if (next.preferences.theme !== prev.preferences.theme) {
      applyThemeToDocument(next.preferences.theme);
    }
    set((state) => ({
      workspace: next,
      undoStack: opts?.recordUndo
        ? [...state.undoStack.slice(-(MAX_UNDO - 1)), prev]
        : state.undoStack,
    }));
    scheduleSync();
  };

  return {
    workspace: createStarterWorkspace(),
    hydrated: false,
    nav: 'spin',
    isStudioOpen: false,
    isImportExportOpen: false,
    isWheelSpinning: false,
    coinHistory: [],
    undoStack: [],
    toasts: [],
    user: null,
    cloudRevision: null,
    syncStatus: 'local',
    syncError: null,

    setNav: (nav) => set({ nav }),
    setStudioOpen: (open) => set({ isStudioOpen: open }),
    setImportExportOpen: (open) => set({ isImportExportOpen: open }),
    setWheelSpinning: (spinning) => set({ isWheelSpinning: spinning }),

    pushToast: (message, opts) => {
      const id = makeId('toast');
      const item: ToastItem = {
        id,
        message,
        variant: opts?.variant ?? 'default',
        canUndo: opts?.canUndo,
      };
      set((s) => {
        const evicted = s.toasts.length > 2 ? s.toasts.slice(0, s.toasts.length - 2) : [];
        for (const old of evicted) {
          const oldTimer = toastTimers.get(old.id);
          if (oldTimer !== undefined) {
            window.clearTimeout(oldTimer);
            toastTimers.delete(old.id);
          }
        }
        return { toasts: [...s.toasts.slice(-2), item] };
      });
      const timer = window.setTimeout(() => {
        toastTimers.delete(id);
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, opts?.canUndo ? 5200 : 3400);
      toastTimers.set(id, timer);
    },

    dismissToast: (id) => {
      const timer = toastTimers.get(id);
      if (timer !== undefined) {
        window.clearTimeout(timer);
        toastTimers.delete(id);
      }
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    },

    undo: () => {
      const { undoStack, workspace: current } = get();
      if (undoStack.length === 0) return;
      const previous = undoStack[undoStack.length - 1]!;
      mutationVersion += 1;
      for (const id of Object.keys(previous.wheels)) {
        recentlyDeletedWheelIds.delete(id);
      }
      if (previous.preferences.theme !== current.preferences.theme) {
        applyThemeToDocument(previous.preferences.theme);
      }
      set({
        workspace: previous,
        undoStack: undoStack.slice(0, -1),
      });
      scheduleSync();
      get().pushToast('Change undone', { variant: 'default' });
    },

    bootstrap: async () => {
      const startVersion = mutationVersion;
      cloudReady = false;

      // Honor ?view=coin|dice|draw|library PWA shortcut
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const view = params.get('view');
        if (
          view === 'coin' ||
          view === 'dice' ||
          view === 'draw' ||
          view === 'library' ||
          view === 'spin'
        ) {
          set({ nav: view });
        }
      }

      const cached = await readLocalWorkspace();
      if (cached) {
        if (mutationVersion === startVersion) {
          applyThemeToDocument(cached.preferences.theme);
          set({ workspace: cached, hydrated: true });
        } else {
          const current = get().workspace;
          const { workspace: merged } = mergeWorkspaces(current, cached);
          if (merged.preferences.theme !== current.preferences.theme) {
            applyThemeToDocument(merged.preferences.theme);
          }
          set({ workspace: merged, hydrated: true });
          scheduleLocalWorkspaceWrite(merged);
        }
      } else if (mutationVersion === startVersion) {
        const starter = createStarterWorkspace();
        applyThemeToDocument(starter.preferences.theme);
        set({ workspace: starter, hydrated: true });
        scheduleLocalWorkspaceWrite(starter);
      } else {
        set({ hydrated: true });
      }

      const postLocalVersion = mutationVersion;

      // Check auth session & reconcile cloud workspace
      try {
        const { user } = await getMe();
        if (!user) {
          cloudReady = true;
          set({ user: null, cloudRevision: null, syncStatus: 'local' });
          return;
        }
        set({ user, syncStatus: 'syncing' });
        const remote = await fetchCloudWorkspace();
        if (remote.workspace) {
          const sanitized = sanitizeWorkspaceData(remote.workspace);
          if (sanitized) {
            if (mutationVersion > postLocalVersion) {
              // User edited locally while cloud fetch was in flight -> merge local edits on top of cloud & sync
              const currentLocal = get().workspace;
              const { workspace: merged } = mergeWorkspaces(currentLocal, sanitized);
              if (merged.preferences.theme !== currentLocal.preferences.theme) {
                applyThemeToDocument(merged.preferences.theme);
              }
              set({
                workspace: merged,
                cloudRevision: remote.revision,
                syncStatus: 'syncing',
                undoStack: [],
              });
              cloudReady = true;
              scheduleLocalWorkspaceWrite(merged);
              void get().syncNow();
              return;
            }

            if (sanitized.preferences.theme !== get().workspace.preferences.theme) {
              applyThemeToDocument(sanitized.preferences.theme);
            }
            set({
              workspace: sanitized,
              cloudRevision: remote.revision,
              syncStatus: 'synced',
              undoStack: [],
            });
            cloudReady = true;
            scheduleLocalWorkspaceWrite(sanitized);
            return;
          }
        }
        // Account has no cloud workspace yet -> push local workspace
        const sentVersion = mutationVersion;
        const saved = await saveCloudWorkspace(get().workspace, null);
        cloudReady = true;
        if (mutationVersion === sentVersion) {
          set({ cloudRevision: saved.revision, syncStatus: 'synced' });
        } else {
          set({ cloudRevision: saved.revision, syncStatus: 'syncing' });
          void get().syncNow();
        }
      } catch {
        cloudReady = true;
        set((s) => ({
          syncStatus: s.user ? 'offline' : 'local',
        }));
      }
    },

    setActiveWheel: (wheelId) => {
      commitWorkspace((prev) => {
        if (!prev.wheels[wheelId] || prev.activeWheelId === wheelId) return prev;
        return { ...prev, activeWheelId: wheelId };
      });
    },

    createWheel: (title, initialOptions) => {
      const id = makeId('wheel');
      const now = new Date().toISOString();
      const cleanTitle = title.trim().slice(0, 120) || 'New Wheel';
      const options: WheelOption[] =
        initialOptions && initialOptions.length > 0
          ? initialOptions
          : [
              { id: makeId('opt'), label: 'Option A', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
              { id: makeId('opt'), label: 'Option B', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
              { id: makeId('opt'), label: 'Option C', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
            ];
      const wheel: Wheel = {
        id,
        title: cleanTitle,
        autoNormalize: true,
        spinDurationSec: 4.8,
        removeWinnerAfterSpin: false,
        options,
        createdAt: now,
        updatedAt: now,
      };
      commitWorkspace(
        (prev) => ({
          ...prev,
          activeWheelId: id,
          wheels: { ...prev.wheels, [id]: wheel },
          wheelOrder: [id, ...prev.wheelOrder],
        }),
        { recordUndo: true },
      );
      return id;
    },

    createEliminationWheel: (title, initialOptions) => {
      const id = makeId('wheel');
      const now = new Date().toISOString();
      const cleanTitle = (title ?? '').trim().slice(0, 120) || 'Elimination';
      const options: WheelOption[] =
        initialOptions && initialOptions.length > 0
          ? initialOptions
          : [
              { id: makeId('opt'), label: 'Contender 1', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
              { id: makeId('opt'), label: 'Contender 2', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
              { id: makeId('opt'), label: 'Contender 3', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
              { id: makeId('opt'), label: 'Contender 4', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
              { id: makeId('opt'), label: 'Contender 5', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
              { id: makeId('opt'), label: 'Contender 6', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
            ];
      const wheel: Wheel = {
        id,
        title: cleanTitle,
        description: 'Elimination wheel (last survivor wins)',
        eliminationMode: true,
        autoNormalize: true,
        spinDurationSec: 4.5,
        removeWinnerAfterSpin: false,
        options,
        createdAt: now,
        updatedAt: now,
      };
      commitWorkspace(
        (prev) => ({
          ...prev,
          activeWheelId: id,
          wheels: { ...prev.wheels, [id]: wheel },
          wheelOrder: [id, ...prev.wheelOrder],
        }),
        { recordUndo: true },
      );
      get().pushToast(`Created elimination wheel "${cleanTitle}"`, {
        variant: 'success',
        canUndo: true,
      });
      return id;
    },

    createRouletteWheel: (title, style = 'european') => {
      const id = makeId('wheel');
      const now = new Date().toISOString();
      const cleanTitle = (title ?? '').trim().slice(0, 120) || 'Roulette';
      const greenWeight = style === 'american' ? 2 : 1;
      const options: WheelOption[] = [
        {
          id: makeId('opt'),
          label: 'Red',
          kind: 'item',
          enabled: true,
          weightMode: 'manual',
          manualWeight: 18,
          color: '#c61e32',
        },
        {
          id: makeId('opt'),
          label: 'Black',
          kind: 'item',
          enabled: true,
          weightMode: 'manual',
          manualWeight: 18,
          color: '#181418',
        },
        {
          id: makeId('opt'),
          label: 'Green',
          kind: 'item',
          enabled: true,
          weightMode: 'manual',
          manualWeight: greenWeight,
          color: '#15804f',
        },
      ];
      const wheel: Wheel = {
        id,
        title: cleanTitle,
        description:
          style === 'american'
            ? 'Double-zero roulette (18 Red, 18 Black, 2 Green)'
            : 'Single-zero roulette (18 Red, 18 Black, 1 Green)',
        rouletteStyle: style,
        skin: 'grand-roulette',
        autoNormalize: false,
        spinDurationSec: 5.2,
        removeWinnerAfterSpin: false,
        options,
        createdAt: now,
        updatedAt: now,
      };
      commitWorkspace(
        (prev) => ({
          ...prev,
          activeWheelId: id,
          wheels: { ...prev.wheels, [id]: wheel },
          wheelOrder: [id, ...prev.wheelOrder],
        }),
        { recordUndo: true },
      );
      get().pushToast(`Created "${cleanTitle}" (${style === 'american' ? '38-pocket' : '37-pocket'} roulette)`, {
        variant: 'success',
        canUndo: true,
      });
      return id;
    },

    setWheelRouletteStyle: (wheelId, style) => {
      commitWorkspace(
        (prev) => {
          const w = prev.wheels[wheelId];
          if (!w || w.rouletteStyle === style) return prev;
          const nextOptions = w.options.map((opt) => {
            if (!style) return opt;
            const isGreenCandidate =
              /green|zero|\b00?\b/i.test(opt.label) ||
              (opt.weightMode === 'manual' && (opt.manualWeight === 1 || opt.manualWeight === 2));
            if (
              isGreenCandidate &&
              opt.weightMode === 'manual' &&
              (opt.manualWeight === 1 || opt.manualWeight === 2)
            ) {
              return { ...opt, manualWeight: style === 'american' ? 2 : 1 };
            }
            return opt;
          });
          const updated: Wheel = {
            ...w,
            options: nextOptions,
            updatedAt: new Date().toISOString(),
          };
          if (style) {
            updated.rouletteStyle = style;
            delete updated.staggerRepeat;
          } else {
            delete updated.rouletteStyle;
          }
          return {
            ...prev,
            wheels: {
              ...prev.wheels,
              [wheelId]: updated,
            },
          };
        },
        { recordUndo: true },
      );
    },

    createWheelFromTemplate: (template) => {
      const id = makeId('wheel');
      const now = new Date().toISOString();
      const options: WheelOption[] = template.options.map((opt) => ({
        id: makeId('opt'),
        label: opt.label.slice(0, 120),
        kind: 'item',
        enabled: true,
        weightMode: 'auto',
        manualWeight: 1,
        ...(opt.color ? { color: opt.color } : {}),
      }));
      const wheel: Wheel = {
        id,
        title: template.title.slice(0, 120),
        description: template.subtitle,
        ...(template.staggerRepeat ? { staggerRepeat: template.staggerRepeat } : {}),
        ...(template.eliminationMode ? { eliminationMode: true } : {}),
        ...(template.mysteryMode ? { mysteryMode: true } : {}),
        ...(template.skin ? { skin: template.skin } : {}),
        ...(template.paletteId ? { paletteId: template.paletteId } : {}),
        autoNormalize: true,
        spinDurationSec: 4.6,
        removeWinnerAfterSpin: false,
        options,
        createdAt: now,
        updatedAt: now,
      };
      commitWorkspace(
        (prev) => ({
          ...prev,
          activeWheelId: id,
          wheels: { ...prev.wheels, [id]: wheel },
          wheelOrder: [id, ...prev.wheelOrder],
        }),
        { recordUndo: true },
      );
      get().pushToast(`Created "${template.title}" from template`, {
        variant: 'success',
        canUndo: true,
      });
      return id;
    },

    setWheelStaggerRepeat: (wheelId, repeat) => {
      commitWorkspace(
        (prev) => {
          const w = prev.wheels[wheelId];
          if (!w) return prev;
          const clean =
            typeof repeat === 'number' && Number.isFinite(repeat) && repeat >= 2
              ? Math.min(12, Math.floor(repeat))
              : undefined;
          if (w.staggerRepeat === clean && !w.rouletteStyle) return prev;
          const updated: Wheel = {
            ...w,
            updatedAt: new Date().toISOString(),
          };
          if (clean) {
            updated.staggerRepeat = clean;
            delete updated.rouletteStyle;
          } else {
            delete updated.staggerRepeat;
            delete updated.rouletteStyle;
          }
          return {
            ...prev,
            wheels: { ...prev.wheels, [wheelId]: updated },
          };
        },
        { recordUndo: true },
      );
    },

    setWheelEliminationMode: (wheelId, enabled) => {
      commitWorkspace(
        (prev) => {
          const w = prev.wheels[wheelId];
          if (!w || Boolean(w.eliminationMode) === enabled) return prev;
          const updated: Wheel = {
            ...w,
            updatedAt: new Date().toISOString(),
          };
          if (enabled) {
            updated.eliminationMode = true;
          } else {
            delete updated.eliminationMode;
          }
          return {
            ...prev,
            wheels: { ...prev.wheels, [wheelId]: updated },
          };
        },
        { recordUndo: true },
      );
    },

    setWheelMysteryMode: (wheelId, enabled) => {
      commitWorkspace(
        (prev) => {
          const w = prev.wheels[wheelId];
          if (!w || Boolean(w.mysteryMode) === enabled) return prev;
          const updated: Wheel = {
            ...w,
            updatedAt: new Date().toISOString(),
          };
          if (enabled) {
            updated.mysteryMode = true;
          } else {
            delete updated.mysteryMode;
          }
          return {
            ...prev,
            wheels: { ...prev.wheels, [wheelId]: updated },
          };
        },
        { recordUndo: true },
      );
    },

    setWheelCooldownCount: (wheelId, count) => {
      commitWorkspace(
        (prev) => {
          const w = prev.wheels[wheelId];
          if (!w) return prev;
          const clamped = Math.max(0, Math.min(5, Math.floor(count)));
          if ((w.cooldownCount ?? 0) === clamped) return prev;
          const updated: Wheel = {
            ...w,
            updatedAt: new Date().toISOString(),
          };
          if (clamped > 0) {
            updated.cooldownCount = clamped;
          } else {
            delete updated.cooldownCount;
          }
          return {
            ...prev,
            wheels: { ...prev.wheels, [wheelId]: updated },
          };
        },
        { recordUndo: true },
      );
    },

    recordWheelSpin: (wheelId, record) => {
      commitWorkspace(
        (prev) => {
          const w = prev.wheels[wheelId];
          if (!w) return prev;
          const entry: SpinRecord = {
            id: makeId('spin'),
            wheelId,
            optionId: record.optionId,
            optionLabel: record.optionLabel.slice(0, 120),
            ...(record.pathLabels && record.pathLabels.length > 0
              ? { pathLabels: record.pathLabels.slice(0, 16) }
              : {}),
            ...(record.eliminated ? { eliminated: true } : {}),
            timestamp: new Date().toISOString(),
          };
          const nextHistory = [entry, ...(w.recentSpins ?? [])].slice(0, 20);
          return {
            ...prev,
            wheels: {
              ...prev.wheels,
              [wheelId]: {
                ...w,
                recentSpins: nextHistory,
                updatedAt: entry.timestamp,
              },
            },
          };
        },
        { recordUndo: false },
      );
    },

    clearWheelSpinHistory: (wheelId) => {
      commitWorkspace(
        (prev) => {
          const w = prev.wheels[wheelId];
          if (!w || !w.recentSpins || w.recentSpins.length === 0) return prev;
          const updated: Wheel = {
            ...w,
            updatedAt: new Date().toISOString(),
          };
          delete updated.recentSpins;
          return {
            ...prev,
            wheels: { ...prev.wheels, [wheelId]: updated },
          };
        },
        { recordUndo: true },
      );
      get().pushToast('Cleared spin history', { variant: 'default', canUndo: true });
    },

    enableAllOptions: (wheelId) => {
      commitWorkspace(
        (prev) => {
          const w = prev.wheels[wheelId];
          if (!w || w.options.every((o) => o.enabled)) return prev;
          return {
            ...prev,
            wheels: {
              ...prev.wheels,
              [wheelId]: {
                ...w,
                options: w.options.map((o) => (o.enabled ? o : { ...o, enabled: true })),
                updatedAt: new Date().toISOString(),
              },
            },
          };
        },
        { recordUndo: true },
      );
    },

    duplicateWheel: (wheelId) => {
      const src = get().workspace.wheels[wheelId];
      if (!src) return null;
      const id = makeId('wheel');
      const now = new Date().toISOString();
      const copy: Wheel = {
        ...src,
        id,
        favorite: undefined,
        recentSpins: undefined,
        title: `${src.title} (Copy)`.slice(0, 120),
        options: src.options.map((o) => ({ ...o, id: makeId('opt') })),
        createdAt: now,
        updatedAt: now,
      };
      delete copy.favorite;
      delete copy.recentSpins;
      commitWorkspace(
        (prev) => ({
          ...prev,
          activeWheelId: id,
          wheels: { ...prev.wheels, [id]: copy },
          wheelOrder: [id, ...prev.wheelOrder],
        }),
        { recordUndo: true },
      );
      get().pushToast(`Duplicated "${src.title}"`, { variant: 'success' });
      return id;
    },

    deleteWheel: (wheelId) => {
      const ws = get().workspace;
      const target = ws.wheels[wheelId];
      if (!target) return;
      if (ws.wheelOrder.length <= 1) {
        get().pushToast('Keep at least one wheel in your library.', { variant: 'warning' });
        return;
      }
      recentlyDeletedWheelIds.add(wheelId);
      commitWorkspace(
        (prev) => {
          const nextWheels: Record<string, Wheel> = {};
          for (const [id, w] of Object.entries(prev.wheels)) {
            if (id === wheelId) continue;
            // Convert broken links to normal disabled items cleanly or clear link
            const hasRef = w.options.some(
              (o) => o.kind === 'wheel' && o.linkedWheelId === wheelId,
            );
            nextWheels[id] = hasRef
              ? {
                  ...w,
                  options: w.options.map((o) =>
                    o.kind === 'wheel' && o.linkedWheelId === wheelId
                      ? { ...o, kind: 'item', linkedWheelId: undefined }
                      : o,
                  ),
                  updatedAt: new Date().toISOString(),
                }
              : w;
          }
          const nextOrder = prev.wheelOrder.filter((id) => id !== wheelId);
          const nextActive =
            prev.activeWheelId === wheelId ? nextOrder[0]! : prev.activeWheelId;
          return {
            ...prev,
            activeWheelId: nextActive,
            wheels: nextWheels,
            wheelOrder: nextOrder,
          };
        },
        { recordUndo: true },
      );
      get().pushToast(`Deleted "${target.title}"`, { variant: 'default', canUndo: true });
    },

    updateWheel: (wheelId, patch) => {
      commitWorkspace((prev) => {
        const w = prev.wheels[wheelId];
        if (!w) return prev;
        return {
          ...prev,
          wheels: {
            ...prev.wheels,
            [wheelId]: {
              ...w,
              ...patch,
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
    },

    toggleFavoriteWheel: (wheelId) => {
      const target = get().workspace.wheels[wheelId];
      if (!target) return;
      const nextFav = !target.favorite;
      commitWorkspace(
        (prev) => {
          const w = prev.wheels[wheelId];
          if (!w) return prev;
          const updated: Wheel = {
            ...w,
            updatedAt: new Date().toISOString(),
          };
          if (nextFav) {
            updated.favorite = true;
          } else {
            delete updated.favorite;
          }
          return {
            ...prev,
            wheels: {
              ...prev.wheels,
              [wheelId]: updated,
            },
          };
        },
        { recordUndo: true },
      );
      get().pushToast(
        nextFav ? `Favorited "${target.title}"` : `Removed "${target.title}" from favorites`,
        { variant: 'default', canUndo: true },
      );
    },

    reorderWheels: (fromWheelId, toWheelId) => {
      if (fromWheelId === toWheelId) return;
      commitWorkspace(
        (prev) => {
          const fromIdx = prev.wheelOrder.indexOf(fromWheelId);
          const toIdx = prev.wheelOrder.indexOf(toWheelId);
          if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return prev;
          const nextOrder = [...prev.wheelOrder];
          const [moved] = nextOrder.splice(fromIdx, 1);
          if (!moved) return prev;
          nextOrder.splice(toIdx, 0, moved);
          return {
            ...prev,
            wheelOrder: nextOrder,
          };
        },
        { recordUndo: true },
      );
    },

    addOption: (wheelId, label, kind = 'item', linkedWheelId) => {
      const clean = label.trim().slice(0, 120);
      if (!clean) return;
      const ws = get().workspace;
      if (kind === 'wheel' && linkedWheelId) {
        if (wouldCreateCycle(wheelId, linkedWheelId, ws.wheels)) {
          get().pushToast('Linking that wheel would create a circular loop.', {
            variant: 'warning',
          });
          return;
        }
      }
      const opt: WheelOption = {
        id: makeId('opt'),
        label: clean,
        kind,
        ...(kind === 'wheel' && linkedWheelId ? { linkedWheelId } : {}),
        enabled: true,
        weightMode: 'auto',
        manualWeight: 1,
      };
      commitWorkspace(
        (prev) => {
          const w = prev.wheels[wheelId];
          if (!w || w.options.length >= 500) return prev;
          return {
            ...prev,
            wheels: {
              ...prev.wheels,
              [wheelId]: {
                ...w,
                options: [...w.options, opt],
                updatedAt: new Date().toISOString(),
              },
            },
          };
        },
        { recordUndo: true },
      );
    },

    addOptionsBulk: (wheelId, options, switchToCustomWeights = false) => {
      if (options.length === 0) return;
      commitWorkspace(
        (prev) => {
          const w = prev.wheels[wheelId];
          if (!w) return prev;
          const combined = [...w.options, ...options].slice(0, 500);
          return {
            ...prev,
            wheels: {
              ...prev.wheels,
              [wheelId]: {
                ...w,
                autoNormalize: switchToCustomWeights ? false : w.autoNormalize,
                options: combined,
                updatedAt: new Date().toISOString(),
              },
            },
          };
        },
        { recordUndo: true },
      );
      get().pushToast(`Added ${options.length} option${options.length === 1 ? '' : 's'}`, {
        variant: 'success',
        canUndo: true,
      });
    },

    updateOption: (wheelId, optionId, patch, opts) => {
      const ws = get().workspace;
      if (patch.kind === 'wheel' && patch.linkedWheelId) {
        if (wouldCreateCycle(wheelId, patch.linkedWheelId, ws.wheels)) {
          get().pushToast('Cannot link that wheel because it creates a cycle.', {
            variant: 'warning',
          });
          return;
        }
      }
      commitWorkspace((prev) => {
        const w = prev.wheels[wheelId];
        if (!w) return prev;
        return {
          ...prev,
          wheels: {
            ...prev.wheels,
            [wheelId]: {
              ...w,
              options: w.options.map((o) =>
                o.id === optionId ? { ...o, ...patch } : o,
              ),
              updatedAt: new Date().toISOString(),
            },
          },
        };
      }, opts);
    },

    deleteOption: (wheelId, optionId) => {
      const w = get().workspace.wheels[wheelId];
      const opt = w?.options.find((o) => o.id === optionId);
      if (!w || !opt) return;
      commitWorkspace(
        (prev) => {
          const cur = prev.wheels[wheelId];
          if (!cur) return prev;
          return {
            ...prev,
            wheels: {
              ...prev.wheels,
              [wheelId]: {
                ...cur,
                options: cur.options.filter((o) => o.id !== optionId),
                updatedAt: new Date().toISOString(),
              },
            },
          };
        },
        { recordUndo: true },
      );
      get().pushToast(`Removed "${opt.label}"`, { variant: 'default', canUndo: true });
    },

    reorderOptions: (wheelId, fromIndex, toIndex) => {
      if (fromIndex === toIndex) return;
      commitWorkspace((prev) => {
        const w = prev.wheels[wheelId];
        if (!w) return prev;
        if (
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= w.options.length ||
          toIndex >= w.options.length
        ) {
          return prev;
        }
        const nextOpts = [...w.options];
        const [moved] = nextOpts.splice(fromIndex, 1);
        if (!moved) return prev;
        nextOpts.splice(toIndex, 0, moved);
        return {
          ...prev,
          wheels: {
            ...prev.wheels,
            [wheelId]: {
              ...w,
              options: nextOpts,
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
    },

    shuffleOptions: (wheelId) => {
      commitWorkspace(
        (prev) => {
          const w = prev.wheels[wheelId];
          if (!w || w.options.length < 2) return prev;
          return {
            ...prev,
            wheels: {
              ...prev.wheels,
              [wheelId]: {
                ...w,
                options: cryptoShuffle(w.options),
                updatedAt: new Date().toISOString(),
              },
            },
          };
        },
        { recordUndo: true },
      );
      get().pushToast('Order randomized', { variant: 'default', canUndo: true });
    },

    sortOptions: (wheelId) => {
      commitWorkspace(
        (prev) => {
          const w = prev.wheels[wheelId];
          if (!w || w.options.length < 2) return prev;
          const sorted = [...w.options].sort((a, b) =>
            a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }),
          );
          return {
            ...prev,
            wheels: {
              ...prev.wheels,
              [wheelId]: {
                ...w,
                options: sorted,
                updatedAt: new Date().toISOString(),
              },
            },
          };
        },
        { recordUndo: true },
      );
    },

    toggleAutoNormalize: (wheelId) => {
      commitWorkspace(
        (prev) => {
          const w = prev.wheels[wheelId];
          if (!w) return prev;
          return {
            ...prev,
            wheels: {
              ...prev.wheels,
              [wheelId]: {
                ...w,
                autoNormalize: !w.autoNormalize,
                updatedAt: new Date().toISOString(),
              },
            },
          };
        },
        { recordUndo: true },
      );
    },

    resetWeightsToAuto: (wheelId) => {
      commitWorkspace(
        (prev) => {
          const w = prev.wheels[wheelId];
          if (!w) return prev;
          return {
            ...prev,
            wheels: {
              ...prev.wheels,
              [wheelId]: {
                ...w,
                autoNormalize: true,
                options: w.options.map((o) => ({
                  ...o,
                  weightMode: 'auto',
                  manualWeight: 1,
                })),
                updatedAt: new Date().toISOString(),
              },
            },
          };
        },
        { recordUndo: true },
      );
      get().pushToast('Weights reset to auto-normalized item counts', {
        variant: 'success',
        canUndo: true,
      });
    },

    clearSliceCustomColors: (wheelId) => {
      commitWorkspace(
        (prev) => {
          const w = prev.wheels[wheelId];
          if (!w) return prev;
          return {
            ...prev,
            wheels: {
              ...prev.wheels,
              [wheelId]: {
                ...w,
                options: w.options.map((o) => ({ ...o, color: undefined })),
                updatedAt: new Date().toISOString(),
              },
            },
          };
        },
        { recordUndo: true },
      );
    },

    harmonizeSliceColors: (wheelId) => {
      commitWorkspace(
        (prev) => {
          const w = prev.wheels[wheelId];
          if (!w) return prev;
          const paletteId = w.paletteId ?? prev.preferences.defaultPalette;
          const themeId = prev.preferences.theme;
          return {
            ...prev,
            wheels: {
              ...prev.wheels,
              [wheelId]: {
                ...w,
                options: w.options.map((o, idx) => ({
                  ...o,
                  color: resolveSliceColor(themeId, paletteId, idx, w.options.length),
                })),
                updatedAt: new Date().toISOString(),
              },
            },
          };
        },
        { recordUndo: true },
      );
    },

    createAndLinkSubWheel: (parentWheelId, title, existingOptionId) => {
      const cleanTitle = title.trim().slice(0, 120) || 'Sub-Wheel';
      const parent = get().workspace.wheels[parentWheelId];
      if (!parent) return null;

      const subId = makeId('wheel');
      const now = new Date().toISOString();
      const subWheel: Wheel = {
        id: subId,
        title: cleanTitle,
        autoNormalize: true,
        spinDurationSec: 4.5,
        removeWinnerAfterSpin: false,
        options: [
          { id: makeId('opt'), label: `${cleanTitle} 1`, kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
          { id: makeId('opt'), label: `${cleanTitle} 2`, kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
        ],
        createdAt: now,
        updatedAt: now,
      };

      commitWorkspace(
        (prev) => {
          const curParent = prev.wheels[parentWheelId];
          if (!curParent) return prev;
          const nextOptions = existingOptionId
            ? curParent.options.map((o) =>
                o.id === existingOptionId
                  ? { ...o, kind: 'wheel' as const, linkedWheelId: subId, label: cleanTitle }
                  : o,
              )
            : [
                ...curParent.options,
                {
                  id: makeId('opt'),
                  label: cleanTitle,
                  kind: 'wheel' as const,
                  linkedWheelId: subId,
                  enabled: true,
                  weightMode: 'auto' as const,
                  manualWeight: 1,
                },
              ];

          return {
            ...prev,
            wheels: {
              ...prev.wheels,
              [subId]: subWheel,
              [parentWheelId]: {
                ...curParent,
                options: nextOptions,
                updatedAt: now,
              },
            },
            wheelOrder: [...prev.wheelOrder, subId],
          };
        },
        { recordUndo: true },
      );
      get().pushToast(`Created & linked sub-wheel "${cleanTitle}"`, { variant: 'success' });
      return subId;
    },

    extractOptionsToSubWheel: (parentWheelId, optionIds, subWheelTitle) => {
      const parent = get().workspace.wheels[parentWheelId];
      if (!parent) return null;

      const selectedSet = new Set(optionIds);
      const selectedOptions = parent.options.filter((o) => selectedSet.has(o.id));
      if (selectedOptions.length === 0) return null;

      const cleanTitle = subWheelTitle.trim().slice(0, 120) || 'Sub-Wheel';
      const subId = makeId('wheel');
      const now = new Date().toISOString();

      const childOptions: WheelOption[] = selectedOptions.map((o) => ({
        ...o,
        id: makeId('opt'),
      }));

      const subWheel: Wheel = {
        id: subId,
        title: cleanTitle,
        autoNormalize: parent.autoNormalize,
        ...(parent.skin ? { skin: parent.skin } : {}),
        ...(parent.paletteId ? { paletteId: parent.paletteId } : {}),
        spinDurationSec: parent.spinDurationSec,
        removeWinnerAfterSpin: false,
        options: childOptions,
        createdAt: now,
        updatedAt: now,
      };

      const firstIdx = parent.options.findIndex((o) => selectedSet.has(o.id));
      const linkedCategoryOption: WheelOption = {
        id: makeId('opt'),
        label: cleanTitle,
        kind: 'wheel',
        linkedWheelId: subId,
        enabled: true,
        weightMode: 'auto',
        manualWeight: 1,
      };

      commitWorkspace(
        (prev) => {
          const curParent = prev.wheels[parentWheelId];
          if (!curParent) return prev;
          const remaining = curParent.options.filter((o) => !selectedSet.has(o.id));
          const insertAt = Math.min(Math.max(firstIdx, 0), remaining.length);
          const nextParentOptions = [
            ...remaining.slice(0, insertAt),
            linkedCategoryOption,
            ...remaining.slice(insertAt),
          ];
          return {
            ...prev,
            wheels: {
              ...prev.wheels,
              [subId]: subWheel,
              [parentWheelId]: {
                ...curParent,
                options: nextParentOptions,
                updatedAt: now,
              },
            },
            wheelOrder: [...prev.wheelOrder, subId],
          };
        },
        { recordUndo: true },
      );

      get().pushToast(
        `Extracted ${selectedOptions.length} option${selectedOptions.length === 1 ? '' : 's'} into "${cleanTitle}"`,
        { variant: 'success', canUndo: true },
      );
      return subId;
    },

    importWheels: (incoming, mode = 'merge') => {
      if (incoming.length === 0) return;
      let importedCount = 0;
      commitWorkspace(
        (prev) => {
          if (mode === 'replace') {
            const capped = incoming.slice(0, MAX_WHEELS);
            const idMap = new Map<string, string>();
            const usedIds = new Set<string>();
            for (const w of capped) {
              let targetId = w.id;
              if (usedIds.has(targetId)) {
                targetId = makeId('wheel');
                while (usedIds.has(targetId)) targetId = makeId('wheel');
              }
              usedIds.add(targetId);
              idMap.set(w.id, targetId);
            }

            const wheels: Record<string, Wheel> = {};
            const order: string[] = [];
            for (const w of capped) {
              const targetId = idMap.get(w.id) ?? w.id;
              wheels[targetId] = {
                ...w,
                id: targetId,
                options: w.options.map((o) => ({
                  ...o,
                  id: makeId('opt'),
                  ...(o.kind === 'wheel' && o.linkedWheelId
                    ? { linkedWheelId: idMap.get(o.linkedWheelId) ?? o.linkedWheelId }
                    : {}),
                })),
              };
              order.push(targetId);
            }
            importedCount = order.length;
            return {
              ...prev,
              activeWheelId: order[0]!,
              wheels,
              wheelOrder: order,
            };
          }

          const availableSlots = Math.max(0, MAX_WHEELS - prev.wheelOrder.length);
          const toImport = incoming.slice(0, availableSlots);
          if (toImport.length === 0) {
            importedCount = 0;
            return prev;
          }

          // Pre-build idMap across all incoming wheels so internal linkedWheelId refs remap cleanly
          const idMap = new Map<string, string>();
          const usedIds = new Set<string>(Object.keys(prev.wheels));
          for (const w of toImport) {
            let targetId = w.id;
            if (usedIds.has(targetId)) {
              targetId = makeId('wheel');
              while (usedIds.has(targetId)) targetId = makeId('wheel');
            }
            usedIds.add(targetId);
            idMap.set(w.id, targetId);
          }

          const nextWheels: Record<string, Wheel> = { ...prev.wheels };
          const importedOrder: string[] = [];

          for (const w of toImport) {
            const targetId = idMap.get(w.id) ?? w.id;
            const copy: Wheel = {
              ...w,
              id: targetId,
              options: w.options.map((o) => ({
                ...o,
                id: makeId('opt'),
                ...(o.kind === 'wheel' && o.linkedWheelId
                  ? { linkedWheelId: idMap.get(o.linkedWheelId) ?? o.linkedWheelId }
                  : {}),
              })),
            };
            nextWheels[targetId] = copy;
            importedOrder.push(targetId);
            recentlyDeletedWheelIds.delete(targetId);
          }

          importedCount = importedOrder.length;
          const nextOrder = [...importedOrder, ...prev.wheelOrder].slice(0, MAX_WHEELS);

          return enforceWheelCap({
            ...prev,
            activeWheelId: importedOrder[0] ?? prev.activeWheelId,
            wheels: nextWheels,
            wheelOrder: nextOrder,
          });
        },
        { recordUndo: true },
      );

      if (importedCount === 0) {
        get().pushToast(`Library is at the ${MAX_WHEELS}-wheel limit.`, {
          variant: 'warning',
        });
      } else {
        get().pushToast(
          `Imported ${importedCount} wheel${importedCount === 1 ? '' : 's'}`,
          { variant: 'success', canUndo: true },
        );
      }
    },

    restoreBackup: (backup, mode) => {
      let resolvedActiveWheelId = backup.activeWheelId;
      commitWorkspace(
        (prev) => {
          if (mode === 'replace') {
            const capped = enforceWheelCap(backup);
            resolvedActiveWheelId = capped.activeWheelId;
            for (const id of Object.keys(capped.wheels)) {
              recentlyDeletedWheelIds.delete(id);
            }
            return capped;
          }
          const { workspace: merged, idMap } = mergeWorkspaces(prev, backup);
          const mappedActive = idMap.get(backup.activeWheelId) ?? backup.activeWheelId;
          resolvedActiveWheelId = merged.wheels[mappedActive]
            ? mappedActive
            : merged.activeWheelId;
          for (const id of Object.keys(merged.wheels)) {
            recentlyDeletedWheelIds.delete(id);
          }
          return merged;
        },
        { recordUndo: true },
      );
      get().pushToast(
        mode === 'replace' ? 'Workspace restored from backup' : 'Backup merged into library',
        { variant: 'success', canUndo: true },
      );
      return resolvedActiveWheelId;
    },

    updateCoinConfig: (patch) => {
      commitWorkspace((prev) => {
        const nextCoin: CoinConfig = { ...prev.coin, ...patch };
        if (patch.headsLabel !== undefined) {
          // eslint-disable-next-line no-control-regex
          const cleaned = patch.headsLabel.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 24);
          nextCoin.headsLabel = cleaned || 'YES';
        }
        if (patch.tailsLabel !== undefined) {
          // eslint-disable-next-line no-control-regex
          const cleaned = patch.tailsLabel.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 24);
          nextCoin.tailsLabel = cleaned || 'NO';
        }
        return {
          ...prev,
          coin: nextCoin,
        };
      });
    },

    recordCoinFlip: (side, label) => {
      set((s) => ({
        coinHistory: [
          { id: makeId('flip'), side, label, timestamp: Date.now() },
          ...s.coinHistory.slice(0, 11),
        ],
      }));
    },

    clearCoinHistory: () => set({ coinHistory: [] }),

    updateDiceConfig: (patch) => {
      commitWorkspace((prev) => {
        const current = prev.dice ?? createDefaultDiceConfig();
        const next: DiceConfig = { ...current, ...patch };
        if (patch.modifier !== undefined) {
          next.modifier = Math.max(-50, Math.min(50, Math.round(patch.modifier)));
        }
        if (patch.pool !== undefined) {
          next.pool = patch.pool.slice(0, 24);
          if (next.pool.length === 0) {
            next.pool = createDefaultDiceConfig().pool;
          }
        }
        return { ...prev, dice: next };
      });
    },

    updateDrawConfig: (patch) => {
      commitWorkspace((prev) => {
        const current = prev.draw ?? createDefaultDrawConfig();
        const next: DrawConfig = { ...current, ...patch };
        if (patch.drawCount !== undefined) {
          next.drawCount = Math.max(1, Math.min(10, Math.round(patch.drawCount)));
        }
        if (patch.handCount !== undefined) {
          next.handCount = Math.max(1, Math.min(6, Math.round(patch.handCount)));
        }
        if (patch.handNames !== undefined) {
          next.handNames = Array.from({ length: 6 }, (_, idx) => {
            const raw = patch.handNames?.[idx] ?? current.handNames[idx] ?? `Hand ${idx + 1}`;
            // eslint-disable-next-line no-control-regex
            const clean = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 32);
            return clean || `Hand ${idx + 1}`;
          });
        }
        return { ...prev, draw: next };
      });
    },

    setTheme: (theme) => {
      commitWorkspace((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, theme },
      }));
    },

    setDefaultWheelSkin: (skin) => {
      commitWorkspace((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, defaultWheelSkin: skin },
      }));
    },

    setDefaultPalette: (palette) => {
      commitWorkspace((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, defaultPalette: palette },
      }));
    },

    updatePreferences: (patch) => {
      commitWorkspace((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, ...patch },
      }));
    },

    setUser: (user) => set({ user }),

    clearAuthState: () => {
      if (syncTimer !== null) {
        window.clearTimeout(syncTimer);
        syncTimer = null;
      }
      pendingSync = false;
      recentlyDeletedWheelIds.clear();
      set({
        user: null,
        cloudRevision: null,
        syncStatus: 'local',
        syncError: null,
        undoStack: [],
      });
    },

    signUp: async (username, password, displayName) => {
      const { user } = await registerAccount({ username, password, displayName });
      set({
        user,
        cloudRevision: null,
        syncStatus: 'syncing',
        syncError: null,
        undoStack: [],
      });
      // Migrate current local guest wheels seamlessly into the new cloud account
      try {
        const sentVersion = mutationVersion;
        const saved = await saveCloudWorkspace(get().workspace, null);
        cloudReady = true;
        if (mutationVersion === sentVersion) {
          recentlyDeletedWheelIds.clear();
          set({ cloudRevision: saved.revision, syncStatus: 'synced' });
        } else {
          set({ cloudRevision: saved.revision, syncStatus: 'syncing' });
          void get().syncNow();
        }
        get().pushToast(`Account created — wheels synced to @${user.username}`, {
          variant: 'success',
        });
      } catch (err) {
        cloudReady = true;
        set({
          syncStatus:
            typeof navigator !== 'undefined' && navigator.onLine ? 'error' : 'offline',
          syncError: err instanceof Error ? err.message : 'Initial sync failed',
        });
        get().pushToast(`Account @${user.username} created — sync will retry shortly`, {
          variant: 'warning',
        });
      }
    },

    signIn: async (username, password, mergeLocal = true) => {
      const localSnapshot = get().workspace;
      const { user } = await loginAccount({ username, password });
      set({ user, syncStatus: 'syncing', syncError: null, undoStack: [] });

      try {
        const remote = await fetchCloudWorkspace();
        if (remote.workspace) {
          const sanitizedRemote = sanitizeWorkspaceData(remote.workspace);
          if (sanitizedRemote) {
            const mergedResult = mergeLocal
              ? mergeWorkspaces(sanitizedRemote, localSnapshot)
              : { workspace: sanitizedRemote, idMap: new Map<string, string>(), changed: false };
            const finalWs = mergedResult.workspace;
            if (finalWs.preferences.theme !== get().workspace.preferences.theme) {
              applyThemeToDocument(finalWs.preferences.theme);
            }
            set({ workspace: finalWs, cloudRevision: remote.revision, undoStack: [] });
            scheduleLocalWorkspaceWrite(finalWs);

            if (mergeLocal && mergedResult.changed) {
              const sentVersion = mutationVersion;
              const saved = await saveCloudWorkspace(finalWs, remote.revision);
              cloudReady = true;
              if (mutationVersion === sentVersion) {
                recentlyDeletedWheelIds.clear();
                set({ cloudRevision: saved.revision, syncStatus: 'synced' });
              } else {
                set({ cloudRevision: saved.revision, syncStatus: 'syncing' });
                void get().syncNow();
              }
            } else {
              cloudReady = true;
              recentlyDeletedWheelIds.clear();
              set({ syncStatus: 'synced' });
            }
            get().pushToast(`Signed in as @${user.username}`, { variant: 'success' });
            return;
          }
        }

        // Existing account had no saved workspace -> upload current local
        const sentVersion = mutationVersion;
        const saved = await saveCloudWorkspace(localSnapshot, null);
        cloudReady = true;
        if (mutationVersion === sentVersion) {
          recentlyDeletedWheelIds.clear();
          set({ cloudRevision: saved.revision, syncStatus: 'synced' });
        } else {
          set({ cloudRevision: saved.revision, syncStatus: 'syncing' });
          void get().syncNow();
        }
        get().pushToast(`Signed in as @${user.username}`, { variant: 'success' });
      } catch (err) {
        cloudReady = true;
        set({
          syncStatus:
            typeof navigator !== 'undefined' && navigator.onLine ? 'error' : 'offline',
          syncError: err instanceof Error ? err.message : 'Cloud sync failed after sign-in',
        });
        get().pushToast(`Signed in as @${user.username} — cloud sync will retry`, {
          variant: 'warning',
        });
      }
    },

    signOut: async (allDevices = false) => {
      try {
        await logoutAccount(allDevices);
      } catch {
        // Allow local sign-out even when offline or server is unreachable
      } finally {
        get().clearAuthState();
        get().pushToast('Signed out — continuing in local guest mode', { variant: 'default' });
      }
    },

    syncNow: async () => {
      const { user } = get();
      if (!user) return;
      if (inFlightSync) {
        pendingSync = true;
        return;
      }

      inFlightSync = true;
      pendingSync = false;

      try {
        const { workspace, cloudRevision } = get();
        const sentVersion = mutationVersion;
        set({ syncStatus: 'syncing', syncError: null });

        try {
          const saved = await saveCloudWorkspace(workspace, cloudRevision);
          if (mutationVersion === sentVersion) {
            recentlyDeletedWheelIds.clear();
            set({ cloudRevision: saved.revision, syncStatus: 'synced' });
          } else {
            set({ cloudRevision: saved.revision, syncStatus: 'syncing' });
            pendingSync = true;
          }
        } catch (err) {
          if (err instanceof ApiError && err.status === 409) {
            // Optimistic concurrency conflict: fetch remote, preserve local deletions & newer edits, retry once
            try {
              const remote = await fetchCloudWorkspace();
              const remoteWs = sanitizeWorkspaceData(remote.workspace);
              if (remoteWs) {
                const filteredRemote = stripDeletedWheels(remoteWs, recentlyDeletedWheelIds);
                const latestLocal = get().workspace;
                const retryVersion = mutationVersion;
                const { workspace: merged } = filteredRemote
                  ? mergeWorkspaces(latestLocal, filteredRemote)
                  : { workspace: latestLocal };

                const saved = await saveCloudWorkspace(merged, remote.revision);
                if (mutationVersion === retryVersion) {
                  recentlyDeletedWheelIds.clear();
                  if (merged.preferences.theme !== get().workspace.preferences.theme) {
                    applyThemeToDocument(merged.preferences.theme);
                  }
                  set({
                    workspace: merged,
                    cloudRevision: saved.revision,
                    syncStatus: 'synced',
                  });
                  scheduleLocalWorkspaceWrite(merged);
                } else {
                  const latestAfterRetry = get().workspace;
                  const { workspace: combined } = mergeWorkspaces(latestAfterRetry, merged);
                  if (combined.preferences.theme !== latestAfterRetry.preferences.theme) {
                    applyThemeToDocument(combined.preferences.theme);
                  }
                  set({
                    workspace: combined,
                    cloudRevision: saved.revision,
                    syncStatus: 'syncing',
                  });
                  scheduleLocalWorkspaceWrite(combined);
                  pendingSync = true;
                }
                return;
              }
            } catch {
              // Fall through to error status
            }
          }
          if (err instanceof ApiError && err.status === 401) {
            pendingSync = false;
            get().clearAuthState();
            set({
              syncError: 'Session expired. Sign in again to resume cloud sync.',
            });
            return;
          }
          set({
            syncStatus:
              typeof navigator !== 'undefined' && navigator.onLine ? 'error' : 'offline',
            syncError: err instanceof Error ? err.message : 'Sync failed',
          });
        }
      } finally {
        inFlightSync = false;
        if (pendingSync && get().user) {
          pendingSync = false;
          void get().syncNow();
        }
      }
    },
  };
});
