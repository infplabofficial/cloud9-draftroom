import type { ActionKind, Role, SeriesState, Side } from './types';

/**
 * Opponent-tendency reporting.
 *
 * Coaches already keep scrim drafts in spreadsheets. This module turns that
 * sheet (or a JSON export of a DraftRoom series) into the three things a coach
 * actually reads before a series: what the opponent bans, what they pick, and
 * how that changed between games.
 */

export interface HistoryRecord {
  game: number;
  side: Side;
  team: string;
  kind: ActionKind;
  championId: string;
  role?: Role;
}

export const HISTORY_HEADER = 'game,side,team,kind,champion,role';

const VALID_KINDS: ActionKind[] = ['ban', 'pick'];
const VALID_SIDES: Side[] = ['blue', 'red'];
const VALID_ROLES: Role[] = ['TOP', 'JGL', 'MID', 'BOT', 'SUP'];

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      out.push(field);
      field = '';
    } else {
      field += char;
    }
  }
  out.push(field);
  return out.map((value) => value.trim());
}

export interface ParseResult<T> {
  value: T;
  errors: string[];
}

/**
 * Parse a scrim-history CSV.
 *
 * Required columns: game, side, team, kind, champion.
 * Optional: role. Header order is free, case-insensitive, `#` starts a comment
 * line, and quoted fields are supported so team names may contain commas.
 */
export function parseHistoryCsv(text: string): ParseResult<HistoryRecord[]> {
  const records: HistoryRecord[] = [];
  const errors: string[] = [];
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);

  let header: string[] | null = null;
  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index];
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    const cells = splitCsvLine(raw);
    if (!header) {
      header = cells.map((cell) => cell.toLowerCase());
      const required = ['game', 'side', 'team', 'kind', 'champion'];
      const missing = required.filter((column) => !header!.includes(column));
      if (missing.length > 0) {
        return { value: [], errors: [`Missing column(s): ${missing.join(', ')}`] };
      }
      continue;
    }
    const row: Record<string, string> = {};
    header.forEach((column, columnIndex) => {
      row[column] = cells[columnIndex] ?? '';
    });
    const lineNumber = index + 1;
    const game = Number.parseInt(row.game, 10);
    const side = row.side.toLowerCase() as Side;
    const kind = row.kind.toLowerCase() as ActionKind;
    const championId = row.champion.toLowerCase().replace(/\s+/g, '');
    const role = row.role ? (row.role.toUpperCase() as Role) : undefined;

    if (!Number.isFinite(game)) {
      errors.push(`Line ${lineNumber}: game "${row.game}" is not a number`);
      continue;
    }
    if (!VALID_SIDES.includes(side)) {
      errors.push(`Line ${lineNumber}: side "${row.side}" must be blue or red`);
      continue;
    }
    if (!VALID_KINDS.includes(kind)) {
      errors.push(`Line ${lineNumber}: kind "${row.kind}" must be ban or pick`);
      continue;
    }
    if (!championId) {
      errors.push(`Line ${lineNumber}: empty champion`);
      continue;
    }
    if (role && !VALID_ROLES.includes(role)) {
      errors.push(`Line ${lineNumber}: role "${row.role}" is not one of TOP/JGL/MID/BOT/SUP`);
      continue;
    }
    const record: HistoryRecord = { game, side, team: row.team || 'UNKNOWN', kind, championId };
    if (role) record.role = role;
    records.push(record);
  }

  if (!header) errors.push('No header row found.');
  return { value: records, errors };
}

export interface HistoryFile {
  format: 'draftroom.history';
  version: 1;
  exportedAt: string;
  records: HistoryRecord[];
}

export function parseHistoryJson(text: string): ParseResult<HistoryRecord[]> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { value: [], errors: ['Not valid JSON.'] };
  }
  const candidate = Array.isArray(parsed)
    ? parsed
    : (parsed as { records?: unknown })?.records;
  if (!Array.isArray(candidate)) {
    return { value: [], errors: ['Expected { "records": [...] } or a plain array.'] };
  }
  const records: HistoryRecord[] = [];
  const errors: string[] = [];
  candidate.forEach((item, index) => {
    const row = item as Partial<HistoryRecord> & { champion?: string };
    const game = Number(row.game);
    const championId = String(row.championId ?? row.champion ?? '').toLowerCase();
    const kind = String(row.kind ?? '').toLowerCase() as ActionKind;
    const side = String(row.side ?? '').toLowerCase() as Side;
    if (!Number.isFinite(game) || !championId || !VALID_KINDS.includes(kind) || !VALID_SIDES.includes(side)) {
      errors.push(`Record ${index + 1}: needs game, side, kind, championId`);
      return;
    }
    records.push({
      game,
      side,
      kind,
      championId,
      team: String(row.team ?? 'UNKNOWN'),
      ...(row.role && VALID_ROLES.includes(row.role) ? { role: row.role } : {}),
    });
  });
  return { value: records, errors };
}

