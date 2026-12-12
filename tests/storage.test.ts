import { describe, expect, it } from 'vitest';
import { completeQuest, createInitialGameState, registerHero } from '../src/engine/state';
import {
  CORRUPT_BACKUP_KEY,
  STORAGE_KEY,
  loadGameState,
  parseSaveJson,
  saveGameState,
  serializeSaveData,
} from '../src/engine/storage';

function makeMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe('storage — Offline Persistence & Corruption Recovery', () => {
  it('saves and reloads complete GameState offline with full fidelity', async () => {
    const store = makeMemoryStorage();
    let { nextState } = registerHero(createInitialGameState(), {
      name: 'Engr. Dela Cruz',
      studentId: 'AE-2026-777',
      track: 'structures_design',
      yearLevel: 3,
      suitTrim: 'navy_white',
    });
    nextState = completeQuest(nextState, 'main_wind_tunnel').nextState;

    const saved = await saveGameState(nextState, store);
    expect(saved).toBe(true);

    const loaded = await loadGameState(store);
    expect(loaded.recoveredFromCorruption).toBe(false);
    expect(loaded.state?.hero?.studentId).toBe('AE-2026-777');
    expect(loaded.state?.restoredSectorIds).toEqual(['wind_tunnel']);
  });

  it('recovers gracefully from malformed JSON and preserves corrupt backup', async () => {
    const store = makeMemoryStorage();
    store.setItem(STORAGE_KEY, '{broken_json');

    const loaded = await loadGameState(store);
    expect(loaded.state).toBeNull();
    expect(loaded.recoveredFromCorruption).toBe(true);
    expect(store.getItem(CORRUPT_BACKUP_KEY)).toBe('{broken_json');
  });

  it('rejects tampered save payloads with negative coins or wrong schema version', () => {
    const valid = registerHero(createInitialGameState(), {
      name: 'Test Cadet',
      studentId: 'AE-2026-01',
      track: 'aerodynamics',
      yearLevel: 1,
      suitTrim: 'navy_white',
    }).nextState;

    const tamperedCoins = serializeSaveData({ ...valid, coins: -50 });
    expect(parseSaveJson(tamperedCoins).ok).toBe(false);

    const wrongVersion = serializeSaveData({ ...valid, schemaVersion: 99 });
    expect(parseSaveJson(wrongVersion).ok).toBe(false);
  });
});
