import type { DiceKeepRule, DicePoolItem, DieKind } from '../core/types';

export const MAX_DICE_POOL = 24;
export const MIN_CUSTOM_SIDES = 2;
export const MAX_CUSTOM_SIDES = 1000;
export const MIN_MODIFIER = -50;
export const MAX_MODIFIER = 50;

export const DIE_SIDES_BY_KIND: Record<Exclude<DieKind, 'custom'>, number> = {
  d2: 2,
  d4: 4,
  d6: 6,
  d8: 8,
  d10: 10,
  d12: 12,
  d20: 20,
  d100: 100,
  dF: 3,
};

export const STANDARD_DIE_KINDS: readonly Exclude<DieKind, 'custom'>[] = [
  'd2',
  'd4',
  'd6',
  'd8',
  'd10',
  'd12',
  'd20',
  'd100',
  'dF',
];

export interface KeepRuleMeta {
  id: DiceKeepRule;
  label: string;
  formulaTag: string;
  description: string;
}

export const KEEP_RULE_META: readonly KeepRuleMeta[] = [
  {
    id: 'sum',
    label: 'Sum All',
    formulaTag: '',
    description: 'Add every rolled die together',
  },
  {
    id: 'drop-lowest',
    label: 'Drop Low',
    formulaTag: 'Drop Low',
    description: 'Exclude the single lowest die when rolling 2 or more',
  },
  {
    id: 'drop-highest',
    label: 'Drop High',
    formulaTag: 'Drop High',
    description: 'Exclude the single highest die when rolling 2 or more',
  },
  {
    id: 'highest',
    label: 'Highest',
    formulaTag: 'Highest',
    description: 'Keep only the single highest die',
  },
  {
    id: 'lowest',
    label: 'Lowest',
    formulaTag: 'Lowest',
    description: 'Keep only the single lowest die',
  },
];

export interface RolledDie {
  id: string;
  kind: DieKind;
  sides: number;
  value: number;
  locked?: boolean;
}

export interface DiceRollEvaluation {
  total: number;
  subtotal: number;
  modifier: number;
  keptIds: Set<string>;
  droppedIds: Set<string>;
  minMaxBadge?: 'nat-max' | 'nat-min';
}

export interface DicePreset {
  id: string;
  label: string;
  shortLabel: string;
  keepRule: DiceKeepRule;
  modifier: number;
  dice: ReadonlyArray<{ kind: DieKind; sides?: number; count?: number }>;
}

export const DICE_PRESETS: readonly DicePreset[] = [
  {
    id: '2d6',
    label: '2d6',
    shortLabel: '2d6',
    keepRule: 'sum',
    modifier: 0,
    dice: [{ kind: 'd6', count: 2 }],
  },
  {
    id: '1d20',
    label: '1d20',
    shortLabel: '1d20',
    keepRule: 'sum',
    modifier: 0,
    dice: [{ kind: 'd20', count: 1 }],
  },
  {
    id: '4d6-drop-low',
    label: '4d6 Drop Low',
    shortLabel: '4d6 DL',
    keepRule: 'drop-lowest',
    modifier: 0,
    dice: [{ kind: 'd6', count: 4 }],
  },
  {
    id: '3d6',
    label: '3d6',
    shortLabel: '3d6',
    keepRule: 'sum',
    modifier: 0,
    dice: [{ kind: 'd6', count: 3 }],
  },
  {
    id: '5d6-yahtzee',
    label: '5d6 Yahtzee',
    shortLabel: '5d6',
    keepRule: 'sum',
    modifier: 0,
    dice: [{ kind: 'd6', count: 5 }],
  },
  {
    id: 'd100',
    label: 'd100',
    shortLabel: 'd100',
    keepRule: 'sum',
    modifier: 0,
    dice: [{ kind: 'd100', count: 1 }],
  },
  {
    id: '4dF-fate',
    label: '4dF Fate',
    shortLabel: '4dF',
    keepRule: 'sum',
    modifier: 0,
    dice: [{ kind: 'dF', count: 4 }],
  },
  {
    id: 'poly-set',
    label: 'Full Poly Set (d4–d20)',
    shortLabel: 'Poly Set',
    keepRule: 'sum',
    modifier: 0,
    dice: [
      { kind: 'd4', count: 1 },
      { kind: 'd6', count: 1 },
      { kind: 'd8', count: 1 },
      { kind: 'd10', count: 1 },
      { kind: 'd12', count: 1 },
      { kind: 'd20', count: 1 },
    ],
  },
];

