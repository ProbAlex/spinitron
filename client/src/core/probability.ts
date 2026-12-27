import type {
  LeafOddsEntry,
  ResolvedSlice,
  RouletteStyle,
  SliceStatus,
  Wheel,
  WheelOption,
} from './types';

export const MAX_MANUAL_WEIGHT = 10000;
export const MAX_LEAF_ODDS = 5000;

export interface AutoCountResult {
  count: number;
  hasCycle: boolean;
  hasBrokenLink: boolean;
}

/**
 * Cryptographically strong uniform double in [0, 1) with full 53-bit precision.
 */
export function cryptoRandomUnit(): number {
  const buf = new Uint32Array(2);
  crypto.getRandomValues(buf);
  const hi = (buf[0] ?? 0) >>> 5; // 27 bits
  const lo = (buf[1] ?? 0) >>> 6; // 26 bits
  return (hi * 67108864 + lo) / 9007199254740992; // 2^53
}

/**
 * Unbiased cryptographic integer in [0, maxExclusive).
 */
export function cryptoRandomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new RangeError('maxExclusive must be a positive integer');
  }
  if (maxExclusive === 1) return 0;

  const range = 0x100000000; // 2^32
  const limit = range - (range % maxExclusive);
  const buf = new Uint32Array(1);
  let val = 0;
  do {
    crypto.getRandomValues(buf);
    val = buf[0] ?? 0;
  } while (val >= limit);
  return val % maxExclusive;
}

/**
 * Unbiased cryptographic Fisher-Yates shuffle returning a new array.
 */
export function cryptoShuffle<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = cryptoRandomInt(i + 1);
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}

/**
 * Checks whether linking `sourceWheelId -> candidateTargetWheelId` would create
 * a direct or indirect cycle in the wheel graph.
 */
export function wouldCreateCycle(
  sourceWheelId: string,
  candidateTargetWheelId: string,
  wheels: Record<string, Wheel>,
): boolean {
  if (sourceWheelId === candidateTargetWheelId) return true;
  const visited = new Set<string>();
  const stack: string[] = [candidateTargetWheelId];

  while (stack.length > 0) {
    const currentId = stack.pop()!;
    if (currentId === sourceWheelId) return true;
    if (visited.has(currentId)) continue;
    visited.add(currentId);

    const wheel = wheels[currentId];
    if (!wheel) continue;
    for (const opt of wheel.options) {
      if (opt.kind === 'wheel' && opt.linkedWheelId) {
        if (opt.linkedWheelId === sourceWheelId) return true;
        if (!visited.has(opt.linkedWheelId)) {
          stack.push(opt.linkedWheelId);
        }
      }
    }
  }
  return false;
}

/**
 * Recursively computes the effective auto-normalized item count for an option.
 * - Disabled option => 0
 * - Normal leaf item => 1
 * - Linked sub-wheel => sum of recursive enabled leaf counts inside target wheel
 *   (cycle-safe via ancestor set tracking).
 */
export function computeOptionAutoCount(
  option: WheelOption,
  wheels: Record<string, Wheel>,
  ancestors: ReadonlySet<string>,
  memo?: Map<string, AutoCountResult>,
): AutoCountResult {
  if (!option.enabled) {
    return { count: 0, hasCycle: false, hasBrokenLink: false };
  }
  if (option.kind === 'item') {
    return { count: 1, hasCycle: false, hasBrokenLink: false };
  }

  const targetId = option.linkedWheelId;
  if (!targetId || !wheels[targetId]) {
    return { count: 0, hasCycle: false, hasBrokenLink: true };
  }
  if (ancestors.has(targetId)) {
    return { count: 0, hasCycle: true, hasBrokenLink: false };
  }

  return computeWheelAutoLeafCount(targetId, wheels, ancestors, memo);
}

/**
 * Recursively computes the total enabled leaf item count reachable from a wheel.
 * Uses cycle-safe memoization so diamond DAGs run in O(V + E) instead of O(2^N).
 */
