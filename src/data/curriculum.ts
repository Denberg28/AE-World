import type {
  FreewareToolItem,
  PerkDefinition,
  QuestDefinition,
  SectorDefinition,
  SectorId,
} from '../types/game';

/* Curriculum — Sectors aligned to CHED CMO No. 93, s. 2017 (BS Aeronautical Engineering)
   Edit sector metadata here; keep SectorId values stable to preserve existing offline saves. */
export const SECTORS: readonly SectorDefinition[] = [
  {
    id: 'wind_tunnel',
    name: 'Wind Tunnel Annex',
    shortLabel: 'AERO-1',
    chedCourses: ['Aerodynamics 1 & 2', 'Fluid Mechanics', 'Aeronautical Lab 1'],
    corruptedStatus: 'Static Drift turbulence scrambles Pitot-static airflow readings.',
    restoredStatus: 'Laminar flow restored. Subsonic lift/drag telemetry nominal.',
    description:
      'Calibrate subsonic airfoil lift, drag, and angle-of-attack limits to restore aerodynamic testing and OpenFOAM CFD workflows.',
    freewareTools: ['OpenFOAM'],
    padTile: { col: 4, row: 4 },
  },
  {
    id: 'avionics_bench',
    name: 'Avionics & Circuit Bench',
    shortLabel: 'ELEC-2',
    chedCourses: ['Elementary Electrical Engineering (AC/DC)', 'Aircraft Systems'],
    corruptedStatus: 'Unregulated 5V avionics rails and noisy ADC telemetry loops.',
    restoredStatus: 'Clean regulated BEC power bus and calibrated 3.3V sensor divider online.',
    description:
      'Repair DC power regulation, LED status indicators, and sensor voltage dividers for flight controllers using Breadboard Simulator & Arduino IDE workflows.',
    freewareTools: ['Breadboard Simulator', 'Arduino IDE'],
    padTile: { col: 11, row: 4 },
  },
  {
    id: 'airframe_hangar',
    name: 'Airframe & Hangar Bay',
    shortLabel: 'STRC-3',
    chedCourses: ['Aircraft Structures 1 & 2', 'Aircraft Materials, Construction & Repair'],
    corruptedStatus: 'Wing spar fatigue and aft Center-of-Gravity shift ground the fleet.',
    restoredStatus: 'CG balanced inside envelope; spar safety factor verified >= 1.5.',
    description:
      'Balance payload mass, battery CG station, and bank-angle load factors (V-n envelope) to certify the recovery airframe.',
    freewareTools: ['FreeCAD'],
    padTile: { col: 4, row: 8 },
  },
  {
    id: 'propulsion_cell',
    name: 'Propulsion Test Cell',
    shortLabel: 'PROP-4',
    chedCourses: ['Thermodynamics', 'Powerplant 1 & 2', 'Basic Helicopter & Propeller Design'],
    corruptedStatus: 'Low thrust-to-weight margin and rapid pack discharge detected.',
    restoredStatus: 'Propulsion bay online. Climb thrust and mission endurance certified.',
    description:
      'Optimize thrust-to-weight ratio, propeller efficiency, and battery/fuel endurance to power long-range atmospheric recovery flights.',
    freewareTools: ['OpenFOAM', 'QBlade / Prop Calc'],
    padTile: { col: 11, row: 8 },
  },
  {
    id: 'uav_ops',
    name: 'UAV Flight Ops Pad',
    shortLabel: 'UAS-5',
    chedCourses: ['Unmanned Aerial System Design', 'Aeronautical Lab 2'],
    corruptedStatus: 'Oscillating pitch PID loop and disabled Return-to-Launch failsafe.',
    restoredStatus: 'Damped PID flight controller and verified RTL failsafe active.',
    description:
      'Tune PID control gains, eliminate control overshoot, and arm safe Return-to-Home watchdogs for Betaflight and ArduPilot platforms.',
    freewareTools: ['Betaflight', 'ArduPilot'],
    padTile: { col: 4, row: 12 },
  },
  {
    id: 'sky_spire',
    name: 'Sky Spire Control Tower',
    shortLabel: 'DSGN-6',
    chedCourses: [
      'Aircraft Design 1 & 2',
      'Civil Air Laws (PD 1570 / CAAP PCAR)',
      'Reliability Engineering',
    ],
    corruptedStatus: 'Master atmospheric beacon offline. Restore all 5 engineering hubs first.',
    restoredStatus: 'Aether-1 Recovery UAV airborne! Aethelgard skies purified.',
    description:
      'Integrate aerodynamics, avionics, structures, propulsion, and CAAP/PD 1570 compliance to launch the Aether-1 Recovery UAV and heal the sky.',
    freewareTools: ['ArduPilot', 'OpenFOAM', 'Arduino IDE'],
    padTile: { col: 11, row: 12 },
  },
] as const;

