import { describe, expect, it } from 'vitest';
import {
  completeQuest,
  createInitialGameState,
  getHeroModifiers,
  getHeroRank,
  getWorldRestorationPercent,
  purchasePerk,
  recordToolExport,
  registerHero,
} from '../src/engine/state';

describe('state — Character Creation, Quests, Coins, Perks & World Restoration', () => {
  it('validates Cadet Name and Student ID Number during hero registration', () => {
    const base = createInitialGameState();

    const badId = registerHero(base, {
      name: 'Engr. Cruz',
      studentId: '12',
      track: 'aerodynamics',
      yearLevel: 2,
      suitTrim: 'navy_white',
    });
    expect(badId.outcome.ok).toBe(false);
    expect(badId.nextState.hero).toBeNull();

    const good = registerHero(base, {
      name: 'Engr. Cruz',
      studentId: 'ae-2026-0042',
      track: 'avionics_uav',
      yearLevel: 3,
      suitTrim: 'navy_white',
    });
    expect(good.outcome.ok).toBe(true);
    expect(good.nextState.hero?.studentId).toBe('AE-2026-0042');
    expect(good.nextState.coins).toBe(40);
  });

  it('enforces quest prerequisites, idempotency, sector restoration, and Sky Spire climax', () => {
    let { nextState: state } = registerHero(createInitialGameState(), {
      name: 'Cadet Reyes',
      studentId: 'BSAEE-101',
      track: 'aerodynamics',
      yearLevel: 4,
      suitTrim: 'navy_white',
    });

    // Sky Spire main quest must stay locked until all 5 hubs are restored
    const earlyCapstone = completeQuest(state, 'main_sky_spire');
    expect(earlyCapstone.outcome.ok).toBe(false);

    // Complete first hub main quest
    const q1 = completeQuest(state, 'main_wind_tunnel');
    expect(q1.outcome.ok).toBe(true);
    expect(q1.outcome.sectorRestored).toBe('wind_tunnel');
    state = q1.nextState;
    const coinsAfterQ1 = state.coins;

    // Repeating same quest must be idempotent (no double coin farming)
    const q1Again = completeQuest(state, 'main_wind_tunnel');
    expect(q1Again.nextState.coins).toBe(coinsAfterQ1);

    // Restore remaining 4 hubs
    for (const qId of [
      'main_avionics_bench',
      'main_airframe_hangar',
      'main_propulsion_cell',
      'main_uav_ops',
    ]) {
      state = completeQuest(state, qId).nextState;
    }
    expect(getWorldRestorationPercent(state)).toBe(83);

    // Now Sky Spire Capstone unlocks and brings world to 100%
    const capstone = completeQuest(state, 'main_sky_spire');
    expect(capstone.outcome.ok).toBe(true);
    state = capstone.nextState;
    expect(getWorldRestorationPercent(state)).toBe(100);
    expect(getHeroRank(state.xp).title).not.toBe('Aero Cadet');
  });

  it('handles AeroCoins perk purchases, insufficient balance rejection, and perk modifiers', () => {
    let { nextState: state } = registerHero(createInitialGameState(), {
      name: 'Cadet Santos',
      studentId: 'AE-2026-09',
      track: 'propulsion',
      yearLevel: 2,
      suitTrim: 'navy_white',
    });

    // Starter 40 coins is not enough for 80-coin Jet-Assisted Stride
    const tooPoor = purchasePerk(state, 'perk_jet_stride');
    expect(tooPoor.outcome.ok).toBe(false);

    // Complete Main Wind Tunnel (+100 coins -> 140 coins)
    state = completeQuest(state, 'main_wind_tunnel').nextState;
    const bought = purchasePerk(state, 'perk_jet_stride');
    expect(bought.outcome.ok).toBe(true);
    state = bought.nextState;
    expect(state.coins).toBe(60);
    expect(getHeroModifiers(state).moveSpeedMultiplier).toBe(1.35);

    // Cannot purchase same perk twice
    const dup = purchasePerk(state, 'perk_jet_stride');
    expect(dup.outcome.ok).toBe(false);
  });

  it('completes Mini-Quests automatically when exporting companion freeware templates', () => {
    let { nextState: state } = registerHero(createInitialGameState(), {
      name: 'Cadet Lim',
      studentId: 'AE-2026-88',
      track: 'avionics_uav',
      yearLevel: 3,
      suitTrim: 'cobalt_steel',
    });

    const exp = recordToolExport(state, 'openfoam_airfoil');
    expect(exp.completedMiniQuests).toContain('mini_wind_tunnel');
    expect(exp.nextState.coins).toBeGreaterThan(state.coins);
  });
});
