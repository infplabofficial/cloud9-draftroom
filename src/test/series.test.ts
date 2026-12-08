import { describe, expect, it } from 'vitest';
import { roster } from '../domain/roster';
import {
  createSeries,
  findConflicts,
  patchSettings,
  resetGame,
  resetSeries,
  selectChampion,
  setActiveGame,
  undoLast,
} from '../domain/series';
import { fillSteps, legalIds, makeStore, selectMany } from './helpers';

describe('draft state machine', () => {
  it('creates a five-game series by default', () => {
    const series = createSeries({}, 1000);
    expect(series.games).toHaveLength(5);
    expect(series.activeGame).toBe(0);
    expect(series.settings.fearless).toBe('pick-only');
    expect(series.version).toBe(1);
  });

  it('applies a champion to the current step and records side and kind', () => {
    const { store, error } = selectChampion(makeStore(), 'aurel', roster, 5000);
    expect(error).toBeNull();
    expect(store.series.games[0].entries[0]).toMatchObject({
      side: 'blue',
      kind: 'ban',
      championId: 'aurel',
      stepIndex: 0,
      at: 5000,
    });
    expect(store.series.games[0].startedAt).toBe(5000);
  });

  it('rejects a champion that is already banned in the same game', () => {
    const store = selectMany(makeStore(), ['aurel']);
    const { error, store: after } = selectChampion(store, 'aurel', roster);
    expect(error?.code).toBe('already_used_in_game');
    expect(after.series.games[0].entries).toHaveLength(1);
  });

  it('rejects a champion locked by the fearless rule and names the game', () => {
    let store = makeStore({ fearless: 'pick-only' });
    store = selectMany(store, ['aurel', 'brakka', 'jorun', 'ordan', 'torvald', 'astrid', 'daimon']);
    store = fillSteps(store, 13);
    const { error } = selectChampion(store, 'daimon', roster);
    expect(error).toMatchObject({ code: 'fearless_locked', lockedInGame: 1 });
    expect(error?.message).toContain('game 1');
  });

  it('rejects unknown champions and completed drafts', () => {
    const unknown = selectChampion(makeStore(), 'not-a-champion', roster);
    expect(unknown.error?.code).toBe('unknown_champion');

    const complete = fillSteps(makeStore(), 20);
    // The board auto-advances, so game 2 is open — go back to the finished game.
    const back = setActiveGame(complete, 0);
    const rejected = selectChampion(back, 'aurel', roster);
    expect(rejected.error?.code).toBe('draft_complete');
  });

  it('advances to the next game when a draft is complete, with a fearless notice', () => {
    const store = fillSteps(makeStore(), 20);
    expect(store.series.activeGame).toBe(1);
    expect(store.series.games[0].completedAt).not.toBeNull();
    expect(store.notice?.code).toBe('game-complete-advance');
    expect(store.notice?.message).toMatch(/game 2 open/i);
    expect(store.notice?.message).toMatch(/10 champions locked/);
  });

  it('undoes the last action inside the current game', () => {
    const store = selectMany(makeStore(), ['aurel', 'brakka']);
    const { store: undone } = undoLast(store);
    expect(undone.series.games[0].entries).toHaveLength(1);
    expect(undone.series.games[0].entries[0].championId).toBe('aurel');
  });

  it('undo steps back into the previous game right after an auto-advance', () => {
    const store = fillSteps(makeStore(), 20);
    expect(store.series.activeGame).toBe(1);
    const { store: undone, error } = undoLast(store);
    expect(error).toBeNull();
    expect(undone.series.activeGame).toBe(0);
    expect(undone.series.games[0].entries).toHaveLength(19);
    expect(undone.series.games[0].completedAt).toBeNull();
  });

  it('says there is nothing to undo on a blank board', () => {
    const { error } = undoLast(makeStore());
    expect(error?.code).toBe('nothing_to_undo');
  });

  it('clears one game without touching the others', () => {
    let store = fillSteps(makeStore(), 20);
    store = fillSteps(store, 5);
    expect(store.series.activeGame).toBe(1);
    const cleared = resetGame(store);
    expect(cleared.series.games[1].entries).toHaveLength(0);
    expect(cleared.series.games[0].entries).toHaveLength(20);
  });

  it('starts a new series but keeps the settings', () => {
    const store = selectMany(makeStore({ blueTeam: 'Han River FC', redTeam: 'Gimhae Kings' }), ['aurel']);
    const fresh = resetSeries(store);
    expect(fresh.series.games.every((game) => game.entries.length === 0)).toBe(true);
    expect(fresh.series.settings.blueTeam).toBe('Han River FC');
    expect(fresh.notice?.code).toBe('series-reset');
  });

  it('clamps settings and trims games when best-of shrinks', () => {
    let store = fillSteps(makeStore(), 20);
    store = fillSteps(store, 20);
    expect(store.series.games[2].entries).toHaveLength(0);

    const trimmed = patchSettings(store, { bestOf: 3, banSeconds: 999, pickSeconds: 1 });
    expect(trimmed.series.games).toHaveLength(3);
    expect(trimmed.series.settings.banSeconds).toBe(180);
    expect(trimmed.series.settings.pickSeconds).toBe(5);
    expect(trimmed.series.activeGame).toBeLessThanOrEqual(2);
  });

  it('reports conflicts instead of silently rewriting a draft when the rule changes', () => {
    let store = makeStore({ fearless: 'pick-only' });
    store = selectMany(store, ['aurel', 'brakka', 'jorun', 'ordan', 'torvald', 'astrid', 'daimon']);
    store = fillSteps(store, 13);
    expect(store.series.activeGame).toBe(1);

    // Game 2: ban six legal champions, then first-pick Aurel — legal under
    // pick-only because game 1 only banned it.
    const bans = legalIds(store).filter((id) => id !== 'aurel').slice(0, 6);
    store = selectMany(store, bans);
    store = selectMany(store, ['aurel']);
    expect(store.series.games[1].entries).toHaveLength(7);
    expect(findConflicts(store.series)).toHaveLength(0);

    const switched = patchSettings(store, { fearless: 'pick-and-ban' });
    const conflicts = findConflicts(switched.series);
    expect(conflicts.length).toBeGreaterThan(0);
    expect(conflicts).toContainEqual({ gameNumber: 2, championId: 'aurel', reason: 'fearless' });
    expect(switched.notice?.code).toBe('rule-conflicts');
  });

  it('clamps the active game index', () => {
    const store = makeStore();
    expect(setActiveGame(store, 99).series.activeGame).toBe(4);
    expect(setActiveGame(store, -3).series.activeGame).toBe(0);
  });
});
