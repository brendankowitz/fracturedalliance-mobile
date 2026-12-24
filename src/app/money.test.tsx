/** What the player reads about money has to be what the rules do. */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CELLS, COMMAND_CELL, touches } from '@game/board';
import { canteenHere, daily, effectHere } from '@game/colony';
import { DAY, ORE, TAB } from '@game/content';
import { CONTRACTS, OPEN_BELT, type ContractId } from '@game/contracts';
import { newGame } from '@game/newGame';
import { PLAIN, type Setup } from '@game/rules';
import { newBuilding, type GameState } from '@game/state';
import { apply, step } from '@game/step';
import { hauler, worthOfStore } from '@game/trade';
import { readRun } from '@progress/check';
import { advice } from './advice';
import { MoneySheet } from './components/Money';
import { balanceOf, howToRaise } from './money';
import { Session } from './Session';

/** Anvil on day 30 with habitats, a mine and the power for them, everything running. The next hauler is a day away. */
function grown(people: number, setup: Partial<Setup> = {}, more: readonly ('habitat' | 'life' | 'water')[] = []): GameState {
  const state = newGame('1', 4, { ...PLAIN, ...setup }), [anvil] = state.rocks;
  for (const kind of ['solar', 'solar', 'habitat', 'mine', ...more] as const) {
    const ground = kind === 'mine' ? (seam: string | null): boolean => seam !== null && seam !== 'ice' : kind === 'water' ? (seam: string | null): boolean => seam === 'ice' : (seam: string | null): boolean => seam === null;
    const cell = anvil.site.seams.findIndex((seam, at) => ground(seam) && !anvil.site.craters.includes(at) && anvil.buildings.every((b) => b.cell !== at));
    anvil.buildings.push({ ...newBuilding(state.nextId, kind, cell, DAY), on: true });
    state.nextId += 1;
  }
  return Object.assign(state, { tick: 30 * DAY, credits: 100, rocks: [Object.assign(anvil, { people }), ...state.rocks.slice(1)] });
}
const says = (state: GameState): string => advice(state, state.rocks[0]);

describe('the figures', () => {
  it('are what a day really brings', () => {
    for (const setup of [{}, { condition: 'festival' }, { captain: 'union' }] as const) for (const people of [2, 5, 8]) {
      const state = grown(people, setup);
      if ('captain' in setup) apply(state, { type: 'alert', rock: 0 });
      const before = state.credits, balance = balanceOf(state);
      state.tick -= 1;
      step(state);
      expect(state.credits - before, JSON.stringify({ setup, people })).toBe(balance);
    }
  });
  it('and the store is worth what the hauler gives for it, less what repays Marlow', () => {
    const state = grown(5);
    state.tick = 32 * DAY;
    expect(hauler(state).docked).toBe(true);
    Object.assign(state.rocks[0].stores, { greyline: 7, ember: 3 });
    state.loan = { taken: true, owed: 4 };
    const worth = worthOfStore(state), before = state.credits;
    expect(state.rocks[0].stores.greyline).toBe(7);
    for (const ore of ['greyline', 'ember'] as const) apply(state, { type: 'load', rock: 0, ore, crates: 9 });
    expect(state.credits - before).toBeCloseTo(worth, 9);
    expect(worth).toBeGreaterThan(0);
  });
  it('put what could not be paid on a tab, which takes half of each sale until it is paid', () => {
    const state = grown(2, {}, ['life', 'life']), said: string[] = [], day = (): void => { state.tick = Math.ceil(state.tick / DAY) * DAY - 1; said.push(...step(state).map(({ type }) => type)); };
    state.credits = 1;
    expect(balanceOf(state)).toBe(-2);
    day();
    expect([state.credits, state.tab]).toEqual([0, 1]);
    state.tick += 1;
    day();
    expect([state.credits, state.tab]).toEqual([0, 3]);
    expect(said.filter((type) => type === 'tabOpened')).toHaveLength(1);
    state.tab = 9;
    state.tick = 32 * DAY;
    state.rocks[0].stores.greyline = 9;
    const [price, worth] = [state.prices.greyline.level * ORE.greyline.price, worthOfStore(state)], sale = (): string[] => apply(state, { type: 'load', rock: 0, ore: 'greyline', crates: 1 }).map(({ type }) => type);
    sale();
    expect(state.credits).toBeCloseTo(price / 2, 9);
    expect(state.tab).toBeCloseTo(9 - price / 2, 9);
    for (let n = 0; n < 8; n += 1) said.push(...sale());
    expect(state.tab).toBe(0);
    expect(state.credits).toBeCloseTo(worth - 9, 9);
    expect(said.filter((type) => type === 'tabPaid')).toHaveLength(1);
  });
  it('stop writing once the tab is full, so that nobody sinks', () => {
    const state = grown(0, {}, ['life', 'life', 'habitat']);
    Object.assign(state, { credits: 0, rules: { ...state.rules, seats: 0 } });
    for (let n = 0; n < 40; n += 1) { state.tick = (31 + n) * DAY - 1; step(state); }
    expect([state.credits, state.tab]).toEqual([0, TAB.most]);
    expect(readRun(JSON.parse(JSON.stringify(state)))).toEqual(state);
    expect(readRun({ ...state, tab: undefined })?.tab).toBe(0);
  });
  it('make true what the sheet promises for more room', () => {
    const state = grown(8), [anvil] = state.rocks, upkeep = 4;
    expect(howToRaise(state, anvil)).toMatch(/^Make 2 more places in air and 2 in water\. .* from 8 to 16 a day\./);
    anvil.tanks = { air: state.tick + 9 * DAY, water: state.tick + 9 * DAY };
    expect(balanceOf(state)).toBe(16 - upkeep);
    // Two of the next hauler's six find room, and nobody is comfortable any more.
    expect(howToRaise(state, anvil)).toMatch(/brings 2 more people.* rent falls from 16 to 10 a day\. Make 6 more places in housing to stay/);
    anvil.people += 2;
    expect(balanceOf(state)).toBe(10 - upkeep);
  });
});