let dieIdCounter = 0;

/**
 * Clamps a custom die's face count to a safe integer within [2, 1000].
 */
export function clampCustomSides(sides: number | undefined): number {
  if (typeof sides !== 'number' || !Number.isFinite(sides)) {
    return 6;
  }
  return Math.max(MIN_CUSTOM_SIDES, Math.min(MAX_CUSTOM_SIDES, Math.round(sides)));
}

/**
 * Returns the canonical face count for any die kind.
 */
export function getDieSides(kind: DieKind, customSides?: number): number {
  if (kind === 'custom') {
    return clampCustomSides(customSides);
  }
  return DIE_SIDES_BY_KIND[kind];
}

/**
 * Returns the exact inclusive [min, max] numeric bounds for a die kind.
 */
export function getDieBounds(
  kind: DieKind,
  customSides?: number,
): { min: number; max: number } {
  if (kind === 'dF') {
    return { min: -1, max: 1 };
  }
  return { min: 1, max: getDieSides(kind, customSides) };
}

/**
 * Returns crisp standard notation for a single die (e.g. "d6", "d20", "dF", "d37").
 */
export function getDieLabel(kind: DieKind, customSides?: number): string {
  if (kind === 'dF') return 'dF';
  if (kind === 'custom') return `d${clampCustomSides(customSides)}`;
  return kind;
}

/**
 * Creates a fresh DicePoolItem with a unique ID and validated face count.
 */
export function createDiePoolItem(kind: DieKind, customSides?: number): DicePoolItem {
  dieIdCounter += 1;
  const randBytes = new Uint32Array(1);
  crypto.getRandomValues(randBytes);
  const randPart = (randBytes[0] ?? 0).toString(36).slice(0, 6);
  return {
    id: `die-${Date.now().toString(36)}-${dieIdCounter}-${randPart}`,
    kind,
    sides: getDieSides(kind, customSides),
  };
}

/**
 * Unbiased cryptographic uniform integer in [0, maxExclusive) using
 * `crypto.getRandomValues` with rejection sampling (zero modulo bias).
 */
export function cryptoUniformIndex(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new RangeError('maxExclusive must be a positive integer');
  }
  if (maxExclusive === 1) return 0;

  const uint32Range = 0x100000000; // 2^32
  const rejectThreshold = uint32Range - (uint32Range % maxExclusive);
  const buf = new Uint32Array(1);

  let sample = 0;
  do {
    crypto.getRandomValues(buf);
    sample = buf[0] ?? 0;
  } while (sample >= rejectThreshold);

  return sample % maxExclusive;
}

/**
 * Cryptographically rolls a single die of any supported kind with zero modulo bias.
 * - `d2`..`d100`: integer in [1, sides]
 * - `dF` (Fate/Fudge): uniform in {-1, 0, +1}
 * - `custom`: integer in [1, clamp(sides, 2, 1000)]
 */
export function rollDie(kind: DieKind, customSides?: number): number {
  if (kind === 'dF') {
    return cryptoUniformIndex(3) - 1;
  }
  const sides = getDieSides(kind, customSides);
  return cryptoUniformIndex(sides) + 1;
}

/**
 * Convenience wrapper to roll a DicePoolItem.
 */
export function rollPoolItem(item: Pick<DicePoolItem, 'kind' | 'sides'>): number {
  return rollDie(item.kind, item.sides);
}

/**
 * Rolls an entire dice pool while preserving any locked dice that already have values.
 */
