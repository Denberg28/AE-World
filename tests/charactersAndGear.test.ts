import { describe, expect, it } from 'vitest';
import {
  DEFAULT_EQUIPPED_GEAR,
  HERO_ARCHETYPES,
  computeBuildTier,
  rollRandomArchetype,
  selectArchetypeForStudentId,
} from '../src/data/charactersAndGear';
import {
  createInitialGameState,
  equipGear,
  getHeroModifiers,
  purchaseGear,
  registerHero,
} from '../src/engine/state';
import { parseSaveJson } from '../src/engine/storage';

describe('charactersAndGear — Random/ID Hero Selector & Ragtag-to-Imperial Gear Forge', () => {
  it('deterministically summons a valid Hero Archetype for any Student ID and rolls random heroes', () => {
    const a1 = selectArchetypeForStudentId('AE-2026-0042');
    const a2 = selectArchetypeForStudentId('ae-2026-0042');
    expect(a1.id).toBe(a2.id);
    expect(HERO_ARCHETYPES.map((a) => a.id)).toContain(a1.id);

    const rolled = rollRandomArchetype(a1.id, () => 0.4);
    expect(rolled.id).not.toBe(a1.id);
    expect(HERO_ARCHETYPES.map((a) => a.id)).toContain(rolled.id);
  });

  it('starts new cadets with Tier I Ragtag gear and ascends through Academy/Vanguard to Imperial Build', () => {
    const { nextState: initial } = registerHero(createInitialGameState(), {
      name: 'Engr. Aether',
      studentId: 'AE-2026-9001',
      track: 'aerodynamics',
      yearLevel: 3,
      suitTrim: 'navy_white',
      archetypeId: 'zephyr_glider',
    });

    expect(initial.hero?.archetypeId).toBe('zephyr_glider');
    expect(initial.equippedGear).toEqual(DEFAULT_EQUIPPED_GEAR);
    expect(getHeroModifiers(initial).buildTierName).toBe('Ragtag Scrapyard Beginner');
    expect(getHeroModifiers(initial).buildStars).toBe(1);

    // Reject forging expensive Imperial gear with only starter coins
    const tooPoor = purchaseGear(initial, 'wings_imperial');
    expect(tooPoor.outcome.ok).toBe(false);

    // Reject equipping unowned gear
    const unownedEquip = equipGear(initial, 'wings_academy');
    expect(unownedEquip.outcome.ok).toBe(false);

    // Grant sufficient AeroCoins and verify 2-piece Academy ascension first
    let richState = { ...initial, coins: 2000 };
    richState = purchaseGear(richState, 'wings_academy').nextState;
    richState = purchaseGear(richState, 'head_academy').nextState;
    expect(getHeroModifiers(richState).buildTierName).toBe('Academy Standard Build');
    expect(getHeroModifiers(richState).buildStars).toBe(2);

    // Ascend to full Imperial Sky Sovereign loadout
    for (const gearId of [
      'wings_imperial',
      'head_imperial',
      'attire_imperial',
      'relic_imperial',
    ]) {
      const res = purchaseGear(richState, gearId);
      expect(res.outcome.ok).toBe(true);
      richState = res.nextState;
    }

    const mods = getHeroModifiers(richState);
    expect(mods.gearPower).toBe(400);
    expect(mods.buildTierName).toBe('Imperial Sky Sovereign');
    expect(mods.buildStars).toBe(5);
    expect(mods.moveSpeedMultiplier).toBeGreaterThan(1.4);

    // Can swap back to owned starter Ragtag wings anytime
    const swapBack = equipGear(richState, 'wings_ragtag');
    expect(swapBack.outcome.ok).toBe(true);
    expect(swapBack.nextState.equippedGear.wings).toBe('wings_ragtag');
    expect(computeBuildTier(swapBack.nextState.equippedGear).buildStars).toBe(4);
  });

  it('hydrates legacy v0.1.0-rc.1 saves without gear or archetype fields cleanly', () => {
    const legacySave = JSON.stringify({
      schemaVersion: 1,
      hero: {
        name: 'Legacy Cadet',
        studentId: 'AE-2025-0011',
        track: 'propulsion',
        yearLevel: 2,
        suitTrim: 'navy_white',
        createdAt: '2026-12-12T00:00:00.000Z',
      },
      coins: 120,
      xp: 150,
      completedQuestIds: ['main_wind_tunnel'],
      unlockedPerkIds: [],
      restoredSectorIds: ['wind_tunnel'],
      exportedTools: [],
      heroPos: { x: 4, y: 4 },
      updatedAt: '2026-12-12T00:00:00.000Z',
    });

    const parsed = parseSaveJson(legacySave);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.state.hero?.archetypeId).toBe(
        selectArchetypeForStudentId('AE-2025-0011').id
      );
      expect(parsed.state.equippedGear).toEqual(DEFAULT_EQUIPPED_GEAR);
      expect(parsed.state.ownedGearIds.length).toBe(4);
    }
  });
});