describe('the advice', () => {
  it('says what a festival crowd pays, and what to add', () => {
    expect(says(grown(8, { condition: 'festival' }, ['life', 'habitat']))).toBe('Losing 2 a day. Each pays ½, or 3 with room to spare. Add a waterworks.');
  });
  it('says so when more goes out than comes in', () => {
    expect(says(grown(2, {}, ['life', 'life']))).toContain('Losing');
  });
  it('says at nothing what there is to sell, and when', () => {
    const state = grown(8);
    state.credits = 0;
    state.rocks[0].stores.greyline = 9;
    expect(says(state)).toBe('No credits left. You have 9 crates to sell when the hauler lands, in 1 day.');
    state.rocks[0].stores.greyline = 0;
    expect(says(state)).toBe('No credits left. Your mines are digging for the next hauler, in 1 day.');
    state.rocks[0].buildings = state.rocks[0].buildings.filter(({ kind }) => kind !== 'mine');
    expect(says(state)).toContain('Marlow will lend you 300');
  });
});

it('the sheet stops the clock, names the sky, and lets go of both', () => {
  const session = new Session(grown(8, { condition: 'festival' }), ['hello', 'hauler', 'grow'], false);
  session.setMoney(true);
  expect(session.stopped).toBe(true);
  render(<MoneySheet session={session} />);
  for (const text of [/8 people, ½ each/, /4 buildings, 1 each/, 'Festival', /A festival crowd pays 3 each once/]) screen.getByText(text);
  fireEvent.click(screen.getByRole('button', { name: 'Back to the rock' }));
  expect(session.stopped).toBe(false);
});
it('the first call of a contract names the sky over it, and no other call does', () => {
  const session = new Session(newGame('2', 4, { ...PLAIN, condition: 'frost' }), [], false);
  expect(session.call).toMatchObject({ id: 'notice', sky: 'Deep frost: Ice is everywhere. Habitats use double power.' });
  session.answer();
  session.state.tick = 2 * DAY;
  session.advance(0.1);
  expect(session.call?.id).toBe('guard');
  expect(session.call?.sky).toBeUndefined();
  expect(new Session(newGame('2', 4), [], false).call?.sky).toBeUndefined();
});

