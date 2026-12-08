import type {
  ActionKind,
  DraftEntry,
  FearlessMode,
  GameState,
  SeriesSettings,
  SeriesState,
  Side,
} from './types';

/**
 * Share links without a server.
 *
 * The whole series is compressed into a compact tuple form, then base64url
 * encoded into the URL hash. That keeps the board usable at a venue with no
 * network (the file itself works offline) while still letting a coach send a
 * finished draft to a player: the link *is* the database.
 */

const SHARE_VERSION = 1;
const SIDES: Side[] = ['blue', 'red'];
const KINDS: ActionKind[] = ['ban', 'pick'];
const FEARLESS: FearlessMode[] = ['pick-only', 'pick-and-ban', 'off'];

interface ShareDto {
  v: number;
  /** fearless mode index */
  f: number;
  /** best-of */
  n: number;
  /** team names */
  b: string;
  r: string;
  /** ban / pick seconds */
  bs: number;
  ps: number;
  /** games → entries as [sideIndex, kindIndex, championId] */
  g: Array<Array<[number, number, string]>>;
  /** active game index */
  a: number;
}

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): string | null {
  try {
    const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((value.length + 3) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function encodeSeries(series: SeriesState): string {
  const dto: ShareDto = {
    v: SHARE_VERSION,
    f: FEARLESS.indexOf(series.settings.fearless),
    n: series.settings.bestOf,
    b: series.settings.blueTeam,
    r: series.settings.redTeam,
    bs: series.settings.banSeconds,
    ps: series.settings.pickSeconds,
    g: series.games.map((game) =>
      game.entries.map((entry) => [SIDES.indexOf(entry.side), KINDS.indexOf(entry.kind), entry.championId] as [number, number, string]),
    ),
    a: series.activeGame,
  };
  return toBase64Url(JSON.stringify(dto));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * Validate anything that claims to be a series (share link, saved game, file
 * import). Unknown fields are dropped, impossible values are rejected — the
 * board never trusts a URL.
 */
export function sanitizeSeries(input: unknown, now = Date.now()): SeriesState | null {
  if (!isRecord(input)) return null;
  if (input.version !== 1) return null;
  if (!isRecord(input.settings)) return null;

  const settings = input.settings as Partial<SeriesSettings>;
  const fearless = FEARLESS.includes(settings.fearless as FearlessMode)
    ? (settings.fearless as FearlessMode)
    : 'pick-only';
  const bestOf = settings.bestOf === 3 ? 3 : 5;
  const clampSeconds = (value: unknown, fallback: number): number => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(5, Math.min(180, Math.round(number))) : fallback;
  };

  const gamesIn = Array.isArray(input.games) ? input.games : [];
  if (gamesIn.length !== bestOf) return null;

  const games: GameState[] = [];
  for (let index = 0; index < bestOf; index += 1) {
    const game = gamesIn[index];
    if (!isRecord(game)) return null;
    const entriesIn = Array.isArray(game.entries) ? game.entries : [];
    if (entriesIn.length > 20) return null;
    const entries: DraftEntry[] = [];
    for (const entryIn of entriesIn) {
      if (!isRecord(entryIn)) return null;
      const side = entryIn.side as Side;
      const kind = entryIn.kind as ActionKind;
      const championId = entryIn.championId;
      if (!SIDES.includes(side) || !KINDS.includes(kind) || typeof championId !== 'string') return null;
      entries.push({
        stepIndex: entries.length,
        side,
        kind,
        championId: championId.slice(0, 40),
        at: Number.isFinite(Number(entryIn.at)) ? Number(entryIn.at) : 0,
      });
    }
    games.push({
      number: index + 1,
      entries,
      startedAt: Number.isFinite(Number(game.startedAt)) ? Number(game.startedAt) : null,
      completedAt: Number.isFinite(Number(game.completedAt)) ? Number(game.completedAt) : null,
    });
  }

  const activeGame = Number(input.activeGame);
  return {
    version: 1,
    id: typeof input.id === 'string' && input.id ? input.id.slice(0, 40) : `shared-${now}`,
    settings: {
      fearless,
      blueTeam: String(settings.blueTeam ?? 'BLUE').slice(0, 24) || 'BLUE',
      redTeam: String(settings.redTeam ?? 'RED').slice(0, 24) || 'RED',
      bestOf,
      banSeconds: clampSeconds(settings.banSeconds, 30),
      pickSeconds: clampSeconds(settings.pickSeconds, 30),
    },
    games,
    activeGame: Number.isInteger(activeGame) ? Math.max(0, Math.min(bestOf - 1, activeGame)) : 0,
    createdAt: Number.isFinite(Number(input.createdAt)) ? Number(input.createdAt) : now,
    updatedAt: Number.isFinite(Number(input.updatedAt)) ? Number(input.updatedAt) : now,
  };
}

export function decodeSeries(encoded: string, now = Date.now()): SeriesState | null {
  if (!encoded || encoded.length > 20000) return null;
  const json = fromBase64Url(encoded.replace(/^#?d=/, ''));
  if (!json) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.v !== SHARE_VERSION) return null;

  const dto = parsed as unknown as ShareDto;
  if (!Array.isArray(dto.g)) return null;

  const games: GameState[] = dto.g.map((tuples, gameIndex) => {
    const entries: DraftEntry[] = [];
    const list = Array.isArray(tuples) ? tuples : [];
    for (const tuple of list.slice(0, 20)) {
      if (!Array.isArray(tuple) || tuple.length < 3) continue;
      const side = SIDES[tuple[0] as number];
      const kind = KINDS[tuple[1] as number];
      const championId = tuple[2];
      if (!side || !kind || typeof championId !== 'string') continue;
      entries.push({ stepIndex: entries.length, side, kind, championId: championId.slice(0, 40), at: 0 });
    }
    return { number: gameIndex + 1, entries, startedAt: null, completedAt: null };
  });

  return sanitizeSeries(
    {
      version: 1,
      id: `share-${now}`,
      settings: {
        fearless: FEARLESS[dto.f] ?? 'pick-only',
        blueTeam: dto.b,
        redTeam: dto.r,
        bestOf: dto.n === 3 ? 3 : 5,
        banSeconds: dto.bs,
        pickSeconds: dto.ps,
      },
      games,
      activeGame: dto.a,
      createdAt: now,
      updatedAt: now,
    },
    now,
  );
}

/** Build the full share URL against the current page (no server involved). */
export function buildShareUrl(series: SeriesState, baseUrl: string): string {
  const base = baseUrl.split('#')[0];
  return `${base}#d=${encodeSeries(series)}`;
}

export function readShareHash(hash: string): string | null {
  const match = /(?:^#?|&)d=([A-Za-z0-9\-_]+)/.exec(hash);
  return match ? match[1] : null;
}
