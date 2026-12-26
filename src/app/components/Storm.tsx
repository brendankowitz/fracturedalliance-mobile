/** What to do about the court: to ask, or to storm it, which takes a yes of its own once it has been said what that closes. */
import type { ReactElement } from 'react';
import { contractOf } from '@game/state';
import { HEARING, undecided } from '@game/storm';
import type { Session } from '../Session';
import { taleWords } from '../story/told';

export function StormSheet({ session }: { readonly session: Session }): ReactElement {
  const { state, weighing } = session, { ways, sure } = taleWords().STORM, arms = contractOf(state).storm ?? 'ships', noAsking = undecided(state, 'asked'), noStorm = undecided(state, 'stormed');
  const decide = (type: 'askCourt' | 'stormCourt'): void => { session.weigh(null); session.send({ type }); if (type === 'stormCourt' && state.storm.rock !== null) session.visit(state.storm.rock); if (session.speed === 0) session.setSpeed(1); };
  return (
    <div className="over door" role="dialog" aria-modal="true" aria-label={weighing === 'sure' ? sure.title : ways.title}>
      <div className="metal sheet call" key={weighing}>
        {weighing === 'sure' ? (
          <>
            <div className="led center"><h2 className="amber">{sure.title}</h2></div>
            <article className="plate">{sure.lines.map((line) => <p key={line}>{line}</p>)}<p className="faint">{sure.kind}</p></article>
            <button type="button" className="go hot whole" data-testid="storm-yes" disabled={noStorm !== null} onClick={() => { decide('stormCourt'); }}>{sure.yes}{noStorm !== null && <small>{noStorm}</small>}</button>
            <button type="button" className="go dim whole" data-testid="storm-no" autoFocus onClick={() => { session.weigh('ways'); }}>{sure.no}</button>
          </>
        ) : (
          <>
            <div className="led center"><h2>{ways.title}</h2><p>{ways.lead}</p></div>
            <div className="ways">
              <button type="button" className="option way" data-testid="ask-court" disabled={noAsking !== null} onClick={() => { decide('askCourt'); }}><b>{ways.ask.name}</b><span>{ways.ask.line}</span><small className={noAsking === null ? 'amber' : 'red'}>{noAsking ?? `Costs ${HEARING.cost} credits`}</small></button>
              <button type="button" className="option way" data-testid="storm-court" onClick={() => { session.weigh('sure'); }}><b>{ways.storm.name}</b><span>{ways.storm[arms]}</span><small className="amber">It closes something. You will be told what</small></button>
            </div>
            <button type="button" className="go dim whole" data-testid="not-yet" onClick={() => { session.weigh(null); }}>{ways.later.name}<small>{ways.later.line}</small></button>
          </>
        )}
      </div>
    </div>
  );
}

/** Over the rock, for as long as something about the court waits for the player. */
export function StormButton({ session }: { readonly session: Session }): ReactElement | null {
  const { phase } = session.state.storm;
  if ((phase !== 'choice' && phase !== 'open') || session.covered) return null;
  const { buttons } = taleWords().STORM, open = phase === 'open';
  return <button type="button" className="go down" data-testid={open ? 'enter' : 'decide'} onClick={() => { if (open) session.enter(); else session.weigh('ways'); }}>{open ? buttons.enter : buttons.decide}<small>{open ? buttons.enter_small : buttons.decide_small}</small></button>;
}
