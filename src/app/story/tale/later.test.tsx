/** Contracts 3 to 5 of the new story: who rings and when, what Odo says from the store room, and that he is named by nobody who thinks him dead. */
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { ContractId } from '@game/contracts';
import { DAY } from '@game/content';
import { newGame } from '@game/newGame';
import { PLAIN } from '@game/rules';
import { dayOf, type GameState } from '@game/state';
import { apply, step } from '@game/step';
import { NEW_TALE, type Tale } from '@game/tale';
import { FETCHED, LASTING, newProfile, SOS_HEARD } from '@progress/profile';
import { Said } from '../../components/Calling';
import { GlassCall } from '../../components/glass/GlassCall';
import { giftOf } from '../../names';
import { Session } from '../../Session';
import { nextCall, type Call, type Charter } from '..';
import { waitingCall } from '../people';
import { loadTale } from '../told';

vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); disconnect = vi.fn(); });
beforeAll(loadTale);
const charter: Charter = { truth: 'clerk', path: ['1', '2'], before: null };
const game = (contract: ContractId, tale: Tale | null = NEW_TALE, captain: GameState['captain'] = null): GameState => newGame(contract, 4, { ...PLAIN, tale, captain });
const own = (id: string): string => id.replace(LASTING, '');

interface Rang { readonly id: string; readonly day: number; readonly call: Call }
/** Everything that rings when each call is answered at once with its last reply. Odo is fetched as soon as he has asked for it. */
function played(state: GameState, days: number, heard: string[] = []): readonly Rang[] {
  const rang: Rang[] = [];
  while (state.tick < days * DAY && state.result === null) {
    for (let call = nextCall(state, heard, charter); call !== null; call = nextCall(state, heard, charter)) {
      rang.push({ id: own(call.id), day: dayOf(state), call });
      heard.push(call.id, ...(call.id === SOS_HEARD ? [FETCHED] : []));
      for (const command of call.replies.at(-1)?.then ?? []) apply(state, command);
      if (rang.length > 200) throw new Error(`${call.id} rings for ever`);
    }
    step(state);
    state.rocks[0].ships = [];
  }
  return rang;
}

describe('contract 3', () => {
  it.each(['3a', '3b'] as const)('closes the harbour, says what the job is, and then he rings: %s', (contract) => {
    const rang = played(game(contract), 45), day = new Map(rang.map((one) => [one.id, one.day])), order = rang.map(({ id }) => id);
    expect(order[0]).toBe('3-closed');
    expect(order.indexOf(`${contract}-hello`)).toBeLessThan(order.indexOf('3-sos'));
    expect(['3-sos', '3-aboard', '3-mirrel', '3-breathing', '3-funeral', '3-tins', '3-denied', '3-soup'].map((id) => day.get(id))).toEqual([2, 2, 2, 3, 5, 9, 24, 40]);
    expect(rang.find(({ id }) => id === '3-sos')?.call).toMatchObject({ look: 'sos', rings: true, voiced: ['sos-dead', 'sos-fetched'] });
  });
  it('waits with his call until a raid is over, and has nobody in the store room before he is fetched', () => {
    const state = game('3b'), heard = ['3-closed', '3b-hello'];
    state.tick = 30 * DAY;
    state.orders.made = 0;
    state.rocks[0].ships.push({ side: 'kryll' } as GameState['rocks'][0]['ships'][0]);
    const next = (): string | undefined => nextCall(state, heard, charter)?.id;
    expect(next()).not.toBe(SOS_HEARD);
    // Ships of ours are no raid.
    state.rocks[0].ships = [{ side: 'us' } as GameState['rocks'][0]['ships'][0]];
    expect(next()).toBe(SOS_HEARD);
    heard.push(SOS_HEARD);
    expect(next()).toBeUndefined();
    heard.push(FETCHED);
    expect(next()).toBe(`${LASTING}3-aboard`);
  });
  it('does not have him rescued, welcomed and buried again when it is begun again', () => {
    const heard: string[] = [];
    played(game('3a'), 12, heard);
    // Whatever is lasting is all that is left of what was heard.
    const again = played(game('3a'), 12, heard.filter((id) => id.startsWith(LASTING))).map(({ id }) => id);
    expect(again).toEqual(expect.arrayContaining(['3-closed', '3a-hello', '3-tins']));
    for (const id of ['3-sos', '3-aboard', '3-mirrel', '3-breathing', '3-funeral']) expect(again).not.toContain(id);
  });
  it('says something to an answer, one after another, and hangs up', () => {
    const session = new Session(game('3b'), ['3-closed', '3b-hello', SOS_HEARD, FETCHED], false, charter);
    expect(session.call?.id).toBe(`${LASTING}3-aboard`);
    session.answer(session.call?.replies[0]);
    expect([session.call?.who, session.call?.lines[0]]).toEqual(['odo', 'Wren? He told me that help was coming. He would never say that if it were not so.']);
    session.answer();
    expect(session.call?.id).toBe(`${LASTING}3-mirrel`);
    expect(session.heard).toEqual(['3-closed', '3b-hello', SOS_HEARD, FETCHED, `${LASTING}3-aboard`]);
  });
});

