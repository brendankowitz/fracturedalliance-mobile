/** Contracts 3 to 5 of the new story: who rings and when, what Odo says from the store room, and that he is named by nobody who thinks him dead. */
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { ContractId } from '@game/contracts';
import { joinLacks } from '@game/joining';
import { DAY } from '@game/content';
import { newGame } from '@game/newGame';
import { PLAIN } from '@game/rules';
import { dayOf, type GameState } from '@game/state';
import { apply, step } from '@game/step';
import { NEW_TALE, type Tale } from '@game/tale';
import { ABOARD, FETCHED, LASTING, newProfile, SOS_HEARD } from '@progress/profile';
import { Said } from '../../components/Calling';
import { GlassCall } from '../../components/glass/GlassCall';
import { giftOf } from '../../names';
import { Session } from '../../Session';
import { lastWord, nextCall, storyOf, type Call, type Charter } from '..';
import { toCall } from '../call';
import { waitingCall } from '../people';
import { loadTale } from '../told';

vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); disconnect = vi.fn(); });
beforeAll(loadTale);
const charter: Charter = { truth: 'clerk', path: ['1', '2'], before: null };
const game = (contract: ContractId, tale: Tale | null = NEW_TALE, captain: GameState['captain'] = null): GameState => newGame(contract, 4, { ...PLAIN, tale, captain });
const own = (id: string): string => id.replace(LASTING, '');

