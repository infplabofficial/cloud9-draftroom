import { describe, expect, it } from 'vitest';
import {
  analyzeTeam,
  computeShifts,
  historyFromSeries,
  parseHistoryCsv,
  parseHistoryJson,
  serializeCsv,
  serializeJson,
  teamsIn,
  tendencyProfile,
} from '../domain/tendencies';
import { fillSteps, makeStore } from './helpers';

/**
 * Four scrim games of the same opponent. The point of the fixture is the shift:
 * in games 1–2 "Red Ravens" bans Cyrin/Aurel, from game 3 they ban Kaelith.
 */
const CSV = `# Red Ravens scrim block, copied out of the team sheet
game,side,team,kind,champion,role
1,blue,Red Ravens,ban,cyrin,
1,blue,Red Ravens,ban,halvyn,
1,blue,Red Ravens,ban,aurel,
1,blue,Red Ravens,pick,morrow,SUP
1,blue,Red Ravens,pick,kaelith,BOT
1,blue,Red Ravens,pick,selvane,MID
1,blue,Red Ravens,pick,brakka,TOP
1,blue,Red Ravens,pick,grosk,JGL
2,blue,Red Ravens,ban,cyrin,
2,blue,Red Ravens,ban,halvyn,
2,blue,Red Ravens,ban,aurel,
2,blue,Red Ravens,pick,morrow,SUP
2,blue,Red Ravens,pick,kaelith,BOT
2,blue,Red Ravens,pick,selvane,MID
2,blue,Red Ravens,pick,brakka,TOP
2,blue,Red Ravens,pick,grosk,JGL
3,blue,Red Ravens,ban,kaelith,
3,blue,Red Ravens,ban,halvyn,
3,blue,Red Ravens,ban,wrenna,
3,blue,Red Ravens,pick,cyrin,MID
3,blue,Red Ravens,pick,zephira,BOT
3,blue,Red Ravens,pick,fennwick,SUP
3,blue,Red Ravens,pick,corvin,TOP
3,blue,Red Ravens,pick,rask,JGL
4,blue,Red Ravens,ban,kaelith,
4,blue,Red Ravens,ban,oriane,
4,blue,Red Ravens,ban,lumen,
4,blue,Red Ravens,pick,cyrin,MID
4,blue,Red Ravens,pick,zephira,BOT
4,blue,Red Ravens,pick,fennwick,SUP
4,blue,Red Ravens,pick,hespard,TOP
4,blue,Red Ravens,pick,iskar,JGL
1,red,Han River FC,ban,cyrin,
2,red,Han River FC,ban,kaelith,
`;

describe('scrim history parsing', () => {
  it('reads a CSV with a comment line and a free column order', () => {
    const result = parseHistoryCsv(CSV);
    expect(result.errors).toEqual([]);
    expect(result.value).toHaveLength(34);
    expect(result.value[0]).toMatchObject({
      game: 1,
      side: 'blue',
      team: 'Red Ravens',
      kind: 'ban',
      championId: 'cyrin',
    });
  });

  it('supports quoted team names containing commas', () => {
    const text = 'game,side,team,kind,champion\n1,blue,"Kings, Blue",ban,aurel';
    const result = parseHistoryCsv(text);
    expect(result.errors).toEqual([]);
    expect(result.value[0].team).toBe('Kings, Blue');
  });

  it('reports bad rows instead of throwing them away silently', () => {
    const text = 'game,side,team,kind,champion\nx,blue,A,ban,aurel\n1,middle,A,ban,aurel\n1,blue,A,steal,aurel\n1,blue,A,ban,';
    const result = parseHistoryCsv(text);
    expect(result.value).toHaveLength(0);
    expect(result.errors).toHaveLength(4);
    expect(result.errors[0]).toMatch(/game/);
    expect(result.errors[1]).toMatch(/blue or red/);
    expect(result.errors[2]).toMatch(/ban or pick/);
    expect(result.errors[3]).toMatch(/empty champion/);
  });

  it('names the missing columns', () => {
    const result = parseHistoryCsv('game,team,champion\n1,A,aurel');
    expect(result.errors[0]).toMatch(/Missing column/);
    expect(result.errors[0]).toMatch(/side/);
  });

  it('rejects malformed JSON and accepts the exported format', () => {
    expect(parseHistoryJson('{oops').errors[0]).toMatch(/valid JSON/);
    const records = parseHistoryCsv(CSV).value;
    const roundTrip = parseHistoryJson(serializeJson(records));
    expect(roundTrip.errors).toEqual([]);
    expect(roundTrip.value).toHaveLength(records.length);
    expect(roundTrip.value[0]).toMatchObject({ game: 1, kind: 'ban', championId: 'cyrin' });
  });
});

