import type { ActionKind, FearlessMode, GameState, Role, Roster, SeriesState } from './types';

export interface LockInfo {
  championId: string;
  gameNumber: number;
  kind: ActionKind;
}

/**
 * The fearless rule, as a pure function.
 *
 * `lockedChampions` answers one question: for a given game, which champions
 * have already been spent in this series and therefore cannot be selected in
 * it? The answer depends on the series mode:
 *
 *  - 'pick-only'      picks of all previous games are locked (official rule)
 *  - 'pick-and-ban'   picks and bans of previous games are locked (house rule)
 *  - 'off'            nothing carries over
 *
 * Games after `beforeGameNumber` are ignored, so the same function is used
 * while drafting game 1 and while reviewing game 5.
 */
export function lockedChampions(
  games: GameState[],
  beforeGameNumber: number,
  mode: FearlessMode,
): Map<string, LockInfo> {
  const locked = new Map<string, LockInfo>();
  if (mode === 'off') return locked;

  const gamesBefore = games
    .filter((game) => game.number < beforeGameNumber)
    .sort((a, b) => a.number - b.number);

  for (const game of gamesBefore) {
    for (const entry of game.entries) {
      if (mode === 'pick-only' && entry.kind !== 'pick') continue;
      // First use wins: the badge shows the earliest game that spent it.
      if (!locked.has(entry.championId)) {
        locked.set(entry.championId, {
          championId: entry.championId,
          gameNumber: game.number,
          kind: entry.kind,
        });
      }
    }
  }
  return locked;
}

/** Champions already used inside one game (a champion is never pickable twice). */
export function usedInGame(game: GameState): Set<string> {
  return new Set(game.entries.map((entry) => entry.championId));
}

export type AvailabilityReason = 'available' | 'fearless' | 'used-in-game' | 'unknown';

export interface Availability {
  available: boolean;
  reason: AvailabilityReason;
  /** For fearless locks: the game that spent the champion. */
  lockedInGame?: number;
  /** For same-game blocks: ban or pick. */
  usedAs?: ActionKind;
}

/**
 * Resolve one champion against a series and a game. This is the single source
 * of truth used by the champion grid, the recommendation engine and the reducer.
 */
export function availability(
  series: SeriesState,
  gameNumber: number,
  championId: string,
  roster: Roster,
): Availability {
  if (!roster.champions.some((champion) => champion.id === championId)) {
    return { available: false, reason: 'unknown' };
  }
  const game = series.games.find((entry) => entry.number === gameNumber);
  if (game) {
    const found = game.entries.find((entry) => entry.championId === championId);
    if (found) {
      return { available: false, reason: 'used-in-game', usedAs: found.kind };
    }
  }
  const locks = lockedChampions(series.games, gameNumber, series.settings.fearless);
  const lock = locks.get(championId);
  if (lock) {
    return { available: false, reason: 'fearless', lockedInGame: lock.gameNumber };
  }
  return { available: true, reason: 'available' };
}

export interface PoolStats {
  total: number;
  /** Champions removed by the fearless rule for this game. */
  locked: number;
  /** Champions spent inside this game (bans + picks so far). */
  usedInGame: number;
  /** Champions that can still be selected in this game. */
  remaining: number;
  byRole: Record<Role, number>;
}

/**
 * "Champion pool remaining" widget: how much of the roster is still legal in
 * this game, overall and per role. On game 5 of a fearless series this is the
 * number a coach actually watches.
 */
export function poolStats(series: SeriesState, gameNumber: number, roster: Roster): PoolStats {
  const locks = lockedChampions(series.games, gameNumber, series.settings.fearless);
  const game = series.games.find((entry) => entry.number === gameNumber);
  const spent = game ? usedInGame(game) : new Set<string>();
  const byRole = { TOP: 0, JGL: 0, MID: 0, BOT: 0, SUP: 0 } as Record<Role, number>;

  let remaining = 0;
  for (const champion of roster.champions) {
    if (locks.has(champion.id) || spent.has(champion.id)) continue;
    remaining += 1;
    for (const role of champion.roles) byRole[role] += 1;
  }

  return {
    total: roster.champions.length,
    locked: locks.size,
    usedInGame: spent.size,
    remaining,
    byRole,
  };
}

/** All champions spent in a game, in draft order (used by the PNG export). */
export function seriesSpent(series: SeriesState): LockInfo[] {
  const out: LockInfo[] = [];
  for (const game of series.games) {
    for (const entry of game.entries) {
      out.push({ championId: entry.championId, gameNumber: game.number, kind: entry.kind });
    }
  }
  return out;
}