export function rollDicePool(
  pool: readonly DicePoolItem[],
  lockedIds?: ReadonlySet<string>,
  previousValues?: ReadonlyMap<string, number>,
): RolledDie[] {
  return pool.map((item) => {
    const sides = getDieSides(item.kind, item.sides);
    const isLocked = Boolean(lockedIds?.has(item.id) && previousValues?.has(item.id));
    const value = isLocked ? (previousValues!.get(item.id) as number) : rollDie(item.kind, sides);
    return {
      id: item.id,
      kind: item.kind,
      sides,
      value,
      locked: isLocked,
    };
  });
}

export function isDieNatMax(die: Pick<RolledDie, 'kind' | 'sides' | 'value'>): boolean {
  const { max } = getDieBounds(die.kind, die.sides);
  return die.value === max;
}

export function isDieNatMin(die: Pick<RolledDie, 'kind' | 'sides' | 'value'>): boolean {
  const { min } = getDieBounds(die.kind, die.sides);
  return die.value === min;
}

/**
 * Formats a die's numeric value for breakdowns and announcements.
 */
export function formatDieNumericToken(kind: DieKind, value: number): string {
  if (kind === 'dF') {
    if (value > 0) return '+1';
    if (value < 0) return '-1';
    return '0';
  }
  return String(value);
}

/**
 * Formats a Fate die's visual symbol for accessible text summaries.
 */
export function formatFateSymbol(value: number): string {
  if (value > 0) return '+';
  if (value < 0) return '−';
  return '○';
}

/**
 * Evaluates a set of rolled dice under the selected keep rule and flat modifier.
 *
 * Rules:
 * - `'sum'`: keeps and sums all dice + modifier.
 * - `'highest'`: keeps the single highest die (first on tie), drops the rest + modifier.
 * - `'lowest'`: keeps the single lowest die (first on tie), drops the rest + modifier.
 * - `'drop-lowest'`: when `results.length > 1`, drops the single lowest die and sums the rest + modifier.
 * - `'drop-highest'`: when `results.length > 1`, drops the single highest die and sums the rest + modifier.
 */
export function evaluateDiceRoll(
  results: readonly RolledDie[],
  keepRule: DiceKeepRule,
  modifier = 0,
): DiceRollEvaluation {
  const safeModifier = Number.isFinite(modifier) ? Math.round(modifier) : 0;
  const keptIds = new Set<string>();
  const droppedIds = new Set<string>();

  if (results.length === 0) {
    return {
      total: safeModifier,
      subtotal: 0,
      modifier: safeModifier,
      keptIds,
      droppedIds,
    };
  }

  let minIdx = 0;
  let maxIdx = 0;
  for (let i = 1; i < results.length; i++) {
    const val = results[i]!.value;
    if (val < results[minIdx]!.value) {
      minIdx = i;
    }
    if (val > results[maxIdx]!.value) {
      maxIdx = i;
    }
  }

  switch (keepRule) {
    case 'highest': {
      for (let i = 0; i < results.length; i++) {
        const id = results[i]!.id;
        if (i === maxIdx) {
          keptIds.add(id);
        } else {
          droppedIds.add(id);
        }
      }
      break;
    }
    case 'lowest': {
      for (let i = 0; i < results.length; i++) {
        const id = results[i]!.id;
        if (i === minIdx) {
          keptIds.add(id);
        } else {
          droppedIds.add(id);
        }
      }
      break;
    }
    case 'drop-lowest': {
      if (results.length > 1) {
        for (let i = 0; i < results.length; i++) {
          const id = results[i]!.id;
          if (i === minIdx) {
            droppedIds.add(id);
          } else {
            keptIds.add(id);
          }
        }
      } else {
        keptIds.add(results[0]!.id);
      }
      break;
    }
    case 'drop-highest': {
      if (results.length > 1) {
        for (let i = 0; i < results.length; i++) {
          const id = results[i]!.id;
          if (i === maxIdx) {
            droppedIds.add(id);
          } else {
            keptIds.add(id);
          }
        }
      } else {
        keptIds.add(results[0]!.id);
      }
      break;
    }
    case 'sum':
    default: {
      for (const r of results) {
        keptIds.add(r.id);
      }
      break;
    }
  }

  let subtotal = 0;
  let allKeptNatMax = true;
  let allKeptNatMin = true;
  let keptCount = 0;

  for (const r of results) {
    if (!keptIds.has(r.id)) continue;
    subtotal += r.value;
    keptCount += 1;
    if (!isDieNatMax(r)) allKeptNatMax = false;
    if (!isDieNatMin(r)) allKeptNatMin = false;
  }

  let minMaxBadge: 'nat-max' | 'nat-min' | undefined;
  if (keptCount > 0) {
    if (allKeptNatMax) {
      minMaxBadge = 'nat-max';
    } else if (allKeptNatMin) {
      minMaxBadge = 'nat-min';
    }
  }

  return {
    total: subtotal + safeModifier,
    subtotal,
    modifier: safeModifier,
    keptIds,
    droppedIds,
    ...(minMaxBadge ? { minMaxBadge } : {}),
  };
}

