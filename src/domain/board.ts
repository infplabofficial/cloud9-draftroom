import { lockedChampions } from './fearless';
import { assignRoles, unplacedPicks } from './recommend';
import { ROLE_ORDER } from './roster';
import type { Role, Roster, SeriesState } from './types';

/**
 * Presentation model for a series: role-ordered picks and bans per side, per
 * game. Used by the PNG export, the copy-to-clipboard summary and the docs, so
 * that all three show exactly what the board shows.
 */

export interface BoardSlot {
  role: Role;
  championId: string | null;
  name: string | null;
}

export interface BoardTeam {
  team: string;
  picks: BoardSlot[];
  /** Picks with no free role slot (should be empty in a real draft, shown if not). */
  flex: Array<{ championId: string; name: string }>;
  bans: Array<{ championId: string; name: string }>;
}

export interface BoardGame {
  number: number;
  complete: boolean;
  blue: BoardTeam;
  red: BoardTeam;
  /** Champions removed from this game by the fearless rule. */
  lockedCount: number;
}

function teamOf(
  series: SeriesState,
  gameNumber: number,
  roster: Roster,
  team: string,
  side: 'blue' | 'red',
): BoardTeam {
  const game = series.games.find((candidate) => candidate.number === gameNumber);
  const entries = game?.entries ?? [];
  const picked = entries
    .filter((entry) => entry.side === side && entry.kind === 'pick')
    .map((entry) => roster.champions.find((champion) => champion.id === entry.championId))
    .filter((champion) => Boolean(champion));
  const assigned = assignRoles(picked as Roster['champions']);
  const picks: BoardSlot[] = ROLE_ORDER.map((role) => {
    const champion = assigned.get(role);
    return champion
      ? { role, championId: champion.id, name: champion.name }
      : { role, championId: null, name: null };
  });
  const flex = unplacedPicks(picked as Roster['champions']).map((champion) => ({
    championId: champion.id,
    name: champion.name,
  }));
  const bans = entries
    .filter((entry) => entry.side === side && entry.kind === 'ban')
    .map((entry) => ({
      championId: entry.championId,
      name: roster.champions.find((champion) => champion.id === entry.championId)?.name ?? entry.championId,
    }));
  return { team, picks, flex, bans };
}

export function boardModel(series: SeriesState, roster: Roster): BoardGame[] {
  return series.games.map((game) => ({
    number: game.number,
    complete: game.entries.length >= 20,
    blue: teamOf(series, game.number, roster, series.settings.blueTeam, 'blue'),
    red: teamOf(series, game.number, roster, series.settings.redTeam, 'red'),
    lockedCount: lockedChampions(series.games, game.number, series.settings.fearless).size,
  }));
}

export function boardText(game: BoardGame, settings: SeriesState['settings']): string {
  const line = (team: BoardTeam) =>
    `${team.team}\n  PICKS ${team.picks.map((slot) => `${slot.role} ${slot.name ?? '—'}`).join(' · ')}\n  BANS  ${
      team.bans.map((ban) => ban.name).join(', ') || '—'
    }`;
  return [
    `GAME ${game.number}${game.complete ? ' (complete)' : ''} — fearless mode: ${settings.fearless}`,
    line(game.blue),
    line(game.red),
    game.lockedCount > 0 ? `${game.lockedCount} champions locked by the fearless rule in this game.` : '',
  ]
    .filter(Boolean)
    .join('\n');
}
