import { roster } from './domain/roster';
import {
  createSeries,
  patchSettings,
  resetGame,
  resetSeries,
  selectChampion,
  setActiveGame,
  undoLast,
} from './domain/series';
import { decodeSeries, readShareHash } from './domain/share';
import { browserStore, loadSeries } from './domain/storage';
import type { DraftStore, Notice, SeriesSettings, SeriesState } from './domain/types';

/**
 * UI state transitions. Every rule lives in src/domain; this file only turns
 * events into calls on those pure functions (which is what the tests exercise).
 */

export type DraftEvent =
  | { type: 'select'; championId: string; at: number }
  | { type: 'undo'; at: number }
  | { type: 'reset-game'; at: number }
  | { type: 'reset-series'; at: number }
  | { type: 'patch-settings'; patch: Partial<SeriesSettings>; at: number }
  | { type: 'set-game'; index: number; at: number }
  | { type: 'load'; series: SeriesState; message?: string; at?: number }
  | { type: 'notify'; notice: Notice }
  | { type: 'dismiss' };

export function draftReducer(store: DraftStore, event: DraftEvent): DraftStore {
  switch (event.type) {
    case 'select':
      return selectChampion(store, event.championId, roster, event.at).store;
    case 'undo':
      return undoLast(store, event.at).store;
    case 'reset-game':
      return resetGame(store, event.at);
    case 'reset-series':
      return resetSeries(store, event.at);
    case 'patch-settings':
      return patchSettings(store, event.patch, event.at);
    case 'set-game':
      return setActiveGame(store, event.index, event.at);
    case 'load':
      return {
        series: event.series,
        notice: {
          level: 'info',
          code: 'loaded',
          message: event.message ?? 'Board loaded.',
          at: event.at ?? Date.now(),
        },
      };
    case 'notify':
      return { ...store, notice: event.notice };
    case 'dismiss':
      return { ...store, notice: null };
    default:
      return store;
  }
}

function boardFingerprint(series: SeriesState): string {
  const settings = `${series.settings.blueTeam}|${series.settings.redTeam}|${series.settings.fearless}|${series.settings.bestOf}`;
  const games = series.games
    .map((game) => game.entries.map((entry) => `${entry.side}${entry.kind}${entry.championId}`).join(','))
    .join('/');
  return `${settings}#${games}`;
}

export function initialStore(now = Date.now()): DraftStore {
  if (typeof window !== 'undefined') {
    const saved = loadSeries(browserStore(), now);
    const hash = readShareHash(window.location.hash);
    if (hash) {
      const shared = decodeSeries(hash, now);
      if (shared) {
        // Reloading your own shared link should not look like someone else's board.
        if (saved && boardFingerprint(saved) === boardFingerprint(shared)) {
          return { series: saved, notice: null };
        }
        return {
          series: shared,
          notice: {
            level: 'info',
            code: 'shared-board',
            message: 'Shared board loaded from the link. Your own board is still saved in this browser.',
            at: now,
          },
        };
      }
      return {
        series: saved ?? createSeries({}, now),
        notice: {
          level: 'warn',
          code: 'bad-link',
          message: 'That share link is damaged, so the board in this browser was loaded instead.',
          at: now,
        },
      };
    }
    if (saved) return { series: saved, notice: null };
  }
  return { series: createSeries({}, now), notice: null };
}

export function notice(level: Notice['level'], code: string, message: string, at = Date.now()): Notice {
  return { level, code, message, at };
}
