import type { Champion } from './types';

/**
 * Champion interaction model.
 *
 * The board does not ship a win-rate database. Instead every champion carries a
 * few tags ("engage", "peel", "hypercarry"…) and two small hand-written tables
 * describe how those tags combine. That keeps the recommendation explainable:
 * every suggested champion comes with the pair of tags that produced its score,
 * so a coach can accept or reject the reasoning instead of trusting a number.
 */

/** Ally tag pair → points. Looked up in both directions. */
export const ALLY_SYNERGY: Record<string, Record<string, number>> = {
  engage: { followup: 3, frontline: 2, dive: 1.5, burst: 1.5 },
  dive: { followup: 2.5, frontline: 2, engage: 1.5, mobility: 1 },
  frontline: { hypercarry: 3, scaling: 2, dps: 2, peel: 1.5 },
  peel: { hypercarry: 3, dps: 1.5, enchanter: 1 },
  enchanter: { hypercarry: 2.5, dps: 2, scaling: 1 },
  poke: { disengage: 2.5, waveclear: 1.5, zone: 1 },
  catchout: { burst: 2.5, hook: 2 },
  hook: { burst: 2.5 },
  splitpush: { zone: 1 },
  sustain: { earlygame: 1.5 },
  earlygame: { catchout: 1.5 },
  scaling: { frontline: 2 },
  zone: { poke: 1.5 },
  dps: { peel: 1.5, enchanter: 1.5 },
};

/** Candidate tag answers enemy tag → points. One direction only. */
export const COUNTERS: Record<string, Record<string, number>> = {
  disengage: { engage: 3, dive: 2 },
  peel: { dive: 2.5, burst: 1.5 },
  tankbuster: { frontline: 3 },
  earlygame: { scaling: 2 },
  catchout: { hypercarry: 2.5, poke: 1 },
  poke: { earlygame: 1.5 },
  waveclear: { splitpush: 2 },
  mobility: { catchout: 1.5, hook: 1 },
  engage: { poke: 2, zone: 1.5 },
  sustain: { poke: 2 },
  burst: { enchanter: 2 },
  dive: { enchanter: 2.5, hypercarry: 1.5 },
};

export interface PairScore {
  score: number;
  /** The two tags that produced the score, for the explanation line. */
  ownTag?: string;
  otherTag?: string;
}

function lookup(table: Record<string, Record<string, number>>, own: string, other: string): number {
  return table[own]?.[other] ?? 0;
}

/** Best ally pairing between two champions (max over tag pairs). */
export function allySynergy(ally: Champion, candidate: Champion): PairScore {
  let best: PairScore = { score: 0 };
  for (const ownTag of candidate.tags) {
    for (const otherTag of ally.tags) {
      const score = lookup(ALLY_SYNERGY, ownTag, otherTag);
      if (score > best.score) best = { score, ownTag, otherTag };
    }
  }
  return best;
}

/** Best answer the candidate has against an enemy champion (max over tag pairs). */
export function counterScore(enemy: Champion, candidate: Champion): PairScore {
  let best: PairScore = { score: 0 };
  for (const ownTag of candidate.tags) {
    for (const otherTag of enemy.tags) {
      const score = lookup(COUNTERS, ownTag, otherTag);
      if (score > best.score) best = { score, ownTag, otherTag };
    }
  }
  return best;
}

/** Descriptive tag vocabulary used by tooltips and by the docs. */
export const TAG_GLOSSARY: Record<string, string> = {
  engage: 'hard engage / teamfight start',
  followup: 'AoE follow-up damage',
  dive: 'dive the backline',
  frontline: 'frontline / soak damage',
  peel: 'peel for carries',
  enchanter: 'buff and heal a carry',
  hypercarry: 'late-game carry',
  scaling: 'scales into the late game',
  earlygame: 'wins the first 15 minutes',
  poke: 'ranged poke',
  disengage: 'disengage / reset fights',
  catchout: 'picks off isolated targets',
  burst: 'single-target burst',
  waveclear: 'clears waves fast',
  splitpush: 'side-lane pressure',
  sustain: 'sustain in lane and fights',
  zone: 'area denial',
  tankbuster: 'kills tanks',
  mobility: 'high mobility',
  dps: 'sustained damage',
  hook: 'long-range hook',
  duel: '1v1 side-lane duel',
};
