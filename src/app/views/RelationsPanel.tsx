/** The three rivals: what they think of us, what they want now, and what can be done about it. */
import { useEffect, type ReactElement } from 'react';
import { ORE } from '@game/content';
import { orderOf } from '@game/orders';
import {
  AGENTS, agentDays, agentOut, atPeace, canDeal, canGift, giftFor, canSend, canSign, CAUGHT_TRUST, DEALS, dealWith, firstCall, GIFT, hasDeals, homeOf, isBroken, isRaiding, isUseful, MOST_TRUST,
  RIVALS, scapegoat, SLEEP_DAYS, TRUCE, TRUCE_TRUST, truceLeft, type Task,
} from '@game/relations';
import { colonyAt, type GameState, type Rival } from '@game/state';
import { Portrait } from '../components/Portrait';
import { moodOf, Trust } from '../components/Trust';
import { useSure } from '../components/useSure';
import type { Session } from '../Session';
import { SPEAKERS } from '../story';
import { atStart, quote, SHORT, waitingCall } from '../story/people';
import { days } from '../tells/words';
import { PEOPLE } from '../../story/people';
import { LoadOrder, OrderBar, OrdersPanel } from './OrdersPanel';

const personOf = (who: Rival): { readonly name: string; readonly from: string } => SPEAKERS[PEOPLE[who].speaker];

function Face({ state, who, close = false }: { readonly state: GameState; readonly who: Rival; readonly close?: boolean }): ReactElement {
  return <Portrait who={who} close={close} odd={state.relations.breaking[who] !== null} sour={state.relations.trust[who] === 0} />;
}

/** The one thing about them that matters most now. */
function matter(state: GameState, who: Rival): string {
  const { demands } = state.relations, call = firstCall(state, who), order = orderOf(state, who), left = truceLeft(state, who);
  if (isBroken(state, who)) return 'Has nothing more to say.';
  if (call?.about === 'demand' && demands.due !== null) return `Calling with a demand. Answer within ${days(demands.due - state.tick)}.`;
  if (call !== undefined) return 'Calling you now.';
  if (order !== undefined) return `${order.crates} ${ORE[order.ore].name.toLowerCase()} for ${order.pay} cr`;
  if (left !== null) return `Truce holds for ${days(left)}.`;
  return quote(state, who);
}

function Card({ session, who, open }: { readonly session: Session; readonly who: Rival; readonly open: () => void }): ReactElement {
  const { state } = session, { name } = personOf(who), call = waitingCall(state, who), order = orderOf(state, who), trust = state.relations.trust[who];
  return (
    <article className={`rival ${call !== null ? 'ringing' : ''}`} data-testid={`rival-${who}`}>
      <Face state={state} who={who} close />
      <button type="button" className="whole-card" aria-label={`Open ${name}`} onClick={open} />
      <div className="about">
        <h2>{name}</h2>
        <p>{matter(state, who)}</p>
        <div className="marks"><Trust trust={trust} /><small>{moodOf(trust)}</small></div>
        {order !== undefined && call === null && <OrderBar order={order} tick={state.tick} />}
      </div>
      <div className="act">
        {call !== null ? <button type="button" className="go hot answer" onClick={() => { session.take(call); }}>Answer</button>
          : order !== undefined ? <LoadOrder session={session} order={order} />
            : <button type="button" className="go dim" onClick={open}>Talk</button>}
      </div>
    </article>
  );
}

/** Something that could be done, and why not when it cannot. */
interface Offer { readonly name: string; readonly line: string; readonly able: boolean; readonly sure?: string; readonly result?: string; readonly go: () => void }

