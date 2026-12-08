import type { ActionKind, DraftEntry, DraftStep, GameState, Phase, Side } from './types';

/**
 * The competitive draft order used by major leagues (5 bans + 5 picks a side):
 *
 *   bans   B R B R B R          (3 each)
 *   picks  B R R B B R          (3 each, blue first pick)
 *   bans   R B R B              (2 each)
 *   picks  R B B R              (2 each, red first pick of the second phase)
 *
 * 20 steps in total. Keeping the order as data (instead of hard-coded
 * if-statements) is what lets the board support other rule sets later.
 */
const ORDER: ReadonlyArray<readonly [Side, ActionKind, Phase]> = [
  ['blue', 'ban', 'ban1'],
  ['red', 'ban', 'ban1'],
  ['blue', 'ban', 'ban1'],
  ['red', 'ban', 'ban1'],
  ['blue', 'ban', 'ban1'],
  ['red', 'ban', 'ban1'],
  ['blue', 'pick', 'pick1'],
  ['red', 'pick', 'pick1'],
  ['red', 'pick', 'pick1'],
  ['blue', 'pick', 'pick1'],
  ['blue', 'pick', 'pick1'],
  ['red', 'pick', 'pick1'],
  ['red', 'ban', 'ban2'],
  ['blue', 'ban', 'ban2'],
  ['red', 'ban', 'ban2'],
  ['blue', 'ban', 'ban2'],
  ['red', 'pick', 'pick2'],
  ['blue', 'pick', 'pick2'],
  ['blue', 'pick', 'pick2'],
  ['red', 'pick', 'pick2'],
];

export const DRAFT_ORDER: DraftStep[] = ORDER.map(([side, kind, phase], index) => ({
  index,
  side,
  kind,
  phase,
}));

export const TOTAL_STEPS = DRAFT_ORDER.length;
export const BANS_PER_SIDE = 5;
export const PICKS_PER_SIDE = 5;

export class DraftSequenceError extends Error {}

/** Steps of a draft, optionally truncated (used by tests and by Bo3/Bo5 rules). */
export function buildDraftOrder(): DraftStep[] {
  return DRAFT_ORDER.map((step) => ({ ...step }));
}

export function stepAt(stepIndex: number): DraftStep | undefined {
  return DRAFT_ORDER[stepIndex];
}

export function isGameComplete(game: GameState): boolean {
  return game.entries.length >= TOTAL_STEPS;
}

/** The step the next action will fill, or null when the draft is done. */
export function nextStep(game: GameState): DraftStep | null {
  if (isGameComplete(game)) return null;
  return DRAFT_ORDER[game.entries.length] ?? null;
}

export function entriesOf<T extends { side: Side; kind: ActionKind }>(entries: T[], side: Side, kind: ActionKind): T[] {
  return entries.filter((entry) => entry.side === side && entry.kind === kind);
}

export function countOf<T extends { side: Side; kind: ActionKind }>(entries: T[], side: Side, kind: ActionKind): number {
  return entriesOf(entries, side, kind).length;
}

/**
 * Which role a side still needs, in pick order. In a live draft roles are
 * flexible, but a coach board has to answer "what is still missing", so the
 * first free slot is labelled with the role order below.
 */
export const ROLE_PICK_ORDER = ['TOP', 'JGL', 'MID', 'BOT', 'SUP'] as const;

export function pickedChampionIds(entries: DraftEntry[], side?: Side): string[] {
  return entries
    .filter((entry) => entry.kind === 'pick' && (side ? entry.side === side : true))
    .map((entry) => entry.championId);
}

export function bannedChampionIds(entries: DraftEntry[], side?: Side): string[] {
  return entries
    .filter((entry) => entry.kind === 'ban' && (side ? entry.side === side : true))
    .map((entry) => entry.championId);
}

/** Human-readable label such as "BAN 2 · BLUE" for the step banner. */
export function formatStep(step: DraftStep | null): string {
  if (!step) return 'DRAFT COMPLETE';
  const side = step.side === 'blue' ? 'BLUE' : 'RED';
  const kind = step.kind === 'ban' ? 'BAN' : 'PICK';
  const phase = step.phase === 'ban1' ? '1' : step.phase === 'pick1' ? '1' : '2';
  return `${kind} ${phase} · ${side}`;
}
