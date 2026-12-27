/** The three rivals: what they think of us, what they want now, and what can be done about it. */
import type { ReactElement } from 'react';
import { ORE } from '@game/content';
import { orderOf, ordersOf } from '@game/orders';
import { isPart } from '@game/pieces';
import {
  AGENTS, agentDays, agentOut, bondOf, canDeal, canGift, giftFor, canSend, canSign, canVisit, CAUGHT_TRUST, DEALS, dealWith, firstCall, GIFT, giftBrings, hasAgents, hasDeals, homeOf, isBroken, isRaiding, MOST_TRUST, pointless,
  RIVALS, scapegoat, signsNothing, takesNothing, SLEEP_DAYS, TRUCE, TRUCE_TRUST, truceLeft, type Task,
} from '@game/relations';
import { enemyOf } from '@game/sides';
import type { GameState, Rival } from '@game/state';
import { Portrait, Unlit } from '../components/Portrait';
import { isSour, Mood } from '../components/Trust';
import { useSure } from '../components/useSure';
import type { Session } from '../Session';
import { atStart, noAnswer, quote, waitingCall } from '../story/people';
import { faceOf, peopleOf, personOf, shortOf } from '../story/who';
import { days } from '../tells/words';
import { LoadOrder, OrderBar, OrdersPanel } from './OrdersPanel';

/** Letters that fit under a name in the list of three, on any phone. */
const ROOM = 60;

function Face({ state, who, close = false }: { readonly state: GameState; readonly who: Rival; readonly close?: boolean }): ReactElement {
  if (noAnswer(state, who) !== null) return <Unlit />;
  const face = faceOf(peopleOf(state)[who].speaker, state);
  return face === null ? <></> : <Portrait who={face} close={close} odd={state.relations.breaking[who] !== null} sour={isSour(state, who)} />;
}

/** As many whole sentences as there is room for beside two others. All of it is there once they are opened. */
function brief(said: string): string {
  const [first = '', ...rest] = said.match(/[^.?!]+[.?!]+/g) ?? [said];
  let all = first;
  for (const next of rest) { if ((all + next).length > ROOM) break; all += next; }
  return all;
}

/** The one thing about them that matters most now. */
function matter(state: GameState, who: Rival): string {
  const { demands } = state.relations, call = firstCall(state, who), order = orderOf(state, who), left = truceLeft(state, who);
  const silent = noAnswer(state, who), beside = isPart(state, who);
  if (silent !== null) return silent;
  if (isBroken(state, who) && !beside) return 'Has nothing more to say.';
  if (call?.about === 'demand' && demands.due !== null) return `Calling with a demand. Answer within ${days(demands.due - state.tick)}.`;
  if (call !== undefined) return 'Calling you now.';
  if (order !== undefined) return `${order.crates} ${ORE[order.ore].name.toLowerCase()} for ${order.pay} cr`;
  if (beside) return 'Lives beside us now.';
  if (left !== null) return `Truce holds for ${days(left)}.`;
  return brief(quote(state, who));
}

function Card({ session, who, open }: { readonly session: Session; readonly who: Rival; readonly open: () => void }): ReactElement {
  const { state } = session, { name } = personOf(who, state), silent = noAnswer(state, who) !== null, call = silent ? null : waitingCall(state, who, session.heard), orders = call === null ? ordersOf(state, who) : [], two = orders.length > 1;
  return (
    <article className={`rival ${call !== null ? 'ringing' : ''} ${two ? 'two' : ''} ${silent ? 'silent' : ''}`} data-testid={`rival-${who}`}>
      <Face state={state} who={who} close />
      {!silent && <button type="button" className="whole-card" aria-label={`Open ${name}`} onClick={open} />}
      <div className="about">
        <h2>{name}</h2>
        {/* With two of them there is no room for words. What each pays is there once they are opened. */}
        {!two && <p>{matter(state, who)}</p>}
        <div className="marks"><Mood state={state} who={who} /></div>
        {orders.map((order) => <OrderBar key={order.id} order={order} tick={state.tick} />)}
      </div>
      {!silent && <div className="act">
        {call !== null ? <button type="button" className="go hot answer" onClick={() => { session.take(call); }}>Answer</button>
          : orders.length > 0 ? orders.map((order) => <LoadOrder key={order.id} session={session} order={order} named={two} />)
            : <button type="button" className="go dim" onClick={open}>Talk</button>}
      </div>}
    </article>
  );
}

