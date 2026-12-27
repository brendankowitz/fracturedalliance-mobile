/** The rock of somebody who is to be won over: what it takes to ask them, what it takes to push them, and what each will do. */
import type { ReactElement } from 'react';
import { daysTo } from '@game/belt';
import { joinCosts, joinLacks, MAY_FALL } from '@game/joining';
import { burnsADay, enginesOn } from '@game/move';
import { RUN_UP } from '@game/ram';
import { bondOf, MOST_TRUST, RIVALS } from '@game/relations';
import type { Party } from '@game/sides';
import { contractOf, type GameState } from '@game/state';
import { canCall } from '@game/tale';
import { useSure } from '../components/useSure';
import type { Session } from '../Session';
import { atStart } from '../story/people';
import { shortOf } from '../story/who';
import { titleOf } from '../tells/belt';
import { Card } from './Card';
import { canMove, MoveButton } from './moving';

type How = 'asked' | 'pushed';

/** What it does to everybody's trust, as the rules will have it. */
function trusts(state: GameState, who: Party, how: How): string {
  const costs = joinCosts(state, who, how), all = RIVALS.filter((each) => costs[each] !== 0 && bondOf(state, each) === null).map((each) => `${shortOf(each, state)} ${costs[each] > 0 ? '+' : '−'}${Math.abs(costs[each])}`);
  return all.length === 0 ? 'Nobody trusts us any less for it.' : `Trust: ${all.join(', ')}.`;
}
/** What will happen, before it does. */
function Promise({ state, who, how }: { readonly state: GameState; readonly who: Party; readonly how: How }): readonly ReactElement[] {
  const ember = burnsADay(state);
  if (how === 'asked') return [<p key="what">They bring their rock to ours, and stay. We steer for a minute.</p>, <p key="trust" className="green">{trusts(state, who, how)}</p>];
  return [
    <p key="what">Their people leave in their ships. We get the rock, empty.{ember === 0 ? '' : ` Costs ${ember} ember.`}</p>,
    <p key="trust" className="amber">{trusts(state, who, how)}</p>,
    ...(state.tale !== null && !canCall({ ...state.tale, elder: 'pushed' }) ? [<p key="last" className="red">After the court, nobody is left to make the call with us. Only force remains.</p>] : []),
  ];
}

export function WinCard({ session, rock, who }: { readonly session: Session; readonly rock: number; readonly who: Party }): ReactElement {
  const { state } = session, { asked, ask, forget } = useSure<How>(), [askLacks, pushLacks] = [joinLacks(state, rock, 'asked'), joinLacks(state, rock, 'pushed')], far = canMove(state) && daysTo(state, 0, rock, 1) > RUN_UP;
  // Something has come in between. The card goes back to what it takes, and says what that is.
  if ((asked === 'asked' ? askLacks : asked === 'pushed' ? pushLacks : null) !== null) forget();
  const button = (how: How, lacks: string | null, name: string, sure: string): ReactElement => (
    <button type="button" className={`go ${asked === how ? (how === 'pushed' ? 'hot' : '') : how === 'asked' ? '' : 'dim'}`} data-testid={how} disabled={lacks !== null} onClick={() => { ask(how, () => { if (session.send({ type: 'join', rock, how })) session.setSpeed(1); }); }}>{asked === how ? sure : name}</button>
  );
  return (
    <Card tall look={`map-${who}`} title={titleOf(state, rock)} actions={
      <>
        <button type="button" className="go dim" onClick={() => { session.looks.map = { rock: null, from: null, pull: null, spot: null }; session.changed(); }}>Close</button>
        <button type="button" className="go dim" onClick={() => { session.visit(rock); }}>Look</button>
        {far && <MoveButton session={session} beside={rock} name="Move" />}
        {button('pushed', pushLacks, 'Push', 'Really push?')}
        {button('asked', askLacks, 'Ask', 'Really ask?')}
      </>
    }>
      {asked !== null ? <Promise state={state} who={who} how={asked} /> : [
        <p key="who">{atStart(shortOf(who, state))} lives here. Trust {state.relations.trust[who]} of {MOST_TRUST}.</p>,
        <p key="ask" className={askLacks === null ? 'green' : ''}>{askLacks === null ? 'They would come if we asked.' : `To ask: ${askLacks[0]?.toLowerCase() ?? ''}${askLacks.slice(1)}.`}</p>,
        ...(state.joining.held < (contractOf(state).joins?.held ?? 0) ? [<p key="rule">{state.joining.held} of {contractOf(state).joins?.held} raids held off. One counts if no more than {MAY_FALL} of our buildings falls.</p>] : []),
        <p key="push" className={pushLacks === null ? 'amber' : ''}>{pushLacks === null ? `We could push them. ${enginesOn(state)} engines run.` : `To push: ${pushLacks[0]?.toLowerCase() ?? ''}${pushLacks.slice(1)}.`}</p>,
      ]}
    </Card>
  );
}
