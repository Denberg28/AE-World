import {
  DEFAULT_EQUIPPED_GEAR,
  STARTER_GEAR_IDS,
  computeBuildTier,
  getGearById,
  selectArchetypeForStudentId,
} from '../data/charactersAndGear';
import { PERKS, QUESTS, SECTORS, getPerkById, getQuestById } from '../data/curriculum';
import {
  SAVE_SCHEMA_VERSION,
  type GameState,
  type HeroArchetypeId,
  type HeroModifiers,
  type HeroProfile,
  type QuestDefinition,
  type SectorId,
  type SpecializationTrack,
  type SuitTrim,
  type ToolExportId,
} from '../types/game';

/* Progression — Rank thresholds & validation rules
   Edit XP thresholds here to adjust how quickly students promote across BSAeE ranks. */
export const RANK_THRESHOLDS = [
  { minXp: 0, title: 'Aero Cadet' },
  { minXp: 250, title: 'Junior Aero Analyst' },
  { minXp: 550, title: 'Avionics & Structures Specialist' },
  { minXp: 900, title: 'Flight Systems Engineer' },
  { minXp: 1300, title: 'Lead UAV Architect' },
  { minXp: 1750, title: 'Aeronautical Engineer Hero' },
] as const;

export const STUDENT_ID_REGEX = /^[A-Za-z0-9][A-Za-z0-9\-_]{3,23}$/;

export interface HeroRegistrationInput {
  name: string;
  studentId: string;
  track: SpecializationTrack;
  yearLevel: 1 | 2 | 3 | 4;
  suitTrim: SuitTrim;
  archetypeId?: HeroArchetypeId;
}

export interface ActionOutcome {
  ok: boolean;
  message: string;
  coinsDelta?: number;
  xpDelta?: number;
  sectorRestored?: SectorId;
}

export function createInitialGameState(): GameState {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    hero: null,
    coins: 0,
    xp: 0,
    completedQuestIds: [],
    unlockedPerkIds: [],
    ownedGearIds: [...STARTER_GEAR_IDS],
    equippedGear: { ...DEFAULT_EQUIPPED_GEAR },
    restoredSectorIds: [],
    exportedTools: [],
    heroPos: { x: 7.5, y: 7.5 },
    updatedAt: new Date().toISOString(),
  };
}

export function validateHeroRegistration(
  input: HeroRegistrationInput
): { valid: true; profile: HeroProfile } | { valid: false; error: string } {
  const cleanName = input.name.trim().replace(/\s+/g, ' ');
  const cleanId = input.studentId.trim().toUpperCase();

  if (cleanName.length < 2 || cleanName.length > 32) {
    return { valid: false, error: 'Cadet Name must be between 2 and 32 characters.' };
  }
  if (!STUDENT_ID_REGEX.test(cleanId)) {
    return {
      valid: false,
      error:
        'Student ID must be 4-24 characters using letters, numbers, hyphens, or underscores (e.g. AE-2026-0042).',
    };
  }
  if (![1, 2, 3, 4].includes(input.yearLevel)) {
    return { valid: false, error: 'Year level must be between 1 and 4.' };
  }

  const archetypeId = input.archetypeId ?? selectArchetypeForStudentId(cleanId).id;

  return {
    valid: true,
    profile: {
      name: cleanName,
      studentId: cleanId,
      track: input.track,
      yearLevel: input.yearLevel,
      suitTrim: input.suitTrim,
      archetypeId,
      createdAt: new Date().toISOString(),
    },
  };
}

export function getHeroRank(xp: number): { title: string; nextXp: number | null; progress: number } {
  let currentIndex = 0;
  for (let i = 0; i < RANK_THRESHOLDS.length; i += 1) {
    if (xp >= RANK_THRESHOLDS[i].minXp) {
      currentIndex = i;
    }
  }
  const current = RANK_THRESHOLDS[currentIndex];
  const next = RANK_THRESHOLDS[currentIndex + 1] ?? null;
  if (!next) {
    return { title: current.title, nextXp: null, progress: 1 };
  }
  const span = next.minXp - current.minXp;
  const progress = Math.min(1, Math.max(0, (xp - current.minXp) / span));
  return { title: current.title, nextXp: next.minXp, progress };
}

/* Progression — Combined Rank, Perk & Gear Forge modifiers
   Authoritative derivation of active gameplay stats from unlockedPerkIds + equippedGear. */
