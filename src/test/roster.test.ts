import { describe, expect, it } from 'vitest';
import { ROLE_ORDER, championById, roster, validateRoster } from '../domain/roster';
import { TAG_GLOSSARY } from '../domain/synergy';

describe('roster data', () => {
  it('passes its own integrity checks', () => {
    expect(validateRoster(roster)).toEqual([]);
  });

  it('has 72 champions with unique ids', () => {
    expect(roster.champions).toHaveLength(72);
    expect(new Set(roster.champions.map((champion) => champion.id)).size).toBe(72);
  });

  it('covers every role with at least 14 primary champions', () => {
    for (const role of ROLE_ORDER) {
      const count = roster.champions.filter((champion) => champion.roles[0] === role).length;
      expect(count, `${role} primary count`).toBeGreaterThanOrEqual(14);
    }
  });

  it('uses only tags the interaction model knows', () => {
    for (const champion of roster.champions) {
      for (const tag of champion.tags) {
        expect(TAG_GLOSSARY[tag], `${champion.id} uses unknown tag ${tag}`).toBeDefined();
      }
    }
  });

  it('is large enough for 50 unique picks and 20 bans in a best-of-5', () => {
    expect(roster.champions.length).toBeGreaterThanOrEqual(70);
  });

  it('resolves ids to champions', () => {
    expect(championById('aurel')?.name).toBe('Aurel');
    expect(championById('nope')).toBeUndefined();
  });

  it('flags a broken roster instead of accepting it', () => {
    const broken = {
      version: 'test',
      roles: ROLE_ORDER,
      champions: [
        { ...roster.champions[0], id: 'dup' },
        { ...roster.champions[1], id: 'dup' },
        { id: '', name: 'X', roles: ['MID' as const], tags: [], tier: 1 as const, damage: 'AD' as const },
      ],
    };
    const problems = validateRoster(broken);
    expect(problems.some((problem) => problem.includes('duplicate id'))).toBe(true);
    expect(problems.some((problem) => problem.includes('no tags'))).toBe(true);
    expect(problems.some((problem) => problem.includes('champion without id'))).toBe(true);
  });
});
