import type {
  BackupDocument,
  CardSkinId,
  CoinSkinId,
  DeckTypeId,
  DiceConfig,
  DiceKeepRule,
  DiceSkinId,
  DieKind,
  DrawConfig,
  SlicePaletteId,
  Wheel,
  WheelOption,
  WheelSkinId,
  WorkspaceData,
} from './types';
import { createDefaultDiceConfig, createDefaultDrawConfig } from './starterData';
import {
  COIN_SKINS,
  isValidHexColor,
  SLICE_PALETTES,
  THEMES,
  WHEEL_SKINS,
} from './themes';
import { collectReachableWheelIds, MAX_MANUAL_WEIGHT } from './probability';

const VALID_WHEEL_SKINS = new Set<WheelSkinId>(WHEEL_SKINS.map((s) => s.id));
const VALID_COIN_SKINS = new Set<CoinSkinId>(COIN_SKINS.map((s) => s.id));
const VALID_DICE_SKINS = new Set<DiceSkinId>([
  'casino-ivory',
  'obsidian-gold',
  'ruby-acrylic',
  'emerald-jade',
  'cyber-prism',
]);
const VALID_DIE_KINDS = new Set<DieKind>([
  'd2',
  'd4',
  'd6',
  'd8',
  'd10',
  'd12',
  'd20',
  'd100',
  'dF',
  'custom',
]);
const VALID_KEEP_RULES = new Set<DiceKeepRule>([
  'sum',
  'highest',
  'lowest',
  'drop-lowest',
  'drop-highest',
]);
const VALID_CARD_SKINS = new Set<CardSkinId>([
  'royal-parlor',
  'obsidian-foil',
  'casino-linen',
  'celestial-gilt',
  'neon-holo',
]);
const VALID_DECK_TYPES = new Set<DeckTypeId>([
  'standard-52',
  'standard-54',
  'double-104',
  'double-108',
  'loco-108',
  'euchre-24',
  'tarot-22',
  'wheel-deck',
]);
const VALID_PALETTES = new Set<SlicePaletteId>(SLICE_PALETTES.map((p) => p.id));

function stripControlChars(str: string): string {
  // eslint-disable-next-line no-control-regex
  return str.replace(/[\u0000-\u001F\u007F]/g, '');
}

function sanitizeId(raw: unknown, prefix: string): string {
  if (typeof raw !== 'string') return makeId(prefix);
  const clean = stripControlChars(raw).trim();
  if (!clean || clean.length > 128) return makeId(prefix);
  return clean;
}

