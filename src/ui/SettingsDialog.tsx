import { useRef, useState } from 'react';
import { findConflicts, seriesSummary } from '../domain/series';
import type { SeriesSettings, SeriesState } from '../domain/types';

export function SettingsDialog({
  series,
  onClose,
  onPatch,
  onResetSeries,
  onResetGame,
  onLoad,
  onNotify,
  onExportSeriesPng,
}: {
  series: SeriesState;
  onClose: () => void;
  onPatch: (patch: Partial<SeriesSettings>) => void;
  onResetSeries: () => void;
  onResetGame: () => void;
  onLoad: (series: SeriesState) => void;
  onNotify: (level: 'info' | 'warn', message: string) => void;
  onExportSeriesPng: () => void;
}) {
  const [blueTeam, setBlueTeam] = useState(series.settings.blueTeam);
  const [redTeam, setRedTeam] = useState(series.settings.redTeam);
  const fileRef = useRef<HTMLInputElement>(null);
  const conflicts = findConflicts(series);
  const summary = seriesSummary(series);

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(series, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `draftroom-series-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className="scrim" onClick={onClose} aria-hidden="true" />
      <div className="dialog" role="dialog" aria-modal="true" aria-label="Board settings">
        <div className="dialog-head">
          <div className="dialog-title">Board settings</div>
          <button className="icon-btn" onClick={onClose} aria-label="Close settings">
            ✕
          </button>
        </div>

        <div className="dialog-body">
          <div className="row">
            <div className="field" style={{ flex: 1 }}>
              <label htmlFor="blue-team">Blue team</label>
              <input
                id="blue-team"
                value={blueTeam}
                maxLength={24}
                onChange={(event) => {
                  setBlueTeam(event.target.value);
                  onPatch({ blueTeam: event.target.value.trim() || 'BLUE' });
                }}
              />
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label htmlFor="red-team">Red team</label>
              <input
                id="red-team"
                value={redTeam}
                maxLength={24}
                onChange={(event) => {
                  setRedTeam(event.target.value);
                  onPatch({ redTeam: event.target.value.trim() || 'RED' });
                }}
              />
            </div>
          </div>

          <div className="field">
            <label>Fearless rule</label>
            <div className="seg">
              <button
                data-active={series.settings.fearless === 'pick-only'}
                onClick={() => onPatch({ fearless: 'pick-only' })}
              >
                Picks locked
              </button>
              <button
                data-active={series.settings.fearless === 'pick-and-ban'}
                onClick={() => onPatch({ fearless: 'pick-and-ban' })}
              >
                Picks + bans locked
              </button>
              <button data-active={series.settings.fearless === 'off'} onClick={() => onPatch({ fearless: 'off' })}>
                Off
              </button>
            </div>
            <span className="hint">
              Picks locked = official fearless rule: a champion picked in an earlier game cannot be picked again.
            </span>
          </div>

          <div className="row">
            <div className="field" style={{ flex: 1 }}>
              <label>Series length</label>
              <div className="seg">
                <button data-active={series.settings.bestOf === 3} onClick={() => onPatch({ bestOf: 3 })}>
                  Bo3
                </button>
                <button data-active={series.settings.bestOf === 5} onClick={() => onPatch({ bestOf: 5 })}>
                  Bo5
                </button>
              </div>
            </div>
            <div className="field">
              <label htmlFor="ban-seconds">Ban clock (s)</label>
              <input
                id="ban-seconds"
                type="number"
                min={5}
                max={180}
                value={series.settings.banSeconds}
                onChange={(event) => onPatch({ banSeconds: Number(event.target.value) })}
              />
            </div>
            <div className="field">
              <label htmlFor="pick-seconds">Pick clock (s)</label>
              <input
                id="pick-seconds"
                type="number"
                min={5}
                max={180}
                value={series.settings.pickSeconds}
                onChange={(event) => onPatch({ pickSeconds: Number(event.target.value) })}
              />
            </div>
          </div>

          <div className="panel">
            <h4>Board state</h4>
            <div style={{ fontSize: 12, color: 'var(--text-dim)' }}>
              {summary.completed} of {summary.games.length} games complete · {summary.totalEntries} actions ·{' '}
              {conflicts.length === 0 ? 'no rule conflicts' : `${conflicts.length} rule conflicts`}
            </div>
            {conflicts.length > 0 ? (
              <ul className="sentences" style={{ marginTop: 8 }}>
                {conflicts.slice(0, 4).map((conflict) => (
                  <li key={`${conflict.gameNumber}-${conflict.championId}-${conflict.reason}`}>
                    Game {conflict.gameNumber}: {conflict.championId} ({conflict.reason})
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="row">
            <button className="btn" onClick={exportJson}>
              Export series JSON
            </button>
            <button className="btn" onClick={onExportSeriesPng}>
              Export series PNG
            </button>
            <button className="btn" onClick={() => fileRef.current?.click()}>
              Import series JSON
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                try {
                  const parsed = JSON.parse(await file.text());
                  onLoad(parsed as SeriesState);
                  onNotify('info', 'Series imported.');
                } catch {
                  onNotify('warn', 'That file is not a DraftRoom series.');
                }
                event.target.value = '';
              }}
            />
          </div>
        </div>

        <div className="dialog-foot">
          <div className="row">
            <button className="btn danger" onClick={onResetGame}>
              Clear this game
            </button>
            <button className="btn danger" onClick={onResetSeries}>
              New series
            </button>
          </div>
          <button className="btn primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </>
  );
}