export function computeWheelAutoLeafCount(
  wheelId: string,
  wheels: Record<string, Wheel>,
  ancestors: ReadonlySet<string> = new Set(),
  memo: Map<string, AutoCountResult> = new Map(),
): AutoCountResult {
  if (ancestors.has(wheelId)) {
    return { count: 0, hasCycle: true, hasBrokenLink: false };
  }
  const cached = memo.get(wheelId);
  if (cached) {
    return cached;
  }
  const wheel = wheels[wheelId];
  if (!wheel) {
    return { count: 0, hasCycle: false, hasBrokenLink: true };
  }

  const nextAncestors = new Set(ancestors);
  nextAncestors.add(wheelId);

  const optionCounts: Array<{ option: WheelOption; res: AutoCountResult }> = [];

  for (const option of wheel.options) {
    if (
      !wheel.autoNormalize &&
      option.weightMode === 'manual' &&
      sanitizeManualWeight(option.manualWeight) <= 0
    ) {
      continue;
    }
    const res = computeOptionAutoCount(option, wheels, nextAncestors, memo);
    optionCounts.push({ option, res });
  }

  const viableOptionIds = new Set(
    optionCounts.filter((entry) => entry.res.count > 0).map((entry) => entry.option.id),
  );
  const cooledIds = computeActiveCooldownIds(wheel, viableOptionIds);

  let total = 0;
  let hasCycle = false;
  let hasBrokenLink = false;

  for (const { option, res } of optionCounts) {
    if (cooledIds.has(option.id)) continue;
    total += res.count;
    if (res.hasCycle) hasCycle = true;
    if (res.hasBrokenLink) hasBrokenLink = true;
  }

  const result: AutoCountResult = { count: total, hasCycle, hasBrokenLink };
  // Only cache cycle-free subtrees (which are guaranteed independent of ancestors)
  if (!result.hasCycle) {
    memo.set(wheelId, result);
  }
  return result;
}

function sanitizeManualWeight(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.min(raw, MAX_MANUAL_WEIGHT);
}

/**
 * Returns the set of viable option IDs temporarily muted by the wheel's
 * recent-pick cooldown setting. Always keeps at least 1 viable option active
 * and never triggers while Elimination Mode is active.
 */
export function computeActiveCooldownIds(
  wheel: Wheel,
  viableOptionIds: ReadonlySet<string>,
): Set<string> {
  const limit = wheel.cooldownCount ?? 0;
  if (
    limit <= 0 ||
    wheel.eliminationMode ||
    viableOptionIds.size <= 1 ||
    !wheel.recentSpins ||
    wheel.recentSpins.length === 0
  ) {
    return new Set();
  }

  const cap = Math.min(Math.floor(limit), viableOptionIds.size - 1);
  if (cap <= 0) return new Set();

  const cooled = new Set<string>();
  for (const record of wheel.recentSpins) {
    if (record.eliminated) continue;
    if (viableOptionIds.has(record.optionId) && !cooled.has(record.optionId)) {
      cooled.add(record.optionId);
      if (cooled.size >= cap) break;
    }
  }
  return cooled;
}

/**
 * Resolves every option on a wheel into weighted slices with exact probabilities,
 * percentages, and radian intervals [startAngle, endAngle] matching 0..2*PI.
 */