export function makeId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeHex(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const prefixed = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  if (/^#[0-9a-fA-F]{6}$/.test(prefixed)) return prefixed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(prefixed)) {
    const [, r, g, b] = prefixed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return undefined;
}

function sanitizeLabel(raw: unknown, fallback = 'Untitled Option'): string {
  if (typeof raw !== 'string') return fallback;
  const clean = stripControlChars(raw.replace(/[\r\n\t]+/g, ' ')).trim().slice(0, 120);
  return clean || fallback;
}

function sanitizeDescription(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const clean = stripControlChars(raw.replace(/[\r\n\t]+/g, ' ')).trim().slice(0, 240);
  return clean || undefined;
}

function sanitizeWeight(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return Math.min(Math.round(n * 100) / 100, MAX_MANUAL_WEIGHT);
}

/**
 * Parses a plain text / CSV list of options into WheelOption items.
 * Supports:
 * - "Pizza"
 * - "Pizza, 3" or "Pizza, 3, #e11d48" (weight in (0, 1000])
 * - "Pizza x3" or "Pizza *3" (lowercase x or *, weight in (0, 1000])
 */
export function parsePlainTextOptions(rawText: string): {
  options: WheelOption[];
  hasCustomWeights: boolean;
} {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => stripControlChars(l).trim())
    .filter((l) => l.length > 0);

  let hasCustomWeights = false;
  const options: WheelOption[] = [];

  for (const line of lines.slice(0, 500)) {
    // Check CSV style: "Label, weight[, #color]" with weight in (0, 1000]
    const csvParts = line.split(',').map((p) => p.trim());
    if (
      csvParts.length >= 2 &&
      csvParts.length <= 3 &&
      /^\d+(\.\d+)?$/.test(csvParts[1] ?? '')
    ) {
      const rawWeight = Number(csvParts[1]);
      const thirdIsColorOrEmpty =
        csvParts.length === 2 ||
        csvParts[2] === '' ||
        normalizeHex(csvParts[2]) !== undefined;
      if (Number.isFinite(rawWeight) && rawWeight > 0 && rawWeight <= 1000 && thirdIsColorOrEmpty) {
        const weight = sanitizeWeight(rawWeight);
        if (weight !== 1) hasCustomWeights = true;
        const color = normalizeHex(csvParts[2]);
        options.push({
          id: makeId('opt'),
          label: sanitizeLabel(csvParts[0]),
          kind: 'item',
          enabled: true,
          weightMode: weight !== 1 ? 'manual' : 'auto',
          manualWeight: weight,
          ...(color ? { color } : {}),
        });
        continue;
      }
    }

    // Check suffix multiplier: "Label x3" or "Label *2.5" (lowercase x or *, weight in (0, 1000])
    const multMatch = /^(.*?)\s+[x*]\s*(\d+(?:\.\d+)?)$/.exec(line);
    if (multMatch && multMatch[1] && multMatch[2]) {
      const rawWeight = Number(multMatch[2]);
      if (Number.isFinite(rawWeight) && rawWeight > 0 && rawWeight <= 1000) {
        const weight = sanitizeWeight(rawWeight);
        if (weight !== 1) hasCustomWeights = true;
        options.push({
          id: makeId('opt'),
          label: sanitizeLabel(multMatch[1]),
          kind: 'item',
          enabled: true,
          weightMode: weight !== 1 ? 'manual' : 'auto',
          manualWeight: weight,
        });
        continue;
      }
    }

    options.push({
      id: makeId('opt'),
      label: sanitizeLabel(line),
      kind: 'item',
      enabled: true,
      weightMode: 'auto',
      manualWeight: 1,
    });
  }

  return { options, hasCustomWeights };
}

interface GenericWofNEntry {
  text?: unknown;
  displayName?: unknown;
  name?: unknown;
  label?: unknown;
  weight?: unknown;
  color?: unknown;
  enabled?: unknown;
}

interface GenericWofNWheel {
  title?: unknown;
  name?: unknown;
  description?: unknown;
  entries?: unknown;
  segments?: unknown;
  options?: unknown;
  spinTime?: unknown;
  spinDuration?: unknown;
  removeWinner?: unknown;
  wheelConfig?: GenericWofNWheel;
  config?: {
    title?: unknown;
    description?: unknown;
    spinTime?: unknown;
    spinDuration?: unknown;
    removeWinner?: unknown;
    entries?: unknown;
    colorSettings?: Array<{ color?: unknown; enabled?: unknown }>;
  };
  colorSettings?: Array<{ color?: unknown; enabled?: unknown }>;
}

function pickWofNPaletteColor(
  palette: string[],
  index: number,
  total: number,
): string | undefined {
  if (palette.length === 0) return undefined;
  let idx = index % palette.length;
  if (total > 2 && index === total - 1 && total % palette.length === 1 && palette.length > 2) {
    idx = Math.min(2, palette.length - 1);
  }
  return palette[idx];
}