export function getHeroModifiers(state: GameState): HeroModifiers {
  const perks = new Set(state.unlockedPerkIds);
  const build = computeBuildTier(state.equippedGear);

  const perkSpeed = perks.has('perk_jet_stride') ? 1.35 : 1.0;
  const perkCoins = perks.has('perk_rapid_kit') ? 1.25 : 1.0;
  const perkXp = perks.has('perk_chief_clearance') ? 1.15 : 1.0;

  return {
    moveSpeedMultiplier: Math.round((perkSpeed + build.speedBonus) * 100) / 100,
    showLabHints: perks.has('perk_telemetry_hud'),
    subMiniCoinMultiplier: Math.round((perkCoins + build.coinBonus) * 100) / 100,
    showCfdDiagnostics: perks.has('perk_cfd_module'),
    hasScoutUav: perks.has('perk_scout_uav'),
    xpMultiplier: Math.round((perkXp + build.xpBonus) * 100) / 100,
    hasChiefClearance: perks.has('perk_chief_clearance') || build.buildStars >= 5,
    gearPower: build.gearPower,
    buildTierName: build.buildTierName,
    buildStars: build.buildStars,
  };
}

export function getWorldRestorationPercent(state: GameState): number {
  return Math.round((state.restoredSectorIds.length / SECTORS.length) * 100);
}

export function isQuestAvailable(state: GameState, quest: QuestDefinition): boolean {
  if (state.completedQuestIds.includes(quest.id)) {
    return false;
  }
  return quest.prerequisiteQuestIds.every((reqId) => state.completedQuestIds.includes(reqId));
}

export function registerHero(
  state: GameState,
  input: HeroRegistrationInput
): { nextState: GameState; outcome: ActionOutcome } {
  const result = validateHeroRegistration(input);
  if (!result.valid) {
    return { nextState: state, outcome: { ok: false, message: result.error } };
  }

  const nextState: GameState = {
    ...createInitialGameState(),
    hero: result.profile,
    coins: 40, // Starter cadet stipend
    updatedAt: new Date().toISOString(),
  };

  return {
    nextState,
    outcome: {
      ok: true,
      message: `Cadet ${result.profile.name} (${result.profile.studentId}) summoned with Ragtag starter kit! +40 AeroCoins.`,
      coinsDelta: 40,
    },
  };
}

/* Progression — Quest completion & world purification
   Idempotent: completing an already completed quest awards zero extra coins or XP. */
export function completeQuest(
  state: GameState,
  questId: string
): { nextState: GameState; outcome: ActionOutcome } {
  const quest = getQuestById(questId);
  if (!quest) {
    return { nextState: state, outcome: { ok: false, message: `Unknown quest: ${questId}` } };
  }
  if (state.completedQuestIds.includes(questId)) {
    return {
      nextState: state,
      outcome: { ok: true, message: `"${quest.title}" is already completed.` },
    };
  }
  const missingPrereqs = quest.prerequisiteQuestIds.filter(
    (req) => !state.completedQuestIds.includes(req)
  );
  if (missingPrereqs.length > 0) {
    return {
      nextState: state,
      outcome: {
        ok: false,
        message: 'Complete prerequisite engineering hubs before launching this quest.',
      },
    };
  }

  const mods = getHeroModifiers(state);
  const coinMultiplier = quest.kind === 'main' ? 1.0 : mods.subMiniCoinMultiplier;
  const coinsAwarded = Math.round(quest.rewardCoins * coinMultiplier);
  const xpAwarded = Math.round(quest.rewardXp * mods.xpMultiplier);

  const restoredSet = new Set<SectorId>(state.restoredSectorIds);
  let sectorRestored: SectorId | undefined;
  if (quest.kind === 'main' && !restoredSet.has(quest.sectorId)) {
    restoredSet.add(quest.sectorId);
    sectorRestored = quest.sectorId;
  }

  const nextState: GameState = {
    ...state,
    coins: state.coins + coinsAwarded,
    xp: state.xp + xpAwarded,
    completedQuestIds: [...state.completedQuestIds, questId],
    restoredSectorIds: Array.from(restoredSet),
    updatedAt: new Date().toISOString(),
  };

  return {
    nextState,
    outcome: {
      ok: true,
      message: `Quest complete: ${quest.title} (+${coinsAwarded} AeroCoins, +${xpAwarded} XP)`,
      coinsDelta: coinsAwarded,
      xpDelta: xpAwarded,
      sectorRestored,
    },
  };
}

export function recordToolExport(
  state: GameState,
  exportId: ToolExportId
): { nextState: GameState; completedMiniQuests: string[]; outcome: ActionOutcome } {
  const exportedSet = new Set<ToolExportId>(state.exportedTools);
  exportedSet.add(exportId);

  let workingState: GameState = {
    ...state,
    exportedTools: Array.from(exportedSet),
    updatedAt: new Date().toISOString(),
  };

  const completedMiniQuests: string[] = [];
  let totalCoins = 0;
  let totalXp = 0;

  for (const quest of QUESTS) {
    if (
      quest.kind === 'mini' &&
      quest.requiredToolExport === exportId &&
      isQuestAvailable(workingState, quest)
    ) {
      const res = completeQuest(workingState, quest.id);
      if (res.outcome.ok) {
        workingState = res.nextState;
        completedMiniQuests.push(quest.id);
        totalCoins += res.outcome.coinsDelta ?? 0;
        totalXp += res.outcome.xpDelta ?? 0;
      }
    }
  }

  const msg =
    completedMiniQuests.length > 0
      ? `Template exported & Mini-Quest completed! (+${totalCoins} AeroCoins, +${totalXp} XP)`
      : 'Companion template exported offline.';

  return {
    nextState: workingState,
    completedMiniQuests,
    outcome: { ok: true, message: msg, coinsDelta: totalCoins, xpDelta: totalXp },
  };
}

