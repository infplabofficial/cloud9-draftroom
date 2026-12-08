import { describe, expect, it } from 'vitest';
import { STORAGE_KEY, clearSeries, loadSeries, saveSeries } from '../domain/storage';
import type { KeyValueStore } from '../domain/storage';
import { makeStore, selectMany } from './helpers';

function memoryStore(initial: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value;
    },
    removeItem: (key) => {
      delete data[key];
    },
  };
}

describe('offline persistence', () => {
  it('saves and restores a series', () => {
    const store = memoryStore();
    const series = selectMany(makeStore({ blueTeam: 'Han River FC' }), ['aurel', 'brakka']).series;
    expect(saveSeries(store, series)).toBe(true);
    expect(store.data[STORAGE_KEY]).toContain('Han River FC');

    const restored = loadSeries(store);
    expect(restored?.settings.blueTeam).toBe('Han River FC');
    expect(restored?.games[0].entries).toHaveLength(2);
  });

  it('returns null when nothing is stored', () => {
    expect(loadSeries(memoryStore())).toBeNull();
  });

  it('ignores corrupted JSON and old versions', () => {
    expect(loadSeries(memoryStore({ [STORAGE_KEY]: '{not json' }))).toBeNull();
    expect(loadSeries(memoryStore({ [STORAGE_KEY]: '{"version":0}' }))).toBeNull();
  });

  it('reports a full or disabled storage instead of throwing', () => {
    const failing: KeyValueStore = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => undefined,
    };
    expect(saveSeries(failing, makeStore().series)).toBe(false);
    const throwingRead: KeyValueStore = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => undefined,
      removeItem: () => undefined,
    };
    expect(loadSeries(throwingRead)).toBeNull();
  });

  it('clears the saved board', () => {
    const store = memoryStore();
    saveSeries(store, makeStore().series);
    clearSeries(store);
    expect(loadSeries(store)).toBeNull();
  });
});
