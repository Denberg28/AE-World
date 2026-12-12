/* Schema — Authoritative Game & Persistence Types
   Keep SAVE_SCHEMA_VERSION = 1 backward-compatible by hydrating new optional fields in storage.ts. */
export const SAVE_SCHEMA_VERSION = 1;

export type SpecializationTrack =
  | 'aerodynamics'
  | 'avionics_uav'
  | 'structures_design'
  | 'propulsion';

export type SuitTrim = 'navy_white' | 'cobalt_steel' | 'sky_gold';

export type HeroArchetypeId =
  | 'zephyr_glider'
  | 'volt_savant'
  | 'aegis_warden'
  | 'nova_ace'
  | 'aether_tactician'
  | 'celestia_architect';

export type GearSlot = 'wings' | 'headgear' | 'attire' | 'relic';

export type GearTier = 1 | 2 | 3 | 4;

export type SectorId =
  | 'wind_tunnel'
  | 'avionics_bench'
  | 'airframe_hangar'
  | 'propulsion_cell'
  | 'uav_ops'
  | 'sky_spire';

export type QuestKind = 'main' | 'sub' | 'mini';

export type ToolExportId =
  | 'openfoam_airfoil'
  | 'breadboard_arduino'
  | 'structures_checklist'
  | 'propulsion_sheet'
  | 'betaflight_cli'
  | 'ardupilot_param';

export interface HeroArchetype {
  id: HeroArchetypeId;
  title: string;
  resonanceElement: string;
  recommendedTrack: SpecializationTrack;
  starRating: 4 | 5;
  hairColor: string;
  accentColor: string;
  cloakColor: string;
  motto: string;
  lore: string;
  passiveBonusLabel: string;
}

export interface GearItem {
  id: string;
  slot: GearSlot;
  tier: GearTier;
  tierLabel: 'Ragtag' | 'Academy' | 'Vanguard' | 'Imperial';
  name: string;
  costCoins: number;
  powerScore: number;
  speedBonus: number;
  coinBonus: number;
  xpBonus: number;
  description: string;
  visualTag: string;
}

export interface EquippedGear {
  wings: string;
  headgear: string;
  attire: string;
  relic: string;
}

export interface HeroProfile {
  name: string;
  studentId: string;
  track: SpecializationTrack;
  yearLevel: 1 | 2 | 3 | 4;
  suitTrim: SuitTrim;
  archetypeId: HeroArchetypeId;
  createdAt: string;
}

export interface SectorDefinition {
  id: SectorId;
  name: string;
  shortLabel: string;
  chedCourses: string[];
  corruptedStatus: string;
  restoredStatus: string;
  description: string;
  freewareTools: string[];
  /** Grid coordinates (col, row) of the walkable interaction pad in front of the building. */
  padTile: { col: number; row: number };
}

export interface SubquestChallenge {
  prompt: string;
  formulaHint: string;
  options: { id: string; label: string }[];
  correctOptionId: string;
  explanation: string;
}

export interface QuestDefinition {
  id: string;
  sectorId: SectorId;
  kind: QuestKind;
  title: string;
  chedTag: string;
  summary: string;
  objective: string;
  rewardCoins: number;
  rewardXp: number;
  prerequisiteQuestIds: string[];
  labSectorId?: SectorId;
  subquestChallenge?: SubquestChallenge;
  requiredToolExport?: ToolExportId;
}

export interface PerkDefinition {
  id: string;
  name: string;
  costCoins: number;
  category: 'mobility' | 'telemetry' | 'economy' | 'companion';
  description: string;
  effectSummary: string;
}

export interface FreewareToolItem {
  id: string;
  name: string;
  category: string;
  url: string;
  chedAlignment: string;
  offlineNote: string;
  exportId?: ToolExportId;
  exportLabel?: string;
}

export interface GameState {
  schemaVersion: number;
  hero: HeroProfile | null;
  coins: number;
  xp: number;
  completedQuestIds: string[];
  unlockedPerkIds: string[];
  ownedGearIds: string[];
  equippedGear: EquippedGear;
  restoredSectorIds: SectorId[];
  exportedTools: ToolExportId[];
  heroPos: { x: number; y: number };
  updatedAt: string;
}

export interface HeroModifiers {
  moveSpeedMultiplier: number;
  showLabHints: boolean;
  subMiniCoinMultiplier: number;
  showCfdDiagnostics: boolean;
  hasScoutUav: boolean;
  xpMultiplier: number;
  hasChiefClearance: boolean;
  gearPower: number;
  buildTierName: string;
  buildStars: number;
}

/* Labs — Input & Result Contracts (SI units throughout) */
export interface AeroLabInput {
  airspeedMs: number;
  angleOfAttackDeg: number;
  wingAreaM2: number;
  camberPercent: number;
  altitudeM: number;
}

export interface AeroLabResult {
  airDensityKgM3: number;
  cl: number;
  cd: number;
  liftN: number;
  dragN: number;
  liftToDrag: number;
  reynoldsNumber: number;
  machNumber: number;
  isStalled: boolean;
  passed: boolean;
  feedback: string;
}

export interface CircuitLabInput {
  supplyVoltageV: number;
  seriesResistorOhm: number;
  rTopOhm: number;
  rBottomOhm: number;
  becEnabled: boolean;
}

export interface CircuitLabResult {
  ledCurrentMa: number;
  dividerVoltageV: number;
  powerMw: number;
  ledSafe: boolean;
  adcSafe: boolean;
  passed: boolean;
  feedback: string;
}

export interface StructuresLabInput {
  payloadMassKg: number;
  batteryStationM: number;
  bankAngleDeg: number;
  wingRootThicknessMm: number;
}

export interface StructuresLabResult {
  totalMassKg: number;
  cgStationM: number;
  loadFactorG: number;
  bendingStressMpa: number;
  safetyFactor: number;
  cgInEnvelope: boolean;
  passed: boolean;
  feedback: string;
}

export interface PropulsionLabInput {
  motorThrustN: number;
  propEfficiency: number;
  batteryWh: number;
  cruisePowerW: number;
  aircraftMassKg: number;
}

export interface PropulsionLabResult {
  thrustToWeight: number;
  effectiveThrustN: number;
  enduranceMin: number;
  passed: boolean;
  feedback: string;
}

export interface UavPidInput {
  kp: number;
  ki: number;
  kd: number;
  failsafeEnabled: boolean;
  rthBatteryPercent: number;
}

export interface UavPidResult {
  dampingRatio: number;
  overshootPercent: number;
  settlingTimeSec: number;
  steadyStateError: number;
  responseCurve: number[];
  passed: boolean;
  feedback: string;
}

export interface CapstoneInput {
  wingspanM: number;
  cruiseSpeedMs: number;
  totalMassKg: number;
  mtbfHours: number;
  caapCompliant: boolean;
}

export interface CapstoneResult {
  wingAreaM2: number;
  wingLoadingNM2: number;
  rangeKm: number;
  missionReliabilityPercent: number;
  passed: boolean;
  feedback: string;
}

export interface DesktopBridge {
  readSave: () => Promise<string | null>;
  writeSave: (payload: string) => Promise<boolean>;
  clearSave: () => Promise<boolean>;
  openExternal: (url: string) => Promise<boolean>;
}

declare global {
  interface Window {
    aeDesktop?: DesktopBridge;
  }
}