function parseSingleWofNObject(raw: GenericWofNWheel, fallbackTitle: string): Wheel | null {
  const source: GenericWofNWheel =
    raw.wheelConfig && typeof raw.wheelConfig === 'object' ? raw.wheelConfig : raw;

  const entryList = Array.isArray(source.entries)
    ? source.entries
    : Array.isArray(source.segments)
      ? source.segments
      : Array.isArray(source.options)
        ? source.options
        : Array.isArray(source.config?.entries)
          ? source.config.entries
          : null;

  if (!entryList || entryList.length === 0) return null;

  const paletteFromWofN: string[] = [];
  const rawColorSettings = source.colorSettings ?? source.config?.colorSettings;
  if (Array.isArray(rawColorSettings)) {
    for (const cs of rawColorSettings) {
      if (cs && cs.enabled !== false) {
        const c = normalizeHex(cs.color);
        if (c) paletteFromWofN.push(c);
      }
    }
  }

  let hasCustomWeights = false;
  const options: WheelOption[] = [];
  const cappedLen = Math.min(entryList.length, 500);

  for (let i = 0; i < cappedLen; i++) {
    const item = entryList[i];
    const fallbackPaletteColor = pickWofNPaletteColor(paletteFromWofN, i, cappedLen);

    if (typeof item === 'string') {
      options.push({
        id: makeId('opt'),
        label: sanitizeLabel(item),
        kind: 'item',
        enabled: true,
        weightMode: 'auto',
        manualWeight: 1,
        ...(fallbackPaletteColor ? { color: fallbackPaletteColor } : {}),
      });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const e = item as GenericWofNEntry;
    const label = sanitizeLabel(e.text ?? e.displayName ?? e.name ?? e.label);
    const isZeroWeight =
      e.weight === 0 || (typeof e.weight === 'string' && e.weight.trim() === '0');
    const weight = !isZeroWeight && e.weight !== undefined ? sanitizeWeight(e.weight) : 1;
    if (!isZeroWeight && weight !== 1) hasCustomWeights = true;
    const explicitColor = normalizeHex(e.color);
    const color = explicitColor ?? fallbackPaletteColor;
    const enabled = !isZeroWeight && e.enabled !== false;

    options.push({
      id: makeId('opt'),
      label,
      kind: 'item',
      enabled,
      weightMode: !isZeroWeight && weight !== 1 ? 'manual' : 'auto',
      manualWeight: weight,
      ...(color ? { color } : {}),
    });
  }

  if (options.length === 0) return null;

  const rawTitle = source.title ?? source.name ?? source.config?.title ?? raw.title ?? fallbackTitle;
  const desc = sanitizeDescription(source.description ?? source.config?.description);
  const rawSpin =
    source.spinTime ?? source.spinDuration ?? source.config?.spinTime ?? source.config?.spinDuration;
  const spinNum = typeof rawSpin === 'number' && Number.isFinite(rawSpin) ? rawSpin : 4.8;
  const spinDurationSec = Math.min(Math.max(spinNum, 2), 15);
  const removeWinner = Boolean(source.removeWinner ?? source.config?.removeWinner ?? false);
  const now = new Date().toISOString();

  return {
    id: makeId('wheel'),
    title: sanitizeLabel(rawTitle, fallbackTitle),
    ...(desc ? { description: desc } : {}),
    autoNormalize: !hasCustomWeights,
    spinDurationSec,
    removeWinnerAfterSpin: removeWinner,
    options,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Parses a Wheel of Names URL with query params (e.g. /view?entries=A,B,C&title=Food)
 * directly on the client. For short share slugs (/abc-123), returns `{ sharePath }`.
 */
export function inspectWheelOfNamesUrl(rawUrl: string):
  | { type: 'query-wheel'; wheel: Wheel }
  | { type: 'share-link'; url: string }
  | { type: 'invalid'; error: string } {
  let parsed: URL;
  try {
    const trimmed = rawUrl.trim();
    parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
  } catch {
    return { type: 'invalid', error: 'Enter a valid wheelofnames.com link.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { type: 'invalid', error: 'Enter a valid wheelofnames.com link.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== 'wheelofnames.com' && host !== 'www.wheelofnames.com') {
    return { type: 'invalid', error: 'Only wheelofnames.com URLs are supported.' };
  }

  // Upgrade http://wheelofnames.com cleanly to https:// for backend proxy compatibility
  if (parsed.protocol === 'http:') {
    parsed.protocol = 'https:';
  }

  const entriesParam = parsed.searchParams.get('entries');
  if (entriesParam && entriesParam.trim().length > 0) {
    const labels = entriesParam
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (labels.length === 0) {
      return { type: 'invalid', error: 'The link has no entries.' };
    }
    const colorsParam = parsed.searchParams.get('colors');
    const colors = colorsParam
      ? colorsParam
          .split(',')
          .map((c) => normalizeHex(c))
          .filter((c): c is string => Boolean(c))
      : [];
    const title = sanitizeLabel(parsed.searchParams.get('title'), 'Imported Wheel');
    const now = new Date().toISOString();
    const wheel: Wheel = {
      id: makeId('wheel'),
      title,
      autoNormalize: true,
      spinDurationSec: 4.8,
      removeWinnerAfterSpin: false,
      options: labels.slice(0, 500).map((label, idx) => ({
        id: makeId('opt'),
        label: sanitizeLabel(label),
        kind: 'item',
        enabled: true,
        weightMode: 'auto',
        manualWeight: 1,
        ...(colors.length > 0 ? { color: colors[idx % colors.length] } : {}),
      })),
      createdAt: now,
      updatedAt: now,
    };
    return { type: 'query-wheel', wheel };
  }

  return { type: 'share-link', url: parsed.toString() };
}

export type ParsedImportResult =
  | { kind: 'spinitron-backup'; workspace: WorkspaceData }
  | { kind: 'wheels'; wheels: Wheel[] }
  | { kind: 'error'; message: string };

/**
 * Universal parser for uploaded files or pasted content:
 * - Full `.spinitron.json` workspace backup
 * - Single-wheel Spinitron export
 * - Wheel of Names `.wheel` / `.json` (single wheel or multi-wheel `wheelConfigs`/`wheels`)
 * - CSV or plain-text list
 */
export function parseImportedContent(
  rawText: string,
  filename = 'Imported Wheel',
): ParsedImportResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { kind: 'error', message: 'The imported file or text is empty.' };
  }

  const baseTitle = filename.replace(/\.(spinitron\.json|json|wheel|csv|txt)$/i, '').trim() || 'Imported Wheel';

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);

      // 1. Spinitron full backup
      if (
        parsed &&
        typeof parsed === 'object' &&
        (parsed as BackupDocument).format === 'spinitron-backup' &&
        (parsed as BackupDocument).workspace
      ) {
        const validated = sanitizeWorkspaceData((parsed as BackupDocument).workspace);
        if (validated) {
          return { kind: 'spinitron-backup', workspace: validated };
        }
        return { kind: 'error', message: 'Invalid Spinitron backup structure.' };
      }

      // 2. Direct WorkspaceData JSON
      if (
        parsed &&
        typeof parsed === 'object' &&
        'wheels' in parsed &&
        !Array.isArray((parsed as { wheels: unknown }).wheels) &&
        'wheelOrder' in parsed
      ) {
        const validated = sanitizeWorkspaceData(parsed as WorkspaceData);
        if (validated) {
          return { kind: 'spinitron-backup', workspace: validated };
        }
      }

      // 3. Array of wheels (Wheel of Names API v3 / bulk export)
      if (Array.isArray(parsed)) {
        const wheels = parsed
          .map((item, idx) =>
            item && typeof item === 'object'
              ? parseSingleWofNObject(item as GenericWofNWheel, `${baseTitle} ${idx + 1}`)
              : null,
          )
          .filter((w): w is Wheel => w !== null);
        if (wheels.length > 0) return { kind: 'wheels', wheels };
      }

      // 4. Multi-wheel wrapper: { wheelConfigs: [...] } or { wheels: [...] } or { data: [...] } or { data: { wheels: [...] } }
      if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        const dataObj =
          obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)
            ? (obj.data as Record<string, unknown>)
            : null;
        const list =
          (Array.isArray(obj.wheelConfigs) && obj.wheelConfigs) ||
          (Array.isArray(obj.wheels) && obj.wheels) ||
          (Array.isArray(obj.data) && obj.data) ||
          (dataObj && Array.isArray(dataObj.wheels) && dataObj.wheels) ||
          (dataObj && Array.isArray(dataObj.wheelConfigs) && dataObj.wheelConfigs) ||
          null;

        if (list) {
          const wheels = list
            .map((item, idx) =>
              item && typeof item === 'object'
                ? parseSingleWofNObject(item as GenericWofNWheel, `${baseTitle} ${idx + 1}`)
                : null,
            )
            .filter((w): w is Wheel => w !== null);
          if (wheels.length > 0) return { kind: 'wheels', wheels };
        }

        // 5. Single wheel JSON (`.wheel` / Wheel of Names export / API v3 single wheel)
        const target =
          dataObj && ('wheelConfig' in dataObj || 'entries' in dataObj)
            ? (dataObj as GenericWofNWheel)
            : (obj as GenericWofNWheel);
        const single = parseSingleWofNObject(target, baseTitle);
        if (single) return { kind: 'wheels', wheels: [single] };

        // 6. Bounded recursive finder (max depth 6) for nested envelopes (e.g. Next.js __NEXT_DATA__)
        const nested = findNestedWheelPayload(obj, baseTitle, 0);
        if (nested && nested.length > 0) {
          return { kind: 'wheels', wheels: nested };
        }
      }

      return {
        kind: 'error',
        message: 'JSON was valid, but no wheels or entries were found inside it.',
      };
    } catch {
      return { kind: 'error', message: 'Could not parse JSON file. Check for syntax issues.' };
    }
  }

  // Fallback: CSV or plain text list
  const { options, hasCustomWeights } = parsePlainTextOptions(trimmed);
  if (options.length === 0) {
    return { kind: 'error', message: 'No options found in the pasted text.' };
  }
  const now = new Date().toISOString();
  return {
    kind: 'wheels',
    wheels: [
      {
        id: makeId('wheel'),
        title: sanitizeLabel(baseTitle, 'Imported Wheel'),
        autoNormalize: !hasCustomWeights,
        spinDurationSec: 4.8,
        removeWinnerAfterSpin: false,
        options,
        createdAt: now,
        updatedAt: now,
      },
    ],
  };
}