export function resolveWheelSlices(
  wheelId: string,
  wheels: Record<string, Wheel>,
  ancestors: ReadonlySet<string> = new Set(),
): ResolvedSlice[] {
  const wheel = wheels[wheelId];
  if (!wheel) return [];

  const currentAncestors = new Set(ancestors);
  currentAncestors.add(wheelId);
  const memo = new Map<string, AutoCountResult>();

  const preliminary = wheel.options.map((option) => {
    const linkedWheel =
      option.kind === 'wheel' && option.linkedWheelId
        ? wheels[option.linkedWheelId]
        : undefined;

    if (!option.enabled) {
      return {
        option,
        effectiveWeight: 0,
        autoWeight: 0,
        leafCount: 0,
        status: 'disabled' as SliceStatus,
        linkedWheelTitle: linkedWheel?.title,
      };
    }

    if (option.kind === 'wheel') {
      if (!option.linkedWheelId || !linkedWheel) {
        return {
          option,
          effectiveWeight: 0,
          autoWeight: 0,
          leafCount: 0,
          status: 'missing-subwheel' as SliceStatus,
          linkedWheelTitle: undefined,
        };
      }
      if (currentAncestors.has(option.linkedWheelId)) {
        return {
          option,
          effectiveWeight: 0,
          autoWeight: 0,
          leafCount: 0,
          status: 'cycle' as SliceStatus,
          linkedWheelTitle: linkedWheel.title,
        };
      }

      const subResult = computeWheelAutoLeafCount(
        option.linkedWheelId,
        wheels,
        currentAncestors,
        memo,
      );

      if (subResult.hasCycle && subResult.count === 0) {
        return {
          option,
          effectiveWeight: 0,
          autoWeight: 0,
          leafCount: 0,
          status: 'cycle' as SliceStatus,
          linkedWheelTitle: linkedWheel.title,
        };
      }

      if (subResult.count <= 0) {
        return {
          option,
          effectiveWeight: 0,
          autoWeight: 0,
          leafCount: 0,
          status: 'empty-subwheel' as SliceStatus,
          linkedWheelTitle: linkedWheel.title,
        };
      }

      const effectiveWeight =
        !wheel.autoNormalize && option.weightMode === 'manual'
          ? sanitizeManualWeight(option.manualWeight)
          : subResult.count;

      return {
        option,
        effectiveWeight,
        autoWeight: subResult.count,
        leafCount: subResult.count,
        status: effectiveWeight > 0 ? ('active' as SliceStatus) : ('disabled' as SliceStatus),
        linkedWheelTitle: linkedWheel.title,
      };
    }

    // Normal leaf option: weighted as 1 in auto-normalize mode
    const effectiveWeight =
      !wheel.autoNormalize && option.weightMode === 'manual'
        ? sanitizeManualWeight(option.manualWeight)
        : 1;

    return {
      option,
      effectiveWeight,
      autoWeight: 1,
      leafCount: 1,
      status: effectiveWeight > 0 ? ('active' as SliceStatus) : ('disabled' as SliceStatus),
      linkedWheelTitle: undefined,
    };
  });

  // Apply recent-pick cooldown safely (always leaves at least 1 viable option active)
  const viableOptionIds = new Set(
    preliminary.filter((e) => e.status === 'active').map((e) => e.option.id),
  );
  const cooledIds = computeActiveCooldownIds(wheel, viableOptionIds);
  const afterCooldown = preliminary.map((entry) =>
    cooledIds.has(entry.option.id)
      ? {
          ...entry,
          effectiveWeight: 0,
          status: 'cooldown' as SliceStatus,
        }
      : entry,
  );

  const totalWeight = afterCooldown.reduce(
    (sum, entry) => sum + (entry.status === 'active' ? entry.effectiveWeight : 0),
    0,
  );
  const activeLogicalCount = afterCooldown.filter(
    (entry) => entry.status === 'active' && entry.effectiveWeight > 0,
  ).length;

  const TAU = Math.PI * 2;
  let runningWeight = 0;
  let activeLogicalIdx = 0;

  return afterCooldown.map((entry) => {
    if (entry.status !== 'active' || totalWeight <= 0) {
      return {
        ...entry,
        probability: 0,
        percentage: 0,
        startAngle: 0,
        endAngle: 0,
      };
    }

    const startAngle = (runningWeight / totalWeight) * TAU;
    runningWeight += entry.effectiveWeight;
    const endAngle = (runningWeight / totalWeight) * TAU;
    const probability = entry.effectiveWeight / totalWeight;
    const logicalIndex = activeLogicalIdx++;

    return {
      ...entry,
      logicalIndex,
      logicalCount: activeLogicalCount,
      probability,
      percentage: probability * 100,
      startAngle,
      endAngle,
    };
  });
}

