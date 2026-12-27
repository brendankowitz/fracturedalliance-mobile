import { describe, expect, it } from 'vitest';
import { DAY } from '@game/content';
import { newGame } from '@game/newGame';
import { orderOf } from '@game/orders';
import { ring, RIVALS, silence } from '@game/relations';
import { PLAIN } from '@game/rules';
import type { GameState } from '@game/state';
import { step } from '@game/step';
import type { GameEvent } from '@game/systems';
import { CAPTAINS } from '../../story/captains';
import { PEOPLE } from '../../story/people';
import { TRUTHS } from '../../story/truths';
import { Session } from '../Session';
import { NO_CHARTER, nextCall } from '.';
import { CLUES } from './clues';
import { quote, waitingCall } from './people';

/** A colony that is still standing on that day. */
function on(contract: '3b' | '4', day: number): GameState {
  const state = newGame(contract, 8);
  while (state.tick < (day - 1) * DAY + 1 && state.result === null) { step(state); for (const b of state.rocks[0].buildings) b.hurt = false; }
  return state;
}

describe('a demand', () => {
  it('is what they talk about first, however long another call has waited', () => {
    const state = on('4', 9);
    ring(state, 'kryll', 'attack', []);
    while (state.relations.demands.due === null) step(state);
    expect(state.relations.calls.filter(({ who }) => who === 'kryll').map(({ about }) => about)).toEqual(['attack', 'demand']);
    expect(waitingCall(state, 'kryll')?.until).toBe('Answer within 8 days. No answer is a no.');
  });
  it('waits under Comms, can be put off, and is met or refused only once', () => {
    const state = on('4', 10), session = new Session(state, ['4-hello', '4-truce', '4-orders'], false), call = waitingCall(state, 'kryll');
    expect(session.call).toBeNull();
    if (call === null) throw new Error('Vex is not calling');
    expect(call.until).toBe('Answer within 8 days. No answer is a no.');
    session.take(call);
    expect(session.stopped).toBe(true);
    session.putOff();
    expect(waitingCall(state, 'kryll')?.lines).toEqual(call.lines);
    session.take(call);
    const { credits } = state, trust = state.relations.trust.kryll;
    session.answer(call.replies[0]);
    expect(state.credits).toBe(credits - 40);
    expect(state.relations.trust.kryll).toBe(trust + 1);
    expect(waitingCall(state, 'kryll')).toBeNull();
  });
  it('comes after a hello, once, for a captain whom Vex has never spoken to', () => {
    const state = newGame('4', 8, { ...PLAIN, captain: 'smuggler' });
    while (state.relations.demands.due === null) step(state);
    const session = new Session(state, ['captain-marlow', '4-hello', '4-truce', '4-orders'], false), call = waitingCall(state, 'kryll');
    if (call === null) throw new Error('Vex is not calling');
    session.take(call);
    expect(session.call?.lines).toEqual(CAPTAINS.smuggler.hello.vex);
    session.answer();
    expect(session.call).toBe(call);
    session.putOff();
    session.take(call);
    expect(session.call).toBe(call);
  });
  it('warns as soon as one is met, and says what meeting the next one too would bring', () => {
    const state = on('4', 10), session = new Session(state, ['4-hello', '4-truce', '4-orders'], false), first = waitingCall(state, 'kryll');
    if (first === null) throw new Error('Vex is not calling');
    expect(first.replies[0]?.likely).not.toContain('raid');
    session.take(first);
    session.answer(first.replies[0]);
    expect(session.call?.lines.join(' ')).toMatch(/pay the next one/i);
    expect(session.stopped).toBe(true);
    session.answer();
    expect(session.call).toBeNull();
    while (state.relations.demands.due === null) step(state);
    const second = waitingCall(state, 'kryll');
    expect(second?.replies[0]?.likely).toBe('Costs 8 greyline, which will not count towards the goal, and brings a raid of 4. Vex trusts us more.');
    expect(second?.replies[0]?.after).toBeUndefined();
  });
  it('says what a second payment brings in every demand that can be the second', () => {
    const state = on('4', 10);
    state.relations.demands.row = 1;
    for (let made = 2; made <= PEOPLE.kryll.demands.length; made += 1) {
      state.relations.demands.made = made;
      expect(waitingCall(state, 'kryll')?.replies[0]?.likely).toMatch(/^Costs .*, and brings a raid of \d+\. .*Vex trusts us more\.$/);
    }
  });
  it('says that a refusal ends a truce', () => {
    const state = on('4', 10);
    expect(waitingCall(state, 'kryll')?.replies[1]?.likely).not.toContain('truce');
    state.relations.truce.kryll = state.tick;
    expect(waitingCall(state, 'kryll')?.replies[1]?.likely).toContain('truce');
  });
});