function offers(session: Session, who: Rival, openAgent: () => void): readonly Offer[] {
  const { state } = session, { relations, rocks: [{ stores }] } = state, name = SHORT[who], trust = relations.trust[who];
  const ore = giftFor(state, who), oreName = ORE[ore].name.toLowerCase(), liked = ore === GIFT.likes[who], gifted = relations.gifted.includes(who);
  const gift: Offer = {
    name: gifted ? 'Gift sent' : 'Send a gift', able: canGift(state, who, ore), go: () => { session.send({ type: 'gift', who, ore }); },
    line: gifted ? 'One each contract' : trust === MOST_TRUST ? 'No need for gifts' : `${GIFT.crates} ${oreName}, we have ${stores[ore]}`,
    sure: `Send ${GIFT.crates} ${oreName}?`, result: liked ? 'Not shipped, and not paid for. +1 trust' : 'Not what they like. No trust for it',
  };
  const left = truceLeft(state, who);
  const truce: Offer = {
    name: left !== null ? 'Truce signed' : 'Sign a truce', able: canSign(state, who), go: () => { session.send({ type: 'truce', who }); },
    line: left !== null ? `${days(left)} left` : trust < TRUCE_TRUST ? `Needs trust ${TRUCE_TRUST}` : isRaiding(state, who) ? 'After their raid' : `Holds for ${TRUCE.days} days`, sure: 'Sign it?', result: 'Break it and lose all trust',
  };
  if (!hasDeals(state)) return [gift, truce];
  const terms = DEALS[who], deal = dealWith(state, who), away = agentOut(state), home = homeOf(state, who);
  const wants = 'crates' in terms ? `${terms.crates} ${ORE[terms.ore].name.toLowerCase()} a hauler` : `Water for ${terms.spare}, to spare`;
  const standing: Offer = {
    name: deal === undefined ? 'Standing deal' : 'Deal running', able: canDeal(state, who), go: () => { session.send({ type: 'deal', who }); },
    line: deal !== undefined ? `${wants}${deal.kept > 0 ? `, ${deal.kept} kept` : ''}` : atPeace(state, who) ? wants : 'Needs a truce',
    sure: `Promise ${name}?`, result: `${'crates' in terms ? `Pays ${Math.round((terms.price - 1) * 100)}% over the hauler` : `Pays ${terms.pay} cr`}. A miss costs 1 trust`,
  };
  const agent: Offer = {
    name: 'Send an agent', able: home !== undefined, go: openAgent,
    line: home === undefined ? 'Not on our map' : away !== undefined ? `Ours is out, ${days(away.due - state.tick)}` : relations.known.includes(who) ? 'Or see their rock' : `From ${AGENTS.look.cost} cr`,
  };
  return [gift, truce, standing, agent];
}

function Offers({ session, who, openAgent }: { readonly session: Session; readonly who: Rival; readonly openAgent: () => void }): ReactElement {
  const { asked, ask } = useSure<string>();
  return (
    <div className="offers">
      {offers(session, who, openAgent).map(({ name, line, able, sure, result, go }) => (
        <button type="button" key={name} className={`go ${asked === name && able ? 'hot' : 'dim'}`} disabled={!able} onClick={() => { if (sure === undefined) go(); else ask(name, go); }}>
          {asked === name && able ? sure : name}<small>{asked === name && able ? result : line}</small>
        </button>
      ))}
    </div>
  );
}

const TASKS: readonly Task[] = ['look', 'meddle', 'frame'];
function promise(state: GameState, who: Rival, task: Task): string {
  if (!isUseful(state, task)) return 'Once we can strike back.';
  if (task === 'look') return 'Shows every building they have.';
  return task === 'meddle' ? `Their turrets sleep for ${SLEEP_DAYS} days.` : `${atStart(SHORT[scapegoat(state, who)])} is blamed for our next attack.`;
}

/** What sending an agent there comes to, or where ours is. */
function errand(state: GameState, who: Rival): string {
  const away = agentOut(state);
  return away !== undefined ? `Our agent arrives in ${days(away.due - state.tick)}.` : `Our agent needs ${agentDays(state, who)} days to get there. If they are caught, it costs ${CAUGHT_TRUST} trust.`;
}