/**
 * Picks a winning active slice using CSPRNG over cumulative effective weights.
 */
export function pickWeightedSlice(
  slices: readonly ResolvedSlice[],
  randomUnit: () => number = cryptoRandomUnit,
): ResolvedSlice | null {
  const active = slices.filter((s) => s.status === 'active' && s.effectiveWeight > 0);
  if (active.length === 0) return null;

  const totalWeight = active.reduce((sum, s) => sum + s.effectiveWeight, 0);
  if (totalWeight <= 0) return null;

  const target = randomUnit() * totalWeight;
  let acc = 0;
  for (const slice of active) {
    acc += slice.effectiveWeight;
    if (target < acc) {
      return slice;
    }
  }
  return active[active.length - 1] ?? null;
}

/**
 * Given a wheel rotation angle (radians, clockwise from 0) and a pointer angle
 * (default: -PI/2 = 12 o'clock top), finds the slice currently under the pointer.
 */
export function getSliceAtPointer(
  slices: readonly ResolvedSlice[],
  wheelRotationRad: number,
  pointerAngleRad = -Math.PI / 2,
): ResolvedSlice | null {
  const active = slices.filter((s) => s.status === 'active' && s.endAngle > s.startAngle);
  if (active.length === 0) return null;

  const TAU = Math.PI * 2;
  // Angle in wheel-local coordinates corresponding to the fixed pointer
  let localAngle = (pointerAngleRad - wheelRotationRad) % TAU;
  if (localAngle < 0) localAngle += TAU;

  for (const slice of active) {
    if (localAngle >= slice.startAngle && localAngle < slice.endAngle) {
      return slice;
    }
  }
  return active[active.length - 1] ?? null;
}

/**
 * Computes exact end-to-end compound probability for every reachable leaf option
 * starting from `rootWheelId`, traversing all active linked sub-wheels.
 */
export function computeLeafOdds(
  rootWheelId: string,
  wheels: Record<string, Wheel>,
): LeafOddsEntry[] {
  const results: LeafOddsEntry[] = [];

  function traverse(
    wheelId: string,
    branchProb: number,
    pathLabels: string[],
    pathWheelIds: string[],
    stepKeys: string[],
    ancestors: Set<string>,
  ) {
    if (results.length >= MAX_LEAF_ODDS) return;
    if (ancestors.has(wheelId) || branchProb <= 0) return;
    const wheel = wheels[wheelId];
    if (!wheel) return;

    const slices = resolveWheelSlices(wheelId, wheels, ancestors);
    const nextAncestors = new Set(ancestors);
    nextAncestors.add(wheelId);

    for (const slice of slices) {
      if (results.length >= MAX_LEAF_ODDS) return;
      if (slice.status !== 'active' || slice.probability <= 0) continue;
      const nextProb = branchProb * slice.probability;
      const nextStepKeys = [...stepKeys, `${wheelId}:${slice.option.id}`];

      if (slice.option.kind === 'wheel' && slice.option.linkedWheelId) {
        if (nextAncestors.has(slice.option.linkedWheelId)) continue;
        traverse(
          slice.option.linkedWheelId,
          nextProb,
          [...pathLabels, slice.option.label],
          [...pathWheelIds, slice.option.linkedWheelId],
          nextStepKeys,
          nextAncestors,
        );
      } else {
        const fullPath = [...pathLabels, slice.option.label];
        results.push({
          key: nextStepKeys.join('/'),
          optionId: slice.option.id,
          label: slice.option.label,
          path: fullPath,
          wheelIds: [...pathWheelIds],
          probability: nextProb,
          percentage: nextProb * 100,
        });
      }
    }
  }

  const root = wheels[rootWheelId];
  if (!root) return [];
  traverse(rootWheelId, 1, [root.title], [rootWheelId], [], new Set());

  return results.sort((a, b) => b.probability - a.probability);
}