it('nobody whose command is broken rings, in the story or under Comms, and a demand of theirs is forgotten', () => {
  const state = on('4', 10), heard = ['4-hello', '4-orders'];
  expect(nextCall(state, heard, NO_CHARTER)?.who).toBe('vex');
  expect(state.relations.demands.due).not.toBeNull();
  const events: GameEvent[] = [];
  state.relations.broken.push('kryll');
  silence(state, 'kryll', events);
  expect(events).toEqual([{ type: 'letGo', who: 'kryll' }]);
  expect(waitingCall(state, 'kryll')).toBeNull();
  expect(state.relations.demands.due).toBeNull();
  expect(nextCall(state, heard, NO_CHARTER)).toBeNull();
});

it('fills in every blank of every line about an order', () => {
  const state = on('3b', 23);
  for (const who of RIVALS) {
    expect(orderOf(state, who)).toBeDefined();
    for (let line = 0; line < PEOPLE[who].says.orderOffer.length; line += 1) {
      ring(state, who, 'orderOffer', []);
      const call = waitingCall(state, who);
      expect(call?.lines.join(' ')).toMatch(/\d/);
      expect(call?.lines.join(' ')).not.toMatch(/[{}]|undefined/);
    }
    expect(quote(state, who)).not.toBe('');
  }
});

it('speaks in each call of the order that it is about, while two of one buyer are open', () => {
  const state = on('3b', 23), older = orderOf(state, 'grund');
  if (older === undefined) throw new Error('The Elder wants nothing');
  state.orders.open.push({ ...older, id: 99, crates: 77, due: older.due + 20 * DAY });
  ring(state, 'grund', 'orderOffer', [], 99);
  const words = (): string => waitingCall(state, 'grund')?.lines.join(' ') ?? '';
  expect(words()).toContain(String(older.crates));
  state.relations.calls = state.relations.calls.filter(({ order }) => order !== older.id);
  expect(words()).toContain('77');
});

describe('a clue', () => {
  it('has a day for every call of contracts 3 to 6, and for no call that does not exist', () => {
    const all = TRUTHS.flatMap(({ tell, falseTrail }) => [...tell.calls, ...falseTrail.calls]), ids = all.map(({ id }) => id);
    for (const id of Object.keys(CLUES)) expect(ids).toContain(id);
    expect(Object.keys(CLUES)).toEqual(expect.arrayContaining(all.filter(({ when }) => /contract [3456]/i.test(when)).map(({ id }) => id)));
  });
  it('comes only in the charter whose truth it belongs to', () => {
    const state = on('4', 75), heard = ['4-hello', '4-truce', '4-orders', '4-why', '4-odo', '4-elder', '4-sign', '4-deal'];
    for (const { id, tell, falseTrail } of TRUTHS) {
      const call = nextCall(state, heard, { truth: id, path: ['3b'], before: null });
      if (call !== null) expect([...tell.calls, ...falseTrail.calls].map((each) => each.id)).toContain(call.id);
    }
    expect(TRUTHS.some(({ id }) => nextCall(state, heard, { truth: id, path: [], before: null })?.id.startsWith(id) ?? false)).toBe(true);
    expect(nextCall(state, heard, NO_CHARTER)?.id).toBeUndefined();
  });
});
