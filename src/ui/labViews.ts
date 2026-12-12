import { QUESTS, getSectorById } from '../data/curriculum';
import {
  evaluateAerodynamics,
  evaluateCapstone,
  evaluateCircuit,
  evaluatePropulsion,
  evaluateStructures,
  evaluateUavPid,
} from '../engine/aeroMath';
import { getHeroModifiers, isQuestAvailable } from '../engine/state';
import type { GameState, SectorId, ToolExportId } from '../types/game';

export interface LabModalHandlers {
  getState: () => GameState;
  onCompleteQuest: (questId: string) => void;
  onExportTool: (exportId: ToolExportId) => void;
  onOpenExternal: (url: string) => void;
}

/* UI — Sector Hub Modal (Main Interactive Lab + Subquest + Mini-Quest & Freeware Tools) */
export function renderSectorModalBody(
  container: HTMLElement,
  sectorId: SectorId,
  handlers: LabModalHandlers,
  initialTab: 'main' | 'sub' | 'mini' = 'main'
): void {
  const state = handlers.getState();
  const sector = getSectorById(sectorId);
  const mainQuest = QUESTS.find((q) => q.sectorId === sectorId && q.kind === 'main')!;
  const subQuest = QUESTS.find((q) => q.sectorId === sectorId && q.kind === 'sub')!;
  const miniQuest = QUESTS.find((q) => q.sectorId === sectorId && q.kind === 'mini')!;
  const isRestored = state.restoredSectorIds.includes(sectorId);

  let activeTab: 'main' | 'sub' | 'mini' = initialTab;

  const render = () => {
    const liveState = handlers.getState();
    const mainDone = liveState.completedQuestIds.includes(mainQuest.id);
    const subDone = liveState.completedQuestIds.includes(subQuest.id);
    const miniDone = liveState.completedQuestIds.includes(miniQuest.id);

    container.innerHTML = '';

    const summaryBar = document.createElement('div');
    summaryBar.className = `ae-alert ${isRestored || mainDone ? 'ae-alert-pass' : 'ae-alert-info'}`;
    summaryBar.innerHTML = `
      <strong>CHED CMO 93 Courses:</strong> ${escapeHtml(sector.chedCourses.join(' • '))}<br/>
      <strong>Sector Status:</strong> ${escapeHtml(mainDone ? sector.restoredStatus : sector.corruptedStatus)}
    `;
    container.appendChild(summaryBar);

    const tabs = document.createElement('div');
    tabs.className = 'ae-tabs';
    tabs.setAttribute('role', 'tablist');

    const tabDefs: { id: 'main' | 'sub' | 'mini'; label: string }[] = [
      { id: 'main', label: `Main Lab ${mainDone ? '✓' : ''}` },
      { id: 'sub', label: `Subquest ${subDone ? '✓' : ''}` },
      { id: 'mini', label: `Mini-Quest & Tools ${miniDone ? '✓' : ''}` },
    ];

    for (const td of tabDefs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ae-tab ${activeTab === td.id ? 'is-active' : ''}`;
      btn.textContent = td.label;
      btn.addEventListener('click', () => {
        activeTab = td.id;
        render();
      });
      tabs.appendChild(btn);
    }
    container.appendChild(tabs);

    const pane = document.createElement('div');
    container.appendChild(pane);

    if (activeTab === 'main') {
      renderMainLabPane(pane, sectorId, mainQuest.id, handlers, () => {
        summaryBar.className = 'ae-alert ae-alert-pass';
        summaryBar.innerHTML = `
          <strong>CHED CMO 93 Courses:</strong> ${escapeHtml(sector.chedCourses.join(' • '))}<br/>
          <strong>Sector Status:</strong> ${escapeHtml(sector.restoredStatus)}
        `;
        const firstTab = tabs.querySelector('button');
        if (firstTab) firstTab.textContent = 'Main Lab ✓';
      });
    } else if (activeTab === 'sub') {
      renderSubquestPane(pane, subQuest.id, handlers, render);
    } else {
      renderMiniQuestPane(pane, miniQuest.id, sectorId, handlers, render);
    }
  };

  render();
}

function renderMainLabPane(
  pane: HTMLElement,
  sectorId: SectorId,
  mainQuestId: string,
  handlers: LabModalHandlers,
  refreshParent: () => void
): void {
  const state = handlers.getState();
  const mainQuest = QUESTS.find((q) => q.id === mainQuestId)!;
  const completed = state.completedQuestIds.includes(mainQuestId);
  const available = completed || isQuestAvailable(state, mainQuest);
  const mods = getHeroModifiers(state);

  if (!available) {
    const missing = mainQuest.prerequisiteQuestIds.filter(
      (id) => !state.completedQuestIds.includes(id)
    ).length;
    pane.innerHTML = `
      <div class="ae-alert ae-alert-warn">
        <strong>Sky Spire Locked:</strong> Restore all 5 engineering hubs before launching the Aether-1 Recovery UAV (${missing} hub${missing === 1 ? '' : 's'} remaining).
      </div>
    `;
    return;
  }

  const header = document.createElement('div');
  header.className = 'ae-alert ae-alert-info';
  header.innerHTML = `
    <strong>Main Quest — ${escapeHtml(mainQuest.title)}</strong> (${mainQuest.rewardCoins} AeroCoins • ${mainQuest.rewardXp} XP)<br/>
    ${escapeHtml(mainQuest.objective)}
    ${mods.showLabHints ? `<br/><em>Telemetry HUD Scanner Active: Optimal engineering hints enabled below.</em>` : ''}
  `;
  pane.appendChild(header);

  const grid = document.createElement('div');
  grid.className = 'ae-lab-grid';
  pane.appendChild(grid);

  const controlsCard = document.createElement('div');
  controlsCard.className = 'ae-card';
  const outputCard = document.createElement('div');
  outputCard.className = 'ae-card ae-card-white';
  grid.append(controlsCard, outputCard);

  switch (sectorId) {
    case 'wind_tunnel':
      mountAerodynamicsLab(controlsCard, outputCard, mainQuestId, completed, handlers, refreshParent);
      break;
    case 'avionics_bench':
      mountAvionicsLab(controlsCard, outputCard, mainQuestId, completed, handlers, refreshParent);
      break;
    case 'airframe_hangar':
      mountStructuresLab(controlsCard, outputCard, mainQuestId, completed, handlers, refreshParent);
      break;
    case 'propulsion_cell':
      mountPropulsionLab(controlsCard, outputCard, mainQuestId, completed, handlers, refreshParent);
      break;
    case 'uav_ops':
      mountUavPidLab(controlsCard, outputCard, mainQuestId, completed, handlers, refreshParent);
      break;
    case 'sky_spire':
      mountCapstoneLab(controlsCard, outputCard, mainQuestId, completed, handlers, refreshParent);
      break;
  }
}

/* Lab 1 — Aerodynamics & Wind Tunnel Workbench */
function mountAerodynamicsLab(
  controls: HTMLElement,
  output: HTMLElement,
  questId: string,
  completed: boolean,
  handlers: LabModalHandlers,
  refresh: () => void
): void {
  const input = {
    airspeedMs: 18,
    angleOfAttackDeg: 3,
    wingAreaM2: 0.45,
    camberPercent: 2,
    altitudeM: 300,
  };
  const mods = getHeroModifiers(handlers.getState());

  const canvas = document.createElement('canvas');
  canvas.className = 'ae-lab-canvas';
  canvas.width = 420;
  canvas.height = 170;

  const metricsEl = document.createElement('div');
  metricsEl.className = 'ae-metrics-grid';
  const statusEl = document.createElement('div');
  const actionBtn = createCertifyButton(completed, () => {
    handlers.onCompleteQuest(questId);
    refresh();
  });

  output.append(canvas, metricsEl, statusEl, actionBtn);

  const update = () => {
    const res = evaluateAerodynamics(input);
    drawAirfoilCanvas(canvas, input.angleOfAttackDeg, input.camberPercent, res.isStalled, res.passed);

    metricsEl.innerHTML = [
      metricBox('Lift Force (L)', `${res.liftN} N`, 'Target >= 110 N'),
      metricBox('Efficiency (L/D)', `${res.liftToDrag}`, 'Target >= 11.0'),
      metricBox('Drag Force (D)', `${res.dragN} N`, `Cd = ${res.cd}`),
      metricBox('Lift Coeff (Cl)', `${res.cl}`, res.isStalled ? 'STALLED' : 'Attached'),
      ...(mods.showCfdDiagnostics
        ? [
            metricBox('Reynolds (Re)', res.reynoldsNumber.toLocaleString(), 'CFD Perk'),
            metricBox('Mach Number', `M ${res.machNumber}`, `rho ${res.airDensityKgM3} kg/m³`),
          ]
        : []),
    ].join('');

    statusEl.className = `ae-alert ${res.passed ? 'ae-alert-pass' : 'ae-alert-warn'}`;
    statusEl.textContent = res.feedback;
    actionBtn.disabled = handlers.getState().completedQuestIds.includes(questId) || !res.passed;
  };

  controls.append(
    createSlider('Airspeed (m/s)', 10, 45, 1, input.airspeedMs, 'm/s', (v) => {
      input.airspeedMs = v;
      update();
    }),
    createSlider('Angle of Attack (deg)', -2, 20, 0.5, input.angleOfAttackDeg, '°', (v) => {
      input.angleOfAttackDeg = v;
      update();
    }),
    createSlider('Wing Area S (m²)', 0.25, 1.4, 0.05, input.wingAreaM2, 'm²', (v) => {
      input.wingAreaM2 = v;
      update();
    }),
    createSlider('Airfoil Camber (%)', 0, 5, 0.5, input.camberPercent, '%', (v) => {
      input.camberPercent = v;
      update();
    }),
    createSlider('Test Altitude (m)', 0, 3000, 100, input.altitudeM, 'm', (v) => {
      input.altitudeM = v;
      update();
    })
  );

  if (mods.showLabHints) {
    const hint = document.createElement('div');
    hint.className = 'ae-alert ae-alert-info';
    hint.textContent = 'HUD Hint: L = 0.5 * rho * V^2 * S * Cl. Try V = 24 m/s, AoA = 6°, S = 0.65 m², Camber = 2.5%.';
    controls.appendChild(hint);
  }

  update();
}

/* Lab 2 — Avionics & Breadboard Electronics Workbench */
function mountAvionicsLab(
  controls: HTMLElement,
  output: HTMLElement,
  questId: string,
  completed: boolean,
  handlers: LabModalHandlers,
  refresh: () => void
): void {
  const input = {
    supplyVoltageV: 12.6,
    seriesResistorOhm: 100,
    rTopOhm: 10000,
    rBottomOhm: 10000,
    becEnabled: false,
  };
  const mods = getHeroModifiers(handlers.getState());

  const canvas = document.createElement('canvas');
  canvas.className = 'ae-lab-canvas';
  canvas.width = 420;
  canvas.height = 170;

  const metricsEl = document.createElement('div');
  metricsEl.className = 'ae-metrics-grid';
  const statusEl = document.createElement('div');
  const actionBtn = createCertifyButton(completed, () => {
    handlers.onCompleteQuest(questId);
    refresh();
  });

  output.append(canvas, metricsEl, statusEl, actionBtn);

  const update = () => {
    const res = evaluateCircuit(input);
    drawCircuitCanvas(canvas, input, res);
    metricsEl.innerHTML = [
      metricBox('LED Current', `${res.ledCurrentMa} mA`, 'Target 10-20 mA'),
      metricBox('MCU ADC Node', `${res.dividerVoltageV} V`, 'Target 2.6-3.2 V'),
      metricBox('5V BEC Rail', input.becEnabled ? 'ACTIVE' : 'BYPASSED', 'Must be ON'),
      metricBox('Bus Power', `${res.powerMw} mW`, 'Total dissipation'),
    ].join('');
    statusEl.className = `ae-alert ${res.passed ? 'ae-alert-pass' : 'ae-alert-warn'}`;
    statusEl.textContent = res.feedback;
    actionBtn.disabled = handlers.getState().completedQuestIds.includes(questId) || !res.passed;
  };

  controls.append(
    createCheckbox('Enable 5V Regulated BEC Protection Rail', input.becEnabled, (checked) => {
      input.becEnabled = checked;
      update();
    }),
    createSlider('3S LiPo Supply Voltage (V)', 10.5, 12.6, 0.1, input.supplyVoltageV, 'V', (v) => {
      input.supplyVoltageV = v;
      update();
    }),
    createSlider('LED Series Resistor R_LED (Ohm)', 60, 560, 10, input.seriesResistorOhm, 'Ω', (v) => {
      input.seriesResistorOhm = v;
      update();
    }),
    createSlider('Divider R_top (Ohm)', 5000, 68000, 1000, input.rTopOhm, 'Ω', (v) => {
      input.rTopOhm = v;
      update();
    }),
    createSlider('Divider R_bottom (Ohm)', 2000, 22000, 1000, input.rBottomOhm, 'Ω', (v) => {
      input.rBottomOhm = v;
      update();
    })
  );

  if (mods.showLabHints) {
    const hint = document.createElement('div');
    hint.className = 'ae-alert ae-alert-info';
    hint.textContent = 'HUD Hint: Enable 5V BEC, set R_LED = 220 Ω (~13.6 mA), R_top = 33 kΩ, R_bottom = 10 kΩ (~2.93 V).';
    controls.appendChild(hint);
  }

  update();
}

/* Lab 3 — Structures & Weight-and-Balance Workbench */
function mountStructuresLab(
  controls: HTMLElement,
  output: HTMLElement,
  questId: string,
  completed: boolean,
  handlers: LabModalHandlers,
  refresh: () => void
): void {
  const input = {
    payloadMassKg: 2.0,
    batteryStationM: 0.45,
    bankAngleDeg: 55,
    wingRootThicknessMm: 8,
  };
  const mods = getHeroModifiers(handlers.getState());

  const canvas = document.createElement('canvas');
  canvas.className = 'ae-lab-canvas';
  canvas.width = 420;
  canvas.height = 170;

  const metricsEl = document.createElement('div');
  metricsEl.className = 'ae-metrics-grid';
  const statusEl = document.createElement('div');
  const actionBtn = createCertifyButton(completed, () => {
    handlers.onCompleteQuest(questId);
    refresh();
  });

  output.append(canvas, metricsEl, statusEl, actionBtn);

  const update = () => {
    const res = evaluateStructures(input);
    drawCgCanvas(canvas, res.cgStationM, res.safetyFactor, res.passed);
    metricsEl.innerHTML = [
      metricBox('CG Station', `${res.cgStationM} m`, 'Safe 0.240-0.310 m'),
      metricBox('Safety Factor', `${res.safetyFactor}`, 'Target >= 1.50'),
      metricBox('Load Factor (n)', `${res.loadFactorG} g`, `Bank ${input.bankAngleDeg}°`),
      metricBox('Root Stress', `${res.bendingStressMpa} MPa`, `Mass ${res.totalMassKg} kg`),
    ].join('');
    statusEl.className = `ae-alert ${res.passed ? 'ae-alert-pass' : 'ae-alert-warn'}`;
    statusEl.textContent = res.feedback;
    actionBtn.disabled = handlers.getState().completedQuestIds.includes(questId) || !res.passed;
  };

  controls.append(
    createSlider('Battery CG Station (m)', 0.1, 0.5, 0.01, input.batteryStationM, 'm', (v) => {
      input.batteryStationM = v;
      update();
    }),
    createSlider('Mission Payload Mass (kg)', 0.5, 3.5, 0.1, input.payloadMassKg, 'kg', (v) => {
      input.payloadMassKg = v;
      update();
    }),
    createSlider('Design Bank Angle (deg)', 15, 65, 5, input.bankAngleDeg, '°', (v) => {
      input.bankAngleDeg = v;
      update();
    }),
    createSlider('Wing Spar Thickness (mm)', 6, 20, 1, input.wingRootThicknessMm, 'mm', (v) => {
      input.wingRootThicknessMm = v;
      update();
    })
  );

  if (mods.showLabHints) {
    const hint = document.createElement('div');
    hint.className = 'ae-alert ae-alert-info';
    hint.textContent = 'HUD Hint: Move battery forward (~0.20 m) and reinforce wing spar thickness to >= 13 mm.';
    controls.appendChild(hint);
  }

  update();
}

/* Lab 4 — Propulsion & Powerplant Workbench */
function mountPropulsionLab(
  controls: HTMLElement,
  output: HTMLElement,
  questId: string,
  completed: boolean,
  handlers: LabModalHandlers,
  refresh: () => void
): void {
  const input = {
    motorThrustN: 55,
    propEfficiency: 0.65,
    batteryWh: 120,
    cruisePowerW: 260,
    aircraftMassKg: 9.0,
  };
  const mods = getHeroModifiers(handlers.getState());

  const canvas = document.createElement('canvas');
  canvas.className = 'ae-lab-canvas';
  canvas.width = 420;
  canvas.height = 170;

  const metricsEl = document.createElement('div');
  metricsEl.className = 'ae-metrics-grid';
  const statusEl = document.createElement('div');
  const actionBtn = createCertifyButton(completed, () => {
    handlers.onCompleteQuest(questId);
    refresh();
  });

  output.append(canvas, metricsEl, statusEl, actionBtn);

  const update = () => {
    const res = evaluatePropulsion(input);
    drawPropulsionCanvas(canvas, res.thrustToWeight, res.enduranceMin);
    metricsEl.innerHTML = [
      metricBox('Thrust / Weight', `${res.thrustToWeight}`, 'Target >= 0.65'),
      metricBox('Endurance', `${res.enduranceMin} min`, 'Target >= 30 min'),
      metricBox('Effective Thrust', `${res.effectiveThrustN} N`, `eta = ${input.propEfficiency}`),
      metricBox('Aircraft Weight', `${Math.round(input.aircraftMassKg * 9.81)} N`, `${input.aircraftMassKg} kg`),
    ].join('');
    statusEl.className = `ae-alert ${res.passed ? 'ae-alert-pass' : 'ae-alert-warn'}`;
    statusEl.textContent = res.feedback;
    actionBtn.disabled = handlers.getState().completedQuestIds.includes(questId) || !res.passed;
  };

  controls.append(
    createSlider('Motor Static Thrust (N)', 30, 120, 2, input.motorThrustN, 'N', (v) => {
      input.motorThrustN = v;
      update();
    }),
    createSlider('Propeller Efficiency', 0.5, 0.86, 0.02, input.propEfficiency, '', (v) => {
      input.propEfficiency = v;
      update();
    }),
    createSlider('Battery Capacity (Wh)', 80, 360, 10, input.batteryWh, 'Wh', (v) => {
      input.batteryWh = v;
      update();
    }),
    createSlider('Cruise Power Draw (W)', 110, 350, 10, input.cruisePowerW, 'W', (v) => {
      input.cruisePowerW = v;
      update();
    }),
    createSlider('Total Aircraft Mass (kg)', 5.0, 13.0, 0.5, input.aircraftMassKg, 'kg', (v) => {
      input.aircraftMassKg = v;
      update();
    })
  );

  if (mods.showLabHints) {
    const hint = document.createElement('div');
    hint.className = 'ae-alert ae-alert-info';
    hint.textContent = 'HUD Hint: Try Thrust = 84 N, Efficiency = 0.78, Battery = 200 Wh, Cruise Power = 220 W, Mass = 8.5 kg.';
    controls.appendChild(hint);
  }

  update();
}

/* Lab 5 — UAV Flight Controller PID & Failsafe Workbench */
function mountUavPidLab(
  controls: HTMLElement,
  output: HTMLElement,
  questId: string,
  completed: boolean,
  handlers: LabModalHandlers,
  refresh: () => void
): void {
  const input = {
    kp: 8.5,
    ki: 1.8,
    kd: 0.15,
    failsafeEnabled: false,
    rthBatteryPercent: 15,
  };
  const mods = getHeroModifiers(handlers.getState());

  const canvas = document.createElement('canvas');
  canvas.className = 'ae-lab-canvas';
  canvas.width = 420;
  canvas.height = 170;

  const metricsEl = document.createElement('div');
  metricsEl.className = 'ae-metrics-grid';
  const statusEl = document.createElement('div');
  const actionBtn = createCertifyButton(completed, () => {
    handlers.onCompleteQuest(questId);
    refresh();
  });

  output.append(canvas, metricsEl, statusEl, actionBtn);

  const update = () => {
    const res = evaluateUavPid(input);
    drawPidCanvas(canvas, res.responseCurve, res.passed);
    metricsEl.innerHTML = [
      metricBox('Overshoot', `${res.overshootPercent}%`, 'Target <= 12%'),
      metricBox('Settling Time', `${res.settlingTimeSec} s`, 'Target <= 1.60 s'),
      metricBox('Damping Ratio', `${res.dampingRatio}`, 'Ideal 0.7-1.1'),
      metricBox('Steady Error', `${res.steadyStateError}`, 'Target <= 0.05'),
    ].join('');
    statusEl.className = `ae-alert ${res.passed ? 'ae-alert-pass' : 'ae-alert-warn'}`;
    statusEl.textContent = res.feedback;
    actionBtn.disabled = handlers.getState().completedQuestIds.includes(questId) || !res.passed;
  };

  controls.append(
    createSlider('Proportional Gain (Kp)', 1.0, 11.0, 0.25, input.kp, '', (v) => {
      input.kp = v;
      update();
    }),
    createSlider('Integral Gain (Ki)', 0.0, 3.0, 0.1, input.ki, '', (v) => {
      input.ki = v;
      update();
    }),
    createSlider('Derivative Gain (Kd)', 0.0, 3.0, 0.05, input.kd, '', (v) => {
      input.kd = v;
      update();
    }),
    createCheckbox('Enable Onboard RTL Failsafe Watchdog', input.failsafeEnabled, (checked) => {
      input.failsafeEnabled = checked;
      update();
    }),
    createSlider('RTL Battery Reserve (%)', 10, 45, 5, input.rthBatteryPercent, '%', (v) => {
      input.rthBatteryPercent = v;
      update();
    })
  );

  if (mods.showLabHints) {
    const hint = document.createElement('div');
    hint.className = 'ae-alert ae-alert-info';
    hint.textContent = 'HUD Hint: Try Kp = 4.5, Ki = 0.2, Kd = 1.6, RTL Failsafe ON, Battery Reserve = 30%.';
    controls.appendChild(hint);
  }

  update();
}

/* Lab 6 — Sky Spire Capstone Launch Workbench */
function mountCapstoneLab(
  controls: HTMLElement,
  output: HTMLElement,
  questId: string,
  completed: boolean,
  handlers: LabModalHandlers,
  refresh: () => void
): void {
  const input = {
    wingspanM: 1.8,
    cruiseSpeedMs: 18,
    totalMassKg: 9.5,
    mtbfHours: 60,
    caapCompliant: false,
  };
  const mods = getHeroModifiers(handlers.getState());

  const canvas = document.createElement('canvas');
  canvas.className = 'ae-lab-canvas';
  canvas.width = 420;
  canvas.height = 170;

  const metricsEl = document.createElement('div');
  metricsEl.className = 'ae-metrics-grid';
  const statusEl = document.createElement('div');
  const actionBtn = createCertifyButton(
    completed,
    () => {
      handlers.onCompleteQuest(questId);
      refresh();
    },
    'Launch Aether-1 & Heal Aethelgard Sky'
  );

  output.append(canvas, metricsEl, statusEl, actionBtn);

  const update = () => {
    const res = evaluateCapstone(input);
    drawCapstoneCanvas(canvas, input.wingspanM, res.passed);
    metricsEl.innerHTML = [
      metricBox('Wing Loading', `${res.wingLoadingNM2} N/m²`, 'Target 45-130'),
      metricBox('Mission Range', `${res.rangeKm} km`, 'Target >= 60 km'),
      metricBox('Reliability R(1.5h)', `${res.missionReliabilityPercent}%`, 'Target >= 98.5%'),
      metricBox('Wing Area', `${res.wingAreaM2} m²`, `Span ${input.wingspanM} m`),
    ].join('');
    statusEl.className = `ae-alert ${res.passed ? 'ae-alert-pass' : 'ae-alert-warn'}`;
    statusEl.textContent = res.feedback;
    actionBtn.disabled = handlers.getState().completedQuestIds.includes(questId) || !res.passed;
  };

  controls.append(
    createSlider('Aether-1 Wingspan (m)', 1.5, 3.8, 0.1, input.wingspanM, 'm', (v) => {
      input.wingspanM = v;
      update();
    }),
    createSlider('Cruise Airspeed (m/s)', 14, 34, 1, input.cruiseSpeedMs, 'm/s', (v) => {
      input.cruiseSpeedMs = v;
      update();
    }),
    createSlider('Takeoff Mass (kg)', 5.5, 12.5, 0.5, input.totalMassKg, 'kg', (v) => {
      input.totalMassKg = v;
      update();
    }),
    createSlider('Avionics MTBF (hours)', 30, 240, 10, input.mtbfHours, 'h', (v) => {
      input.mtbfHours = v;
      update();
    }),
    createCheckbox('Verify PD 1570 & CAAP PCAR Flight Safety Clearance', input.caapCompliant, (c) => {
      input.caapCompliant = c;
      update();
    })
  );

  if (mods.showLabHints) {
    const hint = document.createElement('div');
    hint.className = 'ae-alert ae-alert-info';
    hint.textContent = 'HUD Hint: Try Span = 2.8 m, Speed = 24 m/s, Mass = 7.5 kg, MTBF = 140 h, and check CAAP clearance.';
    controls.appendChild(hint);
  }

  update();
}

/* UI — Subquest Challenge Pane */
function renderSubquestPane(
  pane: HTMLElement,
  questId: string,
  handlers: LabModalHandlers,
  refresh: () => void
): void {
  const state = handlers.getState();
  const quest = QUESTS.find((q) => q.id === questId)!;
  const challenge = quest.subquestChallenge!;
  const done = state.completedQuestIds.includes(quest.id);
  const available = done || isQuestAvailable(state, quest);
  const mods = getHeroModifiers(state);

  if (!available) {
    pane.innerHTML = `
      <div class="ae-alert ae-alert-warn">
        <strong>Subquest Locked:</strong> Complete this sector's Main Lab first to unlock "${escapeHtml(quest.title)}".
      </div>
    `;
    return;
  }

  const card = document.createElement('div');
  card.className = 'ae-card ae-card-white';
  card.innerHTML = `
    <div>
      <span class="ae-badge ae-badge-kind">${escapeHtml(quest.chedTag)}</span>
      <h3 style="margin:8px 0 4px">${escapeHtml(quest.title)}</h3>
      <p style="margin:0;font-size:0.88rem;line-height:1.5">${escapeHtml(challenge.prompt)}</p>
    </div>
  `;

  if (mods.showLabHints || done) {
    const hint = document.createElement('div');
    hint.className = 'ae-alert ae-alert-info';
    hint.textContent = `Formula Hint: ${challenge.formulaHint}`;
    card.appendChild(hint);
  }

  const feedbackEl = document.createElement('div');
  if (done) {
    feedbackEl.className = 'ae-alert ae-alert-pass';
    feedbackEl.textContent = `Completed! ${challenge.explanation}`;
  }

  const optionsWrap = document.createElement('div');
  optionsWrap.style.display = 'flex';
  optionsWrap.style.flexDirection = 'column';
  optionsWrap.style.gap = '8px';

  for (const opt of challenge.options) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ae-btn';
    btn.style.textAlign = 'left';
    btn.style.padding = '10px 12px';
    btn.textContent = opt.label;
    btn.disabled = done;

    btn.addEventListener('click', () => {
      if (opt.id === challenge.correctOptionId) {
        handlers.onCompleteQuest(quest.id);
        refresh();
      } else {
        feedbackEl.className = 'ae-alert ae-alert-error';
        feedbackEl.textContent = `Not quite — review the engineering principle (${challenge.formulaHint}) and try again.`;
      }
    });
    optionsWrap.appendChild(btn);
  }

  card.append(optionsWrap, feedbackEl);
  pane.appendChild(card);
}

/* UI — Mini-Quest & Freeware Companion Pane */
function renderMiniQuestPane(
  pane: HTMLElement,
  questId: string,
  sectorId: SectorId,
  handlers: LabModalHandlers,
  refresh: () => void
): void {
  const state = handlers.getState();
  const quest = QUESTS.find((q) => q.id === questId)!;
  const done = state.completedQuestIds.includes(quest.id);

  const card = document.createElement('div');
  card.className = 'ae-card ae-card-white';
  card.innerHTML = `
    <div>
      <span class="ae-badge ae-badge-kind">${escapeHtml(quest.chedTag)}</span>
      <h3 style="margin:8px 0 4px">${escapeHtml(quest.title)}</h3>
      <p style="margin:0 0 8px;font-size:0.88rem;line-height:1.5">${escapeHtml(quest.summary)}</p>
      <div class="ae-alert ${done ? 'ae-alert-pass' : 'ae-alert-info'}">
        <strong>Objective:</strong> ${escapeHtml(quest.objective)}<br/>
        <strong>Reward:</strong> ${quest.rewardCoins} AeroCoins • ${quest.rewardXp} XP
      </div>
    </div>
  `;

  const btnRow = document.createElement('div');
  btnRow.style.display = 'flex';
  btnRow.style.flexWrap = 'wrap';
  btnRow.style.gap = '8px';

  if (quest.requiredToolExport) {
    const exportBtn = document.createElement('button');
    exportBtn.type = 'button';
    exportBtn.className = 'ae-btn ae-btn-primary';
    exportBtn.textContent = done
      ? 'Re-Export Offline Template'
      : 'Export Offline Template & Complete Mini-Quest';
    exportBtn.addEventListener('click', () => {
      handlers.onExportTool(quest.requiredToolExport!);
      refresh();
    });
    btnRow.appendChild(exportBtn);
  }

  if (sectorId === 'avionics_bench') {
    const bbBtn = document.createElement('button');
    bbBtn.type = 'button';
    bbBtn.className = 'ae-btn';
    bbBtn.textContent = 'Open breadboardsimulator.com (Optional Online)';
    bbBtn.addEventListener('click', () => handlers.onOpenExternal('https://breadboardsimulator.com/'));
    btnRow.appendChild(bbBtn);
  }

  card.appendChild(btnRow);
  pane.appendChild(card);
}

/* Lab Visualizers — Minimalist White & Dark Blue Engineering Plots */
function drawAirfoilCanvas(
  canvas: HTMLCanvasElement,
  aoaDeg: number,
  camber: number,
  stalled: boolean,
  passed: boolean
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Subtle blueprint grid
  ctx.strokeStyle = '#E5EEF8';
  ctx.lineWidth = 1;
  for (let x = 20; x < w; x += 30) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // Airflow streamlines
  for (let i = 0; i < 6; i += 1) {
    const sy = 32 + i * 22;
    ctx.strokeStyle = stalled && i >= 2 && i <= 4 ? '#B45309' : passed ? '#1D4ED8' : '#64748B';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(14, sy);
    const midLift = i < 3 ? -10 - camber * 1.8 : 6;
    ctx.quadraticCurveTo(w * 0.48, sy + midLift, w - 14, sy + (stalled ? (i % 2 === 0 ? -10 : 12) : 0));
    ctx.stroke();
  }

  // Rotated cambered airfoil
  ctx.save();
  ctx.translate(w * 0.48, h * 0.54);
  ctx.rotate((-aoaDeg * Math.PI) / 180);
  ctx.fillStyle = '#0B1F3A';
  ctx.beginPath();
  ctx.moveTo(-64, 0);
  ctx.quadraticCurveTo(-18, -16 - camber * 2.5, 68, 0);
  ctx.quadraticCurveTo(-18, 9 - camber * 0.8, -64, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#0B1F3A';
  ctx.font = '600 11px Segoe UI, sans-serif';
  ctx.fillText(stalled ? 'FLOW SEPARATION (STALL)' : 'LAMINAR AIRFLOW PROFILE', 12, 16);
}

function drawCircuitCanvas(
  canvas: HTMLCanvasElement,
  input: { supplyVoltageV: number; seriesResistorOhm: number; rTopOhm: number; rBottomOhm: number; becEnabled: boolean },
  res: { ledCurrentMa: number; dividerVoltageV: number; ledSafe: boolean; adcSafe: boolean }
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  ctx.strokeStyle = '#0B1F3A';
  ctx.lineWidth = 2;
  ctx.font = '600 11px Consolas, monospace';

  // Battery block
  ctx.fillStyle = '#0B1F3A';
  ctx.fillRect(18, 46, 74, 72);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('3S LiPo', 28, 76);
  ctx.fillText(`${input.supplyVoltageV.toFixed(1)}V`, 32, 95);

  // Top branch: BEC -> R_LED -> LED
  ctx.strokeStyle = input.becEnabled ? '#1D4ED8' : '#B91C1C';
  ctx.beginPath();
  ctx.moveTo(92, 62);
  ctx.lineTo(132, 62);
  ctx.stroke();

  ctx.fillStyle = input.becEnabled ? '#1D4ED8' : '#B91C1C';
  ctx.fillRect(132, 46, 66, 32);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(input.becEnabled ? '5V BEC' : 'BYPASS', 142, 66);

  ctx.strokeStyle = '#0B1F3A';
  ctx.beginPath();
  ctx.moveTo(198, 62);
  ctx.lineTo(240, 62);
  ctx.stroke();

  ctx.fillStyle = '#F4F7FB';
  ctx.strokeStyle = '#0B1F3A';
  ctx.fillRect(240, 48, 64, 28);
  ctx.strokeRect(240, 48, 64, 28);
  ctx.fillStyle = '#0B1F3A';
  ctx.fillText(`${input.seriesResistorOhm}Ω`, 254, 66);

  // LED indicator
  ctx.beginPath();
  ctx.arc(348, 62, 16, 0, Math.PI * 2);
  ctx.fillStyle = res.ledSafe ? '#0F766E' : '#D97706';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('LED', 337, 66);

  // Bottom branch: Voltage Divider -> MCU ADC
  ctx.strokeStyle = '#0B1F3A';
  ctx.beginPath();
  ctx.moveTo(92, 108);
  ctx.lineTo(148, 108);
  ctx.stroke();

  ctx.fillStyle = '#DBEAFE';
  ctx.fillRect(148, 94, 72, 28);
  ctx.strokeRect(148, 94, 72, 28);
  ctx.fillStyle = '#0B1F3A';
  ctx.fillText(`Rt ${Math.round(input.rTopOhm / 1000)}k`, 158, 112);

  ctx.beginPath();
  ctx.moveTo(220, 108);
  ctx.lineTo(256, 108);
  ctx.stroke();

  ctx.fillStyle = '#DBEAFE';
  ctx.fillRect(256, 94, 72, 28);
  ctx.strokeRect(256, 94, 72, 28);
  ctx.fillStyle = '#0B1F3A';
  ctx.fillText(`Rb ${Math.round(input.rBottomOhm / 1000)}k`, 266, 112);

  ctx.fillStyle = res.adcSafe ? '#0F766E' : '#B91C1C';
  ctx.fillText(`ADC: ${res.dividerVoltageV.toFixed(2)}V`, 334, 112);
  ctx.fillStyle = '#4B617D';
  ctx.fillText('Offline Avionics Schematic (Companion: breadboardsimulator.com)', 18, 154);
}

function drawCgCanvas(
  canvas: HTMLCanvasElement,
  cgM: number,
  safetyFactor: number,
  passed: boolean
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Airframe datum bar (0.10m .. 0.50m)
  const barX = 34;
  const barW = w - 68;
  const mapX = (m: number) => barX + ((Math.min(0.5, Math.max(0.1, m)) - 0.1) / 0.4) * barW;

  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(barX, 54, barW, 24);

  // Safe CG envelope (0.24 - 0.31 m)
  const safeStart = mapX(0.24);
  const safeEnd = mapX(0.31);
  ctx.fillStyle = '#BBF7D0';
  ctx.fillRect(safeStart, 54, safeEnd - safeStart, 24);
  ctx.strokeStyle = '#0F766E';
  ctx.strokeRect(safeStart, 54, safeEnd - safeStart, 24);

  // Actual CG pointer
  const cgX = mapX(cgM);
  ctx.fillStyle = passed ? '#0B1F3A' : '#B45309';
  ctx.beginPath();
  ctx.moveTo(cgX, 42);
  ctx.lineTo(cgX - 8, 28);
  ctx.lineTo(cgX + 8, 28);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#0B1F3A';
  ctx.font = '600 11px Segoe UI, sans-serif';
  ctx.fillText(`CG = ${cgM.toFixed(3)} m (Safe MAC Envelope: 0.240 - 0.310 m)`, barX, 20);

  // Safety factor bar
  const sfRatio = Math.min(1, safetyFactor / 2.5);
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(barX, 118, barW, 18);
  ctx.fillStyle = safetyFactor >= 1.5 ? '#1D4ED8' : '#B91C1C';
  ctx.fillRect(barX, 118, barW * sfRatio, 18);
  ctx.fillStyle = '#0B1F3A';
  ctx.fillText(`Wing Root Spar Safety Factor: ${safetyFactor.toFixed(2)} (Min 1.50)`, barX, 110);
}

function drawPropulsionCanvas(
  canvas: HTMLCanvasElement,
  twr: number,
  enduranceMin: number
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const drawGauge = (y: number, label: string, val: number, target: number, max: number, unit: string) => {
    const x = 28;
    const bw = w - 56;
    ctx.fillStyle = '#0B1F3A';
    ctx.font = '600 12px Segoe UI, sans-serif';
    ctx.fillText(`${label}: ${val} ${unit} (Target >= ${target} ${unit})`, x, y - 8);

    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(x, y, bw, 22);
    ctx.fillStyle = val >= target ? '#1D4ED8' : '#B45309';
    ctx.fillRect(x, y, bw * Math.min(1, val / max), 22);

    const tx = x + bw * (target / max);
    ctx.strokeStyle = '#0B1F3A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tx, y - 4);
    ctx.lineTo(tx, y + 26);
    ctx.stroke();
  };

  drawGauge(44, 'Thrust-to-Weight Ratio', twr, 0.65, 1.2, '');
  drawGauge(114, 'Mission Endurance', enduranceMin, 30, 60, 'min');
}

function drawPidCanvas(canvas: HTMLCanvasElement, curve: number[], passed: boolean): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const padL = 34;
  const padR = 16;
  const padT = 20;
  const padB = 24;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const mapY = (val: number) => padT + plotH * (1 - Math.min(1.5, Math.max(0, val)) / 1.5);

  // Target setpoint (1.0) and overshoot ceiling (1.12)
  ctx.strokeStyle = '#94A3B8';
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(padL, mapY(1.0));
  ctx.lineTo(w - padR, mapY(1.0));
  ctx.stroke();

  ctx.strokeStyle = '#D97706';
  ctx.beginPath();
  ctx.moveTo(padL, mapY(1.12));
  ctx.lineTo(w - padR, mapY(1.12));
  ctx.stroke();
  ctx.setLineDash([]);

  // Response curve
  ctx.strokeStyle = passed ? '#1D4ED8' : '#0B1F3A';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  curve.forEach((val, idx) => {
    const x = padL + (idx / Math.max(1, curve.length - 1)) * plotW;
    const y = mapY(val);
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  ctx.fillStyle = '#0B1F3A';
  ctx.font = '600 11px Segoe UI, sans-serif';
  ctx.fillText('Pitch Step Response (0 - 3.0s) | Dashed: Target 1.0 & 12% Ceiling', padL, 14);
}

function drawCapstoneCanvas(canvas: HTMLCanvasElement, wingspanM: number, passed: boolean): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.54;
  const halfSpanPx = Math.min(175, wingspanM * 44);

  // Wing planform blueprint
  ctx.fillStyle = passed ? '#1D4ED8' : '#0B1F3A';
  ctx.beginPath();
  ctx.moveTo(cx - halfSpanPx, cy + 4);
  ctx.lineTo(cx - 10, cy - 16);
  ctx.lineTo(cx + 10, cy - 16);
  ctx.lineTo(cx + halfSpanPx, cy + 4);
  ctx.lineTo(cx + halfSpanPx - 12, cy + 14);
  ctx.lineTo(cx + 10, cy + 6);
  ctx.lineTo(cx - 10, cy + 6);
  ctx.lineTo(cx - halfSpanPx + 12, cy + 14);
  ctx.closePath();
  ctx.fill();

  // Fuselage & V-tail
  ctx.fillStyle = '#0B1F3A';
  ctx.fillRect(cx - 7, cy - 36, 14, 78);
  ctx.fillRect(cx - 32, cy + 32, 64, 8);

  ctx.fillStyle = '#0B1F3A';
  ctx.font = '600 11px Segoe UI, sans-serif';
  ctx.fillText(`Aether-1 Recovery UAV Blueprint — Wingspan ${wingspanM.toFixed(1)} m`, 14, 18);
}

/* Helpers — Compact DOM Controls */
function createSlider(
  label: string,
  min: number,
  max: number,
  step: number,
  initial: number,
  unit: string,
  onChange: (value: number) => void
): HTMLElement {
  const row = document.createElement('div');
  row.className = 'ae-slider-row';
  const head = document.createElement('div');
  head.className = 'ae-slider-head';
  const span = document.createElement('span');
  span.textContent = label;
  const readout = document.createElement('code');
  readout.textContent = `${initial}${unit ? ` ${unit}` : ''}`;
  head.append(span, readout);

  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(initial);
  input.addEventListener('input', () => {
    const val = Number(input.value);
    readout.textContent = `${val}${unit ? ` ${unit}` : ''}`;
    onChange(val);
  });

  row.append(head, input);
  return row;
}

function createCheckbox(
  label: string,
  initial: boolean,
  onChange: (checked: boolean) => void
): HTMLElement {
  const wrap = document.createElement('label');
  wrap.style.display = 'flex';
  wrap.style.alignItems = 'center';
  wrap.style.gap = '8px';
  wrap.style.fontSize = '0.82rem';
  wrap.style.fontWeight = '600';
  wrap.style.cursor = 'pointer';

  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.checked = initial;
  cb.addEventListener('change', () => onChange(cb.checked));
  wrap.append(cb, document.createTextNode(label));
  return wrap;
}

function createCertifyButton(
  completed: boolean,
  onClick: () => void,
  label = 'Certify Design & Purify Sector'
): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `ae-btn ${completed ? 'ae-btn-unlocked' : 'ae-btn-primary'}`;
  btn.textContent = completed ? 'Sector Restored ✓' : label;
  btn.disabled = completed;
  btn.addEventListener('click', () => {
    btn.disabled = true;
    btn.className = 'ae-btn ae-btn-unlocked';
    btn.textContent = 'Sector Restored ✓';
    onClick();
  });
  return btn;
}

function metricBox(label: string, value: string, note: string): string {
  return `
    <div class="ae-metric-box">
      <div class="ae-metric-label">${escapeHtml(label)}</div>
      <div class="ae-metric-value">${escapeHtml(value)}</div>
      <div style="font-size:0.68rem;color:#4B617D">${escapeHtml(note)}</div>
    </div>
  `;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
