import { availability, lockedChampions } from './fearless';
import { TOTAL_STEPS, isGameComplete, nextStep } from './order';
import type {
  DraftEntry,
  DraftError,
  DraftStore,
  GameState,
  Roster,
  SeriesSettings,
  SeriesState,
} from './types';

export const DEFAULT_SETTINGS: SeriesSettings = {
  fearless: 'pick-only',
  blueTeam: 'Han River FC',
  redTeam: 'Gimhae Kings',
  bestOf: 5,
  banSeconds: 30,
  pickSeconds: 30,
};

let idCounter = 0;

export function newSeriesId(now = Date.now()): string {
  idCounter += 1;
  return `s${now.toString(36)}${idCounter.toString(36)}`;
}

export function emptyGame(number: number): GameState {
  return { number, entries: [], startedAt: null, completedAt: null };
}

export function createSeries(settings: Partial<SeriesSettings> = {}, now = Date.now()): SeriesState {
  const merged: SeriesSettings = { ...DEFAULT_SETTINGS, ...settings };
  return {
    version: 1,
    id: newSeriesId(now),
    settings: merged,
    games: Array.from({ length: merged.bestOf }, (_, index) => emptyGame(index + 1)),
    activeGame: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export function activeGame(series: SeriesState): GameState {
  return series.games[Math.min(series.activeGame, series.games.length - 1)];
}

export interface SelectionOutcome {
  store: DraftStore;
  error: DraftError | null;
}

function reject(store: DraftStore, error: DraftError): SelectionOutcome {
  return {
    store: {
      ...store,
      notice: { level: 'warn', code: error.code, message: error.message, at: Date.now() },
    },
    error,
  };
}

/**
 * Apply one champion selection to the board.
 *
 * Validation happens here and only here, so the grid, the recommendation
 * panel and the keyboard shortcuts all share exactly one rule set.
 */
export function selectChampion(
  store: DraftStore,
  championId: string,
  roster: Roster,
  now = Date.now(),
): SelectionOutcome {
  const series = store.series;
  const game = activeGame(series);

  if (!game) {
    return reject(store, { code: 'no_games_left', message: 'This series has no games left.' });
  }

  const step = nextStep(game);
  if (!step) {
    return reject(store, {
      code: 'draft_complete',
      message: `Game ${game.number} is already complete. Start the next game to keep drafting.`,
    });
  }

  const state = availability(series, game.number, championId, roster);
  if (state.reason === 'unknown') {
    return reject(store, {
      code: 'unknown_champion',
      message: 'That champion is not in the roster.',
      championId,
    });
  }
  if (state.reason === 'used-in-game') {
    const usedAs = state.usedAs === 'ban' ? 'banned' : 'picked';
    return reject(store, {
      code: 'already_used_in_game',
      message: `Already ${usedAs} in game ${game.number}.`,
      championId,
    });
  }
  if (state.reason === 'fearless') {
    return reject(store, {
      code: 'fearless_locked',
      message: `Fearless lock: used in game ${state.lockedInGame}. Not available again in this series.`,
      championId,
      lockedInGame: state.lockedInGame,
    });
  }

  const entry: DraftEntry = {
    stepIndex: step.index,
    side: step.side,
    kind: step.kind,
    championId,
    at: now,
  };
  const entries = [...game.entries, entry];
  const complete = entries.length >= TOTAL_STEPS;

  const games = series.games.map((candidate) =>
    candidate.number === game.number
      ? {
          ...candidate,
          entries,
          startedAt: candidate.startedAt ?? now,
          completedAt: complete ? now : null,
        }
      : candidate,
  );

  const canAdvance = complete && series.activeGame + 1 < games.length;
  const nextGameNumber = game.number + 1;
  const lockedForNext =
    series.settings.fearless === 'off'
      ? 0
      : lockedChampions(games, nextGameNumber, series.settings.fearless).size;

  const notice = complete
    ? {
        level: 'info' as const,
        code: canAdvance ? 'game-complete-advance' : 'series-complete',
        message: canAdvance
          ? `Game ${game.number} complete — game ${nextGameNumber} open. ${lockedForNext} champions locked by the fearless rule.`
          : `Game ${game.number} complete. That was the last game of the series.`,
        at: now,
      }
    : null;

  return {
    store: {
      series: {
        ...series,
        games,
        activeGame: canAdvance ? series.activeGame + 1 : series.activeGame,
        updatedAt: now,
      },
      notice,
    },
    error: null,
  };
}

/**
 * Undo one action. When the current game is still empty and the previous game
 * has actions, undo steps back into the previous game instead — which is what
 * a coach expects right after an auto-advance to the next game.
 */
export function undoLast(store: DraftStore, now = Date.now()): { store: DraftStore; error: DraftError | null } {
  const series = store.series;
  const game = activeGame(series);

  if (game && game.entries.length > 0) {
    const entries = game.entries.slice(0, -1);
    const games = series.games.map((candidate) =>
      candidate.number === game.number
        ? { ...candidate, entries, completedAt: null, startedAt: entries.length ? candidate.startedAt : null }
        : candidate,
    );
    return {
      store: { series: { ...series, games, activeGame: series.activeGame, updatedAt: now }, notice: null },
      error: null,
    };
  }

  if (series.activeGame > 0) {
    const previousIndex = series.activeGame - 1;
    const previous = series.games[previousIndex];
    if (previous.entries.length > 0) {
      const games = series.games.map((candidate, index) =>
        index === previousIndex
          ? { ...candidate, entries: candidate.entries.slice(0, -1), completedAt: null }
          : candidate,
      );
      return {
        store: { series: { ...series, games, activeGame: previousIndex, updatedAt: now }, notice: null },
        error: null,
      };
    }
  }

  return {
    store,
    error: { code: 'nothing_to_undo', message: 'Nothing to undo.' },
  };
}

export function resetGame(store: DraftStore, now = Date.now()): DraftStore {
  const series = store.series;
  const game = activeGame(series);
  if (!game) return store;
  return {
    series: {
      ...series,
      games: series.games.map((candidate) =>
        candidate.number === game.number ? emptyGame(candidate.number) : candidate,
      ),
      updatedAt: now,
    },
    notice: { level: 'info', code: 'game-reset', message: `Game ${game.number} cleared.`, at: now },
  };
}

export function resetSeries(store: DraftStore, now = Date.now()): DraftStore {
  const fresh = createSeries(store.series.settings, now);
  return {
    series: fresh,
    notice: { level: 'info', code: 'series-reset', message: 'New series started.', at: now },
  };
}

export function setActiveGame(store: DraftStore, index: number, now = Date.now()): DraftStore {
  const clamped = Math.max(0, Math.min(index, store.series.games.length - 1));
  return {
    series: { ...store.series, activeGame: clamped, updatedAt: now },
    notice: null,
  };
}

/**
 * Settings changes keep every existing entry (never silently rewrite a draft),
 * but `conflicts()` reports entries that the new rules would have forbidden.
 */
export function patchSettings(
  store: DraftStore,
  patch: Partial<SeriesSettings>,
  now = Date.now(),
): DraftStore {
  const series = store.series;
  const settings: SeriesSettings = { ...series.settings, ...patch };
  settings.bestOf = settings.bestOf === 3 ? 3 : 5;
  settings.banSeconds = Math.max(5, Math.min(180, Math.round(settings.banSeconds)));
  settings.pickSeconds = Math.max(5, Math.min(180, Math.round(settings.pickSeconds)));

  let games = series.games;
  if (games.length !== settings.bestOf) {
    games =
      games.length > settings.bestOf
        ? games.slice(0, settings.bestOf)
        : [...games, ...Array.from({ length: settings.bestOf - games.length }, (_, i) => emptyGame(games.length + i + 1))];
  }
  const active = Math.min(series.activeGame, games.length - 1);

  const next: SeriesState = { ...series, settings, games, activeGame: active, updatedAt: now };
  const conflicts = findConflicts(next);
  const notice =
    conflicts.length > 0
      ? {
          level: 'warn' as const,
          code: 'rule-conflicts',
          message: `${conflicts.length} entr${conflicts.length === 1 ? 'y' : 'ies'} conflict with the new fearless mode: ${conflicts
            .slice(0, 3)
            .map((conflict) => `G${conflict.gameNumber} ${conflict.championId}`)
            .join(', ')}${conflicts.length > 3 ? '…' : ''}`,
          at: now,
        }
      : { level: 'info' as const, code: 'settings-updated', message: 'Settings updated.', at: now };

  return { series: next, notice };
}

export interface RuleConflict {
  gameNumber: number;
  championId: string;
  reason: 'fearless' | 'duplicate-in-game';
}

/**
 * Audit a series against the rules it currently claims to follow. Used when the
 * mode is switched mid-series, and by the "verify board" button.
 */
export function findConflicts(series: SeriesState): RuleConflict[] {
  const conflicts: RuleConflict[] = [];
  for (const game of series.games) {
    const locks = lockedChampions(series.games, game.number, series.settings.fearless);
    const seen = new Set<string>();
    for (const entry of game.entries) {
      if (locks.has(entry.championId)) {
        conflicts.push({ gameNumber: game.number, championId: entry.championId, reason: 'fearless' });
      }
      if (seen.has(entry.championId)) {
        conflicts.push({ gameNumber: game.number, championId: entry.championId, reason: 'duplicate-in-game' });
      }
      seen.add(entry.championId);
    }
  }
  return conflicts;
}

/** Snapshot for the "verify board" affordance. */
export function seriesSummary(series: SeriesState) {
  const games = series.games.map((game) => ({
    number: game.number,
    entries: game.entries.length,
    complete: isGameComplete(game),
  }));
  return {
    games,
    completed: games.filter((game) => game.complete).length,
    totalEntries: games.reduce((sum, game) => sum + game.entries, 0),
  };
}

export { isGameComplete };
