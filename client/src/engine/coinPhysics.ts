import { cryptoRandomInt, cryptoRandomUnit } from '../core/probability';

export type CoinSide = 'heads' | 'tails';

export interface CoinTossPlan {
  startSide: CoinSide;
  outcome: CoinSide;
  startAngleDeg: number;
  targetAngleDeg: number;
  revolutions: number;
  durationMs: number;
  apexHeightPx: number;
  apexScale: number;
  wobbleYDeg: number;
  wobbleZDeg: number;
  wobblePhaseRad: number;
  wobbleFreq: number;
  impulse: number;
  /** Normalized progress t in (0, 1) where the coin first strikes the parlor felt. */
  bounceImpactT: number;
}

export interface CoinFrame {
  translateY: number;
  scale: number;
  rotateX: number;
  rotateY: number;
  rotateZ: number;
  /** Normalized height above the felt [0, 1]. */
  altitude: number;
  /** Dynamic specular sheen rotation angle in degrees. */
  specularAngleDeg: number;
  /** Dynamic specular highlight offset percentage [-100, 100]. */
  specularOffsetPct: number;
  /** Specular glint intensity [0, 1]. */
  specularIntensity: number;
  /** Ground shadow transforms on the parlor felt below. */
  shadowScaleX: number;
  shadowScaleY: number;
  shadowBlurPx: number;
  shadowOpacity: number;
  shadowOffsetY: number;
  /** True once the coin has struck the felt and entered bounce settle. */
  inBouncePhase: boolean;
}

const DEFAULT_BOUNCE_IMPACT_T = 0.84;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Cryptographically fair 50/50 coin toss using CSPRNG rejection sampling.
 * 0 => 'heads', 1 => 'tails'.
 */
export function tossCoinFair(): CoinSide {
  return cryptoRandomInt(2) === 0 ? 'heads' : 'tails';
}

/**
 * Returns the exact resting visual frame for a coin lying flat on the felt.
 */
export function createRestCoinFrame(side: CoinSide): CoinFrame {
  const rotateX = side === 'heads' ? 0 : 180;
  return {
    translateY: 0,
    scale: 1,
    rotateX,
    rotateY: 0,
    rotateZ: 0,
    altitude: 0,
    specularAngleDeg: -28,
    specularOffsetPct: -18,
    specularIntensity: 0.24,
    shadowScaleX: 1,
    shadowScaleY: 1,
    shadowBlurPx: 11,
    shadowOpacity: 0.44,
    shadowOffsetY: 0,
    inBouncePhase: false,
  };
}

/**
 * Builds a deterministic ballistic toss trajectory plan whose outcome is selected
 * cryptographically via `tossCoinFair()`.
 *
 * @param startSide The face currently visible before launch.
 * @param rawImpulse Normalized toss strength in [0, 1] (default ~0.36 for tap/Space,
 *                   up to 1.0 for an energetic upward flick).
 */
export function createCoinTossPlan(
  startSide: CoinSide,
  rawImpulse = 0.36,
): CoinTossPlan {
  const impulse = clamp(Number.isFinite(rawImpulse) ? rawImpulse : 0.36, 0, 1);
  const outcome = tossCoinFair();

  const startAngleDeg = startSide === 'heads' ? 0 : 180;
  const extraFullSpin = cryptoRandomInt(2); // 0 or 1 full 360° turn for organic variety
  const revolutions = 5 + Math.round(impulse * 3) + extraFullSpin;
  const parityHalfTurn = startSide === outcome ? 0 : 180;
  const targetAngleDeg = startAngleDeg + revolutions * 360 + parityHalfTurn;

  const durationMs = Math.round(1160 + impulse * 400);
  const apexHeightPx = 128 + impulse * 102;
  const apexScale = 1.18 + impulse * 0.24;

  const signY = cryptoRandomInt(2) === 0 ? 1 : -1;
  const signZ = cryptoRandomInt(2) === 0 ? 1 : -1;
  const wobbleYDeg = signY * (8 + cryptoRandomUnit() * 7) * (0.85 + impulse * 0.3);
  const wobbleZDeg = signZ * (4.5 + cryptoRandomUnit() * 4.5) * (0.85 + impulse * 0.25);
  const wobblePhaseRad = cryptoRandomUnit() * Math.PI;

  return {
    startSide,
    outcome,
    startAngleDeg,
    targetAngleDeg,
    revolutions,
    durationMs,
    apexHeightPx,
    apexScale,
    wobbleYDeg,
    wobbleZDeg,
    wobblePhaseRad,
    wobbleFreq: 2,
    impulse,
    bounceImpactT: DEFAULT_BOUNCE_IMPACT_T,
  };
}

/**
 * Computes the exact 3D coin pose, specular reflection, and cast felt shadow at
 * normalized progress `t` in [0, 1].
 *
 * Guarantees exact landing alignment:
 * - `t <= 0` => exact rest frame at `plan.startAngleDeg`
 * - `t >= 1` => exact rest frame at `plan.targetAngleDeg` (`0 deg` or `180 deg` mod 360)
 */