/**
 * Collects a wheel and all transitively linked sub-wheels into a self-contained subset
 * (used for exporting single wheels with links or generating public Share Links).
 */
export function collectReachableWheelIds(
  rootWheelId: string,
  wheels: Record<string, Wheel>,
): string[] {
  const ordered: string[] = [];
  const visited = new Set<string>();

  function dfs(id: string) {
    if (visited.has(id)) return;
    const w = wheels[id];
    if (!w) return;
    visited.add(id);
    ordered.push(id);
    for (const opt of w.options) {
      if (opt.kind === 'wheel' && opt.linkedWheelId && wheels[opt.linkedWheelId]) {
        dfs(opt.linkedWheelId);
      }
    }
  }

  dfs(rootWheelId);
  return ordered;
}

/**
 * Interleaves weighted counts smoothly to minimize adjacent duplicate slices.
 */
function interleaveCounts(items: Array<{ idx: number; count: number }>): number[] {
  const total = items.reduce((sum, item) => sum + item.count, 0);
  const emitted = items.map(() => 0);
  const sequence: number[] = [];
  let prevIdx = -1;

  for (let step = 0; step < total; step++) {
    let bestPos = -1;
    let bestScore = Infinity;

    // Prefer a slice different from the previous pocket with lowest progress ratio
    for (let i = 0; i < items.length; i++) {
      const item = items[i]!;
      const done = emitted[i]!;
      if (done >= item.count) continue;
      const ratio = (done + 0.5) / item.count;
      const samePenalty = item.idx === prevIdx ? 10 : 0;
      const score = ratio + samePenalty;
      if (score < bestScore) {
        bestScore = score;
        bestPos = i;
      }
    }

    if (bestPos === -1) break;
    const chosen = items[bestPos]!;
    emitted[bestPos] = (emitted[bestPos] ?? 0) + 1;
    sequence.push(chosen.idx);
    prevIdx = chosen.idx;
  }

  return sequence;
}

/**
 * Expands a True Roulette wheel's logical options (typically Red, Black, Green)
 * into authentically staggered physical roulette pockets around 360 degrees while
 * preserving exact mathematical probability for every logical option.
 *
 * - European (`18 / 18 / 1`): 37 staggered pockets (Green at 0, strictly alternating R/B).
 * - American (`18 / 18 / 2`): 38 staggered pockets (Greens opposite at 0 & 19, alternating R/B).
 * - Custom / fractional weights: proportionally scaled pockets with exact weight conservation.
 */