/* Curriculum — Quests (6 Main, 6 Subquests, 6 Mini-Quests)
   Keep quest IDs immutable so saved player progression remains compatible across updates. */
export const QUESTS: readonly QuestDefinition[] = [
  /* Sector 1: Wind Tunnel Annex */
  {
    id: 'main_wind_tunnel',
    sectorId: 'wind_tunnel',
    kind: 'main',
    title: 'Reclaim the Laminar Flow',
    chedTag: 'CMO 93 • Aerodynamics 1',
    summary: 'Stabilize the corrupted Wind Tunnel Annex by configuring a subsonic wing profile.',
    objective:
      'In the Aerodynamics Lab, achieve Lift >= 110 N, L/D >= 11.0, and zero stall margin violation.',
    rewardCoins: 100,
    rewardXp: 150,
    prerequisiteQuestIds: [],
    labSectorId: 'wind_tunnel',
  },
  {
    id: 'sub_wind_tunnel',
    sectorId: 'wind_tunnel',
    kind: 'sub',
    title: 'Compressibility & Mach Check',
    chedTag: 'CMO 93 • Aerodynamics 2',
    summary: 'Verify subsonic compressibility limits before scaling the recovery glider speed.',
    objective: 'Solve the critical Mach & incompressible flow assumption check.',
    rewardCoins: 60,
    rewardXp: 90,
    prerequisiteQuestIds: ['main_wind_tunnel'],
    subquestChallenge: {
      prompt:
        'A recovery UAV cruises at 102 m/s at sea level (speed of sound a = 340 m/s). What is its Mach number, and is incompressible flow still a valid approximation?',
      formulaHint: 'M = V / a; incompressible approximation holds below M = 0.30.',
      options: [
        { id: 'a', label: 'M = 0.30 — At the threshold where compressibility effects begin to matter.' },
        { id: 'b', label: 'M = 0.85 — Deep transonic regime with shock-induced drag rise.' },
        { id: 'c', label: 'M = 0.12 — Supersonic expansion waves dominate.' },
      ],
      correctOptionId: 'a',
      explanation:
        'M = 102 / 340 = 0.30. Below Mach 0.3, air density changes are under ~5%, marking the classical incompressible aerodynamics boundary.',
    },
  },
  {
    id: 'mini_wind_tunnel',
    sectorId: 'wind_tunnel',
    kind: 'mini',
    title: 'OpenFOAM CFD Case Dispatch',
    chedTag: 'Rapid Prototyping • OpenFOAM',
    summary: 'Generate a clean starter OpenFOAM velocity & mesh boundary deck for external CFD testing.',
    objective: 'Export the OpenFOAM Airfoil Case Template from the Toolkit or Wind Tunnel panel.',
    rewardCoins: 45,
    rewardXp: 60,
    prerequisiteQuestIds: [],
    requiredToolExport: 'openfoam_airfoil',
  },

  /* Sector 2: Avionics & Circuit Bench */
  {
    id: 'main_avionics_bench',
    sectorId: 'avionics_bench',
    kind: 'main',
    title: 'Stabilize the Avionics Bus',
    chedTag: 'CMO 93 • Elementary EE & Aircraft Systems',
    summary: 'Restore safe sensor voltage scaling and LED telemetry diagnostics on the bench.',
    objective:
      'In the Avionics Lab, regulate LED current (10-20 mA), keep ADC divider in 2.6-3.2 V, and enable 5V BEC protection.',
    rewardCoins: 110,
    rewardXp: 150,
    prerequisiteQuestIds: [],
    labSectorId: 'avionics_bench',
  },
  {
    id: 'sub_avionics_bench',
    sectorId: 'avionics_bench',
    kind: 'sub',
    title: 'LiPo Telemetry Bus Isolation',
    chedTag: 'CMO 93 • Aircraft Electrical Systems',
    summary: 'Diagnose why a 3S LiPo flight battery (12.6 V) burned an unprotected 3.3 V MCU ADC pin.',
    objective: 'Choose the correct voltage divider ratio to measure a 12.6 V 3S pack safely on a 3.3 V ADC.',
    rewardCoins: 65,
    rewardXp: 95,
    prerequisiteQuestIds: ['main_avionics_bench'],
    subquestChallenge: {
      prompt:
        'You need to read a fully charged 3S LiPo battery (12.6 V) using a 3.3 V microcontroller ADC pin. Which R_top / R_bottom resistor pair keeps V_out safely below 3.3 V with margin?',
      formulaHint: 'V_out = V_in * (R_bottom / (R_top + R_bottom)).',
      options: [
        { id: 'a', label: 'R_top = 10 kOhm, R_bottom = 10 kOhm (V_out = 6.30 V)' },
        { id: 'b', label: 'R_top = 33 kOhm, R_bottom = 10 kOhm (V_out = 2.93 V)' },
        { id: 'c', label: 'R_top = 1 kOhm, R_bottom = 10 kOhm (V_out = 11.45 V)' },
      ],
      correctOptionId: 'b',
      explanation:
        '12.6 * (10 / 43) = 2.93 V, safely below the 3.3 V ADC ceiling while preserving resolution across the battery discharge curve.',
    },
  },
  {
    id: 'mini_avionics_bench',
    sectorId: 'avionics_bench',
    kind: 'mini',
    title: 'Breadboard & Arduino Sensor Drill',
    chedTag: 'Rapid Prototyping • Breadboard + Arduino IDE',
    summary: 'Export the Arduino Pitot/Baro telemetry starter sketch & Breadboard Simulator lab sheet.',
    objective: 'Export the Arduino + Breadboard Pack from the Toolkit or Avionics panel.',
    rewardCoins: 50,
    rewardXp: 65,
    prerequisiteQuestIds: [],
    requiredToolExport: 'breadboard_arduino',
  },

  /* Sector 3: Airframe & Hangar Bay */
  {
    id: 'main_airframe_hangar',
    sectorId: 'airframe_hangar',
    kind: 'main',
    title: 'Certify the Wing Spar & CG',
    chedTag: 'CMO 93 • Aircraft Structures 1 & 2',
    summary: 'Rebalance the recovery airframe CG and verify spar margin under coordinated turn loads.',
    objective:
      'In the Structures Lab, place CG within 0.24-0.31 m and achieve structural Safety Factor >= 1.50.',
    rewardCoins: 120,
    rewardXp: 165,
    prerequisiteQuestIds: [],
    labSectorId: 'airframe_hangar',
  },
  {
    id: 'sub_airframe_hangar',
    sectorId: 'airframe_hangar',
    kind: 'sub',
    title: 'V-n Envelope Load Factor',
    chedTag: 'CMO 93 • Structural Loading Conditions',
    summary: 'Calculate wing load factor during a steep level 60-degree coordinated turn.',
    objective: 'Determine the load factor n and stall speed impact in a 60-degree level bank.',
    rewardCoins: 70,
    rewardXp: 100,
    prerequisiteQuestIds: ['main_airframe_hangar'],
    subquestChallenge: {
      prompt:
        'During an obstacle-avoidance maneuver, the recovery aircraft holds a level 60-degree banked turn. What is the load factor n = 1 / cos(phi), and what happens to stall speed?',
      formulaHint: 'n = 1 / cos(60 deg); V_stall_turn = V_stall * sqrt(n).',
      options: [
        { id: 'a', label: 'n = 2.0 g; stall speed increases by sqrt(2) (~1.41x).' },
        { id: 'b', label: 'n = 1.0 g; stall speed remains unchanged.' },
        { id: 'c', label: 'n = 0.5 g; stall speed decreases by half.' },
      ],
      correctOptionId: 'a',
      explanation:
        'cos(60 deg) = 0.5 so n = 2.0 g. Wings must carry twice the weight, raising stall speed by sqrt(2) = 1.414x.',
    },
  },
  {
    id: 'mini_airframe_hangar',
    sectorId: 'airframe_hangar',
    kind: 'mini',
    title: 'Composite Airframe Inspection Card',
    chedTag: 'Rapid Prototyping • Materials & Repair',
    summary: 'Produce an offline rapid-prototyping airframe weight-and-balance & spar inspection sheet.',
    objective: 'Export the Structural Inspection & FreeCAD Sizing Sheet.',
    rewardCoins: 45,
    rewardXp: 65,
    prerequisiteQuestIds: [],
    requiredToolExport: 'structures_checklist',
  },

  /* Sector 4: Propulsion Test Cell */
  {
    id: 'main_propulsion_cell',
    sectorId: 'propulsion_cell',
    kind: 'main',
    title: 'Ignite the Propulsion Bay',
    chedTag: 'CMO 93 • Powerplant & Propeller Design',
    summary: 'Size the electric-propeller drive for reliable climb thrust and recovery endurance.',
    objective:
      'In the Propulsion Lab, achieve Thrust-to-Weight >= 0.65 and Cruise Endurance >= 30 min.',
    rewardCoins: 120,
    rewardXp: 170,
    prerequisiteQuestIds: [],
    labSectorId: 'propulsion_cell',
  },
  {
    id: 'sub_propulsion_cell',
    sectorId: 'propulsion_cell',
    kind: 'sub',
    title: 'Rotor Disk Loading & Hover Power',
    chedTag: 'CMO 93 • Basic Helicopter & Propeller Design',
    summary: 'Compare rotor diameter impact on hover power for VTOL rescue drones.',
    objective: 'Apply momentum theory to explain how larger rotor disk area affects induced hover power.',
    rewardCoins: 70,
    rewardXp: 100,
    prerequisiteQuestIds: ['main_propulsion_cell'],
    subquestChallenge: {
      prompt:
        'For a fixed UAV hover weight T, momentum theory gives induced power P_i = T^(3/2) / sqrt(2 * rho * A). How does doubling the rotor disk area A affect induced hover power?',
      formulaHint: 'Disk loading DL = T / A; lower DL reduces induced velocity.',
      options: [
        { id: 'a', label: 'Induced hover power drops by ~29% (factor of 1 / sqrt(2)) because disk loading is lower.' },
        { id: 'b', label: 'Induced hover power doubles because larger blades push more air.' },
        { id: 'c', label: 'Induced hover power is independent of rotor disk area.' },
      ],
      correctOptionId: 'a',
      explanation:
        'Larger swept disk area lowers disk loading (T/A), accelerating a larger air mass more gently and reducing induced power by 1/sqrt(2).',
    },
  },
  {
    id: 'mini_propulsion_cell',
    sectorId: 'propulsion_cell',
    kind: 'mini',
    title: 'Propulsion & Battery Sizing Export',
    chedTag: 'Rapid Prototyping • Powerplant Sizing',
    summary: 'Export a propulsion thrust, C-rate, and propeller match table for bench testing.',
    objective: 'Export the Propulsion Bench Sizing Sheet.',
    rewardCoins: 50,
    rewardXp: 65,
    prerequisiteQuestIds: [],
    requiredToolExport: 'propulsion_sheet',
  },

  /* Sector 5: UAV Flight Ops Pad */
  {
    id: 'main_uav_ops',
    sectorId: 'uav_ops',
    kind: 'main',
    title: 'Tame the Unstable Autopilot',
    chedTag: 'CMO 93 • Unmanned Aerial System Design',
    summary: 'Tune PID flight control gains and arm Return-to-Home failsafes to stabilize UAV Ops.',
    objective:
      'In the UAV PID Lab, achieve Overshoot <= 12%, Settling Time <= 1.6 s, and enable RTL Failsafe >= 25% battery.',
    rewardCoins: 140,
    rewardXp: 190,
    prerequisiteQuestIds: [],
    labSectorId: 'uav_ops',
  },
  {
    id: 'sub_uav_ops',
    sectorId: 'uav_ops',
    kind: 'sub',
    title: 'Failsafe & Control Authority Drill',
    chedTag: 'CMO 93 • UAS Safety & Control',
    summary: 'Define safe downstream watchdog behavior when RC link drops during autonomous flight.',
    objective: 'Select the safest flight-controller failsafe architecture for RC link loss.',
    rewardCoins: 75,
    rewardXp: 110,
    prerequisiteQuestIds: ['main_uav_ops'],
    subquestChallenge: {
      prompt:
        'During an autonomous survey flight, the ground station loses RC telemetry for 3 seconds. What must the onboard flight controller watchdog do?',
      formulaHint: 'Failsafe watchdogs belong onboard the flight controller, not only on the ground PC.',
      options: [
        { id: 'a', label: 'Hold the last received throttle command indefinitely until the PC reconnects.' },
        { id: 'b', label: 'Trigger onboard failsafe (RTL or controlled land/disarm per mission profile) and require explicit re-arm/takeover upon link return.' },
        { id: 'c', label: 'Automatically re-arm motors at 100% throttle to climb out of radio shadow.' },
      ],
      correctOptionId: 'b',
      explanation:
        'Downstream onboard watchdogs guarantee deterministic safe-state entry on link loss, and reconnecting must never blindly replay stale commands.',
    },
  },
  {
    id: 'mini_uav_ops',
    sectorId: 'uav_ops',
    kind: 'mini',
    title: 'Betaflight & ArduPilot Config Export',
    chedTag: 'Rapid Prototyping • Betaflight & ArduPilot',
    summary: 'Generate starter Betaflight CLI and ArduPilot .param templates with bench safety checklists.',
    objective: 'Export either the Betaflight CLI or ArduPilot .param starter template.',
    rewardCoins: 60,
    rewardXp: 80,
    prerequisiteQuestIds: [],
    requiredToolExport: 'ardupilot_param',
  },

  /* Sector 6: Sky Spire Control Tower (Capstone) */
  {
    id: 'main_sky_spire',
    sectorId: 'sky_spire',
    kind: 'main',
    title: 'Launch Aether-1: Heal the Sky',
    chedTag: 'CMO 93 • Aircraft Design 1 & 2 Capstone',
    summary: 'Combine all restored disciplines to launch the Aether-1 Recovery UAV and clear the Static Drift.',
    objective:
      'Restore all 5 engineering hubs first, then pass the Capstone Design & CAAP Compliance Launch Lab.',
    rewardCoins: 250,
    rewardXp: 320,
    prerequisiteQuestIds: [
      'main_wind_tunnel',
      'main_avionics_bench',
      'main_airframe_hangar',
      'main_propulsion_cell',
      'main_uav_ops',
    ],
    labSectorId: 'sky_spire',
  },
  {
    id: 'sub_sky_spire',
    sectorId: 'sky_spire',
    kind: 'sub',
    title: 'PD 1570 & Airworthiness Law Check',
    chedTag: 'CMO 93 • Civil Air Laws & Ethics',
    summary: 'Verify Philippine aeronautical engineering statutory practice and reliability accountability.',
    objective: 'Identify the statute governing the practice of Aeronautical Engineering in the Philippines.',
    rewardCoins: 85,
    rewardXp: 120,
    prerequisiteQuestIds: ['main_sky_spire'],
    subquestChallenge: {
      prompt:
        'Which Philippine law governs the regulation and professional practice of Aeronautical Engineering (alongside CAAP PCAR civil aviation regulations)?',
      formulaHint: 'Reviewed under PRC Board of Aeronautical Engineering Laws & Ethics.',
      options: [
        { id: 'a', label: 'Presidential Decree No. 1570 (Philippine Aeronautical Engineering Decree)' },
        { id: 'b', label: 'Republic Act No. 10912 only (general CPD act)' },
        { id: 'c', label: 'Maritime Safety Code of 1974' },
      ],
      correctOptionId: 'a',
      explanation:
        'P.D. No. 1570 (Philippine Aeronautical Engineering Decree) establishes the scope, licensure, and ethical responsibility of Registered Aeronautical Engineers.',
    },
  },
  {
    id: 'mini_sky_spire',
    sectorId: 'sky_spire',
    kind: 'mini',
    title: 'Betaflight Rapid-Proto CLI Backup',
    chedTag: 'Rapid Prototyping • Flight Ops Backup',
    summary: 'Archive a verified Betaflight CLI safety preset to pair with the Aether-1 mission dossier.',
    objective: 'Export the Betaflight CLI Starter Config from the Toolkit.',
    rewardCoins: 60,
    rewardXp: 80,
    prerequisiteQuestIds: [],
    requiredToolExport: 'betaflight_cli',
  },
] as const;