/** Something that could be done, and why not when it cannot. */
interface Offer { readonly name: string; readonly line: string; readonly able: boolean; readonly sure?: string; readonly result?: string; readonly go: () => void }

/** What a gift that they like does to their trust, and to that of whoever is at war with them. */
function pleased(state: GameState, who: Rival): string {
  const brings = giftBrings(state, who), enemy = enemyOf(state, who), gain = brings[who] > 0 ? '+1 trust' : 'They still hold a grudge. No trust yet';
  return enemy === null ? `Not shipped, and not paid for. ${gain}` : `${gain}${brings[enemy] < 0 ? `, −1 with ${shortOf(enemy, state)}` : ''}`;
}

function offers(session: Session, who: Rival, openAgent: () => void): readonly Offer[] {
  const { state } = session, { relations, rocks: [{ stores }] } = state, name = shortOf(who, state), trust = relations.trust[who], enemy = enemyOf(state, who), friend = bondOf(state, who) === 'friend';
  const ore = giftFor(state, who), oreName = ORE[ore].name.toLowerCase(), liked = ore === GIFT.likes[who], gifted = relations.gifted.includes(who);
  const gift: Offer = {
    name: gifted ? 'Gift sent' : 'Send a gift', able: canGift(state, who, ore), go: () => { session.send({ type: 'present', who, ore }); },
    line: takesNothing(state, who) ? 'He sends them back' : gifted ? 'One each contract' : trust === MOST_TRUST ? 'No need for gifts' : `${GIFT.crates} ${oreName}, we have ${stores[ore]}`,
    sure: `Send ${GIFT.crates} ${oreName}?`, result: liked ? pleased(state, who) : 'Not what they like. No trust for it',
  };
  const left = truceLeft(state, who);
  const truce: Offer = {
    name: left !== null ? 'Truce signed' : 'Sign a truce', able: canSign(state, who), go: () => { session.send({ type: 'truce', who }); },
    line: left !== null ? `${days(left)} left` : signsNothing(state, who) ? 'He will not hear of it' : trust < TRUCE_TRUST ? `Needs trust ${TRUCE_TRUST}` : isRaiding(state, who) ? 'After their raid' : `Holds for ${TRUCE.days} days`, sure: 'Sign it?', result: 'Break it and lose all trust',
  };
  const terms = DEALS[who], deal = dealWith(state, who), away = agentOut(state), home = homeOf(state, who);
  const wants = 'crates' in terms ? `${terms.crates} ${ORE[terms.ore].name.toLowerCase()} a hauler` : `Water for ${terms.spare}, to spare`;
  const standing: Offer = {
    name: deal === undefined ? 'Standing deal' : 'Deal running', able: canDeal(state, who), go: () => { session.send({ type: 'deal', who }); },
    line: deal !== undefined ? `${wants}${deal.kept > 0 ? `, ${deal.kept} kept` : ''}` : canDeal(state, who) ? wants : 'Needs a truce',
    sure: `Promise ${name}?`, result: `${'crates' in terms ? `Pays ${Math.round((terms.price - 1) * 100)}% over the hauler` : `Pays ${terms.pay} cr`}. ${friend ? 'It ends after two misses in a row' : 'A miss costs 1 trust'}${enemy === null ? '' : `. Trust won costs 1 with ${shortOf(enemy, state)}`}`,
  };
  const agent: Offer = {
    name: 'Send an agent', able: home !== undefined, go: openAgent,
    line: home === undefined ? 'Not on our map' : away !== undefined ? `Ours is out, ${days(away.due - state.tick)}` : canVisit(state, who) ? 'Or see their rock' : `From ${AGENTS.look.cost} cr`,
  };
  // A friend needs no presents, and no paper that keeps their ships at home.
  return [...(friend ? [] : [gift, truce]), ...(hasDeals(state) ? [standing] : []), ...(hasAgents(state) ? [agent] : [])];
}

