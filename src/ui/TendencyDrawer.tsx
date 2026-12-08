import { useEffect, useMemo, useRef, useState } from 'react';
import demoCsv from '../data/demo-scrim-history.csv?raw';
import { historyFromSeries, parseHistoryCsv, parseHistoryJson, serializeCsv } from '../domain/tendencies';
import type { HistoryRecord, TeamTendency, TendencyProfile } from '../domain/tendencies';
import { tendencyProfile, analyzeTeam, teamsIn } from '../domain/tendencies';
import type { Roster, SeriesState } from '../domain/types';

function downloadText(filename: string, text: string) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function TendencyDrawer({
  open,
  onClose,
  roster,
  series,
  defaultTeam,
  onProfileChange,
}: {
  open: boolean;
  onClose: () => void;
  roster: Roster;
  series: SeriesState;
  defaultTeam: string;
  onProfileChange: (profile: TendencyProfile | null) => void;
}) {
  const [text, setText] = useState(demoCsv);
  const [records, setRecords] = useState<HistoryRecord[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [team, setTeam] = useState(defaultTeam);
  const [useForRecs, setUseForRecs] = useState(true);
  const fileRef = useRef<HTMLInputElement>(null);

  const nameOf = useMemo(
    () => (id: string) => roster.champions.find((champion) => champion.id === id)?.name ?? id,
    [roster],
  );

  // Load the shipped demo block once the drawer opens for the first time.
  useEffect(() => {
    if (!open || records.length > 0) return;
    const parsed = parseHistoryCsv(demoCsv);
    setRecords(parsed.value);
    setErrors(parsed.errors);
  }, [open, records.length]);

  const teams = teamsIn(records);

  useEffect(() => {
    if (records.length === 0) return;
    if (teams.length > 0 && !teams.includes(team)) setTeam(teams[0]);
  }, [records, teams, team]);

  const tendency: TeamTendency | null = useMemo(() => {
    if (records.length === 0 || !team) return null;
    return analyzeTeam(records, team, nameOf);
  }, [records, team, nameOf]);

  useEffect(() => {
    if (!useForRecs || !tendency || tendency.games.length === 0) {
      onProfileChange(null);
      return;
    }
    onProfileChange(tendencyProfile(records, tendency.team));
  }, [useForRecs, tendency, records, onProfileChange]);

  const apply = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const parsed =
      trimmed.startsWith('{') || trimmed.startsWith('[') ? parseHistoryJson(trimmed) : parseHistoryCsv(trimmed);
    setRecords(parsed.value);
    setErrors(parsed.errors);
  };

  if (!open) return null;

  return (
    <>
      <div className="scrim" onClick={onClose} aria-hidden="true" />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Opponent scouting report">
        <div className="drawer-head">
          <div>
            <div className="drawer-title">Scouting report</div>
            <div className="drawer-sub">
              {records.length} actions · {teams.length} teams
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="drawer-body">
          <div className="row">
            <div className="field" style={{ flex: 1 }}>
              <label htmlFor="scout-team">Opponent</label>
              <select id="scout-team" value={team} onChange={(event) => setTeam(event.target.value)}>
                {(teams.length > 0 ? teams : [team]).map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field" style={{ justifyContent: 'flex-end' }}>
              <label>Suggestions</label>
              <button className="chip" data-active={useForRecs} onClick={() => setUseForRecs((value) => !value)}>
                {useForRecs ? 'Using this report' : 'Not used'}
              </button>
            </div>
          </div>

          {tendency && tendency.games.length > 0 ? (
            <>
              <div className="panel">
                <h4>Ban priority (top 5)</h4>
                {tendency.bans.map((frequency) => (
                  <div className="freq" key={frequency.championId}>
                    <span className="nm">{nameOf(frequency.championId)}</span>
                    <span className="bar">
                      <span style={{ width: `${Math.round(frequency.share * 100)}%` }} />
                    </span>
                    <span className="pct">{Math.round(frequency.share * 100)}%</span>
                  </div>
                ))}
              </div>

              <div className="panel">
                <h4>Pick priority (top 5)</h4>
                {tendency.picks.map((frequency) => (
                  <div className="freq" key={frequency.championId}>
                    <span className="nm">{nameOf(frequency.championId)}</span>
                    <span className="bar">
                      <span style={{ width: `${Math.round(frequency.share * 100)}%` }} />
                    </span>
                    <span className="pct">{Math.round(frequency.share * 100)}%</span>
                  </div>
                ))}
              </div>

              <div className="panel">
                <h4>What changed between games</h4>
                <ul className="sentences">
                  {tendency.sentences.map((sentence) => (
                    <li key={sentence}>{sentence}</li>
                  ))}
                </ul>
                {tendency.shifts.length === 0 ? (
                  <p className="hint" style={{ color: 'var(--muted)', fontSize: 11 }}>
                    Not enough games for a shift report yet — three games make the pattern readable.
                  </p>
                ) : null}
              </div>

              <div className="panel">
                <h4>Role mix</h4>
                <div className="roles-mix">
                  {tendency.roleShare.map((entry) => (
                    <span key={entry.role}>
                      {entry.role} {Math.round(entry.share * 100)}%
                    </span>
                  ))}
                </div>
              </div>

              <div className="row">
                <button
                  className="btn"
                  onClick={() => downloadText(`scout-${tendency.team.replace(/\s+/g, '-').toLowerCase()}.csv`, serializeCsv(records))}
                >
                  Export CSV
                </button>
                <button className="btn" onClick={() => apply(serializeCsv(historyFromSeries(series)))}>
                  Use this series ({historyFromSeries(series).length})
                </button>
              </div>
            </>
          ) : (
            <div className="panel">
              <h4>No data yet</h4>
              <p className="hint">Paste a scrim CSV or load the demo block to see the report.</p>
            </div>
          )}

          <div className="field">
            <label htmlFor="scout-text">Paste CSV / JSON</label>
            <textarea
              id="scout-text"
              value={text}
              onChange={(event) => setText(event.target.value)}
              spellCheck={false}
              placeholder="game,side,team,kind,champion,role"
            />
            <span className="hint">
              Columns: game, side, team, kind, champion (role optional). A DraftRoom series export works too.
            </span>
          </div>

          <div className="row">
            <button className="btn primary" onClick={() => apply(text)}>
              Parse
            </button>
            <button className="btn" onClick={() => fileRef.current?.click()}>
              Import file
            </button>
            <button
              className="btn"
              onClick={() => {
                setText(demoCsv);
                apply(demoCsv);
              }}
            >
              Load demo
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.json,text/csv,application/json"
              style={{ display: 'none' }}
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                const content = await file.text();
                setText(content);
                apply(content);
                event.target.value = '';
              }}
            />
          </div>

          {errors.length > 0 ? (
            <div className="panel" style={{ borderColor: 'rgba(255,93,108,0.4)' }}>
              <h4 style={{ color: 'var(--red)' }}>{errors.length} row(s) ignored</h4>
              <ul className="sentences">
                {errors.slice(0, 5).map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </aside>
    </>
  );
}
