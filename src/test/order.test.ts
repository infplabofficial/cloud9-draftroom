import { describe, expect, it } from 'vitest';
import {
  BANS_PER_SIDE,
  DRAFT_ORDER,
  PICKS_PER_SIDE,
  TOTAL_STEPS,
  countOf,
  formatStep,
  isGameComplete,
  nextStep,
  stepAt,
} from '../domain/order';
import { makeStore } from './helpers';
import type { GameState } from '../domain/types';

describe('draft order', () => {
  it('has 20 steps: 10 bans and 10 picks', () => {
    expect(TOTAL_STEPS).toBe(20);
    expect(DRAFT_ORDER.filter((step) => step.kind === 'ban')).toHaveLength(10);
    expect(DRAFT_ORDER.filter((step) => step.kind === 'pick')).toHaveLength(10);
  });

  it('gives each side exactly five bans and five picks', () => {
    const steps = DRAFT_ORDER;
    expect(countOf(steps, 'blue', 'ban')).toBe(BANS_PER_SIDE);
    expect(countOf(steps, 'red', 'ban')).toBe(BANS_PER_SIDE);
    expect(countOf(steps, 'blue', 'pick')).toBe(PICKS_PER_SIDE);
    expect(countOf(steps, 'red', 'pick')).toBe(PICKS_PER_SIDE);
  });

  it('matches the competitive sequence used by major leagues', () => {
    const seq = DRAFT_ORDER.map((step) => `${step.side[0]}${step.kind[0]}`).join(' ');
    expect(seq).toBe(
      [
        'bb', 'rb', 'bb', 'rb', 'bb', 'rb',
        'bp', 'rp', 'rp', 'bp', 'bp', 'rp',
        'rb', 'bb', 'rb', 'bb',
        'rp', 'bp', 'bp', 'rp',
      ].join(' '),
    );
  });

  it('blue gets first pick and red gets first pick of the second phase', () => {
    expect(DRAFT_ORDER[0]).toMatchObject({ side: 'blue', kind: 'ban', phase: 'ban1' });
    expect(DRAFT_ORDER[6]).toMatchObject({ side: 'blue', kind: 'pick', phase: 'pick1' });
    expect(DRAFT_ORDER[12]).toMatchObject({ side: 'red', kind: 'ban', phase: 'ban2' });
    expect(DRAFT_ORDER[16]).toMatchObject({ side: 'red', kind: 'pick', phase: 'pick2' });
  });

  it('returns the next step from the number of entries already applied', () => {
    const store = makeStore();
    const game = store.series.games[0];
    expect(nextStep(game)?.index).toBe(0);

    const sixEntries = {
      ...game,
      entries: DRAFT_ORDER.slice(0, 6).map((step, index) => ({
        stepIndex: index,
        side: step.side,
        kind: step.kind,
        championId: `c${index}`,
        at: 0,
      })),
    };
    expect(nextStep(sixEntries)).toMatchObject({ index: 6, side: 'blue', kind: 'pick' });
  });

  it('reports completion at 20 entries and refuses to go further', () => {
    const store = makeStore();
    const full: GameState = {
      ...store.series.games[0],
      entries: DRAFT_ORDER.map((step) => ({
        stepIndex: step.index,
        side: step.side,
        kind: step.kind,
        championId: `c${step.index}`,
        at: 0,
      })),
    };
    expect(isGameComplete(full)).toBe(true);
    expect(nextStep(full)).toBeNull();
  });

  it('formats the step banner', () => {
    expect(formatStep(stepAt(13) ?? null)).toBe('BAN 2 · BLUE');
    expect(formatStep(stepAt(18) ?? null)).toBe('PICK 2 · BLUE');
    expect(formatStep(null)).toBe('DRAFT COMPLETE');
  });
});
