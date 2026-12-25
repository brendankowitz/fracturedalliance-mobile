import { describe, expect, it } from 'vitest';
import { CONTRACTS, type ContractId } from '@game/contracts';
import { BUILD_TICKS, DAY } from '@game/content';
import { newGame } from '@game/newGame';
import { isOpen } from '@game/finds';
import { launch } from '@game/raid';
import { PLAIN } from '@game/rules';
import { newBuilding } from '@game/state';
import { apply, step } from '@game/step';
import { hasPlans } from '@game/turrets';
import { deal, newProfile, parseProfile, settle } from '@progress/profile';
import { CONTRACT_STORY } from '../../story/contracts';
import { PLATES } from '../../story/plates';
import { FINDS } from '../../story/finds';
import { PEOPLE } from '../../story/people';
import { toCall, type Call } from './call';
import { CONTRACT_CALLS, NO_CHARTER, nextCall, plateOf } from '.';

const STATE = newGame('2', 9);

it('knows when every call comes in the contracts that can be played, and asks for none that is not written', () => {
  for (const id of Object.keys(CONTRACTS) as ContractId[]) {
    const { opening, mid } = CONTRACT_STORY[id], written = [...opening, ...mid].map((call) => call.id), timed = Object.keys(CONTRACT_CALLS[id].when);
    expect(written).toEqual(expect.arrayContaining(timed));
    if (CONTRACTS[id].ready) expect(timed.sort()).toEqual(written.sort());
  }
});

it('shows the plates that src/story wrote', () => {
  expect([plateOf('1', 'clerk'), plateOf('2', 'clerk')]).toEqual([PLATES[1], PLATES[2]]);
});

it('tells what a reply costs from what it brings', () => {
  const call = toCall(STATE, {
    id: 'x', who: 'odo', lines: ['Friend!'],
    replies: [{ text: 'Pay', likely: 'Costs 200 credits.', effects: [{ credits: -200 }, { trust: { who: 'hollum', n: 1 } }], deed: 'truce' }, { text: 'No' }],
  }, { deeds: { truce: [{ type: 'loan' }] } });
  expect(call.replies).toEqual([
    { text: 'Pay', likely: 'Costs 200 credits.', cost: [{ credits: -200 }], then: [{ type: 'effect', rock: 0, effect: { trust: { who: 'hollum', n: 1 } } }, { type: 'loan' }] },
    { text: 'No', then: [] },
  ]);
});

it.each([['2', 'plans', 'turret'], ['5b', '5b-catcher', 'catcher']] as const)('in contract %s %s comes early enough for what it offers to stand when it is needed', (contract, call, kind) => {
  const state = newGame(contract, 3), on = (what: () => boolean): void => { while (!what()) { step(state); if (state.result !== null) throw new Error('It is over'); } };
  state.rocks[0].buildings.push(newBuilding(999, 'popgun', 0, BUILD_TICKS));
  state.nextId = 1000;
  on(() => CONTRACT_CALLS[contract].when[call]?.(state, NO_CHARTER) === true);
  state.credits = 1000;
  apply(state, { type: 'buyPlans', kind });
  on(() => hasPlans(state, kind));
  const landed = state.tick;
  // The second raid, or the first missiles.
  if (contract === '5b') on(() => state.rocks[0].missiles.length > 0); else state.tick = (CONTRACTS[contract].raids[1]?.day ?? 0) * DAY - DAY;
  // It takes a day to build.
  expect(state.tick - landed).toBeGreaterThan(5 * DAY);
});

it('lets Odo speak of the plans he sold, and Marlow notice later, once in a charter', () => {
  const state = newGame('4', 3), quiet = [...CONTRACT_STORY['4'].opening, ...CONTRACT_STORY['4'].mid].map(({ id }) => id), rung = (heard: readonly string[]): string | undefined => nextCall(state, [...quiet, ...heard], NO_CHARTER)?.id, [odo, marlow] = ['captain-copy-odo', 'captain-copy-marlow'];
  expect(rung([])).toBeUndefined();
  state.credits = 1000;
  apply(state, { type: 'copyPlans', kind: 'turret' });
  expect([rung([]), rung([odo])]).toEqual([odo, undefined]);
  state.tick += 10 * DAY;
  expect([rung([odo]), rung([odo, marlow])]).toEqual([marlow, undefined]);
  // A contract that ends before Marlow has noticed only puts it off, also one that was lost.
  for (const result of ['won', 'lost'] as const) {
    const sold = { ...newProfile(3), contract: '4', path: ['1', '2', '3b'] } as const, run = deal(sold);
    run.credits = 1000;
    apply(run, { type: 'copyPlans', kind: 'turret' });
    run.result = result;
    const later = parseProfile(JSON.stringify({ ...settle(sold, run), contract: '4' })), next = deal(later ?? newProfile(3));
    next.tick = 10 * DAY;
    expect(nextCall(next, [...quiet, odo], NO_CHARTER)?.id, result).toBe(marlow);
  }
  expect(deal(newProfile(3)).plans.copied).toBeNull();
});

