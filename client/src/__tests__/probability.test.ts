import { describe, expect, it } from 'vitest';
import {
  collectReachableWheelIds,
  computeActiveCooldownIds,
  computeLeafOdds,
  computeWheelAutoLeafCount,
  cryptoShuffle,
  expandRouletteSlices,
  expandStaggeredSlices,
  getSliceAtPointer,
  MAX_LEAF_ODDS,
  MAX_MANUAL_WEIGHT,
  pickWeightedSlice,
  resolveDisplaySlices,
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

describe('True Roulette staggered pocket expansion', () => {
  const makeRouletteWheel = (
    style: 'european' | 'american',
    weights: { red: number; black: number; green: number; greenEnabled?: boolean },
  ): Wheel => {
    const now = new Date().toISOString();
    return {
      id: 'wheel-roulette',
      title: 'Roulette',
      rouletteStyle: style,
      autoNormalize: false,
      spinDurationSec: 5.2,
      removeWinnerAfterSpin: false,
      options: [
        {
          id: 'opt-red',
          label: 'Red',
          kind: 'item',
          enabled: true,
          weightMode: 'manual',
          manualWeight: weights.red,
          color: '#c61e32',
        },
        {
          id: 'opt-black',
          label: 'Black',
          kind: 'item',
          enabled: true,
          weightMode: 'manual',
          manualWeight: weights.black,
          color: '#181418',
        },
        {
          id: 'opt-green',
          label: 'Green',
          kind: 'item',
          enabled: weights.greenEnabled ?? true,
          weightMode: 'manual',
          manualWeight: weights.green,
          color: '#15804f',
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
  };

  it('expands European single-zero (18/18/1) into 37 strictly staggered pockets with exact odds', () => {
    const wheel = makeRouletteWheel('european', { red: 18, black: 18, green: 1 });
    const pockets = resolveDisplaySlices(wheel.id, { [wheel.id]: wheel });

    expect(pockets).toHaveLength(37);
    expect(pockets[0]!.option.id).toBe('opt-green');

    // No two adjacent pockets share the same option (including wrap-around index 36 -> 0)
    for (let i = 0; i < pockets.length; i++) {
      const curr = pockets[i]!;
      const next = pockets[(i + 1) % pockets.length]!;
      expect(curr.option.id).not.toBe(next.option.id);
    }

    // All pocket keys are unique
    expect(new Set(pockets.map((p) => p.pocketKey)).size).toBe(37);

    // Full circle coverage & equal 1/37 arc span per pocket
    expect(pockets[0]!.startAngle).toBeCloseTo(0, 10);
    expect(pockets[pockets.length - 1]!.endAngle).toBeCloseTo(Math.PI * 2, 10);
    for (const p of pockets) {
      expect(p.endAngle - p.startAngle).toBeCloseTo((Math.PI * 2) / 37, 10);
    }

    // Exact weight & probability conservation per logical option
    const redPockets = pockets.filter((p) => p.option.id === 'opt-red');
    const blackPockets = pockets.filter((p) => p.option.id === 'opt-black');
    const greenPockets = pockets.filter((p) => p.option.id === 'opt-green');
    expect(redPockets).toHaveLength(18);
    expect(blackPockets).toHaveLength(18);
    expect(greenPockets).toHaveLength(1);

    expect(redPockets.reduce((s, p) => s + p.probability, 0)).toBeCloseTo(18 / 37, 10);
    expect(blackPockets.reduce((s, p) => s + p.probability, 0)).toBeCloseTo(18 / 37, 10);
    expect(greenPockets.reduce((s, p) => s + p.probability, 0)).toBeCloseTo(1 / 37, 10);
    expect(redPockets[0]!.logicalPercentage).toBeCloseTo((18 / 37) * 100, 10);
    expect(greenPockets[0]!.logicalPercentage).toBeCloseTo((1 / 37) * 100, 10);
  });

  it('expands American double-zero (18/18/2) into 38 pockets with Greens opposite at 0 and 19', () => {
    const wheel = makeRouletteWheel('american', { red: 18, black: 18, green: 2 });
    const pockets = resolveDisplaySlices(wheel.id, { [wheel.id]: wheel });

    expect(pockets).toHaveLength(38);
    expect(pockets[0]!.option.id).toBe('opt-green');
    expect(pockets[19]!.option.id).toBe('opt-green');

    // Every pair of adjacent pockets around the circle alternates cleanly
    for (let i = 0; i < pockets.length; i++) {
      const curr = pockets[i]!;
      const next = pockets[(i + 1) % pockets.length]!;
      expect(curr.option.id).not.toBe(next.option.id);
    }

    const redProb = pockets
      .filter((p) => p.option.id === 'opt-red')
      .reduce((s, p) => s + p.probability, 0);
    const blackProb = pockets
      .filter((p) => p.option.id === 'opt-black')
      .reduce((s, p) => s + p.probability, 0);
    const greenProb = pockets
      .filter((p) => p.option.id === 'opt-green')
      .reduce((s, p) => s + p.probability, 0);

    expect(redProb).toBeCloseTo(18 / 38, 10);
    expect(blackProb).toBeCloseTo(18 / 38, 10);
    expect(greenProb).toBeCloseTo(2 / 38, 10);
  });

  it('conserves exact custom fractional weights and handles disabled Green cleanly', () => {
    const customWheel = makeRouletteWheel('european', { red: 10.5, black: 19.5, green: 2.5 });
    const logical = resolveWheelSlices(customWheel.id, { [customWheel.id]: customWheel });
    const expanded = expandRouletteSlices(logical, 'european');

    for (const l of logical) {
      const sumProb = expanded
        .filter((p) => p.option.id === l.option.id)
        .reduce((s, p) => s + p.probability, 0);
      expect(sumProb).toBeCloseTo(l.probability, 10);
    }

    // Disabled Green -> 36 alternating Red/Black pockets
    const noGreen = makeRouletteWheel('european', {
      red: 18,
      black: 18,
      green: 1,
      greenEnabled: false,
    });
    const activePockets = resolveDisplaySlices(noGreen.id, { [noGreen.id]: noGreen }).filter(
      (s) => s.status === 'active',
    );
    expect(activePockets).toHaveLength(36);
    for (let i = 0; i < activePockets.length; i++) {
      expect(activePockets[i]!.option.id).not.toBe(
        activePockets[(i + 1) % activePockets.length]!.option.id,
      );
    }
  });
});

describe('Generalized staggered pockets & recent-pick cooldown', () => {
  it('repeats arbitrary weighted options around the wheel while conserving exact odds and logical color indices', () => {
    const wheel: Wheel = {
      ...makeWheel(
        'w-stagger',
        'Weighted Stagger',
        [
          { id: 'a', label: 'Alpha', kind: 'item', enabled: true, weightMode: 'manual', manualWeight: 50 },
          { id: 'b', label: 'Beta', kind: 'item', enabled: true, weightMode: 'manual', manualWeight: 30 },
          { id: 'c', label: 'Gamma', kind: 'item', enabled: true, weightMode: 'manual', manualWeight: 20 },
        ],
        false,
      ),
      staggerRepeat: 4,
    };

    const expanded = resolveDisplaySlices(wheel.id, { [wheel.id]: wheel });
    expect(expanded).toHaveLength(12);
    expect(new Set(expanded.map((p) => p.pocketKey)).size).toBe(12);
    expect(expanded[0]!.startAngle).toBeCloseTo(0, 10);
    expect(expanded[expanded.length - 1]!.endAngle).toBeCloseTo(Math.PI * 2, 10);

    // Adjacent pockets never share an option & logicalIndex stays stable per option
    for (let i = 0; i < expanded.length; i++) {
      expect(expanded[i]!.option.id).not.toBe(expanded[(i + 1) % expanded.length]!.option.id);
    }
    const alphaPockets = expanded.filter((p) => p.option.id === 'a');
    const betaPockets = expanded.filter((p) => p.option.id === 'b');
    const gammaPockets = expanded.filter((p) => p.option.id === 'c');
    expect(alphaPockets.every((p) => p.logicalIndex === 0)).toBe(true);
    expect(betaPockets.every((p) => p.logicalIndex === 1)).toBe(true);
    expect(gammaPockets.every((p) => p.logicalIndex === 2)).toBe(true);

    expect(alphaPockets.reduce((s, p) => s + p.probability, 0)).toBeCloseTo(0.5, 10);
    expect(betaPockets.reduce((s, p) => s + p.probability, 0)).toBeCloseTo(0.3, 10);
    expect(gammaPockets.reduce((s, p) => s + p.probability, 0)).toBeCloseTo(0.2, 10);
    expect(alphaPockets[0]!.logicalPercentage).toBeCloseTo(50, 10);

    // Caps large wheels to at most 96 physical pockets
    const huge = makeWheel(
      'w-huge',
      'Huge',
      Array.from({ length: 30 }, (_, i) => ({
        id: `o-${i}`,
        label: `Item ${i}`,
        kind: 'item' as const,
        enabled: true,
        weightMode: 'auto' as const,
        manualWeight: 1,
      })),
    );
    const hugeLogical = resolveWheelSlices(huge.id, { [huge.id]: huge });
    const hugeExpanded = expandStaggeredSlices(hugeLogical, 6);
    expect(hugeExpanded.length).toBeLessThanOrEqual(96);
    expect(hugeExpanded.length).toBe(90); // 30 * 3
  });

  it('mutes the last N distinct recent winners safely while keeping at least 1 option active and pausing in Elimination Mode', () => {
    const now = new Date().toISOString();
    const wheel: Wheel = {
      ...makeWheel('w-cd', 'Dinner', [
        { id: 'o1', label: 'Pizza', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
        { id: 'o2', label: 'Sushi', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
        { id: 'o3', label: 'Tacos', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
      ]),
      cooldownCount: 2,
      recentSpins: [
        { id: 's3', wheelId: 'w-cd', optionId: 'o1', optionLabel: 'Pizza', timestamp: now },
        { id: 's2', wheelId: 'w-cd', optionId: 'o2', optionLabel: 'Sushi', eliminated: true, timestamp: now },
        { id: 's1', wheelId: 'w-cd', optionId: 'o3', optionLabel: 'Tacos', timestamp: now },
      ],
    };

    // Eliminated records are ignored by cooldown -> o1 and o3 muted, o2 stays active (100%)
    const slices = resolveWheelSlices(wheel.id, { [wheel.id]: wheel });
    expect(slices.find((s) => s.option.id === 'o1')!.status).toBe('cooldown');
    expect(slices.find((s) => s.option.id === 'o2')!.status).toBe('active');
    expect(slices.find((s) => s.option.id === 'o2')!.probability).toBeCloseTo(1, 10);
    expect(slices.find((s) => s.option.id === 'o3')!.status).toBe('cooldown');
    expect(computeWheelAutoLeafCount(wheel.id, { [wheel.id]: wheel }).count).toBe(1);

    // Even if cooldownCount >= enabled count, at least 1 option always remains active
    const overCooled: Wheel = {
      ...wheel,
      cooldownCount: 5,
      recentSpins: [
        { id: 's3', wheelId: 'w-cd', optionId: 'o1', optionLabel: 'Pizza', timestamp: now },
        { id: 's2', wheelId: 'w-cd', optionId: 'o2', optionLabel: 'Sushi', timestamp: now },
        { id: 's1', wheelId: 'w-cd', optionId: 'o3', optionLabel: 'Tacos', timestamp: now },
      ],
    };
    const activeAfterOver = resolveWheelSlices(overCooled.id, { [overCooled.id]: overCooled }).filter(
      (s) => s.status === 'active',
    );
    expect(activeAfterOver).toHaveLength(1);
    expect(activeAfterOver[0]!.option.id).toBe('o3');

    // Cooldown automatically pauses in Elimination Mode
    const elimWheel: Wheel = { ...wheel, eliminationMode: true };
    expect(computeActiveCooldownIds(elimWheel, new Set(['o1', 'o2', 'o3'])).size).toBe(0);
  });
});
