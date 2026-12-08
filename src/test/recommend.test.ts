import { describe, expect, it } from 'vitest';
import { assignRoles, openRoles, picksFor, recommend, recommendForStep, unplacedPicks } from '../domain/recommend';
import { roster } from '../domain/roster';
import { lockedChampions } from '../domain/fearless';
import { tendencyProfile } from '../domain/tendencies';
import type { HistoryRecord } from '../domain/tendencies';
import { fillSteps, makeStore, selectMany } from './helpers';

const BANS = ['brakka', 'jorun', 'ordan', 'torvald', 'astrid', 'daimon'];

/** Six bans, then Aurel first pick for blue (step 6). */
function boardWithAurel() {
  const store = selectMany(makeStore(), BANS);
  return selectMany(store, ['aurel']);
}

describe('role assignment', () => {
  it('fills roles greedily in pick order', () => {
    const picks = ['aurel', 'grosk', 'cyrin'].map(
      (id) => roster.champions.find((champion) => champion.id === id)!,
    );
    const assigned = assignRoles(picks);
    expect(assigned.get('TOP')?.id).toBe('aurel');
    expect(assigned.get('JGL')?.id).toBe('grosk');
    expect(assigned.get('MID')?.id).toBe('cyrin');
    expect(openRoles(picks)).toEqual(['BOT', 'SUP']);
  });

  it('finds a full five-role assignment that a greedy pass would miss', () => {
    const ids = ['aurel', 'brakka', 'cyrin', 'kaelith', 'morrow'];
    const picks = ids.map((id) => roster.champions.find((champion) => champion.id === id)!);
    const assigned = assignRoles(picks);
    expect([...assigned.keys()].sort()).toEqual(['BOT', 'JGL', 'MID', 'SUP', 'TOP']);
    expect(assigned.get('TOP')?.id).toBe('brakka');
    expect(assigned.get('JGL')?.id).toBe('aurel');
    expect(assigned.get('MID')?.id).toBe('cyrin');
    expect(assigned.get('BOT')?.id).toBe('kaelith');
    expect(assigned.get('SUP')?.id).toBe('morrow');
    expect(openRoles(picks)).toEqual([]);
    expect(unplacedPicks(picks)).toEqual([]);
  });

  it('reports picks that no role can hold', () => {
    const ids = ['brakka', 'jorun']; // two TOP-only champions
    const picks = ids.map((id) => roster.champions.find((champion) => champion.id === id)!);
    expect(unplacedPicks(picks).map((champion) => champion.id)).toEqual(['jorun']);
  });

  it('uses a secondary role when the primary slot is taken', () => {
    const aurel = roster.champions.find((champion) => champion.id === 'aurel')!;
    const daimon = roster.champions.find((champion) => champion.id === 'daimon')!;
    const assigned = assignRoles([aurel, daimon]);
    expect(assigned.get('TOP')?.id).toBe('aurel');
    expect(assigned.get('JGL')?.id).toBe('daimon');
  });
});

describe('pick recommendations', () => {
  it('prefers a champion that fills the empty role', () => {
    const store = boardWithAurel();
    const game = store.series.games[0];
    const list = recommend(store.series, game, { side: 'blue', kind: 'pick', roster });

    const grosk = list.find((entry) => entry.championId === 'grosk');
    expect(grosk?.role).toBe('JGL');
    expect(grosk?.reasons[0]).toBe('Fills the empty JGL slot');

    const garron = recommend(store.series, game, { side: 'blue', kind: 'pick', roster, limit: 100 }).find(
      (entry) => entry.championId === 'garron',
    );
    expect(garron?.breakdown.role).toBe(0);
    expect(garron!.score).toBeLessThan(grosk!.score);
  });

  it('never suggests a champion already used in this game', () => {
    const store = boardWithAurel();
    const list = recommend(store.series, store.series.games[0], {
      side: 'blue',
      kind: 'pick',
      roster,
      limit: 100,
    });
    expect(list.some((entry) => entry.championId === 'aurel')).toBe(false);
    expect(list.every((entry) => entry.score >= 0)).toBe(true);
  });

  it('explains which enemy pick a suggestion answers', () => {
    let store = boardWithAurel();
    store = selectMany(store, ['cyrin']); // red first pick (step 7)
    const game = store.series.games[0];
    expect(game.entries).toHaveLength(8);

    const list = recommend(store.series, game, { side: 'blue', kind: 'pick', roster, limit: 100 });
    const morrow = list.find((entry) => entry.championId === 'morrow');
    expect(morrow?.reasons.join(' | ')).toContain('Answers Cyrin');
    expect(morrow?.breakdown.counter).toBeGreaterThan(0);
  });

  it('removes champions locked by fearless from the next game', () => {
    const store = fillSteps(makeStore(), 20);
    expect(store.series.activeGame).toBe(1);

    const picksGameOne = store.series.games[0].entries
      .filter((entry) => entry.kind === 'pick')
      .map((entry) => entry.championId);
    expect(picksGameOne).toHaveLength(10);

    const { recommendations } = recommendForStep(store.series, roster, null, 100);
    const recommended = recommendations.map((entry) => entry.championId);
    for (const picked of picksGameOne) {
      expect(recommended).not.toContain(picked);
      expect(lockedChampions(store.series.games, 2, 'pick-only').has(picked)).toBe(true);
    }
  });

  it('returns results sorted by score', () => {
    const store = boardWithAurel();
    const list = recommend(store.series, store.series.games[0], { side: 'blue', kind: 'pick', roster });
    const scores = list.map((entry) => entry.score);
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
    expect(list.length).toBe(6);
  });
});