export function expandRouletteSlices(
  logicalSlices: readonly ResolvedSlice[],
  style: RouletteStyle,
): ResolvedSlice[] {
  const active = logicalSlices.filter(
    (s) => s.status === 'active' && s.effectiveWeight > 0,
  );
  if (active.length <= 1) {
    return [...logicalSlices];
  }

  const totalLogicalWeight = active.reduce((sum, s) => sum + s.effectiveWeight, 0);
  if (totalLogicalWeight <= 0) return [...logicalSlices];

  // Use exact integer counts when weights are small positive integers (e.g. 18/18/1 or 18/18/2)
  const allSmallIntegers =
    active.every(
      (s) =>
        Number.isInteger(s.effectiveWeight) &&
        s.effectiveWeight >= 1 &&
        s.effectiveWeight <= 48,
    ) && totalLogicalWeight <= 48;

  let counts: number[];
  if (allSmallIntegers) {
    counts = active.map((s) => Math.round(s.effectiveWeight));
  } else {
    // Hamilton largest-remainder proportional allocation to standard roulette pocket count
    const targetPockets = Math.max(
      active.length,
      style === 'american' ? 38 : 37,
    );
    const raw = active.map((s) => (s.effectiveWeight / totalLogicalWeight) * targetPockets);
    counts = raw.map((r) => Math.max(1, Math.floor(r)));
    let currentSum = counts.reduce((a, b) => a + b, 0);

    if (currentSum < targetPockets) {
      const remainders = raw
        .map((r, i) => ({ i, rem: r - Math.floor(r) }))
        .sort((a, b) => b.rem - a.rem);
      let cursor = 0;
      while (currentSum < targetPockets && remainders.length > 0) {
        const idx = remainders[cursor % remainders.length]!.i;
        counts[idx] = (counts[idx] ?? 1) + 1;
        currentSum += 1;
        cursor += 1;
      }
    } else if (currentSum > targetPockets) {
      const byCountDesc = counts
        .map((c, i) => ({ i, c }))
        .sort((a, b) => b.c - a.c);
      for (const entry of byCountDesc) {
        while (currentSum > targetPockets && (counts[entry.i] ?? 1) > 1) {
          counts[entry.i] = (counts[entry.i] ?? 1) - 1;
          currentSum -= 1;
        }
      }
    }
  }

  const totalPockets = counts.reduce((a, b) => a + b, 0);
  let pocketOrder: number[];

  // Classic 3-option staggered roulette layout: minority zero/green pocket(s) evenly spaced,
  // two main color groups alternating cleanly between them
  if (active.length === 3) {
    let minCount = Infinity;
    let zeroIdx = 2;
    for (let i = 0; i < 3; i++) {
      const c = counts[i] ?? 1;
      const isZeroNamed = /green|zero|\b00?\b/i.test(active[i]!.option.label);
      if (c < minCount || (c === minCount && isZeroNamed)) {
        minCount = c;
        zeroIdx = i;
      }
    }

    const zeroCount = counts[zeroIdx] ?? 1;
    if (zeroCount >= 1 && zeroCount <= Math.floor(totalPockets / 4)) {
      const mainIndices = [0, 1, 2].filter((i) => i !== zeroIdx);
      const aIdx = mainIndices[0]!;
      const bIdx = mainIndices[1]!;
      const mainSeq = interleaveCounts([
        { idx: aIdx, count: counts[aIdx] ?? 1 },
        { idx: bIdx, count: counts[bIdx] ?? 1 },
      ]);

      pocketOrder = [];
      let cursor = 0;
      for (let seg = 0; seg < zeroCount; seg++) {
        pocketOrder.push(zeroIdx);
        const remainingMain = mainSeq.length - cursor;
        const remainingSegs = zeroCount - seg;
        const segLen = Math.round(remainingMain / remainingSegs);
        for (let k = 0; k < segLen && cursor < mainSeq.length; k++) {
          pocketOrder.push(mainSeq[cursor++]!);
        }
      }
      while (cursor < mainSeq.length) {
        pocketOrder.push(mainSeq[cursor++]!);
      }
    } else {
      pocketOrder = interleaveCounts(counts.map((count, idx) => ({ idx, count })));
    }
  } else {
    pocketOrder = interleaveCounts(counts.map((count, idx) => ({ idx, count })));
  }

  // Exact weight conservation: each pocket of logical slice i gets effectiveWeight / counts[i]
  const pocketWeights = pocketOrder.map((activeIdx) => {
    const logical = active[activeIdx]!;
    const count = counts[activeIdx] ?? 1;
    return logical.effectiveWeight / count;
  });
  const totalExpandedWeight = pocketWeights.reduce((sum, w) => sum + w, 0);
  const TAU = Math.PI * 2;
  let running = 0;

  return pocketOrder.map((activeIdx, pocketIndex) => {
    const logical = active[activeIdx]!;
    const pw = pocketWeights[pocketIndex]!;
    const startAngle = (running / totalExpandedWeight) * TAU;
    running += pw;
    const endAngle = (running / totalExpandedWeight) * TAU;
    const prob = pw / totalExpandedWeight;

    return {
      ...logical,
      pocketKey: `${logical.option.id}::p${pocketIndex}`,
      effectiveWeight: pw,
      probability: prob,
      percentage: prob * 100,
      logicalProbability: logical.probability,
      logicalPercentage: logical.percentage,
      startAngle,
      endAngle,
    };
  });
}