/* Curriculum — Perks Shop (Purchased with AeroCoins)
   Edit costCoins or descriptions here; keep perk IDs stable for save compatibility. */
export const PERKS: readonly PerkDefinition[] = [
  {
    id: 'perk_jet_stride',
    name: 'Jet-Assisted Stride',
    costCoins: 80,
    category: 'mobility',
    description: 'Micro-ducted exosuit thrusters accelerate campus transit between laboratories.',
    effectSummary: '+35% Hero movement speed across the 2.5D overworld.',
  },
  {
    id: 'perk_telemetry_hud',
    name: 'Telemetry HUD Scanner',
    costCoins: 100,
    category: 'telemetry',
    description: 'Overlays live CHED engineering formulas and green target bands in every Lab.',
    effectSummary: 'Unlocks engineering formula hints & pass target callouts inside all 6 Labs.',
  },
  {
    id: 'perk_rapid_kit',
    name: 'Rapid Prototyping Kit',
    costCoins: 140,
    category: 'economy',
    description: 'Modular fasteners, spare ESCs, and calibrated calipers speed up field validation.',
    effectSummary: '+25% AeroCoins earned from Subquests and Mini-Quests.',
  },
  {
    id: 'perk_cfd_module',
    name: 'Wind-Tunnel CFD Module',
    costCoins: 160,
    category: 'telemetry',
    description: 'Adds real-time Reynolds number and Mach regime telemetry to the Aerodynamics Lab.',
    effectSummary: 'Unlocks live Reynolds & Mach diagnostics in the Wind Tunnel Workbench.',
  },
  {
    id: 'perk_scout_uav',
    name: 'Autonomous Scout UAV',
    costCoins: 220,
    category: 'companion',
    description: 'Deploys a miniature quadrotor wingman programmed with your tuned PID profile.',
    effectSummary: 'Spawns an animated companion UAV orbiting your Hero in the 2.5D world.',
  },
  {
    id: 'perk_chief_clearance',
    name: 'Chief Aero Engineer Clearance',
    costCoins: 300,
    category: 'economy',
    description: 'Grants senior recovery badge trim and accelerated engineering rank mastery.',
    effectSummary: '+15% XP gain on all future quests and Gold-Trimmed Hero livery.',
  },
] as const;

