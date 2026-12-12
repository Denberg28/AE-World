import type {
  AeroLabInput,
  AeroLabResult,
  CapstoneInput,
  CapstoneResult,
  CircuitLabInput,
  CircuitLabResult,
  PropulsionLabInput,
  PropulsionLabResult,
  StructuresLabInput,
  StructuresLabResult,
  UavPidInput,
  UavPidResult,
} from '../types/game';

/* Utility — Numeric bounds clamping to protect against NaN, Infinity, or zero division. */
function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

function roundTo(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/* Labs — Aerodynamics solver (ISA Troposphere + Thin-Airfoil + Parabolic Drag Polar)
   Targets: Lift >= 110 N, L/D >= 11.0, and Angle of Attack below stall (14 deg). */
export function evaluateAerodynamics(input: AeroLabInput): AeroLabResult {
  const v = clamp(input.airspeedMs, 5, 80);
  const aoa = clamp(input.angleOfAttackDeg, -4, 22);
  const area = clamp(input.wingAreaM2, 0.2, 3.0);
  const camber = clamp(input.camberPercent, 0, 6);
  const alt = clamp(input.altitudeM, 0, 5000);

  // Standard ISA tropospheric density model (sea level 1.225 kg/m^3)
  const tempK = 288.15 - 0.0065 * alt;
  const rho = 1.225 * Math.pow(tempK / 288.15, 4.2561);
  const speedOfSound = Math.sqrt(1.4 * 287.05 * tempK);
  const machNumber = v / speedOfSound;

  // Characteristic chord estimate for Reynolds number (aspect ratio ~8)
  const chord = Math.sqrt(area / 8);
  const kinematicViscosity = 1.46e-5 * (1.225 / rho);
  const reynoldsNumber = (v * chord) / kinematicViscosity;

  const stallAngleDeg = 14 + camber * 0.25;
  const isStalled = aoa > stallAngleDeg;

  const clZero = 0.11 * camber;
  let cl: number;
  if (!isStalled) {
    cl = clZero + 0.095 * aoa;
  } else {
    const peakCl = clZero + 0.095 * stallAngleDeg;
    cl = Math.max(0.25, peakCl - 0.14 * (aoa - stallAngleDeg));
  }

  const cd0 = 0.022 + 0.002 * camber;
  const aspectRatio = 8.0;
  const oswald = 0.82;
  const inducedCd = (cl * cl) / (Math.PI * aspectRatio * oswald);
  const stallDragPenalty = isStalled ? 0.04 * (aoa - stallAngleDeg) : 0;
  const cd = cd0 + inducedCd + stallDragPenalty;

  const dynamicPressure = 0.5 * rho * v * v;
  const liftN = dynamicPressure * area * cl;
  const dragN = dynamicPressure * area * cd;
  const liftToDrag = dragN > 0 ? liftN / dragN : 0;

  const passed = !isStalled && liftN >= 110 && liftToDrag >= 11.0;

  let feedback = 'Nominal laminar lift profile verified! Wind Tunnel Annex ready to purify.';
  if (isStalled) {
    feedback = `Wing stalled above ${roundTo(stallAngleDeg, 1)}° AoA. Reduce Angle of Attack to reattach boundary layer.`;
  } else if (liftN < 110) {
    feedback = `Lift is ${roundTo(liftN, 1)} N (need >= 110 N). Increase airspeed, wing area, or moderate AoA.`;
  } else if (liftToDrag < 11.0) {
    feedback = `Efficiency L/D is ${roundTo(liftToDrag, 2)} (need >= 11.0). Balance camber and AoA near 4°-8° to minimize induced drag.`;
  }

  return {
    airDensityKgM3: roundTo(rho, 3),
    cl: roundTo(cl, 3),
    cd: roundTo(cd, 4),
    liftN: roundTo(liftN, 1),
    dragN: roundTo(dragN, 2),
    liftToDrag: roundTo(liftToDrag, 2),
    reynoldsNumber: Math.round(reynoldsNumber),
    machNumber: roundTo(machNumber, 3),
    isStalled,
    passed,
    feedback,
  };
}

/* Labs — Avionics & Breadboard Electronics solver (Ohm's Law + Voltage Divider + 5V BEC)
   Targets: LED current 10-20 mA (from 5V regulated rail with 2.0V Vf LED),
   Battery divider V_out 2.6-3.2 V (safe for 3.3V MCU ADC), and 5V BEC enabled. */
export function evaluateCircuit(input: CircuitLabInput): CircuitLabResult {
  const vSupply = clamp(input.supplyVoltageV, 6, 16.8);
  const rLed = clamp(input.seriesResistorOhm, 47, 1000);
  const rTop = clamp(input.rTopOhm, 1000, 100000);
  const rBottom = clamp(input.rBottomOhm, 1000, 100000);
  const becEnabled = Boolean(input.becEnabled);

  const railVoltage = becEnabled ? 5.0 : vSupply;
  const ledForwardV = 2.0;
  const ledCurrentA = Math.max(0, (railVoltage - ledForwardV) / rLed);
  const ledCurrentMa = ledCurrentA * 1000;

  const dividerVoltageV = vSupply * (rBottom / (rTop + rBottom));
  const dividerCurrentA = vSupply / (rTop + rBottom);
  const powerMw = (railVoltage * ledCurrentA + vSupply * dividerCurrentA) * 1000;

  const ledSafe = ledCurrentMa >= 10 && ledCurrentMa <= 20;
  const adcSafe = dividerVoltageV >= 2.6 && dividerVoltageV <= 3.2;
  const passed = becEnabled && ledSafe && adcSafe;

  let feedback = 'Avionics 5V BEC rail, telemetry LED, and 3.3V ADC divider are all within safe limits!';
  if (!becEnabled) {
    feedback = '5V BEC regulator is OFF! Raw battery voltage risks over-driving avionics rails.';
  } else if (!ledSafe) {
    feedback = `Status LED current is ${roundTo(ledCurrentMa, 1)} mA (target 10-20 mA). Tune series resistor R_LED (e.g., 180-270 Ohm).`;
  } else if (!adcSafe) {
    feedback = `ADC divider output is ${roundTo(dividerVoltageV, 2)} V (target 2.60-3.20 V for 3.3V MCU). Adjust R_top / R_bottom.`;
  }

  return {
    ledCurrentMa: roundTo(ledCurrentMa, 1),
    dividerVoltageV: roundTo(dividerVoltageV, 2),
    powerMw: roundTo(powerMw, 1),
    ledSafe,
    adcSafe,
    passed,
    feedback,
  };
}

/* Labs — Structures & Weight-and-Balance solver (Station Moments + Bank Load Factor + Spar Bending)
   Targets: CG within 0.24-0.31 m (24%-31% MAC) and Structural Safety Factor >= 1.50. */
export function evaluateStructures(input: StructuresLabInput): StructuresLabResult {
  const payloadMass = clamp(input.payloadMassKg, 0.5, 4.0);
  const batteryStation = clamp(input.batteryStationM, 0.08, 0.55);
  const bankDeg = clamp(input.bankAngleDeg, 0, 70);
  const sparThicknessMm = clamp(input.wingRootThicknessMm, 4, 24);

  const emptyMass = 5.2;
  const emptyCg = 0.29;
  const batteryMass = 1.8;
  const payloadStation = 0.34;

  const totalMassKg = emptyMass + batteryMass + payloadMass;
  const totalMoment =
    emptyMass * emptyCg + batteryMass * batteryStation + payloadMass * payloadStation;
  const cgStationM = totalMoment / totalMassKg;

  const bankRad = (bankDeg * Math.PI) / 180;
  const loadFactorG = 1 / Math.max(0.25, Math.cos(bankRad));

  // Simplified cantilever box-spar root bending stress model (Aluminum 6061-T6 yield ~240 MPa)
  const semiSpanLiftN = 0.5 * totalMassKg * 9.81 * loadFactorG;
  const rootMomentNm = semiSpanLiftN * 0.65;
  const sectionModulusM3 = 1.4e-7 * Math.pow(sparThicknessMm / 10, 2.2);
  const bendingStressMpa = rootMomentNm / sectionModulusM3 / 1e6;
  const yieldStrengthMpa = 240;
  const safetyFactor = yieldStrengthMpa / Math.max(1, bendingStressMpa);

  const cgInEnvelope = cgStationM >= 0.24 && cgStationM <= 0.31;
  const passed = cgInEnvelope && safetyFactor >= 1.5;

  let feedback = 'Center of Gravity and spar bending Safety Factor certified for flight!';
  if (!cgInEnvelope) {
    feedback = `CG at ${roundTo(cgStationM, 3)} m is outside the 0.240-0.310 m envelope. Shift battery station forward/aft.`;
  } else if (safetyFactor < 1.5) {
    feedback = `Safety Factor is ${roundTo(safetyFactor, 2)} (need >= 1.50). Increase wing root spar thickness or moderate bank load.`;
  }

  return {
    totalMassKg: roundTo(totalMassKg, 2),
    cgStationM: roundTo(cgStationM, 3),
    loadFactorG: roundTo(loadFactorG, 2),
    bendingStressMpa: roundTo(bendingStressMpa, 1),
    safetyFactor: roundTo(safetyFactor, 2),
    cgInEnvelope,
    passed,
    feedback,
  };
}

/* Labs — Propulsion & Powerplant solver (Effective Thrust-to-Weight + Battery Endurance)
   Targets: Thrust-to-Weight >= 0.65 and Cruise Endurance >= 30 min (at 85% usable pack DoD). */
export function evaluatePropulsion(input: PropulsionLabInput): PropulsionLabResult {
  const motorThrust = clamp(input.motorThrustN, 15, 140);
  const propEff = clamp(input.propEfficiency, 0.45, 0.88);
  const batteryWh = clamp(input.batteryWh, 60, 450);
  const cruisePowerW = clamp(input.cruisePowerW, 80, 500);
  const massKg = clamp(input.aircraftMassKg, 4, 16);

  const weightN = massKg * 9.81;
  const effectiveThrustN = motorThrust * propEff;
  const thrustToWeight = effectiveThrustN / weightN;
  const usableWh = batteryWh * 0.85;
  const enduranceMin = (usableWh / cruisePowerW) * 60;

  const passed = thrustToWeight >= 0.65 && enduranceMin >= 30;

  let feedback = 'Propulsion thrust margin and 30+ min recovery endurance certified!';
  if (thrustToWeight < 0.65) {
    feedback = `Thrust-to-Weight is ${roundTo(thrustToWeight, 2)} (need >= 0.65). Raise motor thrust, prop efficiency, or reduce mass.`;
  } else if (enduranceMin < 30) {
    feedback = `Endurance is ${roundTo(enduranceMin, 1)} min (need >= 30 min). Increase battery Wh or lower cruise power draw.`;
  }

  return {
    thrustToWeight: roundTo(thrustToWeight, 2),
    effectiveThrustN: roundTo(effectiveThrustN, 1),
    enduranceMin: roundTo(enduranceMin, 1),
    passed,
    feedback,
  };
}

/* Labs — UAV Flight Controller PID & Failsafe solver (Second-Order Step Response Simulation)
   Targets: Overshoot <= 12%, Settling time <= 1.6 s, Steady-state error <= 0.05,
   RTL Failsafe enabled with >= 25% battery reserve. */
export function evaluateUavPid(input: UavPidInput): UavPidResult {
  const kp = clamp(input.kp, 0.5, 12.0);
  const ki = clamp(input.ki, 0.0, 4.0);
  const kd = clamp(input.kd, 0.0, 4.0);
  const failsafeEnabled = Boolean(input.failsafeEnabled);
  const rthBatteryPercent = clamp(input.rthBatteryPercent, 10, 50);

  // Discrete Euler integration of a pitch-axis plant: J*theta'' + b*theta' = u_pid
  const dt = 0.02;
  const totalSteps = 150; // 3.0 seconds
  const inertia = 0.28;
  const aeroDamping = 0.35;

  let y = 0;
  let dy = 0;
  let integral = 0;
  let prevErr = 1;
  let peak = 0;
  const curve: number[] = [];

  for (let i = 0; i < totalSteps; i += 1) {
    const err = 1 - y;
    integral = clamp(integral + err * dt, -3, 3);
    const deriv = (err - prevErr) / dt;
    prevErr = err;

    const control = clamp(kp * err + ki * integral + kd * deriv, -25, 25);
    const ddy = (control - aeroDamping * dy) / inertia;
    dy += ddy * dt;
    y += dy * dt;

    if (y > peak) {
      peak = y;
    }
    if (i % 3 === 0) {
      curve.push(roundTo(y, 3));
    }
  }

  const overshootPercent = Math.max(0, (peak - 1) * 100);
  const steadyStateError = Math.abs(1 - y);

  // Settling time: last sample outside +/- 5% band of target 1.0
  let lastOutsideIndex = 0;
  for (let i = 0; i < curve.length; i += 1) {
    if (Math.abs(curve[i] - 1) > 0.05) {
      lastOutsideIndex = i;
    }
  }
  const settlingTimeSec = (lastOutsideIndex + 1) * dt * 3;

  const wn = Math.sqrt(kp / inertia);
  const dampingRatio = (aeroDamping + kd) / (2 * Math.sqrt(kp * inertia));

  const controlOk =
    overshootPercent <= 12 &&
    settlingTimeSec <= 1.6 &&
    steadyStateError <= 0.05 &&
    wn > 0;
  const failsafeOk = failsafeEnabled && rthBatteryPercent >= 25;
  const passed = controlOk && failsafeOk;

  let feedback = 'Autopilot pitch loop critically damped and RTL failsafe watchdog armed!';
  if (!failsafeOk) {
    feedback =
      'Enable RTL Failsafe and set Return-to-Home battery threshold >= 25% before flight clearance.';
  } else if (overshootPercent > 12) {
    feedback = `Overshoot is ${roundTo(overshootPercent, 1)}% (limit <= 12%). Increase D-gain (kd) or moderate P/I gains.`;
  } else if (settlingTimeSec > 1.6 || steadyStateError > 0.05) {
    feedback = `Settling time is ${roundTo(settlingTimeSec, 2)} s / error ${roundTo(steadyStateError, 3)}. Increase P-gain (kp) and add small I-gain (ki).`;
  }

  return {
    dampingRatio: roundTo(dampingRatio, 2),
    overshootPercent: roundTo(overshootPercent, 1),
    settlingTimeSec: roundTo(settlingTimeSec, 2),
    steadyStateError: roundTo(steadyStateError, 3),
    responseCurve: curve,
    passed,
    feedback,
  };
}

/* Labs — Capstone Aircraft Design & Reliability solver (Aether-1 Recovery UAV)
   Targets: Wing loading 45-130 N/m^2, Range >= 60 km, Mission Reliability >= 98.5%, CAAP compliant. */
export function evaluateCapstone(input: CapstoneInput): CapstoneResult {
  const wingspanM = clamp(input.wingspanM, 1.4, 4.2);
  const cruiseSpeedMs = clamp(input.cruiseSpeedMs, 14, 38);
  const totalMassKg = clamp(input.totalMassKg, 4.5, 14.0);
  const mtbfHours = clamp(input.mtbfHours, 20, 400);
  const caapCompliant = Boolean(input.caapCompliant);

  const aspectRatio = 9.0;
  const wingAreaM2 = (wingspanM * wingspanM) / aspectRatio;
  const wingLoadingNM2 = (totalMassKg * 9.81) / wingAreaM2;

  // Mission duration ~1.2 hr baseline scaled by aerodynamic efficiency vs mass
  const aeroEfficiencyBonus = Math.min(1.25, wingspanM / 2.2);
  const missionTimeHr = (1.15 * aeroEfficiencyBonus * 8.0) / Math.max(5.5, totalMassKg);
  const rangeKm = (cruiseSpeedMs * 3.6) * missionTimeHr;

  // Exponential reliability R(t) = exp(-t / MTBF) for a 1.5-hour recovery sortie
  const sortieHours = 1.5;
  const missionReliabilityPercent = Math.exp(-sortieHours / mtbfHours) * 100;

  const loadingOk = wingLoadingNM2 >= 45 && wingLoadingNM2 <= 130;
  const passed =
    caapCompliant && loadingOk && rangeKm >= 60 && missionReliabilityPercent >= 98.5;

  let feedback = 'Aether-1 Recovery UAV cleared for atmospheric launch under PD 1570 / CAAP PCAR!';
  if (!caapCompliant) {
    feedback = 'Confirm CAAP PCAR airspace & PD 1570 airworthiness checklist before launch clearance.';
  } else if (!loadingOk) {
    feedback = `Wing loading is ${roundTo(wingLoadingNM2, 1)} N/m² (target 45-130 N/m²). Tune wingspan or mass.`;
  } else if (rangeKm < 60) {
    feedback = `Recovery range is ${roundTo(rangeKm, 1)} km (need >= 60 km). Optimize cruise speed, span, or reduce mass.`;
  } else if (missionReliabilityPercent < 98.5) {
    feedback = `Reliability R(1.5h) is ${roundTo(missionReliabilityPercent, 2)}% (need >= 98.5%). Raise subsystem MTBF >= 100 h.`;
  }

  return {
    wingAreaM2: roundTo(wingAreaM2, 2),
    wingLoadingNM2: roundTo(wingLoadingNM2, 1),
    rangeKm: roundTo(rangeKm, 1),
    missionReliabilityPercent: roundTo(missionReliabilityPercent, 2),
    passed,
    feedback,
  };
}