export interface Frequency {
  championId: string;
  count: number;
  /** Share of that action type, 0..1. */
  share: number;
}

export interface BanShift {
  championId: string;
  earlierShare: number;
  laterShare: number;
  deltaPp: number;
  pivot: number;
}

export interface TeamTendency {
  team: string;
  games: number[];
  totalBans: number;
  totalPicks: number;
  bans: Frequency[];
  picks: Frequency[];
  roleShare: Array<{ role: Role; count: number; share: number }>;
  firstBans: Frequency[];
  shifts: BanShift[];
  /** Ready-to-read sentences for the panel and the export. */
  sentences: string[];
}

const ROLE_LIST: Role[] = ['TOP', 'JGL', 'MID', 'BOT', 'SUP'];

function topFrequencies(records: HistoryRecord[], limit = 5): Frequency[] {
  const counts = new Map<string, number>();
  for (const record of records) counts.set(record.championId, (counts.get(record.championId) ?? 0) + 1);
  const total = records.length || 1;
  return [...counts.entries()]
    .map(([championId, count]) => ({ championId, count, share: count / total }))
    .sort((a, b) => b.count - a.count || a.championId.localeCompare(b.championId))
    .slice(0, limit);
}

/** Share of bans per champion inside one bucket of games. */
function banShare(records: HistoryRecord[], games: number[]): Map<string, number> {
  const filtered = records.filter((record) => record.kind === 'ban' && games.includes(record.game));
  const total = filtered.length || 1;
  const counts = new Map<string, number>();
  for (const record of filtered) counts.set(record.championId, (counts.get(record.championId) ?? 0) + 1);
  const shares = new Map<string, number>();
  for (const [championId, count] of counts) shares.set(championId, count / total);
  return shares;
}

/**
 * "From game 3 the ban share of X moved from 20% to 50%" — the sentence the
 * plan calls for. Pivot is game 3 for a 3+ game sample (the point where a
 * fearless series starts to bite), game 2 otherwise.
 */
export function computeShifts(records: HistoryRecord[], games: number[], minDeltaPp = 15): BanShift[] {
  if (games.length < 2) return [];
  const pivot = games.length >= 3 ? Math.min(3, games[games.length - 1]) : games[games.length - 1];
  const earlierGames = games.filter((game) => game < pivot);
  const laterGames = games.filter((game) => game >= pivot);
  if (earlierGames.length === 0 || laterGames.length === 0) return [];

  const earlier = banShare(records, earlierGames);
  const later = banShare(records, laterGames);
  const champions = new Set([...earlier.keys(), ...later.keys()]);
  const shifts: BanShift[] = [];
  for (const championId of champions) {
    const before = earlier.get(championId) ?? 0;
    const after = later.get(championId) ?? 0;
    const deltaPp = Math.round((after - before) * 100);
    if (Math.abs(deltaPp) >= minDeltaPp) {
      shifts.push({ championId, earlierShare: before, laterShare: after, deltaPp, pivot });
    }
  }
  // Biggest movement first; on a tie, a champion they *added* outranks one they dropped.
  return shifts.sort((a, b) => Math.abs(b.deltaPp) - Math.abs(a.deltaPp) || b.deltaPp - a.deltaPp);
}