function findNestedWheelPayload(
  node: unknown,
  baseTitle: string,
  depth: number,
): Wheel[] | null {
  if (depth > 6 || !node || typeof node !== 'object') return null;

  if (Array.isArray(node)) {
    const wheels = node
      .map((item, idx) =>
        item && typeof item === 'object'
          ? parseSingleWofNObject(item as GenericWofNWheel, `${baseTitle} ${idx + 1}`)
          : null,
      )
      .filter((w): w is Wheel => w !== null);
    if (wheels.length > 0) return wheels;

    for (const item of node.slice(0, 20)) {
      const nested = findNestedWheelPayload(item, baseTitle, depth + 1);
      if (nested) return nested;
    }
    return null;
  }

  const obj = node as Record<string, unknown>;

  for (const listKey of ['wheelConfigs', 'wheels', 'data'] as const) {
    const candidate = obj[listKey];
    if (Array.isArray(candidate)) {
      const wheels = candidate
        .map((item, idx) =>
          item && typeof item === 'object'
            ? parseSingleWofNObject(item as GenericWofNWheel, `${baseTitle} ${idx + 1}`)
            : null,
        )
        .filter((w): w is Wheel => w !== null);
      if (wheels.length > 0) return wheels;
    }
  }

  if (obj.wheelConfig && typeof obj.wheelConfig === 'object') {
    const single = parseSingleWofNObject(obj.wheelConfig as GenericWofNWheel, baseTitle);
    if (single) return [single];
  }

  if ('entries' in obj) {
    const single = parseSingleWofNObject(obj as GenericWofNWheel, baseTitle);
    if (single) return [single];
  }

  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object') {
      const nested = findNestedWheelPayload(val, baseTitle, depth + 1);
      if (nested) return nested;
    }
  }

  return null;
}