/**
 * Formats a dice pool, modifier, and keep rule into crisp tabletop notation.
 * Examples:
 * - `"2d6"`
 * - `"3d6 + 1d20 + 2"`
 * - `"4d6 (Drop Low)"`
 * - `"4dF"`
 * - `"2d37 - 1"`
 */
export function formatPoolFormula(
  pool: readonly DicePoolItem[],
  modifier = 0,
  keepRule: DiceKeepRule = 'sum',
): string {
  const safeModifier = Number.isFinite(modifier) ? Math.round(modifier) : 0;

  if (pool.length === 0) {
    return safeModifier === 0 ? '0' : String(safeModifier);
  }

  // Group duplicate die types preserving first-appearance order
  const counts = new Map<string, number>();
  for (const item of pool) {
    const label = getDieLabel(item.kind, item.sides);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }

  const terms: string[] = [];
  for (const [label, count] of counts) {
    terms.push(`${count}${label}`);
  }

  let formula = terms.join(' + ');

  const ruleTag = KEEP_RULE_META.find((r) => r.id === keepRule)?.formulaTag ?? '';
  if (ruleTag) {
    formula += ` (${ruleTag})`;
  }

  if (safeModifier > 0) {
    formula += ` + ${safeModifier}`;
  } else if (safeModifier < 0) {
    formula += ` - ${Math.abs(safeModifier)}`;
  }

  return formula;
}

/**
 * Instantiates a preset's dice list into fresh DicePoolItems with unique IDs.
 */
export function instantiatePresetPool(preset: DicePreset): DicePoolItem[] {
  const pool: DicePoolItem[] = [];
  for (const entry of preset.dice) {
    const count = Math.max(1, entry.count ?? 1);
    for (let i = 0; i < count && pool.length < MAX_DICE_POOL; i++) {
      pool.push(createDiePoolItem(entry.kind, entry.sides));
    }
  }
  return pool;
}

/**
 * Checks whether the current pool + keep rule + modifier matches a preset.
 */
export function matchesPreset(
  pool: readonly DicePoolItem[],
  keepRule: DiceKeepRule,
  modifier: number,
  preset: DicePreset,
): boolean {
  if (keepRule !== preset.keepRule || modifier !== preset.modifier) {
    return false;
  }

  const expectedCounts = new Map<string, number>();
  let expectedTotal = 0;
  for (const entry of preset.dice) {
    const count = Math.max(1, entry.count ?? 1);
    const label = getDieLabel(entry.kind, entry.sides);
    expectedCounts.set(label, (expectedCounts.get(label) ?? 0) + count);
    expectedTotal += count;
  }

  if (pool.length !== expectedTotal) return false;

  const actualCounts = new Map<string, number>();
  for (const item of pool) {
    const label = getDieLabel(item.kind, item.sides);
    actualCounts.set(label, (actualCounts.get(label) ?? 0) + 1);
  }

  if (actualCounts.size !== expectedCounts.size) return false;
  for (const [label, count] of expectedCounts) {
    if (actualCounts.get(label) !== count) return false;
  }
  return true;
}
