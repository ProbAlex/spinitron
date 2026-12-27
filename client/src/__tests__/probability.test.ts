import { describe, expect, it } from 'vitest';
import {
  collectReachableWheelIds,
  computeLeafOdds,
  computeWheelAutoLeafCount,
  cryptoShuffle,
  getSliceAtPointer,
  MAX_LEAF_ODDS,
  MAX_MANUAL_WEIGHT,
  pickWeightedSlice,
  resolveWheelSlices,
  wouldCreateCycle,
} from '../core/probability';
import { createStarterWorkspace } from '../core/starterData';
import type { Wheel } from '../core/types';

function makeWheel(id: string, title: string, options: Wheel['options'], autoNormalize = true): Wheel {
  const now = new Date().toISOString();
  return {
    id,
    title,
    autoNormalize,
    spinDurationSec: 4.5,
    removeWinnerAfterSpin: false,
    options,
    createdAt: now,
    updatedAt: now,
  };
}

describe('Recursive probability & sub-wheel auto-normalization', () => {
  it('makes every leaf outcome equal across nested sub-wheels + mixed normal options', () => {
    const ws = createStarterWorkspace();
    // Starter Dinner wheel:
    // Asian (3 direct items + Thai(3 items) = 6), Italian (3), Quick Bites (2), Cook at Home (1) => 12 leaves total!
    const dinnerSlices = resolveWheelSlices('wheel-dinner', ws.wheels);
    expect(dinnerSlices.map((s) => s.effectiveWeight)).toEqual([6, 3, 2, 1]);
    expect(dinnerSlices[0]!.probability).toBeCloseTo(6 / 12, 10);
    expect(dinnerSlices[1]!.probability).toBeCloseTo(3 / 12, 10);
    expect(dinnerSlices[2]!.probability).toBeCloseTo(2 / 12, 10);
    expect(dinnerSlices[3]!.probability).toBeCloseTo(1 / 12, 10);

    const leafOdds = computeLeafOdds('wheel-dinner', ws.wheels);
    expect(leafOdds).toHaveLength(12);
    for (const leaf of leafOdds) {
      expect(leaf.probability).toBeCloseTo(1 / 12, 10);
    }
    const sum = leafOdds.reduce((a, b) => a + b.probability, 0);
    expect(sum).toBeCloseTo(1, 10);
  });

  it('respects disabled items in nested sub-wheels when auto-normalizing parent', () => {
    const ws = createStarterWorkspace();
    // Disable 2 items inside Thai -> Thai drops from 3 to 1, Asian drops from 6 to 4, total drops from 12 to 10
    ws.wheels['wheel-thai']!.options[0]!.enabled = false;
    ws.wheels['wheel-thai']!.options[1]!.enabled = false;

    const dinnerSlices = resolveWheelSlices('wheel-dinner', ws.wheels);
    expect(dinnerSlices.map((s) => s.effectiveWeight)).toEqual([4, 3, 2, 1]);

    const leafOdds = computeLeafOdds('wheel-dinner', ws.wheels);
    expect(leafOdds).toHaveLength(10);
    for (const leaf of leafOdds) {
      expect(leaf.probability).toBeCloseTo(0.1, 10);
    }
  });

  it('supports manual custom weights while allowing per-slice auto fallback', () => {
    const sub = makeWheel('sub', 'Sub', [
      { id: 's1', label: 'A', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
      { id: 's2', label: 'B', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
      { id: 's3', label: 'C', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
    ]);
    const root = makeWheel(
      'root',
      'Root',
      [
        {
          id: 'r1',
          label: 'Sub',
          kind: 'wheel',
          linkedWheelId: 'sub',
          enabled: true,
          weightMode: 'auto',
          manualWeight: 1,
        },
        {
          id: 'r2',
          label: 'Boosted Normal',
          kind: 'item',
          enabled: true,
          weightMode: 'manual',
          manualWeight: 3,
        },
      ],
      false, // Custom weights mode enabled
    );
    const slices = resolveWheelSlices('root', { root, sub });
    expect(slices[0]!.effectiveWeight).toBe(3); // auto sub count
    expect(slices[1]!.effectiveWeight).toBe(3); // manual override
    expect(slices[0]!.probability).toBeCloseTo(0.5, 10);
    expect(slices[1]!.probability).toBeCloseTo(0.5, 10);
  });

  it('detects direct and indirect cycles without crashing', () => {
    const a = makeWheel('a', 'A', [
      { id: 'a1', label: 'To B', kind: 'wheel', linkedWheelId: 'b', enabled: true, weightMode: 'auto', manualWeight: 1 },
      { id: 'a2', label: 'Leaf', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
    ]);
    const b = makeWheel('b', 'B', [
      { id: 'b1', label: 'Back to A', kind: 'wheel', linkedWheelId: 'a', enabled: true, weightMode: 'auto', manualWeight: 1 },
    ]);
    const wheels = { a, b };

    expect(wouldCreateCycle('a', 'a', wheels)).toBe(true);
    expect(wouldCreateCycle('b', 'a', wheels)).toBe(true);
    expect(wouldCreateCycle('a', 'b', wheels)).toBe(true);

    const count = computeWheelAutoLeafCount('a', wheels);
    expect(count.hasCycle).toBe(true);
    expect(count.count).toBe(1);

    const slices = resolveWheelSlices('a', wheels);
    expect(slices[0]!.status).toBe('cycle');
    expect(slices[1]!.status).toBe('active');
    expect(slices[1]!.probability).toBe(1);
  });

  it('marks empty linked sub-wheels safely as empty-subwheel with 0 probability', () => {
    const empty = makeWheel('empty', 'Empty', []);
    const root = makeWheel('root', 'Root', [
      { id: 'r1', label: 'Empty Cat', kind: 'wheel', linkedWheelId: 'empty', enabled: true, weightMode: 'auto', manualWeight: 1 },
      { id: 'r2', label: 'Fallback', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
    ]);
    const slices = resolveWheelSlices('root', { root, empty });
    expect(slices[0]!.status).toBe('empty-subwheel');
    expect(slices[0]!.probability).toBe(0);
    expect(slices[1]!.probability).toBe(1);
  });

  it('maps pointer angles consistently to weighted slice radian ranges', () => {
    const ws = createStarterWorkspace();
    const slices = resolveWheelSlices('wheel-dinner', ws.wheels);
    // Test midpoint of every slice rotated underneath top pointer (-PI/2)
    for (const s of slices) {
      const mid = (s.startAngle + s.endAngle) / 2;
      const rotation = -Math.PI / 2 - mid;
      const hit = getSliceAtPointer(slices, rotation, -Math.PI / 2);
      expect(hit?.option.id).toBe(s.option.id);
    }
  });

  it('pickWeightedSlice obeys cumulative interval boundaries', () => {
    const ws = createStarterWorkspace();
    const slices = resolveWheelSlices('wheel-dinner', ws.wheels); // weights 6,3,2,1 (total 12)
    expect(pickWeightedSlice(slices, () => 0)?.option.id).toBe('opt-din-1');
    expect(pickWeightedSlice(slices, () => 0.499)?.option.id).toBe('opt-din-1');
    expect(pickWeightedSlice(slices, () => 0.51)?.option.id).toBe('opt-din-2');
    expect(pickWeightedSlice(slices, () => 0.76)?.option.id).toBe('opt-din-3');
    expect(pickWeightedSlice(slices, () => 0.99)?.option.id).toBe('opt-din-4');
  });

  it('cryptoShuffle preserves exact elements and collectReachableWheelIds includes all descendants', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    const shuffled = cryptoShuffle(items);
    expect(shuffled).toHaveLength(items.length);
    expect([...shuffled].sort((a, b) => a - b)).toEqual(items);

    const ws = createStarterWorkspace();
    const reachable = collectReachableWheelIds('wheel-dinner', ws.wheels);
    expect(reachable).toEqual(['wheel-dinner', 'wheel-asian', 'wheel-thai', 'wheel-italian', 'wheel-quick']);
  });

  it('conserves 100% probability in cyclic graphs when back-edges are excluded before normalization', () => {
    // A -> B and Leaf A; B -> back to A (cycle!) and Leaf B1, Leaf B2
    const a = makeWheel('a', 'Wheel A', [
      { id: 'a-to-b', label: 'Go B', kind: 'wheel', linkedWheelId: 'b', enabled: true, weightMode: 'auto', manualWeight: 1 },
      { id: 'a-leaf', label: 'Leaf A', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
    ]);
    const b = makeWheel('b', 'Wheel B', [
      { id: 'b-to-a', label: 'Back A', kind: 'wheel', linkedWheelId: 'a', enabled: true, weightMode: 'auto', manualWeight: 1 },
      { id: 'b-leaf-1', label: 'Leaf B1', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
      { id: 'b-leaf-2', label: 'Leaf B2', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
    ]);
    const wheels = { a, b };

    const odds = computeLeafOdds('a', wheels);
    expect(odds).toHaveLength(3);
    const totalProb = odds.reduce((sum, entry) => sum + entry.probability, 0);
    expect(totalProb).toBeCloseTo(1, 10);
    for (const entry of odds) {
      expect(entry.probability).toBeCloseTo(1 / 3, 10);
    }

    // Resolving B with ancestor A marks b-to-a as cycle and normalizes remaining slices to 100%
    const bSlicesFromA = resolveWheelSlices('b', wheels, new Set(['a']));
    expect(bSlicesFromA[0]!.status).toBe('cycle');
    expect(bSlicesFromA[0]!.probability).toBe(0);
    expect(bSlicesFromA[1]!.probability).toBeCloseTo(0.5, 10);
    expect(bSlicesFromA[2]!.probability).toBeCloseTo(0.5, 10);
  });

  it('produces unique LeafOddsEntry keys when two options link to the same sub-wheel', () => {
    const sub = makeWheel('sub', 'Shared Sub', [
      { id: 's1', label: 'Item 1', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
      { id: 's2', label: 'Item 2', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
    ]);
    const root = makeWheel('root', 'Root', [
      { id: 'link-1', label: 'First Link', kind: 'wheel', linkedWheelId: 'sub', enabled: true, weightMode: 'auto', manualWeight: 1 },
      { id: 'link-2', label: 'Second Link', kind: 'wheel', linkedWheelId: 'sub', enabled: true, weightMode: 'auto', manualWeight: 1 },
    ]);
    const odds = computeLeafOdds('root', { root, sub });
    expect(odds).toHaveLength(4);
    const keys = odds.map((o) => o.key);
    expect(new Set(keys).size).toBe(4);
    expect(keys).toContain('root:link-1/sub:s1');
    expect(keys).toContain('root:link-2/sub:s1');
    expect(keys).toContain('root:link-1/sub:s2');
    expect(keys).toContain('root:link-2/sub:s2');
    expect(odds.reduce((s, e) => s + e.probability, 0)).toBeCloseTo(1, 10);
  });

  it('computes 25-level diamond DAG auto leaf counts in O(V+E) (< 50ms) and caps leaf odds', () => {
    const wheels: Record<string, Wheel> = {};
    const levels = 25;
    for (let i = 0; i < levels; i++) {
      const nextId = `w-${i + 1}`;
      wheels[`w-${i}`] = makeWheel(`w-${i}`, `Level ${i}`, [
        { id: `l-${i}-a`, label: 'Left', kind: 'wheel', linkedWheelId: nextId, enabled: true, weightMode: 'auto', manualWeight: 1 },
        { id: `l-${i}-b`, label: 'Right', kind: 'wheel', linkedWheelId: nextId, enabled: true, weightMode: 'auto', manualWeight: 1 },
      ]);
    }
    wheels[`w-${levels}`] = makeWheel(`w-${levels}`, 'Leaf', [
      { id: 'leaf-1', label: 'Done', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
    ]);

    const t0 = performance.now();
    const res = computeWheelAutoLeafCount('w-0', wheels);
    const elapsed = performance.now() - t0;

    expect(res.hasCycle).toBe(false);
    expect(res.count).toBe(2 ** levels);
    expect(elapsed).toBeLessThan(50);

    // Leaf odds enumeration is safely capped at MAX_LEAF_ODDS
    const odds = computeLeafOdds('w-0', wheels);
    expect(odds.length).toBe(MAX_LEAF_ODDS);
  });

  it('clamps manual weights to MAX_MANUAL_WEIGHT and excludes 0-weight manual options from auto leaf count', () => {
    const sub = makeWheel(
      'sub',
      'Sub',
      [
        { id: 's1', label: 'Zeroed', kind: 'item', enabled: true, weightMode: 'manual', manualWeight: 0 },
        { id: 's2', label: 'Huge', kind: 'item', enabled: true, weightMode: 'manual', manualWeight: 999999 },
      ],
      false,
    );
    const count = computeWheelAutoLeafCount('sub', { sub });
    expect(count.count).toBe(1);

    const slices = resolveWheelSlices('sub', { sub });
    expect(slices[0]!.status).toBe('disabled');
    expect(slices[1]!.effectiveWeight).toBe(MAX_MANUAL_WEIGHT);
  });
});
