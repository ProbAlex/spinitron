import { describe, expect, it } from 'vitest';
import type { DicePoolItem, DieKind } from '../core/types';
import {
  clampCustomSides,
  DICE_PRESETS,
  evaluateDiceRoll,
  formatPoolFormula,
  getDieBounds,
  instantiatePresetPool,
  matchesPreset,
  rollDie,
  type RolledDie,
} from '../engine/diceEngine';

describe('diceEngine CSPRNG rolling bounds', () => {
  const standardCases: Array<{ kind: Exclude<DieKind, 'custom'>; min: number; max: number }> = [
    { kind: 'd2', min: 1, max: 2 },
    { kind: 'd4', min: 1, max: 4 },
    { kind: 'd6', min: 1, max: 6 },
    { kind: 'd8', min: 1, max: 8 },
    { kind: 'd10', min: 1, max: 10 },
    { kind: 'd12', min: 1, max: 12 },
    { kind: 'd20', min: 1, max: 20 },
    { kind: 'd100', min: 1, max: 100 },
    { kind: 'dF', min: -1, max: 1 },
  ];

  for (const { kind, min, max } of standardCases) {
    it(`rolls ${kind} strictly within [${min}, ${max}] across many samples`, () => {
      const bounds = getDieBounds(kind);
      expect(bounds).toEqual({ min, max });

      const seen = new Set<number>();
      const iterations = kind === 'd100' ? 1200 : 400;
      for (let i = 0; i < iterations; i++) {
        const value = rollDie(kind);
        expect(Number.isInteger(value)).toBe(true);
        expect(value).toBeGreaterThanOrEqual(min);
        expect(value).toBeLessThanOrEqual(max);
        seen.add(value);
      }

      // Sanity check that rolls actually vary across outcomes
      if (kind === 'dF') {
        expect(seen.has(-1)).toBe(true);
        expect(seen.has(0)).toBe(true);
        expect(seen.has(1)).toBe(true);
      } else if (max <= 20) {
        expect(seen.size).toBeGreaterThanOrEqual(Math.min(max, 2));
      } else {
        expect(seen.size).toBeGreaterThan(20);
      }
    });
  }

  it('rolls custom d37 strictly within [1, 37] and clamps extreme custom sides', () => {
    for (let i = 0; i < 600; i++) {
      const value = rollDie('custom', 37);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(1);
      expect(value).toBeLessThanOrEqual(37);
    }

    expect(clampCustomSides(1)).toBe(2);
    expect(clampCustomSides(-10)).toBe(2);
    expect(clampCustomSides(5000)).toBe(1000);
    expect(clampCustomSides(Number.NaN)).toBe(6);

    for (let i = 0; i < 100; i++) {
      const low = rollDie('custom', 0);
      expect(low).toBeGreaterThanOrEqual(1);
      expect(low).toBeLessThanOrEqual(2);

      const high = rollDie('custom', 9999);
      expect(high).toBeGreaterThanOrEqual(1);
      expect(high).toBeLessThanOrEqual(1000);
    }
  });
});