describe('ban recommendations', () => {
  const records: HistoryRecord[] = [1, 2, 3].flatMap((game) => [
    { game, side: 'red' as const, team: 'Red Ravens', kind: 'pick' as const, championId: 'cyrin' },
    { game, side: 'red' as const, team: 'Red Ravens', kind: 'ban' as const, championId: 'aurel' },
  ]);

  it('rates the opponent comfort pick highest', () => {
    const store = makeStore();
    const tendency = tendencyProfile(records, 'Red Ravens');
    const list = recommend(store.series, store.series.games[0], {
      side: 'blue',
      kind: 'ban',
      roster,
      enemyTendency: tendency,
      limit: 100,
    });

    const cyrin = list.find((entry) => entry.championId === 'cyrin');
    expect(cyrin?.reasons.join(' | ')).toContain('Opponent picks this in 100% of games');
    expect(list.slice(0, 3).map((entry) => entry.championId)).toContain('cyrin');
  });

  it('weighs an answer to our own composition', () => {
    // Play through to blue's second ban phase (step 13), where blue already has picks.
    let store = boardWithAurel();
    store = selectMany(store, ['cyrin', 'kaelith', 'selvane', 'grosk', 'morrow', 'wrenna']);
    const game = store.series.games[0];
    expect(game.entries.length).toBe(13);

    const list = recommend(store.series, game, { side: 'blue', kind: 'ban', roster, limit: 100 });
    const withCounterReason = list.find((entry) => entry.reasons.some((reason) => reason.startsWith('Counters your ')));
    expect(withCounterReason).toBeDefined();
    expect(withCounterReason?.breakdown.counter).toBeGreaterThan(0);
  });

  it('keeps the ban list short of champions already banned', () => {
    const store = boardWithAurel();
    const list = recommend(store.series, store.series.games[0], {
      side: 'red',
      kind: 'ban',
      roster,
      limit: 100,
    });
    const ids = list.map((entry) => entry.championId);
    expect(ids).not.toContain('aurel');
    expect(ids).not.toContain(BANS[0]);
  });
});

describe('recommendForStep', () => {
  it('uses the side and kind of the step the board is on', () => {
    const store = selectMany(makeStore(), BANS);
    const { step, recommendations } = recommendForStep(store.series, roster, null, 4);
    expect(step).toMatchObject({ side: 'blue', kind: 'pick' });
    expect(recommendations).toHaveLength(4);
  });

  it('returns nothing once the game is complete', () => {
    const store = fillSteps(makeStore(), 20);
    // activeGame is now 1; switch back to the finished game.
    const finished = { ...store.series, activeGame: 0 };
    expect(recommendForStep(finished, roster).recommendations).toEqual([]);
  });
});

describe('picksFor', () => {
  it('lists only that side picks in draft order', () => {
    const store = boardWithAurel();
    const picks = picksFor('blue', store.series.games[0], roster);
    expect(picks.map((champion) => champion.id)).toEqual(['aurel']);
    expect(picksFor('red', store.series.games[0], roster)).toEqual([]);
  });
});