describe('nobody is ever stuck in a call', () => {
  const free = ({ replies }: Call): number => replies.filter(({ cost }) => cost === undefined).length;
  it('every call, demand and find in the whole story has an answer that costs nothing', () => {
    const calls = Object.values(CONTRACT_STORY).flatMap(({ opening, mid }) => [...opening, ...mid]).map((call) => toCall(STATE, call));
    const demands = Object.values(PEOPLE).flatMap(({ speaker, demands: all }) => all.map(({ id, lines, meet, refuse }) => toCall(STATE, { id, who: speaker, lines, replies: [meet, refuse] })));
    const finds = FINDS.map(({ id, lines, choices }) => toCall(STATE, { id, who: 'crew', lines, replies: choices }));
    expect(finds.length).toBeGreaterThan(10);
    for (const call of [...calls, ...demands, ...finds]) expect(free(call), call.id).toBeGreaterThan(0);
  });
  it('and so has everything that rings in the open belt, where that answer also closes the call', () => {
    const state = newGame('2', 9, PLAIN, 'quick');
    const rings = (id: string, type: string): void => {
      const call = nextCall(state, [], NO_CHARTER);
      if (call === null) throw new Error(`${id} never rings`);
      expect(free(call), id).toBeGreaterThan(0);
      for (const reply of call.replies) expect(reply.then.at(-1), id).toMatchObject({ type });
    };
    for (const { id } of PEOPLE.kryll.demands) { state.quick.call = id; rings(id, 'answered'); }
    state.quick.call = null;
    for (const { id, choices } of FINDS.filter(({ quick }) => quick)) if (choices.some((choice) => isOpen(state, choice))) { state.finds.open = { id, rock: 0 }; rings(id, 'found'); }
  });
  it('and no call that already had one is given another', () => {
    const texts = Object.values(PEOPLE).flatMap(({ demands }) => demands.flatMap(({ id, meet, refuse }) => toCall(STATE, { id, who: 'vex', lines: [], replies: [meet, refuse] }).replies));
    expect(texts.some(({ text }) => text === 'Not today')).toBe(false);
  });
});

it('has the crew speak of the alarm in contract 4 while the first ships are still on their way, and once', () => {
  const state = newGame('4', 3), rings = (): boolean => CONTRACT_CALLS['4'].when['4-alarm']?.(state, NO_CHARTER) === true;
  expect(rings()).toBe(false);
  // Nobody answers Vex.
  for (let n = 0; n < 60 * DAY && !rings(); n += 1) step(state);
  expect(rings()).toBe(true);
  expect(state.rocks[0].ships).toEqual([]);
  const seen = state.tick;
  for (let n = 0; n < 9 * DAY && state.rocks[0].ships.length === 0; n += 1) step(state);
  // Time enough to put up a gun, which takes a day.
  expect(state.tick - seen).toBeGreaterThan(2 * DAY);
  // Nor may it ring over somebody else's raid.
  const other = newGame('4', 3);
  other.raid.coming.push({ who: 'kryll', rock: 0, ships: 2, volleys: 2, due: 9 * DAY });
  const alarm = (): boolean => CONTRACT_CALLS['4'].when['4-alarm']?.(other, NO_CHARTER) === true;
  expect(alarm()).toBe(true);
  launch(other, other.rocks[0], { who: 'hollum', ships: 1, volleys: 1 }, []);
  expect(alarm()).toBe(false);
  // The next ones are no news.
  state.relations.raids.kryll.sent = 2;
  state.raid.coming.push({ who: 'kryll', rock: 0, ships: 2, volleys: 2, due: state.tick + 6 * DAY });
  expect(rings()).toBe(false);
});
