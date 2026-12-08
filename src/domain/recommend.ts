import { availability } from './fearless';
import { ROLE_PICK_ORDER, nextStep } from './order';
import type { TendencyProfile } from './tendencies';
import { allySynergy, counterScore } from './synergy';
import type { ActionKind, Champion, GameState, Role, Roster, SeriesState, Side } from './types';

export interface RecommendationBreakdown {
  role: number;
  synergy: number;
  counter: number;
  tier: number;
  tendency: number;
}

export interface Recommendation {
  championId: string;
  name: string;
  score: number;
  /** Short human-readable explanation lines, strongest first. */
  reasons: string[];
  breakdown: RecommendationBreakdown;
  /** Role this candidate would fill for the current side (pick steps only). */
  role: Role | null;
}

export interface RecommendOptions {
  side: Side;
  kind: ActionKind;
  /** Tendencies of the team on the other side of the board. */
  enemyTendency?: TendencyProfile | null;
  limit?: number;
  roster: Roster;
}

export function picksFor(side: Side, game: GameState, roster: Roster): Champion[] {
  const ids = game.entries.filter((entry) => entry.side === side && entry.kind === 'pick').map((entry) => entry.championId);
  return ids
    .map((id) => roster.champions.find((champion) => champion.id === id))
    .filter((champion): champion is Champion => Boolean(champion));
}

/**
 * Role assignment for a set of picks.
 *
 * A greedy pass ("first free role this champion can play") paints itself into a
 * corner with flex picks: two TOP/JGL champions and one JGL specialist can leave
 * a picked champion without a slot even though a valid 5-role assignment exists.
 * Real drafts always end with five roles filled, so this searches the tiny
 * assignment space (5 roles × ≤6 champions) and prefers assignments that cover
 * more champions, then primary roles over secondary ones.
 */
export function assignRoles(picks: Champion[]): Map<Role, Champion> {
  if (picks.length === 0) return new Map();
  let best: { map: Map<Role, Champion>; score: number } = { map: new Map(), score: -1 };
  const working = new Map<Role, Champion>();
  const used = new Array<boolean>(picks.length).fill(false);

  const visit = (roleIndex: number, score: number) => {
    if (roleIndex === ROLE_PICK_ORDER.length) {
      if (score > best.score) best = { map: new Map(working), score };
      return;
    }
    // Option A: leave this role empty.
    visit(roleIndex + 1, score);
    const role = ROLE_PICK_ORDER[roleIndex];
    picks.forEach((champion, index) => {
      if (used[index] || !champion.roles.includes(role)) return;
      used[index] = true;
      working.set(role, champion);
      visit(roleIndex + 1, score + (champion.roles[0] === role ? 2 : 1));
      working.delete(role);
      used[index] = false;
    });
  };

  visit(0, 0);
  return best.map;
}

export function openRoles(picks: Champion[]): Role[] {
  const assigned = assignRoles(picks);
  return ROLE_PICK_ORDER.filter((role) => !assigned.has(role));
}

/** Picks that the role layout could not place (more carries than roles). */
export function unplacedPicks(picks: Champion[]): Champion[] {
  const assigned = new Set([...assignRoles(picks).values()].map((champion) => champion.id));
  return picks.filter((champion) => !assigned.has(champion.id));
}

function roleFit(champion: Champion, open: Role[]): { score: number; role: Role | null } {
  if (open.length === 0) return { score: 0.1, role: null };
  const primary = champion.roles[0];
  if (primary && open.includes(primary)) return { score: 1, role: primary };
  const secondary = champion.roles.find((role) => open.includes(role));
  if (secondary) return { score: 0.65, role: secondary };
  return { score: 0, role: null };
}

function pct(value: number): string {
  return `${Math.round(value * 100)}%`;
}

/**
 * Score every legal champion for the current step.
 *
 * Pick steps weigh: role coverage › answering enemy picks › pairing with our
 * own picks › tier › what the opponent likes to ban.
 * Ban steps weigh: what the opponent actually picks › removing an answer to our
 * composition › tier.
 *
 * Every contribution is kept in `breakdown`, and the top ones become `reasons`,
 * so the panel can show *why* a champion is suggested.
 */