interface Rang { readonly id: string; readonly day: number; readonly call: Call }
/** Everything that rings when each call is answered at once with its last reply. Odo is fetched as soon as he has asked for it. */
function played(state: GameState, days: number, heard: string[] = [], ignored: readonly string[] = []): readonly Rang[] {
  const rang: Rang[] = [];
  while (state.tick < days * DAY && state.result === null) {
    for (let call = nextCall(state, heard, charter, ignored); call !== null; call = nextCall(state, heard, charter, ignored)) {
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
  it.each(['3a', '3b'] as const)('has flour that coughs only where he is hidden behind it: %s', (contract) => {
    const last = (heard: readonly string[]): string => lastWord(game(contract), 'command', heard).lines.join(' ');
    expect(last(ABOARD)).toContain('flour');
    expect(last([])).not.toContain('flour');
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
    // Whoever comes back now has not heard it yet.
    expect(session.heard).not.toContain(`${LASTING}3-aboard`);
    expect([session.call?.who, session.call?.lines[0]]).toEqual(['odo', 'Wren? He told me that help was coming. He would never say that if it were not so.']);
    session.answer();
    expect(session.call?.id).toBe(`${LASTING}3-mirrel`);
    expect(session.heard).toEqual(['3-closed', '3b-hello', SOS_HEARD, FETCHED, `${LASTING}3-aboard`]);
  });
});

describe('contracts 4 and 5', () => {
  it('talk about the recording that was kept or burned', () => {
    const about = (contract: '4' | '5a' | '5b', tale: Partial<Tale>): readonly string[] => played(game(contract, { ...NEW_TALE, ...tale }), 6, [...ABOARD]).map(({ id }) => id).filter((id) => id.startsWith('rec-'));
    expect([about('4', { kept: [3] }), about('4', { burned: [3] }), about('5a', { kept: [4] }), about('5b', { burned: [4] }), about('5a', { kept: [3] })]).toEqual([['rec-3-kept'], ['rec-3-burned'], ['rec-4-kept'], ['rec-4-burned'], []]);
  });
  it('offer a truce to whoever comes to the fifth without one, once it can be signed', () => {
    const state = Object.assign(game('5a'), { tick: 2 * DAY }), next = (): Call | null => nextCall(state, [...ABOARD, '5a-hello', '5a-dock'], charter);
    state.relations.trust.kryll = 2;
    expect(next()?.id).not.toBe('5-truce');
    state.relations.trust.kryll = 3;
    const rang = next();
    expect(rang?.id).toBe('5-truce');
    for (const command of rang?.replies[0]?.then ?? []) apply(state, command);
    expect(state.relations.truce.kryll).not.toBeNull();
  });
  it.each(['3a', '3b', '4'] as const)('remembers a truce that was really signed before, however it was: %s', (contract) => {
    const before = game(contract), session = new Session(before, [...ABOARD], false, charter), five = Object.assign(game('5a'), { tick: 2 * DAY });
    const asks = (): string | undefined => nextCall(five, [...session.heard.filter((id) => id.startsWith(LASTING)), ...ABOARD, '5a-hello', '5a-dock'], charter)?.id;
    five.relations.trust.kryll = 3;
    before.relations.trust.kryll = 2;
    session.send({ type: 'truce', who: 'kryll' });
    expect(asks()).toBe('5-truce');
    before.relations.trust.kryll = 3;
    before.relations.trust.grund = 3;
    session.send({ type: 'truce', who: 'grund' });
    expect(asks()).toBe('5-truce');
    session.send({ type: 'truce', who: 'kryll' });
    expect(asks()).toBe('5-truce-again');
  });
  it('have the Elder speak of the library before anything can fall on it, or not at all', () => {
    const state = game('5b'), ids = (): readonly string[] => { const heard = [...ABOARD]; for (let call = nextCall(state, heard, charter); call !== null; call = nextCall(state, heard, charter)) heard.push(call.id); return heard; };
    state.tick = 18 * DAY;
    expect(ids()).not.toContain('5b-elder');
    const [first] = state.rocks[0].buildings;
    if (first !== undefined) state.rocks[0].buildings.push({ ...first, kind: 'silo', cell: 1 });
    expect(ids()).toContain('5b-elder');
    state.storm.phase = 'choice';
    state.tick = 30 * DAY;
    expect(ids()).not.toContain('5b-elder');
    expect(ids()).toContain(`${LASTING}5b-gunship`);
  });
  it('tell whoever picked up late how long he waited', () => {
    const waited = (contract: '3a' | '4'): boolean => JSON.stringify(played(game(contract), 6)).includes('sos-waited');
    expect([waited('3a'), waited('4')]).toEqual([false, true]);
  });
  it('have Odo say no to every demand from the store room, until everybody knows of him', () => {
    const demand = (contract: ContractId, tale: Tale | null = NEW_TALE, heard: readonly string[] = [FETCHED]): Call | null => {
      const state = game(contract, tale);
      Object.assign(state.relations.demands, { made: 1, due: state.tick + 6 * DAY });
      state.relations.calls = [{ id: 90, who: 'kryll', about: 'demand', line: 0 }];
      return waitingCall(state, 'kryll', heard);
    };
    expect(demand('4')?.odo).toBe('Forty credits, to exist! I have existed for free for years. Say no.');
    expect([demand('4', null)?.lines.length, demand('4', null)?.odo, demand('6')?.odo, demand('4', NEW_TALE, [])?.odo]).toEqual([2, undefined, undefined, undefined]);
  });
  it('leave Odo out of it until he has been fetched', () => {
    for (const contract of ['4', '5a', '5b'] as const) {
      const said = (guest: boolean): string => JSON.stringify(played(game(contract), 100, guest ? [...ABOARD] : [], guest ? [] : [SOS_HEARD]).map(({ call }) => call));
      expect(said(true), contract).toMatch(/"look":"hiding"|"odo":/);
      expect(said(false), contract).not.toMatch(/"look":"hiding"|"odo":/);
    }
  });
  it('have him ring again for whoever never picked up, and lets everybody else through meanwhile', () => {
    const session = new Session(game('4'), ['4-hello'], false, charter), ring = (): string | undefined => session.call?.id;
    expect([ring(), session.call?.rings]).toEqual([SOS_HEARD, true]);
    session.ignore();
    session.state.tick = 5 * DAY;
    session.advance(0.1);
    expect(ring()).toBe('4-truce');
    session.answer();
    for (let n = 0; n < 200 && ring() !== SOS_HEARD; n += 1) { session.answer(); session.advance(0.1); }
    expect(ring()).toBe(SOS_HEARD);
    // What he has to say about the court waits until he is here, and then comes at once.
    expect(session.heard).not.toContain('4-refuse');
    expect(played(game('4'), 1).map(({ id }) => id)).toEqual(['4-hello', '3-sos', '3-aboard', '3-mirrel', '4-refuse']);
  });
  it.each(['5a', '5b'] as const)('do not begin the fifth without him: %s', (contract) => {
    const state = game(contract), rang = played(state, 1);
    expect(rang.slice(0, 4).map(({ id }) => id)).toEqual(['3-sos', '3-aboard', '3-mirrel', `${contract}-hello`]);
    expect(played(game(contract), 1, [...ABOARD]).map(({ id }) => id)[0]).toBe(`${contract}-hello`);
    // Until he has been answered there is nobody else to talk to, and no way to put him off.
    const session = new Session(game(contract), [], false, charter);
    render(<GlassCall session={session} call={session.call ?? { id: '', who: 'odo', lines: [], replies: [] }} answer={() => undefined} cue={() => undefined} calm />);
    screen.getByRole('button', { name: 'Answer' });
    expect(screen.queryByRole('button', { name: 'Ignore' })).toBeNull();
    // The weather still goes with what the job is.
    expect(nextCall({ ...state, condition: 'dust' }, [...ABOARD], charter)?.plain).toMatch(/: /);
  });
  it('wait until a raid is over, but for the alarms', () => {
    const next = (contract: ContractId, days: number, heard: readonly string[], raided = true, tale: Tale | null = NEW_TALE): string | undefined => {
      const state = Object.assign(game(contract, tale), { tick: days * DAY });
      if (raided) state.rocks[0].ships.push({ side: 'kryll', hull: 'contempt' } as GameState['rocks'][0]['ships'][0]);
      state.fleet.away = { from: 0, to: 0, since: 0 } as unknown as GameState['fleet']['away'];
      return nextCall(state, heard, charter)?.id;
    };
    expect([next('4', 45, [], false), next('4', 45, []), next('4', 45, [], true, null)]).toEqual(['4-hello', undefined, '4-hello']);
    expect(next('5a', 45, [])).toBe('5a-hit');
    expect(next('2', 19, [])).toBe('2-served-1');
  });
  it('say what a loss of trust comes to as things are', () => {
    const likely = (contract: ContractId, id: string, reply: number, trust: number, tale: Tale | null = NEW_TALE): string | undefined => {
      const state = game(contract, tale), { opening, mid } = storyOf(state), call = [...opening, ...mid].find((one) => one.id === id);
      state.relations.trust = { kryll: trust, hollum: trust, grund: trust };
      return call === undefined ? undefined : toCall(state, call).replies[reply]?.likely;
    };
    expect([2, 1, 0].map((trust) => likely('3b', '3b-wren', 1, trust))).toEqual(['Brings 40 credits. Costs 1 trust with Wren.', 'Brings 40 credits. Costs 1 trust with Wren. That leaves Wren at 0, and ships come for us.', 'Brings 40 credits. Costs no trust, as Wren has none left.']);
    expect([1, 0].map((trust) => likely('4', '4-folder', 0, trust))).toEqual(['Costs 80 credits, and 1 trust with Vex. Brings 20 greyline in fines, if there is room. That leaves Vex at 0, and ships come for us.', 'Costs 80 credits, and no trust, as Vex has none left. Brings 20 greyline in fines, if there is room.']);
    // The Elder never sends ships.
    expect([1, 0].map((trust) => likely('5b', '5b-elder', 1, trust))).toEqual(['Costs 1 trust with the Elder.', 'Costs no trust, as the Elder has none left.']);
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

describe('contract 6', () => {
  const on = (tale: Partial<Tale> = {}, path: readonly ContractId[] = ['1', '2', '3a', '4', '5a'], known: readonly string[] = []): { readonly state: GameState; readonly ids: () => readonly string[] } => {
    const state = game('6', { ...NEW_TALE, vex: 'asked', ...tale });
    return { state, ids: () => {
      const heard: string[] = [...ABOARD, ...known];
      for (let call = nextCall(state, heard, { ...charter, path }); call !== null; call = nextCall(state, heard, { ...charter, path })) heard.push(call.id);
      return heard.slice(ABOARD.length + known.length);
    } };
  };
  it('begins with whoever we asked, or with our own crew', () => {
    const [asked, stormed] = [on().ids(), on({ vex: 'stormed' }).ids()];
    expect([asked.includes('6-money-vex'), asked.includes('6-money-crew'), stormed.includes('6-money-vex'), stormed.includes('6-money-crew')]).toEqual([true, false, false, true]);
  });
  it('tells what has become of the gunship, once, in each charter', () => {
    const which = (vex: 'asked' | 'stormed', five: '5a' | '5b', known: readonly string[] = [`${LASTING}5b-gunship`]): readonly string[] => { const { state, ids } = on({ vex }, ['1', '2', '3a', '4', five], known); state.tick = 15 * DAY; return ids().filter((id) => id.startsWith('6-gunship')); };
    expect([which('asked', '5a'), which('stormed', '5a'), which('asked', '5b'), which('stormed', '5b')]).toEqual([['6-gunship-sorry'], ['6-gunship-bread'], ['6-gunship-home'], ['6-gunship-adrift']]);
    // Nobody speaks of a ship that was last seen three contracts ago.
    expect(which('asked', '5b', [])).toEqual([]);
  });
  it('has the Elder ask for recording six once they would come, and not before', () => {
    const { state, ids } = on();
    state.tick = 40 * DAY;
    state.rocks[0].stores.verdite = 9;
    expect(ids()).not.toContain('6-ask-roof');
    state.rocks[0].stores.verdite = 10;
    expect(ids()).toContain('6-ask-roof');
    expect(ids()).not.toContain('6-ask-read');
    state.joining.held = 3;
    state.relations.trust.grund = 4;
    expect(ids()).toEqual(expect.arrayContaining(['6-ask-raid', '6-ask-read']));
    expect(ids()).not.toContain('6-ask-roof');
  });
  it('has the Elder hear recording six before they are asked to come, also while the game stands still, and leaves that to contract 7', () => {
    const { state } = on(), { opening, mid } = storyOf(state), home = state.rocks.find(({ owner }) => owner === 'grund')?.rock ?? -1;
    state.tick = 40 * DAY;
    state.joining.held = 3;
    const session = new Session(state, [...ABOARD, ...[...opening, ...mid].map(({ id }) => id).filter((id) => id !== '6-ask-read')], true, charter), ask = (): boolean => session.send({ type: 'join', rock: home, how: 'asked' });
    expect(session.call).toBeNull();
    state.relations.trust.grund = 4;
    expect([joinLacks(state, home, 'asked'), ask(), session.call?.id, state.joining.run]).toEqual([null, false, '6-ask-read', null]);
    for (let n = 0; n < 9 && session.call !== null; n += 1) session.answer();
    expect(session.heard).toContain(`${LASTING}6-read`);
    expect([ask(), state.joining.run === null]).toEqual([true, false]);
  });
  it('lends a ship only to whoever has none', () => {
    const { state, ids } = on({}, ['1', '2', '3a', '4', '5b']);
    state.tick = 58 * DAY;
    expect(ids()).not.toContain('6-ships-vex');
    state.tick = 59 * DAY;
    expect(ids()).toContain('6-ships-vex');
    state.fleet.ships.push({ id: 900, name: 'Second Helping', hull: 'fighter', parts: [], whole: 1, at: 0, ready: 0, stays: false, flown: false });
    expect(ids()).not.toContain('6-ships-vex');
  });
  it('has Marlow, and not Helion, say that the purse is empty', () => {
    const { state } = on(), { opening, mid } = storyOf(state);
    state.crewUnpaid = true;
    const heard = [...ABOARD, ...[...opening, ...mid].map(({ id }) => id)], call = nextCall(state, heard, charter);
    expect([call?.id, call?.look]).toEqual(['tab-full', 'advisor']);
  });
});

it('contract 7 lets only those speak who are still with us', () => {
  const heard = (vex: 'asked' | 'stormed', elder: 'asked' | 'pushed', ...known: readonly string[]): readonly string[] => {
    const state = game('7', { ...NEW_TALE, vex, elder }), ids = [...ABOARD, ...known];
    state.tick = 40 * DAY;
    state.relations.raids.hollum.sent = 2;
    state.rocks[0].ships = [...(vex === 'asked' ? ['kryll'] : []), ...(elder === 'asked' ? ['grund'] : [])].map((colours) => ({ side: 'us', colours }) as GameState['rocks'][0]['ships'][0]);
    for (let call = nextCall(state, ids, charter); call !== null; call = nextCall(state, ids, charter)) ids.push(call.id);
    return ids.filter((id) => /empty|pushed|friend|alone/.test(id));
  };
  expect(heard('asked', 'asked')).toEqual(['7-friend-vex', '7-friend-elder']);
  expect(heard('stormed', 'pushed')).toEqual(['7-empty-hall', '7-alone-vex', '7-alone-elder']);
  expect(heard('asked', 'pushed')).toEqual(['7-empty-hall', '7-pushed-vex', '7-friend-vex', '7-alone-elder']);
  // The Elder has heard recording six already, and so have we.
  expect(heard('stormed', 'pushed', `${LASTING}6-read`)).toEqual(['7-empty-chairs', '7-alone-vex', '7-alone-elder']);
});

it('contract 7 asks once, about day 38, what becomes of the ship behind us, and only whoever pushed the Elder', () => {
  const on = (elder: 'asked' | 'pushed', vex: 'asked' | 'stormed', day: number): Call[] => {
    const state = game('7', { ...NEW_TALE, vex, elder }), heard: string[] = [...ABOARD], calls: Call[] = [];
    state.tick = (day - 1) * DAY;
    state.relations.raids.hollum.sent = 2;
    state.orders.small = { sent: 0, since: 30 * DAY };
    for (let call = nextCall(state, heard, charter); call !== null; call = nextCall(state, heard, charter)) { heard.push(call.id); calls.push(call); }
    return calls.filter(({ id }) => id === '7-lamp');
  };
  for (const vex of ['asked', 'stormed'] as const) {
    expect(on('asked', vex, 38)).toEqual([]);
    expect(on('pushed', vex, 37)).toEqual([]);
    const [call] = on('pushed', vex, 38);
    expect(call?.who).toBe('crew');
    expect(call?.voiced).toBeUndefined();
    // One of the two costs something, and the other is always open.
    expect(call?.replies.map(({ cost }) => cost)).toEqual([[{ crates: { ore: 'ember', n: -6 } }], undefined]);
  }
});

it('contract 7 leaves at least four days between the lamp far behind us and the one that is weak, however long the second raid lasts', () => {
  for (const lasts of [1, 6, 12]) for (const vex of ['asked', 'stormed'] as const) {
    const state = game('7', { ...NEW_TALE, vex, elder: 'pushed' }), heard: string[] = [...ABOARD], days: Record<string, number> = {}, [anvil] = state.rocks;
    let over = 0;
    while (dayOf(state) < 70 && days['7-lamp'] === undefined) {
      for (let call = nextCall(state, heard, charter); call !== null; call = nextCall(state, heard, charter)) { heard.push(call.id); days[call.id] = state.tick / DAY; }
      step(state);
      // They stay over us for so many days, and the way goes on whatever falls meanwhile.
      const theirs = anvil.ships.filter(({ side }) => side === 'hollum');
      if (theirs.length === 0) over = state.tick + lasts * DAY;
      for (const ship of theirs) ship.hp = state.tick < over ? 1000 : 0;
      state.result = null;
    }
    expect(days['7-lamp'], `${vex} ${lasts}`).toBeGreaterThanOrEqual((days['7-alone-elder'] ?? Infinity) + 4);
    expect(days['7-lamp'], `${vex} ${lasts}`).toBeGreaterThanOrEqual(37);
  }
});

it('contract 7 has our friends speak while they are there, and our crew once a raid is over, not when the next one is planned', () => {
  const rang = (vex: 'asked' | 'stormed', elder: 'asked' | 'pushed'): Readonly<Record<string, number>> => {
    const state = game('7', { ...NEW_TALE, vex, elder }), heard: string[] = [...ABOARD], days: Record<string, number> = {}, [anvil] = state.rocks;
    // Nobody falls: the raids are what counts here.
    while (dayOf(state) < 50) {
      for (let call = nextCall(state, heard, charter); call !== null; call = nextCall(state, heard, charter)) {
        heard.push(call.id);
        if (!/friend|alone/.test(call.id)) continue;
        days[call.id] = dayOf(state);
        expect(anvil.ships.some(({ colours }) => colours === (call.who === 'vex' ? 'kryll' : 'grund')), call.id).toBe(call.id.startsWith('7-friend'));
      }
      step(state);
      if (state.tick % (DAY / 10) === 0) for (const ship of anvil.ships) if (ship.side === 'hollum') ship.hp = 0;
    }
    return days;
  };
  const together = rang('asked', 'asked'), alone = rang('stormed', 'pushed');
  expect(Object.keys(together)).toEqual(['7-friend-vex', '7-friend-elder']);
  expect(together['7-friend-vex']).toBeGreaterThanOrEqual(16);
  expect(together['7-friend-elder']).toBeLessThan(20);
  expect(Object.keys(alone)).toEqual(['7-alone-vex', '7-alone-elder']);
  expect(alone['7-alone-vex']).toBeGreaterThanOrEqual(16);
  expect(alone['7-alone-elder']).toBeGreaterThan((alone['7-alone-vex'] ?? 0) + 1);
});

describe('what is said to an answer', () => {
  it('is heard, paid for and given with its last page, so whoever comes back in the middle has lost nothing, and has it once', () => {
    const state = game('4'), credits = state.credits, session = new Session(state, [], false, charter), call = toCall(state, { id: 'x', who: 'crew', lines: ['Well?'], replies: [{ text: 'Yes', effects: [{ credits: -30 }, { crates: { ore: 'verdite', n: 2 } }], after: [{ who: 'crew', lines: ['One.'] }, { who: 'crew', lines: ['Two.'] }] }] }), had = state.rocks[0].stores.verdite;
    session.call = call;
    session.answer();
    expect([session.call.lines[0], session.heard.includes('x'), state.credits]).toEqual(['One.', false, credits]);
    session.answer();
    expect([session.call.lines[0], session.heard.includes('x'), state.credits]).toEqual(['Two.', false, credits]);
    session.answer();
    expect([session.heard.filter((id) => id === 'x').length, session.heard.some((id) => id.startsWith('x-')), state.credits, state.rocks[0].stores.verdite]).toEqual([1, false, credits - 30, had + 2]);
  });
  it.each([['6', '6-ask-read'], ['7', '7-empty-hall']] as const)('can be begun again after a reload in contract %s', (contract, id) => {
    const state = game(contract, { ...NEW_TALE, vex: 'asked', elder: contract === '7' ? 'pushed' : null }), { opening, mid } = storyOf(state), heard = [...ABOARD, ...[...opening, ...mid].map((call) => call.id).filter((each) => each !== id)];
    state.joining.held = 3;
    state.relations.trust.grund = 4;
    const session = new Session(state, heard, false, charter);
    expect(session.call?.id).toBe(id);
    session.answer();
    session.answer();
    expect(session.call?.page).toBe(true);
    const back = new Session(state, session.heard, false, charter);
    expect(back.call?.id).toBe(id);
    for (let n = 0; n < 9 && back.call !== null; n += 1) back.answer();
    expect(new Session(state, back.heard, false, charter).call).toBeNull();
  });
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
