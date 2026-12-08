import type { BoardSlot, BoardTeam } from '../domain/board';
import { Sigil } from './Sigil';

export function TeamPanel({
  side,
  team,
  isTurn,
  nextRole,
  tagsOf,
}: {
  side: 'blue' | 'red';
  team: BoardTeam;
  isTurn: boolean;
  nextRole: string | null;
  tagsOf: (championId: string) => string;
}) {
  const filled = team.picks.filter((slot) => slot.championId).length;

  return (
    <section className="team" data-side={side} data-turn={isTurn} aria-label={`${team.team} — ${side} side`}>
      <div className="team-head">
        <div>
          <div className="team-side">{side} side</div>
          <div className="team-name" title={team.team}>
            {team.team}
          </div>
        </div>
        <div className="team-count">
          {filled}/5 picks
        </div>
      </div>
      <div className="picks">
        {team.picks.map((slot: BoardSlot) => {
          const isNext = isTurn && slot.role === nextRole && !slot.championId;
          return (
            <div
              key={slot.role}
              className={`pick ${slot.championId ? 'filled' : ''} ${isNext ? 'next' : ''}`}
              title={slot.championId ? `${slot.name} — ${tagsOf(slot.championId)}` : `Empty ${slot.role} slot`}
            >
              <span className="pick-role">{slot.role}</span>
              {slot.championId ? (
                <>
                  <Sigil id={slot.championId} name={slot.name ?? slot.championId} size={26} />
                  <div className="pick-body">
                    <span className="pick-name">{slot.name}</span>
                    <span className="pick-tags">{tagsOf(slot.championId)}</span>
                  </div>
                </>
              ) : (
                <div className="pick-body">
                  <span className="pick-empty">{isNext ? 'on the clock' : 'empty'}</span>
                </div>
              )}
            </div>
          );
        })}
        {team.flex.length > 0 ? (
          <div className="pick flex-pick" title="Picked champion with no free role slot">
            <span className="pick-role">FLEX</span>
            <div className="pick-body">
              <span className="pick-name">{team.flex.map((champion) => champion.name).join(', ')}</span>
              <span className="pick-tags">extra pick — no free role slot</span>
            </div>
          </div>
        ) : null}
      </div>
      <div className="bans">
        <div className="bans-head">
          <span>Bans</span>
          <span>{team.bans.length}/5</span>
        </div>
        <div className="ban-row">
          {Array.from({ length: 5 }, (_, index) => {
            const ban = team.bans[index];
            return (
              <div key={index} className={`ban-chip ${ban ? '' : 'empty'}`} title={ban?.name ?? 'empty ban slot'}>
                {ban ? <span className="name">{ban.name}</span> : '·'}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
