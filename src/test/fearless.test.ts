import { describe, expect, it } from 'vitest';
import { availability, lockedChampions, poolStats, usedInGame } from '../domain/fearless';
import { roster } from '../domain/roster';
import { fillSteps, legalIds, makeStore, selectMany } from './helpers';

describe('fearless rule', () => {
  it('locks picks of previous games in pick-only mode', () => {
    // Game 1: B bans aurel, R bans brakka, B bans jorun, R bans ordan,
    //         B bans torvald, R bans astrid, then B picks daimon.
    let store = makeStore({ fearless: 'pick-only' });
    store = selectMany(store, ['aurel', 'brakka', 'jorun', 'ordan', 'torvald', 'astrid', 'daimon']);
    expect(store.series.games[0].entries).toHaveLength(7);

    // Finish game 1 with legal filler, then the board auto-advances to game 2.
    store = fillSteps(store, 13);
    expect(store.series.activeGame).toBe(1);
    expect(store.series.games[0].entries).toHaveLength(20);

    const locks = lockedChampions(store.series.games, 2, 'pick-only');
    expect(locks.has('daimon')).toBe(true);
    expect(locks.get('daimon')?.gameNumber).toBe(1);
    // Bans do not carry over in pick-only mode.
    expect(locks.has('aurel')).toBe(false);
    expect(availability(store.series, 2, 'daimon', roster)).toMatchObject({
      available: false,
      reason: 'fearless',
      lockedInGame: 1,
    });
  });

  it('locks picks and bans in pick-and-ban mode', () => {
    let store = makeStore({ fearless: 'pick-and-ban' });
    store = selectMany(store, ['aurel', 'brakka', 'jorun', 'ordan', 'torvald', 'astrid']);
    store = fillSteps(store, 14);
    expect(store.series.activeGame).toBe(1);

    const locks = lockedChampions(store.series.games, 2, 'pick-and-ban');
    expect(locks.has('aurel')).toBe(true);
    expect(locks.size).toBe(20);
    expect(availability(store.series, 2, 'aurel', roster).reason).toBe('fearless');
  });

  it('locks nothing in off mode', () => {
    let store = makeStore({ fearless: 'off' });
    store = fillSteps(store, 20);
    expect(store.series.activeGame).toBe(1);
    expect(lockedChampions(store.series.games, 2, 'off').size).toBe(0);
    expect(availability(store.series, 2, 'aurel', roster).available).toBe(true);
  });

  it('remembers the earliest game that spent a champion', () => {
    let store = makeStore({ fearless: 'pick-only' });
    store = fillSteps(store, 20);
    expect(store.series.activeGame).toBe(1);

    // First pick of game 2: whatever is still legal after the six bans.
    store = fillSteps(store, 6);
    const choice = legalIds(store)[0];
    store = selectMany(store, [choice]);
    expect(store.series.games[1].entries[6].championId).toBe(choice);

    const locks = lockedChampions(store.series.games, 3, 'pick-only');
    expect(locks.get(choice)?.gameNumber).toBe(2);
  });

  it('blocks a champion already used inside the current game', () => {
    const store = selectMany(makeStore(), ['aurel']);
    expect(availability(store.series, 1, 'aurel', roster)).toMatchObject({
      available: false,
      reason: 'used-in-game',
      usedAs: 'ban',
    });
  });

  it('reports the remaining pool per role', () => {
    const store = makeStore();
    const stats = poolStats(store.series, 1, roster);
    expect(stats.total).toBe(72);
    expect(stats.remaining).toBe(72);
    expect(stats.byRole.TOP).toBeGreaterThanOrEqual(14);

    const afterBans = selectMany(store, ['aurel', 'brakka']);
    const after = poolStats(afterBans.series, 1, roster);
    expect(after.remaining).toBe(70);
    expect(after.usedInGame).toBe(2);
  });

  it('keeps a full best-of-5 fearless series draftable with the 72-champion roster', () => {
    let store = makeStore({ fearless: 'pick-only' });
    store = fillSteps(store, 100);
    expect(store.series.games.every((game) => game.entries.length === 20)).toBe(true);

    const picks = store.series.games.flatMap((game) =>
      game.entries.filter((entry) => entry.kind === 'pick').map((entry) => entry.championId),
    );
    expect(picks).toHaveLength(50);
    expect(new Set(picks).size).toBe(50);
  });

  it('exhausts the pool in pick-and-ban mode on game 4 (documented limit)', () => {
    const store = fillSteps(makeStore({ fearless: 'pick-and-ban' }), 60);
    expect(store.series.games.slice(0, 3).every((game) => game.entries.length === 20)).toBe(true);

    const fourth = store.series.games[3];
    const locks = lockedChampions(store.series.games, 4, 'pick-and-ban');
    const legal = roster.champions.filter(
      (champion) => !locks.has(champion.id) && !usedInGame(fourth).has(champion.id),
    );
    expect(locks.size).toBe(60);
    expect(legal.length).toBe(12);
    expect(legal.length).toBeLessThan(20);
  });
});