describe('evaluateDiceRoll', () => {
  const samplePool: RolledDie[] = [
    { id: 'a', kind: 'd6', sides: 6, value: 4 },
    { id: 'b', kind: 'd6', sides: 6, value: 1 },
    { id: 'c', kind: 'd6', sides: 6, value: 6 },
    { id: 'd', kind: 'd6', sides: 6, value: 5 },
  ];

  it('sums all dice and applies positive and negative modifiers', () => {
    const plain = evaluateDiceRoll(samplePool, 'sum', 0);
    expect(plain.subtotal).toBe(16);
    expect(plain.total).toBe(16);
    expect(plain.keptIds).toEqual(new Set(['a', 'b', 'c', 'd']));
    expect(plain.droppedIds.size).toBe(0);
    expect(plain.minMaxBadge).toBeUndefined();

    const plusMod = evaluateDiceRoll(samplePool, 'sum', 5);
    expect(plusMod.subtotal).toBe(16);
    expect(plusMod.modifier).toBe(5);
    expect(plusMod.total).toBe(21);

    const minusMod = evaluateDiceRoll(samplePool, 'sum', -7);
    expect(minusMod.subtotal).toBe(16);
    expect(minusMod.modifier).toBe(-7);
    expect(minusMod.total).toBe(9);
  });

  it('keeps only the single highest die for "highest" rule', () => {
    const res = evaluateDiceRoll(samplePool, 'highest', 2);
    expect(res.subtotal).toBe(6);
    expect(res.total).toBe(8);
    expect(res.keptIds).toEqual(new Set(['c']));
    expect(res.droppedIds).toEqual(new Set(['a', 'b', 'd']));
    expect(res.minMaxBadge).toBe('nat-max');
  });

  it('keeps only the single lowest die for "lowest" rule', () => {
    const res = evaluateDiceRoll(samplePool, 'lowest', -1);
    expect(res.subtotal).toBe(1);
    expect(res.total).toBe(0);
    expect(res.keptIds).toEqual(new Set(['b']));
    expect(res.droppedIds).toEqual(new Set(['a', 'c', 'd']));
    expect(res.minMaxBadge).toBe('nat-min');
  });

  it('drops the single lowest die for "drop-lowest" rule (including ties)', () => {
    const res = evaluateDiceRoll(samplePool, 'drop-lowest', 3);
    expect(res.subtotal).toBe(15); // 4 + 6 + 5
    expect(res.total).toBe(18);
    expect(res.keptIds).toEqual(new Set(['a', 'c', 'd']));
    expect(res.droppedIds).toEqual(new Set(['b']));

    // Tied minimum drops only one die
    const tied: RolledDie[] = [
      { id: 'x', kind: 'd6', sides: 6, value: 2 },
      { id: 'y', kind: 'd6', sides: 6, value: 2 },
      { id: 'z', kind: 'd6', sides: 6, value: 5 },
    ];
    const tiedRes = evaluateDiceRoll(tied, 'drop-lowest', 0);
    expect(tiedRes.subtotal).toBe(7);
    expect(tiedRes.droppedIds.size).toBe(1);
    expect(tiedRes.keptIds.size).toBe(2);
  });

  it('drops the single highest die for "drop-highest" rule', () => {
    const res = evaluateDiceRoll(samplePool, 'drop-highest', -2);
    expect(res.subtotal).toBe(10); // 4 + 1 + 5
    expect(res.total).toBe(8);
    expect(res.keptIds).toEqual(new Set(['a', 'b', 'd']));
    expect(res.droppedIds).toEqual(new Set(['c']));
  });

  it('does not drop the sole die on single-die edge cases', () => {
    const single: RolledDie[] = [{ id: 'solo', kind: 'd20', sides: 20, value: 20 }];

    const dl = evaluateDiceRoll(single, 'drop-lowest', 4);
    expect(dl.subtotal).toBe(20);
    expect(dl.total).toBe(24);
    expect(dl.keptIds).toEqual(new Set(['solo']));
    expect(dl.droppedIds.size).toBe(0);
    expect(dl.minMaxBadge).toBe('nat-max');

    const dh = evaluateDiceRoll(single, 'drop-highest', -3);
    expect(dh.subtotal).toBe(20);
    expect(dh.total).toBe(17);
    expect(dh.keptIds).toEqual(new Set(['solo']));
    expect(dh.droppedIds.size).toBe(0);

    const hi = evaluateDiceRoll(single, 'highest', 0);
    expect(hi.total).toBe(20);
    expect(hi.keptIds).toEqual(new Set(['solo']));

    const lo = evaluateDiceRoll(single, 'lowest', 0);
    expect(lo.total).toBe(20);
    expect(lo.keptIds).toEqual(new Set(['solo']));
  });

  it('evaluates Fate dice (-1, 0, +1) cleanly', () => {
    const fate: RolledDie[] = [
      { id: 'f1', kind: 'dF', sides: 3, value: 1 },
      { id: 'f2', kind: 'dF', sides: 3, value: -1 },
      { id: 'f3', kind: 'dF', sides: 3, value: 0 },
      { id: 'f4', kind: 'dF', sides: 3, value: 1 },
    ];
    const res = evaluateDiceRoll(fate, 'sum', 2);
    expect(res.subtotal).toBe(1);
    expect(res.total).toBe(3);
  });
});

describe('formatPoolFormula & presets', () => {
  it('groups duplicate die kinds neatly and formats modifiers & keep rules', () => {
    const mixed: DicePoolItem[] = [
      { id: '1', kind: 'd6', sides: 6 },
      { id: '2', kind: 'd20', sides: 20 },
      { id: '3', kind: 'd6', sides: 6 },
    ];
    expect(formatPoolFormula(mixed, 3, 'sum')).toBe('2d6 + 1d20 + 3');
    expect(formatPoolFormula(mixed, -2, 'sum')).toBe('2d6 + 1d20 - 2');

    const fourD6: DicePoolItem[] = [
      { id: '1', kind: 'd6', sides: 6 },
      { id: '2', kind: 'd6', sides: 6 },
      { id: '3', kind: 'd6', sides: 6 },
      { id: '4', kind: 'd6', sides: 6 },
    ];
    expect(formatPoolFormula(fourD6, 0, 'drop-lowest')).toBe('4d6 (Drop Low)');

    const fourFate: DicePoolItem[] = [
      { id: '1', kind: 'dF', sides: 3 },
      { id: '2', kind: 'dF', sides: 3 },
      { id: '3', kind: 'dF', sides: 3 },
      { id: '4', kind: 'dF', sides: 3 },
    ];
    expect(formatPoolFormula(fourFate, 0, 'sum')).toBe('4dF');

    const customMix: DicePoolItem[] = [
      { id: '1', kind: 'custom', sides: 37 },
      { id: '2', kind: 'custom', sides: 13 },
      { id: '3', kind: 'custom', sides: 37 },
    ];
    expect(formatPoolFormula(customMix, 0, 'sum')).toBe('2d37 + 1d13');
  });

  it('instantiates and matches every curated preset cleanly', () => {
    expect(DICE_PRESETS.length).toBe(8);
    for (const preset of DICE_PRESETS) {
      const pool = instantiatePresetPool(preset);
      expect(pool.length).toBeGreaterThan(0);
      expect(matchesPreset(pool, preset.keepRule, preset.modifier, preset)).toBe(true);
    }
  });
});