export function sanitizeWorkspaceData(raw: unknown): WorkspaceData | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<WorkspaceData>;
  if (!obj.wheels || typeof obj.wheels !== 'object') return null;

  const wheels: Record<string, Wheel> = {};
  const idRemap = new Map<string, string>();
  const rawEntries: Array<{ key: string; w: Partial<Wheel>; id: string }> = [];
  const now = new Date().toISOString();

  // First pass: sanitize and deduplicate wheel IDs (max 128 chars, no control chars)
  const usedWheelIds = new Set<string>();
  for (const [key, val] of Object.entries(obj.wheels).slice(0, 200)) {
    if (!val || typeof val !== 'object') continue;
    const w = val as Partial<Wheel>;
    const preferredRaw = typeof w.id === 'string' && w.id.trim() ? w.id : key;
    let id = sanitizeId(preferredRaw, 'wheel');
    if (usedWheelIds.has(id)) {
      id = makeId('wheel');
    }
    usedWheelIds.add(id);
    idRemap.set(key, id);
    if (typeof w.id === 'string' && w.id.trim()) {
      idRemap.set(w.id.trim(), id);
    }
    rawEntries.push({ key, w, id });
  }

  for (const { w, id } of rawEntries) {
    const rawOptions = Array.isArray(w.options) ? w.options : [];
    const options: WheelOption[] = rawOptions.slice(0, 500).map((o) => {
      const color = normalizeHex(o?.color);
      const kind = o?.kind === 'wheel' ? 'wheel' : 'item';
      const rawLinkedId =
        kind === 'wheel' && typeof o?.linkedWheelId === 'string'
          ? stripControlChars(o.linkedWheelId).trim()
          : undefined;
      const mappedLinkedId = rawLinkedId
        ? idRemap.get(rawLinkedId) ?? (rawLinkedId.length <= 128 ? rawLinkedId : undefined)
        : undefined;
      return {
        id: sanitizeId(o?.id, 'opt'),
        label: sanitizeLabel(o?.label),
        kind,
        ...(kind === 'wheel' && mappedLinkedId ? { linkedWheelId: mappedLinkedId } : {}),
        enabled: o?.enabled !== false,
        weightMode: o?.weightMode === 'manual' ? 'manual' : 'auto',
        manualWeight: sanitizeWeight(o?.manualWeight),
        ...(color ? { color } : {}),
      };
    });

    const desc = sanitizeDescription(w.description);
    const validSkin =
      typeof w.skin === 'string' && VALID_WHEEL_SKINS.has(w.skin as WheelSkinId)
        ? (w.skin as WheelSkinId)
        : undefined;
    const validPalette =
      typeof w.paletteId === 'string' && VALID_PALETTES.has(w.paletteId as SlicePaletteId)
        ? (w.paletteId as SlicePaletteId)
        : undefined;

    const validRouletteStyle =
      w.rouletteStyle === 'european' || w.rouletteStyle === 'american'
        ? w.rouletteStyle
        : undefined;
    const validStaggerRepeat =
      typeof w.staggerRepeat === 'number' &&
      Number.isInteger(w.staggerRepeat) &&
      w.staggerRepeat >= 2 &&
      w.staggerRepeat <= 12
        ? w.staggerRepeat
        : undefined;
    const validCooldownCount =
      typeof w.cooldownCount === 'number' &&
      Number.isInteger(w.cooldownCount) &&
      w.cooldownCount >= 0 &&
      w.cooldownCount <= 5
        ? w.cooldownCount
        : undefined;
    const validRecentSpins = Array.isArray(w.recentSpins)
      ? w.recentSpins
          .slice(0, 20)
          .filter((r): r is NonNullable<Wheel['recentSpins']>[number] =>
            Boolean(r && typeof r === 'object' && typeof r.optionId === 'string'),
          )
          .map((r) => ({
            id: sanitizeId(r.id, 'spin'),
            wheelId: id,
            optionId: sanitizeId(r.optionId, 'opt'),
            optionLabel: sanitizeLabel(r.optionLabel, 'Option'),
            ...(Array.isArray(r.pathLabels)
              ? {
                  pathLabels: r.pathLabels
                    .slice(0, 16)
                    .map((lbl) => sanitizeLabel(lbl, 'Wheel')),
                }
              : {}),
            ...(r.eliminated === true ? { eliminated: true } : {}),
            timestamp: typeof r.timestamp === 'string' ? r.timestamp.slice(0, 64) : now,
          }))
      : undefined;

    wheels[id] = {
      id,
      title: sanitizeLabel(w.title, 'Untitled Wheel'),
      ...(desc ? { description: desc } : {}),
      ...(w.favorite === true ? { favorite: true } : {}),
      ...(validRouletteStyle ? { rouletteStyle: validRouletteStyle } : {}),
      ...(validStaggerRepeat ? { staggerRepeat: validStaggerRepeat } : {}),
      ...(w.eliminationMode === true ? { eliminationMode: true } : {}),
      ...(w.mysteryMode === true ? { mysteryMode: true } : {}),
      ...(validCooldownCount && validCooldownCount > 0 ? { cooldownCount: validCooldownCount } : {}),
      ...(validRecentSpins && validRecentSpins.length > 0 ? { recentSpins: validRecentSpins } : {}),
      autoNormalize: w.autoNormalize !== false,
      ...(validSkin ? { skin: validSkin } : {}),
      ...(validPalette ? { paletteId: validPalette } : {}),
      ...(isValidHexColor(w.customAccent) ? { customAccent: w.customAccent } : {}),
      spinDurationSec:
        typeof w.spinDurationSec === 'number' && Number.isFinite(w.spinDurationSec)
          ? Math.min(Math.max(w.spinDurationSec, 2), 15)
          : 4.8,
      removeWinnerAfterSpin: Boolean(w.removeWinnerAfterSpin),
      options,
      createdAt: typeof w.createdAt === 'string' ? w.createdAt : now,
      updatedAt: typeof w.updatedAt === 'string' ? w.updatedAt : now,
    };
  }

  const allIds = Object.keys(wheels);
  if (allIds.length === 0) return null;

  const remappedOrder = Array.isArray(obj.wheelOrder)
    ? obj.wheelOrder
        .map((id) => (typeof id === 'string' ? idRemap.get(id) ?? id : ''))
        .filter((id) => Boolean(wheels[id]))
    : [];
  const wheelOrder = Array.from(new Set([...remappedOrder, ...allIds]));

  const mappedActive =
    typeof obj.activeWheelId === 'string'
      ? idRemap.get(obj.activeWheelId) ?? obj.activeWheelId
      : '';
  const activeWheelId = wheels[mappedActive] ? mappedActive : wheelOrder[0]!;

  const rawTheme = obj.preferences?.theme;
  const theme = rawTheme && rawTheme in THEMES ? rawTheme : 'fire-red';

  const rawCoinSkin = obj.coin?.skin;
  const coinSkin: CoinSkinId =
    typeof rawCoinSkin === 'string' && VALID_COIN_SKINS.has(rawCoinSkin as CoinSkinId)
      ? (rawCoinSkin as CoinSkinId)
      : 'royal-mint';

  const rawDefaultWheelSkin = obj.preferences?.defaultWheelSkin;
  const defaultWheelSkin: WheelSkinId =
    typeof rawDefaultWheelSkin === 'string' &&
    VALID_WHEEL_SKINS.has(rawDefaultWheelSkin as WheelSkinId)
      ? (rawDefaultWheelSkin as WheelSkinId)
      : 'grand-roulette';

  const rawDefaultPalette = obj.preferences?.defaultPalette;
  const defaultPalette: SlicePaletteId =
    typeof rawDefaultPalette === 'string' &&
    VALID_PALETTES.has(rawDefaultPalette as SlicePaletteId)
      ? (rawDefaultPalette as SlicePaletteId)
      : 'theme-harmony';

  const headsLabel = sanitizeLabel(obj.coin?.headsLabel, 'YES').slice(0, 24).trim() || 'YES';
  const tailsLabel = sanitizeLabel(obj.coin?.tailsLabel, 'NO').slice(0, 24).trim() || 'NO';

  const defaultDice = createDefaultDiceConfig();
  const rawDice = obj.dice;
  const dice: DiceConfig = rawDice && typeof rawDice === 'object'
    ? {
        skin:
          typeof rawDice.skin === 'string' && VALID_DICE_SKINS.has(rawDice.skin as DiceSkinId)
            ? (rawDice.skin as DiceSkinId)
            : defaultDice.skin,
        usePipsOnD6: rawDice.usePipsOnD6 !== false,
        modifier:
          typeof rawDice.modifier === 'number' && Number.isFinite(rawDice.modifier)
            ? Math.max(-50, Math.min(50, Math.round(rawDice.modifier)))
            : 0,
        keepRule:
          typeof rawDice.keepRule === 'string' &&
          VALID_KEEP_RULES.has(rawDice.keepRule as DiceKeepRule)
            ? (rawDice.keepRule as DiceKeepRule)
            : 'sum',
        pool: Array.isArray(rawDice.pool) && rawDice.pool.length > 0
          ? rawDice.pool.slice(0, 24).map((item) => {
              const kind =
                typeof item?.kind === 'string' && VALID_DIE_KINDS.has(item.kind as DieKind)
                  ? (item.kind as DieKind)
                  : 'd6';
              const sides =
                typeof item?.sides === 'number' && Number.isFinite(item.sides)
                  ? Math.max(2, Math.min(1000, Math.round(item.sides)))
                  : kind === 'dF'
                    ? 3
                    : 6;
              return {
                id: sanitizeId(item?.id, 'die'),
                kind,
                sides,
              };
            })
          : defaultDice.pool,
      }
    : defaultDice;

  const defaultDraw = createDefaultDrawConfig();
  const rawDraw = obj.draw;
  const draw: DrawConfig = rawDraw && typeof rawDraw === 'object'
    ? {
        skin:
          typeof rawDraw.skin === 'string' && VALID_CARD_SKINS.has(rawDraw.skin as CardSkinId)
            ? (rawDraw.skin as CardSkinId)
            : defaultDraw.skin,
        deckType:
          typeof rawDraw.deckType === 'string' &&
          VALID_DECK_TYPES.has(rawDraw.deckType as DeckTypeId)
            ? (rawDraw.deckType as DeckTypeId)
            : defaultDraw.deckType,
        ...(typeof rawDraw.sourceWheelId === 'string' &&
        wheels[idRemap.get(rawDraw.sourceWheelId) ?? rawDraw.sourceWheelId]
          ? { sourceWheelId: idRemap.get(rawDraw.sourceWheelId) ?? rawDraw.sourceWheelId }
          : {}),
        drawCount:
          typeof rawDraw.drawCount === 'number' && Number.isFinite(rawDraw.drawCount)
            ? Math.max(1, Math.min(10, Math.round(rawDraw.drawCount)))
            : 1,
        handCount:
          typeof rawDraw.handCount === 'number' && Number.isFinite(rawDraw.handCount)
            ? Math.max(1, Math.min(6, Math.round(rawDraw.handCount)))
            : 1,
        handNames: Array.isArray(rawDraw.handNames) && rawDraw.handNames.length > 0
          ? Array.from({ length: 6 }, (_, idx) => {
              const candidate = rawDraw.handNames?.[idx];
              return sanitizeLabel(candidate, `Hand ${idx + 1}`).slice(0, 32);
            })
          : defaultDraw.handNames,
        dealFaceDown: Boolean(rawDraw.dealFaceDown),
        autoReshuffle: Boolean(rawDraw.autoReshuffle),
      }
    : defaultDraw;

  return {
    schemaVersion: 1,
    activeWheelId,
    wheels,
    wheelOrder,
    coin: {
      headsLabel,
      tailsLabel,
      skin: coinSkin,
    },
    dice,
    draw,
    preferences: {
      theme,
      defaultWheelSkin,
      defaultPalette,
      soundEnabled: obj.preferences?.soundEnabled !== false,
      soundVolume:
        typeof obj.preferences?.soundVolume === 'number' &&
        Number.isFinite(obj.preferences.soundVolume)
          ? Math.min(Math.max(obj.preferences.soundVolume, 0), 1)
          : 0.65,
      hapticsEnabled: obj.preferences?.hapticsEnabled !== false,
      autoCascadeSubWheels: obj.preferences?.autoCascadeSubWheels !== false,
      celebrationEffects: obj.preferences?.celebrationEffects !== false,
    },
  };
}

export function buildBackupJson(workspace: WorkspaceData): string {
  const doc: BackupDocument = {
    format: 'spinitron-backup',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    workspace,
  };
  return JSON.stringify(doc, null, 2);
}

export function buildSingleWheelBackupJson(
  rootWheelId: string,
  workspace: WorkspaceData,
): string {
  const ids = collectReachableWheelIds(rootWheelId, workspace.wheels);
  const subsetWheels: Record<string, Wheel> = {};
  for (const id of ids) {
    const w = workspace.wheels[id];
    if (w) subsetWheels[id] = w;
  }
  const doc: BackupDocument = {
    format: 'spinitron-backup',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    workspace: {
      ...workspace,
      activeWheelId: rootWheelId,
      wheels: subsetWheels,
      wheelOrder: ids,
    },
  };
  return JSON.stringify(doc, null, 2);
}

export function triggerFileDownload(filename: string, content: string, mime = 'application/json'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}
