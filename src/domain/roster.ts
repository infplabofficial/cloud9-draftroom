import rawRoster from '../data/roster.json';
import type { Champion, Roster, Role } from './types';

/**
 * The roster is data, not code: swapping the JSON is enough to run the board on
 * another champion set (see README, "Data"). The demo roster is original
 * content written for this submission.
 */
export const roster: Roster = rawRoster as unknown as Roster;

const byId = new Map<string, Champion>(roster.champions.map((champion) => [champion.id, champion]));

export function championById(id: string): Champion | undefined {
  return byId.get(id);
}

export function championName(id: string): string {
  return byId.get(id)?.name ?? id;
}

export const ROLE_ORDER: Role[] = ['TOP', 'JGL', 'MID', 'BOT', 'SUP'];

/** Integrity checks for the roster file — asserted by roster.test.ts. */
export function validateRoster(candidate: Roster): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const champion of candidate.champions) {
    if (!champion.id) problems.push('champion without id');
    if (seen.has(champion.id)) problems.push(`duplicate id: ${champion.id}`);
    seen.add(champion.id);
    if (champion.roles.length === 0) problems.push(`${champion.id}: no role`);
    for (const role of champion.roles) {
      if (!ROLE_ORDER.includes(role)) problems.push(`${champion.id}: unknown role ${role}`);
    }
    if (champion.tags.length < 1) problems.push(`${champion.id}: no tags`);
    if (![1, 2, 3].includes(champion.tier)) problems.push(`${champion.id}: bad tier`);
  }
  for (const role of ROLE_ORDER) {
    const count = candidate.champions.filter((champion) => champion.roles[0] === role).length;
    if (count < 10) problems.push(`role ${role} has only ${count} primary champions`);
  }
  return problems;
}
