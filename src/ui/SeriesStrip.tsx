import { formatStep, nextStep, TOTAL_STEPS } from '../domain/order';
import type { SeriesState } from '../domain/types';

export function SeriesStrip({
  series,
  onSelect,
  poolRemaining,
  poolTotal,
  lockedCount,
}: {
  series: SeriesState;
  onSelect: (index: number) => void;
  poolRemaining: number;
  poolTotal: number;
  lockedCount: number;
}) {
  return (
    <nav className="seriess" aria-label="Series games">
      {series.games.map((game, index) => {
        const complete = game.entries.length >= TOTAL_STEPS;
        const step = nextStep(game);
        return (
          <button
            key={game.number}
            className="game-tab"
            data-active={index === series.activeGame}
            data-complete={complete}
            onClick={() => onSelect(index)}
            aria-current={index === series.activeGame}
          >
            <span className="label">
              Game {game.number}
              {complete ? ' ✓' : ''}
            </span>
            <span className="value">{complete ? 'Complete' : formatStep(step)}</span>
            <span className="dots" aria-hidden="true">
              {Array.from({ length: 10 }, (_, dot) => {
                const entry = game.entries[dot * 2];
                return (
                  <span
                    key={dot}
                    className={`dot ${entry ? (entry.side === 'blue' ? 'blue' : 'red') : ''} ${entry ? 'on' : ''}`}
                  />
                );
              })}
            </span>
          </button>
        );
      })}
      <div className="spacer" />
      <div className="legend">
        <span>
          LOCKED <b>{lockedCount}</b>
        </span>
        <span>
          POOL <b>{poolRemaining}</b>/{poolTotal}
        </span>
      </div>
    </nav>
  );
}