/* Ecosystem — Freeware Companion Tools
   All external URLs must match electron/main.cjs ALLOWED_EXTERNAL_HOSTS. */
export const FREEWARE_TOOLS: readonly FreewareToolItem[] = [
  {
    id: 'tool_breadboard',
    name: 'Breadboard Simulator',
    category: 'Electronics & Avionics Circuits',
    url: 'https://breadboardsimulator.com/',
    chedAlignment: 'Elementary Electrical Engineering (AC/DC), Aircraft Systems',
    offlineNote:
      'Use our built-in offline Avionics Lab anytime; launch breadboardsimulator.com when online for full breadboard wiring.',
    exportId: 'breadboard_arduino',
    exportLabel: 'Export Breadboard Lab + Arduino .ino',
  },
  {
    id: 'tool_openfoam',
    name: 'OpenFOAM',
    category: 'Computational Fluid Dynamics (CFD)',
    url: 'https://www.openfoam.com/',
    chedAlignment: 'Aerodynamics 1 & 2, Aeronautical Laboratory 1',
    offlineNote:
      'Free open-source CFD suite. Export our starter blockMeshDict/U template offline and run in OpenFOAM on Windows WSL2.',
    exportId: 'openfoam_airfoil',
    exportLabel: 'Export OpenFOAM Case Template',
  },
  {
    id: 'tool_betaflight',
    name: 'Betaflight Configurator',
    category: 'Multirotor Flight Controller & PID',
    url: 'https://betaflight.com/',
    chedAlignment: 'Unmanned Aerial System Design, Rapid Prototyping',
    offlineNote:
      'Free flight controller firmware & configurator. Export a safe bench-test CLI starter block offline.',
    exportId: 'betaflight_cli',
    exportLabel: 'Export Betaflight CLI Starter',
  },
  {
    id: 'tool_ardupilot',
    name: 'ArduPilot & Mission Planner',
    category: 'Autonomous UAV & Failsafe Control',
    url: 'https://ardupilot.org/',
    chedAlignment: 'Unmanned Aerial System Design, Aircraft Design 2',
    offlineNote:
      'Open-source autopilot with SITL simulator. Export our starter .param file with RTL failsafe thresholds.',
    exportId: 'ardupilot_param',
    exportLabel: 'Export ArduPilot .param File',
  },
  {
    id: 'tool_arduino',
    name: 'Arduino IDE',
    category: 'Embedded Avionics & Sensors',
    url: 'https://www.arduino.cc/',
    chedAlignment: 'Computer Programming, Aircraft Systems & Telemetry',
    offlineNote:
      'Free embedded C++ IDE. Export our Pitot-static & barometric altitude telemetry .ino sketch offline.',
    exportId: 'breadboard_arduino',
    exportLabel: 'Export Arduino Telemetry .ino',
  },
  {
    id: 'tool_freecad',
    name: 'FreeCAD',
    category: '3D CAD & Rapid Prototyping Airframes',
    url: 'https://www.freecad.org/',
    chedAlignment: 'CADD 1 & 2, Aircraft Structures & Design',
    offlineNote:
      'Free parametric 3D CAD tool. Export our Airframe Weight/CG & Spar Inspection specification sheet.',
    exportId: 'structures_checklist',
    exportLabel: 'Export Airframe Sizing & CAD Sheet',
  },
] as const;

export function getSectorById(id: SectorId): SectorDefinition {
  const found = SECTORS.find((sector) => sector.id === id);
  if (!found) {
    throw new Error(`Unknown sector id: ${id}`);
  }
  return found;
}

export function getQuestById(id: string): QuestDefinition | undefined {
  return QUESTS.find((quest) => quest.id === id);
}

export function getPerkById(id: string): PerkDefinition | undefined {
  return PERKS.find((perk) => perk.id === id);
}
