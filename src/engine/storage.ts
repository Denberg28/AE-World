import {
  DEFAULT_EQUIPPED_GEAR,
  GEAR_CATALOG,
  HERO_ARCHETYPES,
  STARTER_GEAR_IDS,
  getGearById,
  selectArchetypeForStudentId,
} from '../data/charactersAndGear';
import { PERKS, QUESTS, SECTORS } from '../data/curriculum';
import {
  SAVE_SCHEMA_VERSION,
  type EquippedGear,
  type GameState,
  type HeroArchetypeId,
  type SectorId,
  type SpecializationTrack,
  type SuitTrim,
  type ToolExportId,
} from '../types/game';
import { STUDENT_ID_REGEX } from './state';

/* Storage — Offline persistence & backward-compatible v1 hydration
   Uses Electron %APPDATA% IPC when available and falls back to localStorage automatically. */
export const STORAGE_KEY = 'ae_world_save_v1';
export const CORRUPT_BACKUP_KEY = 'ae_world_corrupt_backup';

const VALID_TRACKS = new Set<SpecializationTrack>([
  'aerodynamics',
  'avionics_uav',
  'structures_design',
  'propulsion',
]);
const VALID_TRIMS = new Set<SuitTrim>(['navy_white', 'cobalt_steel', 'sky_gold']);
const VALID_ARCHETYPES = new Set<HeroArchetypeId>(HERO_ARCHETYPES.map((a) => a.id));
const VALID_GEAR_IDS = new Set<string>(GEAR_CATALOG.map((g) => g.id));
const VALID_SECTORS = new Set<SectorId>(SECTORS.map((s) => s.id));
const VALID_QUESTS = new Set<string>(QUESTS.map((q) => q.id));
const VALID_PERKS = new Set<string>(PERKS.map((p) => p.id));
const VALID_EXPORTS = new Set<ToolExportId>([
  'openfoam_airfoil',
  'breadboard_arduino',
  'structures_checklist',
  'propulsion_sheet',
  'betaflight_cli',
  'ardupilot_param',
]);

export interface LoadResult {
  state: GameState | null;
  recoveredFromCorruption: boolean;
  errorMessage?: string;
}