export function recommend(
  series: SeriesState,
  game: GameState,
  options: RecommendOptions,
): Recommendation[] {
  const { side, kind, roster } = options;
  const enemy: Side = side === 'blue' ? 'red' : 'blue';
  const ours = picksFor(side, game, roster);
  const theirs = picksFor(enemy, game, roster);
  const open = openRoles(ours);
  const tendency = options.enemyTendency ?? null;
  const limit = options.limit ?? 6;

  const results: Recommendation[] = [];

  for (const champion of roster.champions) {
    if (!availability(series, game.number, champion.id, roster).available) continue;

    const breakdown: RecommendationBreakdown = { role: 0, synergy: 0, counter: 0, tier: 0, tendency: 0 };
    const reasons: Array<{ weight: number; text: string }> = [];
    let role: Role | null = null;

    if (kind === 'pick') {
      const fit = roleFit(champion, open);
      role = fit.role;
      breakdown.role = fit.score * 3.2;
      if (fit.score === 1 && fit.role) {
        reasons.push({ weight: 3.4, text: `Fills the empty ${fit.role} slot` });
      } else if (fit.score > 0 && fit.role) {
        reasons.push({ weight: 2, text: `Flexes into ${fit.role}` });
      }

      let bestSynergy: { score: number; ownTag?: string; otherTag?: string; ally: Champion | null } = {
        score: 0,
        ally: null,
      };
      for (const ally of ours) {
        const pair = allySynergy(ally, champion);
        if (pair.score > bestSynergy.score) bestSynergy = { ...pair, ally };
      }
      breakdown.synergy = bestSynergy.score * 1.25;
      if (bestSynergy.score >= 2 && bestSynergy.ally) {
        reasons.push({
          weight: bestSynergy.score * 1.25,
          text: `Pairs with ${bestSynergy.ally.name}: ${bestSynergy.ownTag} + ${bestSynergy.otherTag}`,
        });
      }

      let bestCounter: { score: number; ownTag?: string; otherTag?: string; enemy: Champion | null } = {
        score: 0,
        enemy: null,
      };
      for (const target of theirs) {
        const pair = counterScore(target, champion);
        if (pair.score > bestCounter.score) bestCounter = { ...pair, enemy: target };
      }
      breakdown.counter = bestCounter.score * 1.45;
      if (bestCounter.score >= 2 && bestCounter.enemy) {
        reasons.push({
          weight: bestCounter.score * 1.45,
          text: `Answers ${bestCounter.enemy.name}: ${bestCounter.ownTag} beats ${bestCounter.otherTag}`,
        });
      }

      breakdown.tier = (3 - champion.tier) * 0.6;
      if (champion.tier === 1) reasons.push({ weight: 1.2, text: 'Tier-1 priority pick' });

      const enemyBanRate = tendency?.banRates.get(champion.id) ?? 0;
      breakdown.tendency = enemyBanRate * 2.5;
      if (enemyBanRate >= 0.15) {
        reasons.push({ weight: enemyBanRate * 2.5, text: `Opponent bans this in ${pct(enemyBanRate)} of games` });
      }
    } else {
      breakdown.tier = (3 - champion.tier) * 0.9;
      if (champion.tier === 1) reasons.push({ weight: 2.7, text: 'Tier-1 champion — remove it from the pool' });

      let bestThreat: { score: number; ownTag?: string; otherTag?: string; target: Champion | null } = {
        score: 0,
        target: null,
      };
      for (const ourPick of ours) {
        const pair = counterScore(ourPick, champion);
        if (pair.score > bestThreat.score) bestThreat = { ...pair, target: ourPick };
      }
      breakdown.counter = bestThreat.score * 1.5;
      if (bestThreat.score >= 2 && bestThreat.target) {
        reasons.push({
          weight: bestThreat.score * 1.5,
          text: `Counters your ${bestThreat.target.name}: ${bestThreat.ownTag} beats ${bestThreat.otherTag}`,
        });
      }

      const enemyPickRate = tendency?.pickRates.get(champion.id) ?? 0;
      breakdown.tendency = enemyPickRate * 6;
      if (enemyPickRate >= 0.1) {
        reasons.push({ weight: enemyPickRate * 6, text: `Opponent picks this in ${pct(enemyPickRate)} of games` });
      }
      if (champion.roles.length > 1) {
        breakdown.tendency += 0.3;
        reasons.push({ weight: 0.3, text: `Flex pick (${champion.roles.join(' / ')})` });
      }
    }

    const score =
      breakdown.role + breakdown.synergy + breakdown.counter + breakdown.tier + breakdown.tendency;

    results.push({
      championId: champion.id,
      name: champion.name,
      score: Math.round(score * 100) / 100,
      reasons: reasons
        .sort((a, b) => b.weight - a.weight)
        .slice(0, 3)
        .map((reason) => reason.text),
      breakdown,
      role,
    });
  }

  results.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return results.slice(0, limit);
}

/** Convenience wrapper: recommend for whatever step the board is on. */
export function recommendForStep(
  series: SeriesState,
  roster: Roster,
  enemyTendency: TendencyProfile | null = null,
  limit = 6,
): { step: ReturnType<typeof nextStep>; recommendations: Recommendation[] } {
  const game = series.games[Math.min(series.activeGame, series.games.length - 1)];
  if (!game) return { step: null, recommendations: [] };
  const step = nextStep(game);
  if (!step) return { step: null, recommendations: [] };
  return {
    step,
    recommendations: recommend(series, game, {
      side: step.side,
      kind: step.kind,
      enemyTendency,
      limit,
      roster,
    }),
  };
}