/**
 * Generalizes staggered roulette pockets to ANY wheel by repeating the active
 * options `repeatCount` times evenly around the rim while conserving exact
 * mathematical weights and logical probabilities (even for unequal custom weights).
 */
export function expandStaggeredSlices(
  logicalSlices: readonly ResolvedSlice[],
  repeatCount: number,
): ResolvedSlice[] {
  const active = logicalSlices.filter(
    (s) => s.status === 'active' && s.effectiveWeight > 0,
  );
  if (active.length <= 1) {
    return [...logicalSlices];
  }

  const requested = Math.max(1, Math.min(12, Math.floor(repeatCount)));
  // Cap total physical wedges at 96 so very large wheels stay readable and crisp
  const maxRepeats = Math.max(1, Math.floor(96 / active.length));
  const effectiveRepeat = Math.min(requested, maxRepeats);
  if (effectiveRepeat <= 1) {
    return [...logicalSlices];
  }

  const totalLogicalWeight = active.reduce((sum, s) => sum + s.effectiveWeight, 0);
  if (totalLogicalWeight <= 0) return [...logicalSlices];

  const TAU = Math.PI * 2;
  const expanded: ResolvedSlice[] = [];
  let runningWeight = 0;

  for (let rep = 0; rep < effectiveRepeat; rep++) {
    for (let i = 0; i < active.length; i++) {
      const logical = active[i]!;
      const pw = logical.effectiveWeight / effectiveRepeat;
      const startAngle = (runningWeight / totalLogicalWeight) * TAU;
      runningWeight += pw;
      const endAngle = (runningWeight / totalLogicalWeight) * TAU;
      const prob = pw / totalLogicalWeight;

      expanded.push({
        ...logical,
        pocketKey: `${logical.option.id}::r${rep}`,
        logicalIndex: logical.logicalIndex ?? i,
        logicalCount: logical.logicalCount ?? active.length,
        effectiveWeight: pw,
        probability: prob,
        percentage: prob * 100,
        logicalProbability: logical.probability,
        logicalPercentage: logical.percentage,
        startAngle,
        endAngle,
      });
    }
  }

  return expanded;
}

/**
 * Returns the visual/physical slices to render and spin for a wheel:
 * expands True Roulette wheels (37/38 staggered pockets) and generalized
 * staggered-pocket wheels (`staggerRepeat >= 2`) while leaving standard wheels intact.
 */
export function resolveDisplaySlices(
  wheelId: string,
  wheels: Record<string, Wheel>,
  ancestors: ReadonlySet<string> = new Set(),
): ResolvedSlice[] {
  const logical = resolveWheelSlices(wheelId, wheels, ancestors);
  const wheel = wheels[wheelId];
  if (!wheel) return logical;
  if (wheel.rouletteStyle) {
    return expandRouletteSlices(logical, wheel.rouletteStyle);
  }
  if (wheel.staggerRepeat && wheel.staggerRepeat >= 2) {
    return expandStaggeredSlices(logical, wheel.staggerRepeat);
  }
  return logical;
}

export function formatPercentage(pct: number): string {
  if (pct <= 0) return '0%';
  if (pct >= 99.95) return '100%';
  if (pct < 0.1) return '<0.1%';
  if (pct >= 10) return `${pct.toFixed(1).replace(/\.0$/, '')}%`;
  return `${pct.toFixed(1)}%`;
}