function Offers({ session, who, openAgent }: { readonly session: Session; readonly who: Rival; readonly openAgent: () => void }): ReactElement {
  const all = offers(session, who, openAgent), { asked, ask } = useSure<string>(`${who} ${all.map(({ sure, result }) => `${sure} ${result}`).join()}`);
  return (
    <div className="offers">
      {all.map(({ name, line, able, sure, result, go }) => (
        <button type="button" key={name} className={`go ${asked === name && able ? 'hot' : 'dim'}`} disabled={!able} onClick={() => { if (sure === undefined) go(); else ask(name, go); }}>
          {asked === name && able ? sure : name}<small>{asked === name && able ? result : line}</small>
        </button>
      ))}
    </div>
  );
}

const TASKS: readonly Task[] = ['look', 'meddle', 'frame'];
function promise(state: GameState, who: Rival, task: Task): string {
  const why = pointless(state, who, task);
  if (why !== null) return { unarmed: 'Once we can strike back.', seen: 'We can see the Annex already.', unminded: 'Nobody minds what we do to the Annex.' }[why];
  if (task === 'look') return 'Shows every building they have.';
  return task === 'meddle' ? `Their turrets sleep for ${SLEEP_DAYS} days.` : `${atStart(shortOf(scapegoat(state, who), state))} is blamed for our next attack.`;
}

/** What sending an agent there comes to, or where ours is. */
function errand(state: GameState, who: Rival): string {
  const away = agentOut(state);
  return away !== undefined ? `Our agent arrives in ${days(away.due - state.tick)}.` : `${agentDays(state, who)} days away. Getting caught costs ${CAUGHT_TRUST} trust.`;
}

function Agent({ session, who, back }: { readonly session: Session; readonly who: Rival; readonly back: () => void }): ReactElement {
  const { state } = session, home = homeOf(state, who), { asked, ask } = useSure<Task>(`${who} ${TASKS.map((task) => promise(state, who, task)).join()}`);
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
      <div className="actions"><button type="button" className="go dim" onClick={back}>Back</button>{home !== undefined && canVisit(state, who) && <button type="button" className="go" onClick={() => { session.visit(home.rock); }}>See their rock</button>}</div>
    </section>
  );
}

export type Talking = { readonly who: Rival; readonly about: 'all' | 'agent' } | null;
export function RelationsPanel({ session, talking, talk }: { readonly session: Session; readonly talking: Talking; readonly talk: (to: Talking) => void }): ReactElement {
  if (talking === null) return <div className="rivals">{RIVALS.map((who) => <Card key={who} session={session} who={who} open={() => { talk({ who, about: 'all' }); }} />)}</div>;
  const { state } = session, { who, about } = talking, { name, from } = personOf(who, state), call = noAnswer(state, who) !== null ? null : waitingCall(state, who, session.heard), truce = truceLeft(state, who);
  return (
    <div className={`rivals talk about-${about}`}>
      <div className="banner">
        <Face state={state} who={who} close />
        <div className="about">
          <h2>{name}</h2><small className="people">{from}</small>
          <div className="marks"><Mood state={state} who={who} /></div>
          <p className="quote">{about === 'agent' ? errand(state, who) : noAnswer(state, who) ?? quote(state, who)}</p>
          {about === 'all' && truce !== null && <p className="amber">Truce holds for {days(truce)}.</p>}
        </div>
      </div>
      {about === 'agent' ? <Agent session={session} who={who} back={() => { talk({ who, about: 'all' }); }} /> : (
        <>
          <OrdersPanel session={session} who={who} />
          {!isBroken(state, who) && bondOf(state, who) !== 'gone' && <Offers session={session} who={who} openAgent={() => { talk({ who, about: 'agent' }); }} />}
          <div className="actions">
            <button type="button" className="go dim everyone" onClick={() => { talk(null); }}>Everyone</button>
            {call !== null && <button type="button" className="go hot answer" onClick={() => { session.take(call); }}>Answer the call</button>}
          </div>
        </>
      )}
    </div>
  );
}