function Agent({ session, who, visit, back }: { readonly session: Session; readonly who: Rival; readonly visit: () => void; readonly back: () => void }): ReactElement {
  const { asked, ask } = useSure<Task>(), { state } = session;
  return (
    <section className="agent" aria-label="Agent">
      {TASKS.map((task) => {
        const sure = asked === task && canSend(state, who, task), { cost, caught } = AGENTS[task], name = atStart(task);
        return (
          <button type="button" key={task} className={`go whole task ${sure ? 'hot' : 'dim'}`} disabled={!canSend(state, who, task)} onClick={() => { ask(task, () => { session.send({ type: 'agent', who, task }); }); }}>
            <span>{sure ? `Pay ${cost} cr?` : name}<small>{promise(state, who, task)}</small></span><span className="odds">{cost} cr<small>1 in {caught} caught</small></span>
          </button>
        );
      })}
      <div className="actions"><button type="button" className="go dim" onClick={back}>Back</button>{state.relations.known.includes(who) && <button type="button" className="go" onClick={visit}>See their rock</button>}</div>
    </section>
  );
}

/** Their rock, as the agent saw it. The panel is short, so that the rock can be seen. */
export function Visit({ session, who, back }: { readonly session: Session; readonly who: Rival; readonly back: () => void }): ReactElement {
  const home = homeOf(session.state, who)?.rock ?? 0, colony = colonyAt(session.state, home), { tick } = session.state;
  useEffect(() => {
    session.visit(home);
    return () => { session.visit(0); };
  }, [session, home]);
  const has = (kind: string): number => colony?.buildings.filter((b) => b.kind === kind).length ?? 0, turrets = has('turret'), shields = has('shield');
  const asleep = Math.max(0, ...(colony?.buildings.filter((b) => b.kind === 'turret').map((b) => b.restUntil - tick) ?? []));
  return (
    <section className="visit">
      <div className="led"><h2>{atStart(SHORT[who])}’s rock</h2><p>{colony?.buildings.length ?? 0} buildings, {turrets} {turrets === 1 ? 'turret' : 'turrets'}, {shields === 0 ? 'no shield' : `${shields} ${shields === 1 ? 'shield' : 'shields'}`}.{asleep > 0 ? ` The turrets sleep for ${days(asleep)}.` : ''}</p></div>
      <button type="button" className="go whole dim" onClick={back}>Back to Comms</button>
    </section>
  );
}

export type Talking = { readonly who: Rival; readonly about: 'all' | 'agent' | 'visit' } | null;
export function RelationsPanel({ session, talking, talk }: { readonly session: Session; readonly talking: Talking; readonly talk: (to: Talking) => void }): ReactElement {
  if (talking === null) return <div className="rivals">{RIVALS.map((who) => <Card key={who} session={session} who={who} open={() => { talk({ who, about: 'all' }); }} />)}</div>;
  const { state } = session, { who, about } = talking, { name, from } = personOf(who), trust = state.relations.trust[who], call = waitingCall(state, who), truce = truceLeft(state, who);
  if (about === 'visit') return <Visit session={session} who={who} back={() => { talk({ who, about: 'agent' }); }} />;
  return (
    <div className="rivals talk">
      <div className="banner">
        <Face state={state} who={who} close />
        <div className="about">
          <h2>{name}</h2><small className="people">{from}</small>
          <div className="marks"><Trust trust={trust} /><small>{moodOf(trust)}</small></div>
          <p className="quote">{about === 'agent' ? errand(state, who) : quote(state, who)}</p>
          {about === 'all' && truce !== null && <p className="amber">Truce holds for {days(truce)}.</p>}
        </div>
      </div>
      {about === 'agent' ? <Agent session={session} who={who} visit={() => { talk({ who, about: 'visit' }); }} back={() => { talk({ who, about: 'all' }); }} /> : (
        <>
          <OrdersPanel session={session} who={who} />
          {!isBroken(state, who) && <Offers session={session} who={who} openAgent={() => { talk({ who, about: 'agent' }); }} />}
          <div className="actions">
            <button type="button" className="go dim everyone" onClick={() => { talk(null); }}>Everyone</button>
            {call !== null && <button type="button" className="go hot answer" onClick={() => { session.take(call); }}>Answer the call</button>}
          </div>
        </>
      )}
    </div>
  );
}
