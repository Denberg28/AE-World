import { describe, expect, it } from 'vitest';
import { advanceWalkPhase, clampDt, damp, dampVelocity2D, smoothstep } from '../src/engine/motion';

describe('motion — Frame-Rate-Independent Animation Helpers', () => {
  it('damps identically across 60Hz and 120Hz timesteps', () => {
    const oneStep60 = damp(0, 10, 8, 1 / 60);
    const halfStepA = damp(0, 10, 8, 1 / 120);
    const twoSteps120 = damp(halfStepA, 10, 8, 1 / 120);

    expect(twoSteps120).toBeCloseTo(oneStep60, 6);
  });

  it('smoothly accelerates and coasts velocity to clean zero without oscillation', () => {
    let vx = 0;
    let vy = 0;

    // Accelerate over 0.25s
    for (let i = 0; i < 15; i += 1) {
      ({ vx, vy } = dampVelocity2D(vx, vy, 4.2, 0, 14, 11, 1 / 60));
    }
    expect(vx).toBeGreaterThan(3.5);
    expect(vx).toBeLessThanOrEqual(4.2);

    // Coast to stop over 0.8s
    for (let i = 0; i < 48; i += 1) {
      ({ vx, vy } = dampVelocity2D(vx, vy, 0, 0, 14, 11, 1 / 60));
    }
    expect(vx).toBe(0);
    expect(vy).toBe(0);
  });

  it('advances walk phase monotonically and guards invalid dt/smoothstep inputs', () => {
    const p1 = advanceWalkPhase(0, 0, 1 / 60);
    const p2 = advanceWalkPhase(p1, 1.0, 1 / 60);
    expect(p2).toBeGreaterThan(p1);
    expect(p2 - p1).toBeGreaterThan(p1);

    expect(clampDt(Number.NaN)).toBeCloseTo(1 / 60, 4);
    expect(clampDt(0.5)).toBe(0.05);
    expect(smoothstep(0, 1, 0.5)).toBe(0.5);
    expect(smoothstep(0, 1, -2)).toBe(0);
    expect(smoothstep(0, 1, 5)).toBe(1);
  });
});