export function validateSaveData(
  raw: unknown
): { ok: true; state: GameState } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Save data must be a JSON object.' };
  }
  const obj = raw as Record<string, unknown>;

  if (obj.schemaVersion !== SAVE_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Unsupported save schema version (${String(obj.schemaVersion)}). Expected ${SAVE_SCHEMA_VERSION}.`,
    };
  }
  if (typeof obj.coins !== 'number' || !Number.isFinite(obj.coins) || obj.coins < 0) {
    return { ok: false, error: 'Invalid AeroCoins value in save data.' };
  }
  if (typeof obj.xp !== 'number' || !Number.isFinite(obj.xp) || obj.xp < 0) {
    return { ok: false, error: 'Invalid XP value in save data.' };
  }

  let validatedHero: GameState['hero'] = null;
  if (obj.hero !== null && obj.hero !== undefined) {
    if (typeof obj.hero !== 'object') {
      return { ok: false, error: 'Invalid Hero profile object.' };
    }
    const h = obj.hero as Record<string, unknown>;
    if (typeof h.name !== 'string' || h.name.trim().length < 2 || h.name.trim().length > 32) {
      return { ok: false, error: 'Invalid Hero name in save.' };
    }
    if (typeof h.studentId !== 'string' || !STUDENT_ID_REGEX.test(h.studentId)) {
      return { ok: false, error: 'Invalid Student ID format in save.' };
    }
    if (typeof h.track !== 'string' || !VALID_TRACKS.has(h.track as SpecializationTrack)) {
      return { ok: false, error: 'Invalid specialization track in save.' };
    }
    if (![1, 2, 3, 4].includes(Number(h.yearLevel))) {
      return { ok: false, error: 'Invalid year level in save.' };
    }
    const suitTrim =
      typeof h.suitTrim === 'string' && VALID_TRIMS.has(h.suitTrim as SuitTrim)
        ? (h.suitTrim as SuitTrim)
        : 'navy_white';

    const cleanStudentId = h.studentId.toUpperCase();
    const archetypeId =
      typeof h.archetypeId === 'string' && VALID_ARCHETYPES.has(h.archetypeId as HeroArchetypeId)
        ? (h.archetypeId as HeroArchetypeId)
        : selectArchetypeForStudentId(cleanStudentId).id;

    validatedHero = {
      name: h.name.trim(),
      studentId: cleanStudentId,
      track: h.track as SpecializationTrack,
      yearLevel: Number(h.yearLevel) as 1 | 2 | 3 | 4,
      suitTrim,
      archetypeId,
      createdAt: typeof h.createdAt === 'string' ? h.createdAt : new Date().toISOString(),
    };
  }

  const completedQuestIds = filterValidArray(obj.completedQuestIds, VALID_QUESTS);
  const unlockedPerkIds = filterValidArray(obj.unlockedPerkIds, VALID_PERKS);
  const restoredSectorIds = filterValidArray(obj.restoredSectorIds, VALID_SECTORS);
  const exportedTools = filterValidArray(obj.exportedTools, VALID_EXPORTS);

  // Hydrate Ragtag starter gear for older v0.1.0 saves lacking ownedGearIds/equippedGear
  const ownedGearSet = new Set<string>([
    ...STARTER_GEAR_IDS,
    ...filterValidArray(obj.ownedGearIds, VALID_GEAR_IDS),
  ]);
  const ownedGearIds = Array.from(ownedGearSet);

  const rawEquipped = (obj.equippedGear ?? {}) as Record<string, unknown>;
  const pickEquipped = (slot: keyof EquippedGear): string => {
    const candidate = rawEquipped[slot];
    if (
      typeof candidate === 'string' &&
      ownedGearSet.has(candidate) &&
      getGearById(candidate)?.slot === slot
    ) {
      return candidate;
    }
    return DEFAULT_EQUIPPED_GEAR[slot];
  };

  const equippedGear: EquippedGear = {
    wings: pickEquipped('wings'),
    headgear: pickEquipped('headgear'),
    attire: pickEquipped('attire'),
    relic: pickEquipped('relic'),
  };

  const rawPos = (obj.heroPos ?? {}) as Record<string, unknown>;
  const x = typeof rawPos.x === 'number' && Number.isFinite(rawPos.x) ? clampCoord(rawPos.x) : 7.5;
  const y = typeof rawPos.y === 'number' && Number.isFinite(rawPos.y) ? clampCoord(rawPos.y) : 7.5;

  return {
    ok: true,
    state: {
      schemaVersion: SAVE_SCHEMA_VERSION,
      hero: validatedHero,
      coins: Math.floor(obj.coins),
      xp: Math.floor(obj.xp),
      completedQuestIds,
      unlockedPerkIds,
      ownedGearIds,
      equippedGear,
      restoredSectorIds,
      exportedTools,
      heroPos: { x, y },
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
    },
  };
}

function filterValidArray<T extends string>(value: unknown, allowSet: Set<T>): T[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const dedup = new Set<T>();
  for (const item of value) {
    if (typeof item === 'string' && allowSet.has(item as T)) {
      dedup.add(item as T);
    }
  }
  return Array.from(dedup);
}

function clampCoord(v: number): number {
  return Math.min(14.5, Math.max(1.5, v));
}

export function serializeSaveData(state: GameState): string {
  return JSON.stringify(state, null, 2);
}

export function parseSaveJson(
  jsonText: string
): { ok: true; state: GameState } | { ok: false; error: string } {
  try {
    const parsed: unknown = JSON.parse(jsonText);
    return validateSaveData(parsed);
  } catch {
    return { ok: false, error: 'Malformed JSON file. Save could not be parsed.' };
  }
}

export async function loadGameState(storage?: Pick<Storage, 'getItem' | 'setItem'>): Promise<LoadResult> {
  let rawText: string | null = null;
  try {
    if (typeof window !== 'undefined' && window.aeDesktop) {
      rawText = await window.aeDesktop.readSave();
    } else {
      const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
      rawText = store ? store.getItem(STORAGE_KEY) : null;
    }
  } catch {
    return { state: null, recoveredFromCorruption: false };
  }

  if (!rawText) {
    return { state: null, recoveredFromCorruption: false };
  }

  const parsed = parseSaveJson(rawText);
  if (!parsed.ok) {
    try {
      const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
      store?.setItem(CORRUPT_BACKUP_KEY, rawText);
    } catch {
      // Ignore secondary storage quota error
    }
    return {
      state: null,
      recoveredFromCorruption: true,
      errorMessage: `Recovered from damaged local save (${parsed.error}). Raw payload backed up locally.`,
    };
  }

  return { state: parsed.state, recoveredFromCorruption: false };
}

export async function saveGameState(
  state: GameState,
  storage?: Pick<Storage, 'setItem'>
): Promise<boolean> {
  const payload = serializeSaveData(state);
  try {
    if (typeof window !== 'undefined' && window.aeDesktop) {
      await window.aeDesktop.writeSave(payload);
      return true;
    }
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!store) {
      return false;
    }
    store.setItem(STORAGE_KEY, payload);
    return true;
  } catch {
    return false;
  }
}

export async function clearGameState(storage?: Pick<Storage, 'removeItem'>): Promise<void> {
  try {
    if (typeof window !== 'undefined' && window.aeDesktop) {
      await window.aeDesktop.clearSave();
      return;
    }
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    store?.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage clear errors
  }
}
