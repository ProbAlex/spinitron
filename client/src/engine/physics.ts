import type { ResolvedSlice } from '../core/types';
import { cryptoRandomUnit } from '../core/probability';

export const TAU = Math.PI * 2;
export const POINTER_ANGLE_RAD = -Math.PI / 2; // 12 o'clock top

/**
 * Normalizes any angle in radians into [0, 2 * PI).
 */
export function normalizeAngle(angleRad: number): number {
  const mod = angleRad % TAU;
  return mod < 0 ? mod + TAU : mod;
}

/**
 * Blended quartic-quintic ease-out curve for realistic freewheeling deceleration.
 * Starts at peak angular speed on release and settles cleanly with zero velocity
 * and zero jerk at t = 1.
 */
export function easeOutSpin(t: number): number {
  const clamped = Math.min(Math.max(t, 0), 1);
  const u = 1 - clamped;
  const u4 = u * u * u * u;
  const u5 = u4 * u;
  return 1 - (0.3 * u4 + 0.7 * u5);
}

/**
 * Exact first derivative d/dt of easeOutSpin(t), used for instantaneous angular velocity.
 * Peak value at t = 0 is 4.7; settles smoothly to 0 at t = 1.
 */
export function easeOutSpinDerivative(t: number): number {
  const clamped = Math.min(Math.max(t, 0), 1);
  const u = 1 - clamped;
  const u3 = u * u * u;
  const u4 = u3 * u;
  return 1.2 * u3 + 3.5 * u4;
}

export const EASE_OUT_PEAK_DERIVATIVE = 4.7;

export interface SpinTrajectory {
  startRotation: number;
  endRotation: number;
  totalDelta: number;
  durationSec: number;
  targetLocalAngle: number;
  winnerId: string;
  maxVelocityRadPerSec: number;
  angleAt: (progress: number) => number;
  velocityAt: (progress: number) => number;
  velocityNormAt: (progress: number) => number;
}

export interface PlanSpinOptions {
  startRotationRad: number;
  winner: ResolvedSlice;
  durationSec: number;
  pointerAngleRad?: number;
  reducedMotion?: boolean;
  randomUnit?: () => number;
}

/**
 * Plans a smooth clockwise spin trajectory that is mathematically guaranteed
 * to settle inside the inner 76% of the chosen winner slice's [startAngle, endAngle]
 * interval under the 12 o'clock pointer.
 */
export function planSpinTrajectory(opts: PlanSpinOptions): SpinTrajectory {
  const {
    startRotationRad,
    winner,
    pointerAngleRad = POINTER_ANGLE_RAD,
    reducedMotion = false,
    randomUnit = cryptoRandomUnit,
  } = opts;

  const span = winner.endAngle - winner.startAngle;
  // Land strictly inside the inner 76% of the slice (12% safety margin on each edge)
  // without clamping ultra-thin slivers upward past winner.endAngle.
  const targetLocalAngle =
    span <= 0
      ? winner.startAngle
      : winner.startAngle + span * (0.12 + randomUnit() * 0.76);

  // At rest: normalizeAngle(pointerAngleRad - endRotation) === normalizeAngle(targetLocalAngle)
  const desiredMod = normalizeAngle(pointerAngleRad - targetLocalAngle);
  const currentMod = normalizeAngle(startRotationRad);
  const deltaToTarget = normalizeAngle(desiredMod - currentMod);

  const safeDuration = reducedMotion
    ? 0.32
    : Math.min(Math.max(opts.durationSec, 1.5), 14);

  const fullTurns = reducedMotion
    ? 0
    : Math.max(4, Math.round(safeDuration * 1.35)) + Math.floor(randomUnit() * 3);

  // Under reduced motion, take the shortest signed path or small gentle forward glide
  let totalDelta: number;
  if (reducedMotion) {
    const shortestForward = deltaToTarget;
    const shortestBackward = deltaToTarget - TAU;
    totalDelta =
      Math.abs(shortestForward) <= Math.abs(shortestBackward)
        ? shortestForward
        : shortestBackward;
  } else {
    totalDelta = fullTurns * TAU + deltaToTarget;
  }

  const endRotation = startRotationRad + totalDelta;
  const maxVelocityRadPerSec =
    Math.abs((totalDelta / safeDuration) * EASE_OUT_PEAK_DERIVATIVE) || 1;

  return {
    startRotation: startRotationRad,
    endRotation,
    totalDelta,
    durationSec: safeDuration,
    targetLocalAngle,
    winnerId: winner.option.id,
    maxVelocityRadPerSec,
    angleAt: (progress: number) => startRotationRad + totalDelta * easeOutSpin(progress),
    velocityAt: (progress: number) =>
      (totalDelta / safeDuration) * easeOutSpinDerivative(progress),
    velocityNormAt: (progress: number) => {
      const vel = Math.abs((totalDelta / safeDuration) * easeOutSpinDerivative(progress));
      return Math.min(Math.max(vel / maxVelocityRadPerSec, 0), 1);
    },
  };
}