describe('opponent tendency report', () => {
  const records = parseHistoryCsv(CSV).value;

  it('lists the teams in the file', () => {
    expect(teamsIn(records)).toEqual(['Han River FC', 'Red Ravens']);
  });

  it('ranks ban and pick frequency over the opponent games only', () => {
    const tendency = analyzeTeam(records, 'Red Ravens');
    expect(tendency.games).toEqual([1, 2, 3, 4]);
    expect(tendency.totalBans).toBe(12);
    expect(tendency.totalPicks).toBe(20);
    expect(tendency.bans[0]).toMatchObject({ championId: 'halvyn', count: 3, share: 0.25 });
    expect(tendency.bans.some((entry) => entry.championId === 'kaelith' && entry.count === 2)).toBe(true);
  });

  it('derives the role mix of the opponent picks', () => {
    const tendency = analyzeTeam(records, 'Red Ravens');
    expect(tendency.roleShare).toEqual([
      { role: 'TOP', count: 4, share: 0.2 },
      { role: 'JGL', count: 4, share: 0.2 },
      { role: 'MID', count: 4, share: 0.2 },
      { role: 'BOT', count: 4, share: 0.2 },
      { role: 'SUP', count: 4, share: 0.2 },
    ]);
  });

  it('finds the first ban of every game', () => {
    const tendency = analyzeTeam(records, 'Red Ravens');
    expect(tendency.firstBans.map((entry) => entry.championId).sort()).toEqual(['cyrin', 'kaelith']);
  });

  it('computes the game-3 ban shift in percentage points', () => {
    const shifts = computeShifts(records.filter((record) => record.team === 'Red Ravens'), [1, 2, 3, 4]);
    const kaelith = shifts.find((shift) => shift.championId === 'kaelith');
    const cyrin = shifts.find((shift) => shift.championId === 'cyrin');
    expect(kaelith).toMatchObject({ deltaPp: 33, pivot: 3 });
    expect(kaelith?.earlierShare).toBe(0);
    expect(kaelith?.laterShare).toBeCloseTo(1 / 3, 5);
    expect(cyrin?.deltaPp).toBe(-33);
    const magnitudes = shifts.map((shift) => Math.abs(shift.deltaPp));
    expect(magnitudes).toEqual([...magnitudes].sort((a, b) => b - a));
  });

  it('turns the shift into a readable sentence', () => {
    const tendency = analyzeTeam(records, 'Red Ravens', (id) => id.toUpperCase());
    expect(
      tendency.sentences.some((line) => line.includes('ban share of KAELITH rose 0% → 33% (+33pp)')),
    ).toBe(true);
    expect(tendency.sentences.some((line) => line.startsWith('Red Ravens bans:'))).toBe(true);
    expect(tendency.sentences.some((line) => line.startsWith('Most-picked role:'))).toBe(true);
  });

  it('builds a compact profile for the recommendation engine', () => {
    const profile = tendencyProfile(records, 'red ravens');
    expect(profile.banRates.get('kaelith')).toBeCloseTo(2 / 12, 5);
    expect(profile.pickRates.get('cyrin')).toBeCloseTo(2 / 20, 5);
    expect(profile.banRates.get('wrenna')).toBeCloseTo(1 / 12, 5);
  });

  it('is empty, not broken, for a team with no records', () => {
    const tendency = analyzeTeam(records, 'Nobody');
    expect(tendency.games).toEqual([]);
    expect(tendency.bans).toEqual([]);
    expect(tendency.sentences).toEqual([]);
  });
});

describe('series → history export', () => {
  it('exports a live series in the same CSV shape it imports', () => {
    const store = fillSteps(makeStore({ blueTeam: 'Han River FC', redTeam: 'Red Ravens' }), 20);
    const history = historyFromSeries(store.series);
    expect(history).toHaveLength(20);
    expect(history[0]).toMatchObject({ game: 1, side: 'blue', team: 'Han River FC', kind: 'ban' });

    const parsed = parseHistoryCsv(serializeCsv(history));
    expect(parsed.errors).toEqual([]);
    expect(parsed.value).toHaveLength(20);
  });
});
