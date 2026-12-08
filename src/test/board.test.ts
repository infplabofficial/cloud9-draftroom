import { describe, expect, it } from 'vitest';
import { boardModel, boardText } from '../domain/board';
import { roster } from '../domain/roster';
import { fillSteps, makeStore, selectMany } from './helpers';

describe('board model', () => {
  it('orders picks by role and keeps bans in draft order', () => {
    const store = selectMany(makeStore({ blueTeam: 'Han River FC', redTeam: 'Red Ravens' }), [
      'aurel',
      'brakka',
      'jorun',
      'ordan',
      'torvald',
      'astrid',
      'daimon',
    ]);
    const [game] = boardModel(store.series, roster);
    expect(game.blue.team).toBe('Han River FC');
    expect(game.blue.picks.map((slot) => slot.role)).toEqual(['TOP', 'JGL', 'MID', 'BOT', 'SUP']);
    expect(game.blue.picks[0]).toEqual({ role: 'TOP', championId: 'daimon', name: 'Daimon' });
    expect(game.blue.picks[1]).toEqual({ role: 'JGL', championId: null, name: null });
    expect(game.blue.flex).toEqual([]);
    expect(game.blue.bans.map((ban) => ban.championId)).toEqual(['aurel', 'jorun', 'torvald']);
    expect(game.red.bans.map((ban) => ban.championId)).toEqual(['brakka', 'ordan', 'astrid']);
    expect(game.complete).toBe(false);
  });

  it('reports the fearless lock count for each game', () => {
    const store = fillSteps(makeStore(), 40);
    const games = boardModel(store.series, roster);
    expect(games[0].lockedCount).toBe(0);
    expect(games[1].lockedCount).toBe(10);
    expect(games[1].complete).toBe(true);
    expect(games[2].lockedCount).toBe(20);
  });

  it('writes a copyable summary', () => {
    const store = selectMany(makeStore({ blueTeam: 'Han River FC', redTeam: 'Red Ravens' }), [
      'aurel',
      'brakka',
      'jorun',
      'ordan',
      'torvald',
      'astrid',
      'daimon',
      'garron',
      'lothar',
      'rhoswen',
    ]);
    const [game] = boardModel(store.series, roster);
    const text = boardText(game, store.series.settings);
    expect(text).toContain('GAME 1');
    expect(text).toContain('Han River FC');
    // Daimon is TOP/JGL, so the matcher uses it to fill JGL and a mono-TOP takes TOP.
    expect(game.blue.picks[1].name).toBe('Daimon');
    expect(text).toContain('JGL Daimon');
    expect(['Garron', 'Lothar', 'Rhoswen']).toContain(game.blue.picks[0].name);
    expect(text).toContain('BANS  Aurel, Jorun, Torvald');
    expect(text).toContain('fearless mode: pick-only');
  });

  it('renders empty slots for an untouched game', () => {
    const [game] = boardModel(makeStore().series, roster);
    expect(game.blue.picks.every((slot) => slot.championId === null)).toBe(true);
    expect(game.blue.bans).toEqual([]);
  });
});
