import type { SeriesSettings } from '../domain/types';

export function TopBar({
  settings,
  gameNumber,
  totalGames,
  canUndo,
  onUndo,
  onShare,
  onExportPng,
  onScouting,
  onSettings,
  saved,
}: {
  settings: SeriesSettings;
  gameNumber: number;
  totalGames: number;
  canUndo: boolean;
  onUndo: () => void;
  onShare: () => void;
  onExportPng: () => void;
  onScouting: () => void;
  onSettings: () => void;
  saved: boolean;
}) {
  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand-mark">DR</div>
        <div>
          <div className="brand-name">DraftRoom</div>
          <div className="brand-sub">Fearless draft board</div>
        </div>
      </div>

      <div className="matchup">
        <div className="matchup-team blue">
          <span className="tag">Blue side</span>
          <span className="name" title={settings.blueTeam}>
            {settings.blueTeam}
          </span>
        </div>
        <div className="game-chip">
          GAME {gameNumber}/{totalGames} · {settings.fearless === 'off' ? 'CLASSIC' : settings.fearless.toUpperCase()}
        </div>
        <div className="matchup-team red right">
          <span className="tag">Red side</span>
          <span className="name" title={settings.redTeam}>
            {settings.redTeam}
          </span>
        </div>
      </div>

      <div className="actions">
        <button className="btn" onClick={onUndo} disabled={!canUndo} title="Undo the last action (Ctrl+Z)">
          Undo <span className="kbd">⌘Z</span>
        </button>
        <button className="btn" onClick={onScouting} title="Opponent tendency report">
          Scouting
        </button>
        <button className="btn" onClick={onExportPng} title="Download this draft as a PNG">
          PNG
        </button>
        <button className="btn primary" onClick={onShare} title="Copy a link that contains the whole board">
          Share
        </button>
        <button className="icon-btn" onClick={onSettings} aria-label="Board settings" title="Settings">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="12" cy="12" r="3.2" />
            <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.11a1.7 1.7 0 0 0-2.9-1.2l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6h.09A1.7 1.7 0 0 0 10.6 3V3a2 2 0 1 1 4 0v.09A1.7 1.7 0 0 0 16.1 4.6a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 20.4 9v.09a1.7 1.7 0 0 0 1.51 1H22a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1Z" />
          </svg>
        </button>
      </div>
      <span
        style={{
          fontSize: 10,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: saved ? 'var(--muted)' : 'var(--gold)',
          minWidth: 0,
        }}
        title="The board is saved in this browser, offline first."
      >
        {saved ? 'saved' : 'saving…'}
      </span>
    </header>
  );
}
