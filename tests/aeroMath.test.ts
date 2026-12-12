import { describe, expect, it } from 'vitest';
import {
  evaluateAerodynamics,
  evaluateCapstone,
  evaluateCircuit,
  evaluatePropulsion,
  evaluateStructures,
  evaluateUavPid,
} from '../src/engine/aeroMath';

describe('aeroMath — CHED CMO 93 Engineering Solvers', () => {
  it('evaluates subsonic aerodynamics pass and stall failure accurately', () => {
    const pass = evaluateAerodynamics({
      airspeedMs: 24,
      angleOfAttackDeg: 6,
      wingAreaM2: 0.65,
      camberPercent: 2.5,
      altitudeM: 300,
    });
    expect(pass.isStalled).toBe(false);
    expect(pass.liftN).toBeGreaterThanOrEqual(110);
    expect(pass.liftToDrag).toBeGreaterThanOrEqual(11);
    expect(pass.passed).toBe(true);

    const stall = evaluateAerodynamics({
      airspeedMs: 24,
      angleOfAttackDeg: 19,
      wingAreaM2: 0.65,
      camberPercent: 1,
      altitudeM: 0,
    });
    expect(stall.isStalled).toBe(true);
    expect(stall.passed).toBe(false);
  });

  it('guards aerodynamics solver against NaN and zero inputs', () => {
    const res = evaluateAerodynamics({
      airspeedMs: Number.NaN,
      angleOfAttackDeg: Number.POSITIVE_INFINITY,
      wingAreaM2: 0,
      camberPercent: -5,
      altitudeM: -100,
    });
    expect(Number.isFinite(res.liftN)).toBe(true);
    expect(Number.isFinite(res.liftToDrag)).toBe(true);
  });

  it('validates avionics 5V BEC protection, LED current, and 3.3V ADC voltage divider', () => {
    const unsafe = evaluateCircuit({
      supplyVoltageV: 12.6,
      seriesResistorOhm: 220,
      rTopOhm: 33000,
      rBottomOhm: 10000,
      becEnabled: false,
    });
    expect(unsafe.passed).toBe(false);

    const safe = evaluateCircuit({
      supplyVoltageV: 12.6,
      seriesResistorOhm: 220,
      rTopOhm: 33000,
      rBottomOhm: 10000,
      becEnabled: true,
    });
    expect(safe.ledCurrentMa).toBeCloseTo(13.6, 0);
    expect(safe.dividerVoltageV).toBeCloseTo(2.93, 1);
    expect(safe.passed).toBe(true);
  });

  it('verifies airframe CG station envelope and spar Safety Factor', () => {
    const aftCg = evaluateStructures({
      payloadMassKg: 2.0,
      batteryStationM: 0.48,
      bankAngleDeg: 45,
      wingRootThicknessMm: 14,
    });
    expect(aftCg.cgInEnvelope).toBe(false);
    expect(aftCg.passed).toBe(false);

    const certified = evaluateStructures({
      payloadMassKg: 1.5,
      batteryStationM: 0.2,
      bankAngleDeg: 45,
      wingRootThicknessMm: 14,
    });
    expect(certified.cgInEnvelope).toBe(true);
    expect(certified.safetyFactor).toBeGreaterThanOrEqual(1.5);
    expect(certified.passed).toBe(true);
  });

  it('verifies propulsion thrust-to-weight and 30+ min endurance', () => {
    const res = evaluatePropulsion({
      motorThrustN: 84,
      propEfficiency: 0.78,
      batteryWh: 200,
      cruisePowerW: 220,
      aircraftMassKg: 8.5,
    });
    expect(res.thrustToWeight).toBeGreaterThanOrEqual(0.65);
    expect(res.enduranceMin).toBeGreaterThanOrEqual(30);
    expect(res.passed).toBe(true);
  });

  it('simulates UAV PID step response and enforces RTL failsafe', () => {
    const oscillating = evaluateUavPid({
      kp: 9.5,
      ki: 2.5,
      kd: 0.05,
      failsafeEnabled: true,
      rthBatteryPercent: 30,
    });
    expect(oscillating.overshootPercent).toBeGreaterThan(12);
    expect(oscillating.passed).toBe(false);

    const tuned = evaluateUavPid({
      kp: 4.5,
      ki: 0.2,
      kd: 1.6,
      failsafeEnabled: true,
      rthBatteryPercent: 30,
    });
    expect(tuned.responseCurve.length).toBeGreaterThan(20);
    expect(tuned.overshootPercent).toBeLessThanOrEqual(12);
    expect(tuned.settlingTimeSec).toBeLessThanOrEqual(1.6);
    expect(tuned.passed).toBe(true);
  });

  it('verifies Aether-1 Capstone wing loading, range, reliability, and CAAP compliance', () => {
    const noCompliance = evaluateCapstone({
      wingspanM: 2.8,
      cruiseSpeedMs: 24,
      totalMassKg: 7.5,
      mtbfHours: 140,
      caapCompliant: false,
    });
    expect(noCompliance.passed).toBe(false);

    const cleared = evaluateCapstone({
      wingspanM: 2.8,
      cruiseSpeedMs: 24,
      totalMassKg: 7.5,
      mtbfHours: 140,
      caapCompliant: true,
    });
    expect(cleared.wingLoadingNM2).toBeGreaterThanOrEqual(45);
    expect(cleared.wingLoadingNM2).toBeLessThanOrEqual(130);
    expect(cleared.rangeKm).toBeGreaterThanOrEqual(60);
    expect(cleared.missionReliabilityPercent).toBeGreaterThanOrEqual(98.5);
    expect(cleared.passed).toBe(true);
  });
});
