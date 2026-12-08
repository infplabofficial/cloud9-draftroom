/**
 * Domain types for DraftRoom.
 *
 * Everything in src/domain is free of React and of the DOM: the rules of a
 * fearless series are plain functions over plain data, which is what makes them
 * testable (see src/domain/*.test.ts).
 */

export type Side = 'blue' | 'red';
export type ActionKind = 'ban' | 'pick';
export type Phase = 'ban1' | 'pick1' | 'ban2' | 'pick2';
export type Role = 'TOP' | 'JGL' | 'MID' | 'BOT' | 'SUP';
export type Damage = 'AD' | 'AP' | 'MIXED';

/** How champions are locked across the series. */
export type FearlessMode =
  /** Only picks are locked (the official fearless rule). */
  | 'pick-only'
  /** Picks and bans are both locked (stricter house rule). */
  | 'pick-and-ban'
  /** No cross-game locks (classic draft). */
  | 'off';

export interface Champion {
  id: string;
  name: string;
  roles: Role[];
  tags: string[];
  tier: 1 | 2 | 3;
  damage: Damage;
}

export interface Roster {
  version: string;
  roles: Role[];
  champions: Champion[];
}

export interface DraftStep {
  /** 0-based position in the draft order. */
  index: number;
  side: Side;
  kind: ActionKind;
  phase: Phase;
}

export interface DraftEntry {
  stepIndex: number;
  side: Side;
  kind: ActionKind;
  championId: string;
  /** Wall-clock time of the action, used only for display and exports. */
  at: number;
}

export interface SeriesSettings {
  fearless: FearlessMode;
  blueTeam: string;
  redTeam: string;
  /** 3 or 5 games. */
  bestOf: 3 | 5;
  banSeconds: number;
  pickSeconds: number;
}

export interface GameState {
  number: number;
  entries: DraftEntry[];
  startedAt: number | null;
  completedAt: number | null;
}

export interface SeriesState {
  version: 1;
  id: string;
  settings: SeriesSettings;
  games: GameState[];
  activeGame: number;
  createdAt: number;
  updatedAt: number;
}

/** A user-facing, translatable explanation of a rejected action. */
export interface DraftError {
  code:
    | 'draft_complete'
    | 'already_used_in_game'
    | 'fearless_locked'
    | 'unknown_champion'
    | 'nothing_to_undo'
    | 'no_games_left';
  message: string;
  championId?: string;
  /** Game in which the champion was locked (fearless errors). */
  lockedInGame?: number;
}

export interface Notice {
  level: 'info' | 'warn';
  code: string;
  message: string;
  at: number;
}

export interface DraftStore {
  series: SeriesState;
  notice: Notice | null;
}
