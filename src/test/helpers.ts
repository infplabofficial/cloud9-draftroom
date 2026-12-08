import { createSeries, selectChampion } from '../domain/series';
import { lockedChampions } from '../domain/fearless';
import { roster } from '../domain/roster';
import type { DraftStore, Roster, SeriesSettings } from '../domain/types';

export function makeStore(settings: Partial<SeriesSettings> = {}): DraftStore {
  return { series: createSeries(settings, 1_700_000_000_000), notice: null };
}

/** Champion ids that are legal for the step the board is currently on. */
export function legalIds(store: DraftStore, candidate: Roster = roster): string[] {
  const game = store.series.games[store.series.activeGame];
  const used = new Set(game.entries.map((entry) => entry.championId));
  const locks = lockedChampions(store.series.games, game.number, store.series.settings.fearless);
  return candidate.champions.filter((champion) => !used.has(champion.id) && !locks.has(champion.id)).map((c) => c.id);
}

/**
 * Fill `steps` draft steps with the first legal champion each time. Used to put
 * the board into a realistic mid-draft state without hand-writing 20 ids.
 */
export function fillSteps(store: DraftStore, steps: number, candidate: Roster = roster): DraftStore {
  let current = store;
  for (let index = 0; index < steps; index += 1) {
    const legal = legalIds(current, candidate);
    if (legal.length === 0) throw new Error('pool exhausted');
    const outcome = selectChampion(current, legal[0], candidate, 1_700_000_001_000 + index);
    if (outcome.error) throw new Error(`unexpected error: ${outcome.error.code}`);
    current = outcome.store;
  }
  return current;
}

export function selectMany(store: DraftStore, ids: string[], candidate: Roster = roster): DraftStore {
  let current = store;
  ids.forEach((id, index) => {
    const outcome = selectChampion(current, id, candidate, 1_700_000_002_000 + index);
    if (outcome.error) throw new Error(`select ${id} failed: ${outcome.error.code} ${outcome.error.message}`);
    current = outcome.store;
  });
  return current;
}

/** The six first-phase bans of a fresh game, in order. */
export function firstBans(ids: string[]): string[] {
  return ids.slice(0, 6);
}