/**
 * Counts how many slice boundary pegs crossed the fixed pointer between
 * prevRotationRad and currRotationRad (for clockwise motion curr > prev).
 */
export function countPegCrossings(
  pegAngles: readonly number[],
  prevRotationRad: number,
  currRotationRad: number,
  pointerAngleRad = POINTER_ANGLE_RAD,
): number {
  if (pegAngles.length === 0 || currRotationRad === prevRotationRad) return 0;

  const rMin = Math.min(prevRotationRad, currRotationRad);
  const rMax = Math.max(prevRotationRad, currRotationRad);
  let crossings = 0;

  for (let i = 0; i < pegAngles.length; i++) {
    const pegAngle = pegAngles[i];
    if (pegAngle === undefined) continue;
    const base = normalizeAngle(pointerAngleRad - pegAngle);
    const kMin = Math.floor((rMin - base) / TAU) + 1;
    const kMax = Math.floor((rMax - base) / TAU);
    if (kMax >= kMin) {
      crossings += kMax - kMin + 1;
    }
  }

  return crossings;
}

export interface FlapperPhysicsConfig {
  stiffness?: number;
  damping?: number;
  maxDeflectionRad?: number;
  impulseScale?: number;
}

/**
 * Damped harmonic spring flapper/pointer physics.
 * Deflects proportionally to wheel angular velocity when a peg strikes the
 * 12 o'clock pointer and rings back smoothly to 0 rad at rest.
 */
export class FlapperPhysics {
  public angle = 0;
  public velocity = 0;

  private readonly stiffness: number;
  private readonly damping: number;
  private readonly maxDeflectionRad: number;
  private readonly impulseScale: number;

  constructor(config: FlapperPhysicsConfig = {}) {
    this.stiffness = config.stiffness ?? 340;
    this.damping = config.damping ?? 20;
    this.maxDeflectionRad = config.maxDeflectionRad ?? 0.46; // ~26.3 deg
    this.impulseScale = config.impulseScale ?? 0.55;
  }

  /**
   * Applies a peg strike impulse proportional to the wheel's instantaneous
   * angular velocity (rad/s). Positive (clockwise) wheel motion sweeps the top
   * peg left-to-right, deflecting the hanging pointer tip right (negative angle).
   */
  public strike(wheelAngularVelocityRadPerSec: number): void {
    const speed = Math.abs(wheelAngularVelocityRadPerSec);
    if (speed < 0.02) return;

    const direction = wheelAngularVelocityRadPerSec >= 0 ? -1 : 1;
    // Compress impulse gently so very high speed stays crisp without wild clipping
    const normalizedSpeed = Math.min(speed / 22, 1.35);
    const targetKick =
      direction * (0.12 + normalizedSpeed * 0.34) * (this.maxDeflectionRad / 0.46);
    const velImpulse =
      direction * (2.6 + normalizedSpeed * 9.5) * this.impulseScale;

    // Blend immediate contact displacement + angular momentum kick
    if (direction < 0) {
      this.angle = Math.max(-this.maxDeflectionRad, Math.min(this.angle, targetKick * 0.65));
    } else {
      this.angle = Math.min(this.maxDeflectionRad, Math.max(this.angle, targetKick * 0.65));
    }
    this.velocity += velImpulse;
  }

  /**
   * Advances spring integration by dtSec using fixed small substeps for
   * unconditional numerical stability across 60Hz–240Hz displays.
   */
  public step(dtSec: number): number {
    const clampedDt = Math.min(Math.max(dtSec, 0), 0.05);
    if (clampedDt <= 0) return this.angle;

    const maxStep = 0.004;
    let remaining = clampedDt;

    while (remaining > 0) {
      const h = remaining > maxStep ? maxStep : remaining;
      const accel = -this.stiffness * this.angle - this.damping * this.velocity;
      this.velocity += accel * h;
      this.angle += this.velocity * h;

      if (this.angle > this.maxDeflectionRad) {
        this.angle = this.maxDeflectionRad;
        if (this.velocity > 0) this.velocity *= -0.25;
      } else if (this.angle < -this.maxDeflectionRad) {
        this.angle = -this.maxDeflectionRad;
        if (this.velocity < 0) this.velocity *= -0.25;
      }

      remaining -= h;
    }

    if (Math.abs(this.angle) < 0.0008 && Math.abs(this.velocity) < 0.004) {
      this.angle = 0;
      this.velocity = 0;
    }

    return this.angle;
  }

  public isSettled(): boolean {
    return this.angle === 0 && this.velocity === 0;
  }

  public reset(): void {
    this.angle = 0;
    this.velocity = 0;
  }
}