export function computeCoinFrame(rawT: number, plan: CoinTossPlan): CoinFrame {
  const t = clamp(rawT, 0, 1);

  if (t <= 0) {
    return createRestCoinFrame(plan.startSide);
  }
  if (t >= 1) {
    return {
      ...createRestCoinFrame(plan.outcome),
      rotateX: plan.targetAngleDeg,
      inBouncePhase: true,
    };
  }

  const impactT = clamp(plan.bounceImpactT, 0.72, 0.92);
  let translateY = 0;
  let scale = 1;
  let rotateX = plan.startAngleDeg;
  let rotateY = 0;
  let rotateZ = 0;
  let inBouncePhase = false;

  if (t < impactT) {
    // Ballistic upward launch and parabolic gravitational arc
    const u = t / impactT;
    const parabolicArc = 4 * u * (1 - u); // 0 -> 1 at u=0.5 -> 0 at u=1

    translateY = -plan.apexHeightPx * parabolicArc;
    scale = 1 + (plan.apexScale - 1) * Math.pow(parabolicArc, 0.9);

    // Energetic launch spin with gentle aerodynamic drag right up to felt impact
    const spinProgress = u * (1.16 - 0.16 * u);
    rotateX = plan.startAngleDeg + (plan.targetAngleDeg - plan.startAngleDeg) * spinProgress;

    // Natural precession wobble that smoothly damps to zero at both endpoints
    const wobbleEnvelope = Math.sin(Math.PI * u) * (1 - 0.25 * u);
    const osc = Math.sin(u * Math.PI * plan.wobbleFreq + plan.wobblePhaseRad);
    const oscCos = Math.cos(u * Math.PI * (plan.wobbleFreq * 0.75) + plan.wobblePhaseRad);
    rotateY = plan.wobbleYDeg * wobbleEnvelope * osc;
    rotateZ = plan.wobbleZDeg * wobbleEnvelope * oscCos;
  } else {
    // Soft two-hop felt bounce & rim rock settle over t = [impactT, 1.0]
    inBouncePhase = true;
    const b = (t - impactT) / (1 - impactT);
    const firstHopSplit = 0.62;
    let bounceNorm = 0;

    if (b < firstHopSplit) {
      const h1 = b / firstHopSplit;
      bounceNorm = Math.sin(Math.PI * h1);
    } else {
      const h2 = (b - firstHopSplit) / (1 - firstHopSplit);
      bounceNorm = Math.sin(Math.PI * h2) * 0.26;
    }

    const firstBounceHeightPx = 13 + plan.impulse * 7;
    translateY = -firstBounceHeightPx * bounceNorm;
    const heightRatio = Math.abs(translateY) / Math.max(1, plan.apexHeightPx);
    scale = 1 + (plan.apexScale - 1) * heightRatio;

    // Damped rim rock that starts at 0 at impact and settles cleanly to 0 at b=1
    const rockDecay = (1 - b) * (1 - b);
    const rimRockX = Math.sin(b * Math.PI * 2.5) * (12 + plan.impulse * 5) * rockDecay;
    rotateX = plan.targetAngleDeg + rimRockX;
    rotateY = Math.sin(b * Math.PI * 2) * (plan.wobbleYDeg * 0.22) * rockDecay;
    rotateZ = Math.sin(b * Math.PI * 2) * (plan.wobbleZDeg * 0.18) * rockDecay;
  }

  const altitude = clamp(-translateY / Math.max(1, plan.apexHeightPx), 0, 1);
  const radX = (rotateX * Math.PI) / 180;
  const faceProjection = Math.abs(Math.cos(radX)); // 1 when flat, 0 when edge-on

  // Overhead parlor lamp specular sweep
  const specularAngleDeg = -28 + Math.sin(radX) * 26 + rotateY * 0.8;
  const specularOffsetPct = Math.sin(radX) * 68;
  const glintPeak = Math.pow(Math.abs(Math.sin(radX + 0.42)), 1.45);
  const specularIntensity = clamp(0.2 + glintPeak * (0.42 + altitude * 0.34), 0.18, 0.94);

  // Perspective-aware cast shadow on the parlor felt below
  const shadowScaleX = 1 - altitude * 0.42;
  const shadowScaleY = (1 - altitude * 0.46) * (0.72 + 0.28 * faceProjection);
  const shadowBlurPx = 11 + altitude * 19;
  const shadowOpacity = clamp(0.44 - altitude * 0.28, 0.14, 0.48);
  const shadowOffsetY = altitude * 14;

  return {
    translateY,
    scale,
    rotateX,
    rotateY,
    rotateZ,
    altitude,
    specularAngleDeg,
    specularOffsetPct,
    specularIntensity,
    shadowScaleX,
    shadowScaleY,
    shadowBlurPx,
    shadowOpacity,
    shadowOffsetY,
    inBouncePhase,
  };
}