export function purchasePerk(
  state: GameState,
  perkId: string
): { nextState: GameState; outcome: ActionOutcome } {
  const perk = getPerkById(perkId);
  if (!perk) {
    return { nextState: state, outcome: { ok: false, message: `Unknown perk: ${perkId}` } };
  }
  if (state.unlockedPerkIds.includes(perkId)) {
    return { nextState: state, outcome: { ok: false, message: `${perk.name} is already unlocked.` } };
  }
  if (state.coins < perk.costCoins) {
    return {
      nextState: state,
      outcome: {
        ok: false,
        message: `Need ${perk.costCoins} AeroCoins (you have ${state.coins}). Complete quests to earn more.`,
      },
    };
  }

  const nextHero =
    perkId === 'perk_chief_clearance' && state.hero
      ? { ...state.hero, suitTrim: 'sky_gold' as SuitTrim }
      : state.hero;

  const nextState: GameState = {
    ...state,
    hero: nextHero,
    coins: state.coins - perk.costCoins,
    unlockedPerkIds: [...state.unlockedPerkIds, perkId],
    updatedAt: new Date().toISOString(),
  };

  return {
    nextState,
    outcome: {
      ok: true,
      message: `Perk unlocked: ${perk.name}!`,
      coinsDelta: -perk.costCoins,
    },
  };
}

/* Progression — Gear Forge (Buy & Equip Ragtag -> Academy -> Vanguard -> Imperial) */
export function purchaseGear(
  state: GameState,
  gearId: string
): { nextState: GameState; outcome: ActionOutcome } {
  const gear = getGearById(gearId);
  if (!gear) {
    return { nextState: state, outcome: { ok: false, message: `Unknown gear item: ${gearId}` } };
  }
  if (state.ownedGearIds.includes(gearId)) {
    return equipGear(state, gearId);
  }
  if (state.coins < gear.costCoins) {
    return {
      nextState: state,
      outcome: {
        ok: false,
        message: `Need ${gear.costCoins} AeroCoins for ${gear.name} (you have ${state.coins}).`,
      },
    };
  }

  const nextOwned = [...state.ownedGearIds, gearId];
  const nextEquipped = { ...state.equippedGear, [gear.slot]: gearId };
  const prevTier = computeBuildTier(state.equippedGear).buildTierName;
  const nextTier = computeBuildTier(nextEquipped).buildTierName;

  const nextState: GameState = {
    ...state,
    coins: state.coins - gear.costCoins,
    ownedGearIds: nextOwned,
    equippedGear: nextEquipped,
    updatedAt: new Date().toISOString(),
  };

  const tierNotice = nextTier !== prevTier ? ` Build ascended to ${nextTier}!` : '';
  return {
    nextState,
    outcome: {
      ok: true,
      message: `Forged & equipped ${gear.name} (${gear.tierLabel} Tier)!${tierNotice}`,
      coinsDelta: -gear.costCoins,
    },
  };
}

export function equipGear(
  state: GameState,
  gearId: string
): { nextState: GameState; outcome: ActionOutcome } {
  const gear = getGearById(gearId);
  if (!gear) {
    return { nextState: state, outcome: { ok: false, message: `Unknown gear item: ${gearId}` } };
  }
  if (!state.ownedGearIds.includes(gearId)) {
    return {
      nextState: state,
      outcome: { ok: false, message: `Forge ${gear.name} first before equipping.` },
    };
  }

  const nextEquipped = { ...state.equippedGear, [gear.slot]: gearId };
  const nextState: GameState = {
    ...state,
    equippedGear: nextEquipped,
    updatedAt: new Date().toISOString(),
  };

  return {
    nextState,
    outcome: { ok: true, message: `Equipped ${gear.name} (${gear.tierLabel}).` },
  };
}

export function getCurriculumSummary(state: GameState) {
  const totalQuests = QUESTS.length;
  const completedCount = state.completedQuestIds.length;
  const mainCompleted = QUESTS.filter(
    (q) => q.kind === 'main' && state.completedQuestIds.includes(q.id)
  ).length;
  const subCompleted = QUESTS.filter(
    (q) => q.kind === 'sub' && state.completedQuestIds.includes(q.id)
  ).length;
  const miniCompleted = QUESTS.filter(
    (q) => q.kind === 'mini' && state.completedQuestIds.includes(q.id)
  ).length;

  return {
    totalQuests,
    completedCount,
    mainCompleted,
    subCompleted,
    miniCompleted,
    perksOwned: state.unlockedPerkIds.length,
    totalPerks: PERKS.length,
    restorationPercent: getWorldRestorationPercent(state),
  };
}
