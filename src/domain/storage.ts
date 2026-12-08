import { sanitizeSeries } from './share';
import type { SeriesState } from './types';

/**
 * Offline-first persistence. The board must survive a closed laptop at a venue
 * with no network, so every change is written to localStorage and restored on
 * the next load.
 */

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const STORAGE_KEY = 'draftroom.series.v1';

export function saveSeries(store: KeyValueStore, series: SeriesState): boolean {
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(series));
    return true;
  } catch {
    // Quota exceeded or storage disabled (private mode): keep playing.
    return false;
  }
}

export function loadSeries(store: KeyValueStore, now = Date.now()): SeriesState | null {
  let raw: string | null = null;
  try {
    raw = store.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    return sanitizeSeries(JSON.parse(raw), now);
  } catch {
    return null;
  }
}

export function clearSeries(store: KeyValueStore): void {
  try {
    store.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/** Browser adapter with a no-op fallback for SSR/tests. */
export function browserStore(): KeyValueStore {
  try {
    const probe = '__draftroom__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return {
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => undefined,
    };
  }
}