export function analyzeTeam(
  records: HistoryRecord[],
  team: string,
  nameOf: (championId: string) => string = (id) => id,
): TeamTendency {
  const own = records.filter((record) => record.team.toLowerCase() === team.toLowerCase());
  const games = [...new Set(own.map((record) => record.game))].sort((a, b) => a - b);
  const bans = own.filter((record) => record.kind === 'ban');
  const picks = own.filter((record) => record.kind === 'pick');

  const roleCounts = new Map<Role, number>();
  for (const record of picks) {
    if (!record.role) continue;
    roleCounts.set(record.role, (roleCounts.get(record.role) ?? 0) + 1);
  }
  const pickTotal = picks.length || 1;
  const roleShare = ROLE_LIST.map((role) => ({
    role,
    count: roleCounts.get(role) ?? 0,
    share: (roleCounts.get(role) ?? 0) / pickTotal,
  })).filter((entry) => entry.count > 0);

  const firstBans = topFrequencies(
    games.map((game) => {
      const gameBans = bans.filter((record) => record.game === game);
      return gameBans[0];
    }).filter((record): record is HistoryRecord => Boolean(record)),
    3,
  );

  const shifts = computeShifts(own, games);
  const topBans = topFrequencies(bans);
  const topPicks = topFrequencies(picks);

  const sentences: string[] = [];
  if (topBans.length > 0) {
    sentences.push(
      `${team} bans: ${topBans
        .slice(0, 3)
        .map((entry) => `${nameOf(entry.championId)} ${Math.round(entry.share * 100)}%`)
        .join(', ')}.`,
    );
  }
  if (topPicks.length > 0) {
    sentences.push(
      `${team} picks: ${topPicks
        .slice(0, 3)
        .map((entry) => `${nameOf(entry.championId)} ${Math.round(entry.share * 100)}%`)
        .join(', ')}.`,
    );
  }
  for (const shift of shifts.slice(0, 2)) {
    const direction = shift.deltaPp > 0 ? 'rose' : 'fell';
    const sign = shift.deltaPp > 0 ? '+' : '';
    sentences.push(
      `From game ${shift.pivot} the ban share of ${nameOf(shift.championId)} ${direction} ` +
        `${Math.round(shift.earlierShare * 100)}% → ${Math.round(shift.laterShare * 100)}% (${sign}${shift.deltaPp}pp).`,
    );
  }
  if (roleShare.length > 0) {
    const top = [...roleShare].sort((a, b) => b.count - a.count)[0];
    sentences.push(`Most-picked role: ${top.role} (${Math.round(top.share * 100)}% of picks).`);
  }

  return {
    team,
    games,
    totalBans: bans.length,
    totalPicks: picks.length,
    bans: topBans,
    picks: topPicks,
    roleShare,
    firstBans,
    shifts,
    sentences,
  };
}

export interface TendencyProfile {
  team: string;
  /** champion id → share of that team's bans (0..1). */
  banRates: Map<string, number>;
  pickRates: Map<string, number>;
}

/** Compact form used by the recommendation engine. */
export function tendencyProfile(records: HistoryRecord[], team: string): TendencyProfile {
  const own = records.filter((record) => record.team.toLowerCase() === team.toLowerCase());
  const bans = own.filter((record) => record.kind === 'ban');
  const picks = own.filter((record) => record.kind === 'pick');
  const toRates = (list: HistoryRecord[]): Map<string, number> => {
    const total = list.length || 1;
    const rates = new Map<string, number>();
    for (const record of list) rates.set(record.championId, (rates.get(record.championId) ?? 0) + 1 / total);
    return rates;
  };
  return { team, banRates: toRates(bans), pickRates: toRates(picks) };
}

export function teamsIn(records: HistoryRecord[]): string[] {
  return [...new Set(records.map((record) => record.team))].sort((a, b) => a.localeCompare(b));
}

/** Export a live series as history, so a team can build a scrim database. */
export function historyFromSeries(series: SeriesState): HistoryRecord[] {
  const teams = { blue: series.settings.blueTeam, red: series.settings.redTeam };
  const records: HistoryRecord[] = [];
  for (const game of series.games) {
    for (const entry of game.entries) {
      records.push({
        game: game.number,
        side: entry.side,
        team: teams[entry.side],
        kind: entry.kind,
        championId: entry.championId,
      });
    }
  }
  return records;
}

export function serializeCsv(records: HistoryRecord[]): string {
  const lines = [HISTORY_HEADER];
  for (const record of records) {
    const team = /[",\n]/.test(record.team) ? `"${record.team.replace(/"/g, '""')}"` : record.team;
    lines.push([record.game, record.side, team, record.kind, record.championId, record.role ?? ''].join(','));
  }
  return lines.join('\n');
}

export function serializeJson(records: HistoryRecord[], now = new Date()): string {
  const file: HistoryFile = {
    format: 'draftroom.history',
    version: 1,
    exportedAt: now.toISOString(),
    records,
  };
  return JSON.stringify(file, null, 2);
}