describe('the canteen', () => {
  /** Two habitats side by side with a canteen that touches both, and nothing loud near them. */
  function served(people: number): GameState {
    const state = grown(people), [anvil] = state.rocks, free = Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => anvil.site.seams[cell] === null && !anvil.site.craters.includes(cell) && cell !== COMMAND_CELL);
    anvil.buildings = anvil.buildings.filter(({ kind }) => kind === 'command' || kind === 'solar').map((b, n) => (n === 0 ? b : { ...b, cell: -n }));
    const middle = free.find((cell) => free.filter((other) => touches(cell, other)).length >= 3) ?? 0;
    const [one = 0, two = 0] = free.filter((cell) => touches(cell, middle));
    for (const [kind, cell] of [['habitat', one], ['habitat', two], ['canteen', middle]] as const) { anvil.buildings.push({ ...newBuilding(state.nextId, kind, cell, DAY), on: true }); state.nextId += 1; }
    return state;
  }
  it('earns 3 a day from each quiet habitat it touches, as far as there are people to fill them', () => {
    for (const [people, earned] of [[4, 0], [8, 3], [12, 6], [30, 6]] as const) {
      const state = served(people), before = state.credits, balance = balanceOf(state), { rent, upkeep, canteen } = daily(state, state.rocks[0]);
      expect(canteen, `${people} people`).toBe(earned);
      state.tick -= 1;
      step(state);
      expect(state.credits - before).toBe(balance);
      expect(balance).toBe(rent + earned - upkeep);
    }
  });
  it('earns nothing from people who live beside a machine, nor twice from the same habitat', () => {
    const state = served(12), [anvil] = state.rocks, canteen = anvil.buildings.find(({ kind }) => kind === 'canteen');
    anvil.buildings.push({ ...newBuilding(98, 'canteen', canteen?.cell ?? 0, DAY), on: true });
    expect(daily(state, anvil).canteen).toBe(6);
    anvil.buildings.push({ ...newBuilding(99, 'mine', canteen?.cell ?? 0, DAY), on: true });
    expect(daily(state, anvil).canteen).toBe(0);
  });
  it('says on its card what the spot brings, how long it takes to pay, and when that is too late', () => {
    const card = (people: number, day: number, change: (state: GameState, cell: number) => void = () => undefined): string => {
      const state = Object.assign(served(people), { tick: day * DAY }), [anvil] = state.rocks, { cell = 0 } = anvil.buildings.pop() ?? {};
      change(state, cell);
      return effectHere(state, anvil, 'canteen', cell);
    };
    expect(card(12, 30)).toBe('Brings 5 a day after upkeep. Pays for itself in 41 days.');
    expect(card(8, 70)).toBe('Brings 2 a day after upkeep. Pays for itself in 101 days, after the contract ends.');
    expect(card(4, 30)).toBe('Earns nothing until more people fill the habitats here.');
    expect(card(12, 30, ({ rocks: [anvil] }, cell) => { anvil.buildings.push({ ...newBuilding(99, 'mine', cell, DAY), on: true }); })).toMatch(/^Touches no quiet habitat/);
    // It is lost once the day after the last has begun: day 100 is still paid for.
    expect(card(12, 58)).not.toContain('after the contract ends');
    expect(card(12, 59)).toContain('after the contract ends');
    // What it says is what the rules then pay.
    const state = served(12), [anvil] = state.rocks, canteen = anvil.buildings.pop(), before = balanceOf(state), { brings } = canteenHere(state, anvil, canteen?.cell ?? 0);
    if (canteen !== undefined) anvil.buildings.push(canteen);
    expect(balanceOf(state) - before).toBe(brings);
  });
  it('is advised only where it can go up now, and pays for itself before the contract ends', () => {
    const tip = (contract: ContractId | null, day: number, change: (state: GameState) => void = () => undefined): string => {
      const state = served(12), [anvil] = state.rocks;
      Object.assign(state, contract === null ? { mode: 'quick' } : { contract }, { tick: day * DAY, credits: 300 });
      anvil.buildings.pop();
      // Room, air and water for all who may still come.
      const { cell = 0 } = anvil.buildings[1] ?? {};
      for (const kind of ['solar', 'solar', 'solar', 'life', 'life', 'life', 'water', 'water', 'water'] as const) { anvil.buildings.push({ ...newBuilding(state.nextId, kind, cell, DAY), on: true }); state.nextId += 1; }
      state.rules = { ...state.rules, seats: 0 };
      change(state);
      return howToRaise(state, anvil);
    };
    expect(tip('3b', 30)).toBe('A canteen in the right spot would bring 5 a day after upkeep, and pay for itself in 41 days.');
    expect(tip('3b', 88)).toMatch(/^A canteen/);
    for (const [contract, day] of [['3b', 89], ['3b', 120], ['2', 30], [null, 30]] as const) expect(tip(contract, day), `${contract ?? 'belt'} on day ${day}`).not.toMatch(/canteen/i);
    expect(tip('3b', 30, (state) => { state.credits = 199; })).not.toMatch(/canteen/i);
    expect(tip('3b', 30, (state) => { state.rules = { ...state.rules, deadline: 0.5 }; })).not.toMatch(/canteen/i);
  });
  it('can be built from the third contract on, and has a line in the sheet', () => {
    expect([CONTRACTS['1'], CONTRACTS['2'], CONTRACTS['3a'], CONTRACTS['3b'], CONTRACTS['5b'], OPEN_BELT].map(({ buildings }) => buildings.includes('canteen'))).toEqual([false, false, true, true, true, true]);
    const session = new Session(served(12), ['hello', 'hauler', 'grow'], false);
    render(<MoneySheet session={session} />);
    screen.getByText('2 quiet habitats, 3 each');
  });
});