describe('contracts 4 and 5', () => {
  it('talk about the recording that was kept or burned', () => {
    const about = (contract: '4' | '5a' | '5b', tale: Partial<Tale>): readonly string[] => played(game(contract, { ...NEW_TALE, ...tale }), 6).map(({ id }) => id).filter((id) => id.startsWith('rec-'));
    expect([about('4', { kept: [3] }), about('4', { burned: [3] }), about('5a', { kept: [4] }), about('5b', { burned: [4] }), about('5a', { kept: [3] })]).toEqual([['rec-3-kept'], ['rec-3-burned'], ['rec-4-kept'], ['rec-4-burned'], []]);
  });
  it('offer a truce to whoever comes to the fifth without one, once it can be signed', () => {
    const state = Object.assign(game('5a'), { tick: 2 * DAY }), next = (): Call | null => nextCall(state, ['5a-hello', '5a-dock'], charter);
    state.relations.trust.kryll = 2;
    expect(next()?.id).not.toBe('5-truce');
    state.relations.trust.kryll = 3;
    const rang = next();
    expect(rang?.id).toBe('5-truce');
    for (const command of rang?.replies[0]?.then ?? []) apply(state, command);
    expect(state.relations.truce.kryll).not.toBeNull();
  });
  it('have Odo say no to every demand from the store room, until everybody knows of him', () => {
    const demand = (contract: ContractId, tale: Tale | null = NEW_TALE): Call | null => {
      const state = game(contract, tale);
      Object.assign(state.relations.demands, { made: 1, due: state.tick + 6 * DAY });
      state.relations.calls = [{ id: 90, who: 'kryll', about: 'demand', line: 0 }];
      return waitingCall(state, 'kryll');
    };
    expect(demand('4')?.odo).toBe('Forty credits, to exist! I have existed for free for years. Say no.');
    expect([demand('4', null)?.lines.length, demand('4', null)?.odo, demand('6')?.odo]).toEqual([2, undefined, undefined]);
  });
});

it('shows on the glass whose opinion it is', () => {
  vi.useFakeTimers();
  const session = new Session(game('4'), [], false, newProfile(3)), call: Call = { id: 'x', who: 'vex', lines: ['Good evening.'], odo: 'I have known fish that were warmer.', replies: [{ text: 'Hello', then: [] }] };
  render(<GlassCall session={session} call={call} answer={() => undefined} cue={() => undefined} calm />);
  fireEvent.click(screen.getByRole('dialog'));
  screen.getByText('Odo, from the store room');
  screen.getByText('I have known fish that were warmer.');
  vi.useRealTimers();
});

describe('Odo, whom everybody thinks dead', () => {
  it.each(['3a', '3b', '4', '5a', '5b'] as const)('never rings openly: %s', (contract) => {
    for (const captain of ['racer', 'debtor'] as const) for (const { id, call } of played(game(contract, NEW_TALE, captain), 100)) {
      expect(['odo', '3a-wave', '3b-odo'], id).not.toContain(id);
      if (call.who === 'wren') expect(call.replies.map(({ likely }) => likely).join(' '), id).not.toMatch(/Odo trusts|trust with Odo/);
    }
  });
  it('is not who the smuggler sells to', () => {
    expect([giftOf('smuggler', null), giftOf('smuggler', NEW_TALE)]).toEqual(['Can sell to Odo at any time, without a hauler.', 'Can sell to the harbour at any time, without a hauler.']);
  });
});

it('gives our own people our badge, and leaves Helion its gold', () => {
  const ours = (who: 'crew' | 'marlow', contract: ContractId, tale: Tale | null): boolean => {
    const { container, unmount } = render(<Said talk={{ who, lines: ['Hello.'] }} at={{ tale, contract }} />), is = container.querySelector('.ours img.face') !== null;
    expect(container.querySelector('svg.face') === null).toBe(is);
    unmount();
    return is;
  };
  expect([ours('crew', '1', NEW_TALE), ours('marlow', '5a', NEW_TALE), ours('marlow', '6', NEW_TALE), ours('crew', '7', null), ours('marlow', '7', null)]).toEqual([true, false, true, false, false]);
});
