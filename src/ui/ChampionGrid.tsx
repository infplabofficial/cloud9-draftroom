import { useMemo, useRef, useState } from 'react';
import { availability } from '../domain/fearless';
import { ROLE_ORDER } from '../domain/roster';
import type { Roster, Role, SeriesState } from '../domain/types';
import { Sigil } from './Sigil';

type TileState = 'available' | 'picked' | 'banned' | 'locked';

interface TileInfo {
  state: TileState;
  badge: string | null;
  pickedSide: 'blue' | 'red' | null;
  lockedIn: number | null;
}

function tileInfo(series: SeriesState, gameNumber: number, championId: string, roster: Roster): TileInfo {
  const result = availability(series, gameNumber, championId, roster);
  if (result.available) return { state: 'available', badge: null, pickedSide: null, lockedIn: null };
  if (result.reason === 'used-in-game') {
    const game = series.games.find((candidate) => candidate.number === gameNumber);
    const entry = game?.entries.find((candidate) => candidate.championId === championId);
    return {
      state: result.usedAs === 'ban' ? 'banned' : 'picked',
      badge: result.usedAs === 'ban' ? 'BAN' : 'PICK',
      pickedSide: entry?.side ?? null,
      lockedIn: null,
    };
  }
  if (result.reason === 'fearless') {
    return { state: 'locked', badge: `G${result.lockedInGame}`, pickedSide: null, lockedIn: result.lockedInGame ?? null };
  }
  return { state: 'locked', badge: '?', pickedSide: null, lockedIn: null };
}

export function ChampionGrid({
  series,
  gameNumber,
  roster,
  recommended,
  scores,
  onPick,
  disabled,
}: {
  series: SeriesState;
  gameNumber: number;
  roster: Roster;
  recommended: string[];
  scores: Map<string, number>;
  onPick: (championId: string) => void;
  disabled: boolean;
}) {
  const [query, setQuery] = useState('');
  const [role, setRole] = useState<Role | 'ALL'>('ALL');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sort, setSort] = useState<'az' | 'score'>('az');
  const searchRef = useRef<HTMLInputElement>(null);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return roster.champions
      .map((champion) => ({ champion, info: tileInfo(series, gameNumber, champion.id, roster) }))
      .filter(({ champion }) => (role === 'ALL' ? true : champion.roles.includes(role)))
      .filter(({ champion }) =>
        needle ? champion.name.toLowerCase().includes(needle) || champion.tags.some((tag) => tag.includes(needle)) : true,
      )
      .filter(({ info }) => (availableOnly ? info.state === 'available' : true))
      .sort((a, b) => {
        if (sort === 'score') {
          const diff = (scores.get(b.champion.id) ?? -1) - (scores.get(a.champion.id) ?? -1);
          if (diff !== 0) return diff;
        }
        return a.champion.name.localeCompare(b.champion.name);
      });
  }, [query, role, availableOnly, sort, roster, series, gameNumber, scores]);

  const availableCount = rows.filter((row) => row.info.state === 'available').length;

  return (
    <section className="dock" aria-label="Champion pool">
      <div className="dock-head">
        <div className="search">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            ref={searchRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search champion or tag  ( / )"
            aria-label="Search champion"
          />
        </div>
        <div className="filters" role="group" aria-label="Role filter">
          {(['ALL', ...ROLE_ORDER] as const).map((value) => (
            <button
              key={value}
              className="chip"
              data-active={role === value}
              onClick={() => setRole(value)}
              aria-pressed={role === value}
            >
              {value}
            </button>
          ))}
        </div>
        <div className="filters">
          <button className="chip" data-active={availableOnly} onClick={() => setAvailableOnly((value) => !value)}>
            Selectable only
          </button>
          <button className="chip" data-active={sort === 'score'} onClick={() => setSort(sort === 'score' ? 'az' : 'score')}>
            Sort: {sort === 'score' ? 'suggestion' : 'A–Z'}
          </button>
        </div>
        <div className="dock-meta">
          <span>
            {availableCount} selectable
          </span>
          <span>G{gameNumber}</span>
        </div>
      </div>
      <div className="grid-scroll">
        {rows.length === 0 ? (
          <div className="grid-empty">No champion matches that filter.</div>
        ) : (
          <div className="grid">
            {rows.map(({ champion, info }) => {
              const isRecommended = recommended.includes(champion.id);
              return (
                <button
                  key={champion.id}
                  className="tile"
                  data-state={info.state}
                  data-picked-side={info.pickedSide ?? undefined}
                  data-recommended={isRecommended}
                  disabled={info.state !== 'available' || disabled}
                  onClick={() => onPick(champion.id)}
                  title={
                    info.state === 'available'
                      ? `${champion.name} — ${champion.roles.join('/')} · ${champion.tags.join(', ')}`
                      : info.state === 'locked'
                        ? `${champion.name} — locked by the fearless rule (game ${info.lockedIn})`
                        : `${champion.name} — ${info.badge?.toLowerCase()} this game`
                  }
                >
                  {info.badge ? (
                    <span className={`tile-badge ${info.state === 'locked' ? '' : 'used'}`}>{info.badge}</span>
                  ) : null}
                  <Sigil id={champion.id} name={champion.name} size={38} />
                  <span className="tname">{champion.name}</span>
                  <span className="troles">{champion.roles.join(' · ')}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
