import type { Recommendation } from '../domain/recommend';
import type { DraftStep } from '../domain/types';
import { Sigil } from './Sigil';

export function RecommendPanel({
  step,
  sideLabel,
  recommendations,
  onPick,
  maxScore,
}: {
  step: DraftStep | null;
  sideLabel: string;
  recommendations: Recommendation[];
  onPick: (championId: string) => void;
  maxScore: number;
}) {
  const heading = step ? `${step.kind === 'ban' ? 'Bans' : 'Picks'} for ${sideLabel}` : 'Draft complete';

  return (
    <section className="recs" aria-label="Suggestions">
      <div className="recs-head">
        <span className="recs-title">
          Suggested <b>{step?.kind === 'ban' ? 'bans' : 'picks'}</b> · {heading}
        </span>
        <span className="recs-title">{recommendations.length} shown</span>
      </div>
      {recommendations.length === 0 ? (
        <div className="recs-empty">
          {step
            ? 'Every champion is used or locked. Widen the roster or switch the fearless mode in settings.'
            : 'This game is complete — open the next game or export the board.'}
        </div>
      ) : (
        <div className="recs-list">
          {recommendations.map((recommendation) => (
            <button
              key={recommendation.championId}
              className="rec"
              onClick={() => onPick(recommendation.championId)}
              title={`Add ${recommendation.name} to the current ${step?.kind ?? 'step'}`}
            >
              <Sigil id={recommendation.championId} name={recommendation.name} size={30} />
              <div className="rec-main">
                <div className="rec-name">
                  {recommendation.name}
                  {recommendation.role ? <span className="rec-role">{recommendation.role}</span> : null}
                </div>
                <div className="rec-reasons">
                  {recommendation.reasons.slice(0, 2).map((reason) => (
                    <span className="rec-reason" key={reason}>
                      {reason}
                    </span>
                  ))}
                </div>
              </div>
              <div className="rec-score">
                <span className="n">{recommendation.score.toFixed(1)}</span>
                <span className="bar">
                  <span style={{ width: `${maxScore > 0 ? Math.max(6, (recommendation.score / maxScore) * 100) : 0}%` }} />
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
