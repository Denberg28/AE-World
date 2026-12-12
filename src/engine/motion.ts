/* Motion — Frame-Rate-Independent Smoothing & Easing Helpers
   Used by isoRenderer.ts and heroVisuals.ts so animations feel identical across 60Hz, 120Hz, and 144Hz displays. */

export function clampDt(rawDtSec: number): number {
  if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) {
    return 1 / 60;
  }
  return Math.min(0.05, Math.max(0.001, rawDtSec));
}

/**
 * Exponentially damps `current` toward `target` with rate `lambda` (1/sec).
 * Frame-rate independent: stepping 2x at dt/2 yields the exact same result as 1x at dt.
 */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  if (!Number.isFinite(current) || !Number.isFinite(target)) {
    return Number.isFinite(target) ? target : 0;
  }
  const factor = 1 - Math.exp(-Math.max(0, lambda) * Math.max(0, dt));
  return current + (target - current) * factor;
}

/** Smooth Hermite interpolation between 0 and 1. */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) {
    return x < edge0 ? 0 : 1;
  }
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Smoothly accelerates/decelerates a 2D velocity vector toward a desired velocity.
 * Uses higher responsiveness on acceleration and gentle coasting on deceleration.
 */
export function dampVelocity2D(
  vx: number,
  vy: number,
  targetVx: number,
  targetVy: number,
  accelLambda: number,
  decelLambda: number,
  dt: number
): { vx: number; vy: number } {
  const hasInput = Math.hypot(targetVx, targetVy) > 0.01;
  const lambda = hasInput ? accelLambda : decelLambda;
  const nextVx = damp(vx, targetVx, lambda, dt);
  const nextVy = damp(vy, targetVy, lambda, dt);
  const speedSq = nextVx * nextVx + nextVy * nextVy;
  if (!hasInput && speedSq < 0.0004) {
    return { vx: 0, vy: 0 };
  }
  return { vx: nextVx, vy: nextVy };
}

/**
 * Advances continuous walk cycle phase without jumps when transitioning between idle and running.
 */
export function advanceWalkPhase(
  currentPhase: number,
  normalizedSpeed: number,
  dt: number
): number {
  const clampedSpeed = Math.min(1.5, Math.max(0, normalizedSpeed));
  const angularSpeed = 2.2 + clampedSpeed * 9.2;
  return (currentPhase + angularSpeed * dt) % (Math.PI * 200);
}
