/** What the player reads about money has to be what the rules do. */
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { CELLS, COMMAND_CELL, touches } from '@game/board';
import { canBuild, canteenHere, daily, effectHere, fits, supply } from '@game/colony';
import { BUILDINGS, DAY, ORE, TAB, type Kind } from '@game/content';
import { CONTRACTS, OPEN_BELT, type ContractId } from '@game/contracts';
import { newGame } from '@game/newGame';
import { PLAIN, type Setup } from '@game/rules';
import { newBuilding, type Building, type GameState, type Rival } from '@game/state';
import { apply, step } from '@game/step';
import { hauler } from '@game/trade';
import { FULL_PAY, askOf } from '@game/quick';
import { takings } from '@game/takings';
import { readRun } from '@progress/check';
import { newProfile } from '@progress/profile';
import { worth } from '../../tests/balance/player';
import { advice } from './advice';
import { Header } from './components/Header';
import { MoneySheet } from './components/Money';
import { useSession } from './components/Play';
import { MenuSheet } from './components/Screens';
import type { Game } from './Game';
import { balanceOf, banked, dueOf, howToRaise, moneyAdvice, runsOut } from './money';
import { Session } from './Session';
import { refineryPays } from './tells/build';

/** Anvil on day 30 with habitats, a mine and the power for them, everything running. The next hauler is a day away. */
function grown(people: number, setup: Partial<Setup> = {}, more: readonly ('habitat' | 'life' | 'water' | 'solar' | 'vault')[] = []): GameState {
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
  it('and leave out what the tab takes of a good day', () => {
    for (const tab of [1, 60]) {
      const state = Object.assign(grown(8), { tab }), before = state.credits, left = banked(state);
      expect(left).toBeLessThan(balanceOf(state));
      state.tick -= 1;
      step(state);
      expect([state.credits - before, state.tab]).toEqual([left, tab - dueOf(Object.assign(grown(8), { tab }))]);
    }
  });
  it('and the store is worth what the hauler gives for it, less what repays Marlow', () => {
    const state = grown(5);
    state.tick = 32 * DAY;
    expect(hauler(state).docked).toBe(true);
    Object.assign(state.rocks[0].stores, { greyline: 7, ember: 3 });
    state.loan = { taken: true, owed: 4 };
    const { store: worth } = takings(state), before = state.credits;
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
    const [price, { store: worth, tab: taken }] = [state.prices.greyline.level * ORE.greyline.price, takings(state)], sale = (): string[] => apply(state, { type: 'load', rock: 0, ore: 'greyline', crates: 1 }).map(({ type }) => type);
    sale();
    expect(state.credits).toBeCloseTo(price / 2, 9);
    expect(state.tab).toBeCloseTo(9 - price / 2, 9);
    for (let n = 0; n < 8; n += 1) said.push(...sale());
    expect(state.tab).toBe(0);
    expect(taken).toBeCloseTo(9, 9);
    expect(state.credits).toBeCloseTo(worth - 9, 9);
    expect(said.filter((type) => type === 'tabPaid')).toHaveLength(1);
  });
  describe('of the next hauler are what it then pays', () => {
    /** Loads everything, waits until it has left, and says what that brought beside rent and upkeep, and what the tab took. */
    const hauled = (state: GameState): { readonly paid: number; readonly taken: number } => {
      Object.assign(state.rocks[0], { people: 0, buildings: state.rocks[0].buildings.filter(({ kind }) => kind === 'command' || kind === 'water').slice(0, 1) });
      state.rules = { ...state.rules, seats: 0 };
      const { credits, tab } = state;
      for (let n = 0; n < 200; n += 1) step(state);
      for (const ore of ['greyline', 'ember', 'verdite', 'nightglass'] as const) apply(state, { type: 'load', rock: 0, ore, crates: 99 });
      while (hauler(state).docked) step(state);
      return { paid: state.credits - credits + tab - state.tab, taken: tab - state.tab };
    };
    const docked = (signed: readonly Rival[], stores: Partial<GameState['rocks'][0]['stores']>, owed = 0, tab = 0): GameState => {
      const state = grown(0);
      Object.assign(state, { contract: '3a', tick: 32 * DAY + 1, tab, loan: { taken: owed > 0, owed } });
      // Prices stand still, so that only the counting is compared.
      state.relations.deals = signed.map((who) => ({ who, sent: 0, kept: 0, missed: 0, fresh: false }));
      Object.assign(state.rocks[0].stores, stores);
      return state;
    };
    const total = (state: GameState): number => { const { store, deals } = takings(state); return store + deals.reduce((sum, { credits }) => sum + credits, 0); };
    it.each([
      ['a deal for the same ore that is in the store', ['kryll'], { greyline: 4 }, 0, 0], ['a deal and more of its ore', ['kryll'], { greyline: 9 }, 0, 0], ['a deal while Marlow has a claim on all of it', ['kryll'], { greyline: 4 }, 15, 0],
      ['two deals and a claim on some of it', ['kryll', 'hollum'], { greyline: 7, ember: 5 }, 5, 0], ['less than was promised', ['hollum'], { ember: 2 }, 0, 0], ['a tab', ['kryll'], { greyline: 9 }, 0, 40], ['a tab and a deal for water', ['grund'], {}, 0, 50],
    ] as const)('with %s', (_, who, stores, owed, tab) => {
      const state = docked(who, stores, owed, tab), says = total(state), { tab: takes } = takings(state), { paid, taken } = hauled(state);
      // A price drifts a little each day, and the store is sold on the second.
      expect(Math.abs(says - paid)).toBeLessThanOrEqual(0.06 * paid);
      expect(Math.abs(takes - taken)).toBeLessThanOrEqual(0.06 * taken);
      expect(paid === 0).toBe(says === 0);
    });
    it('and count those who will get off the hauler and drink the Elder’s water', () => {
      const seen = new Set<string>();
      for (const people of [2, 6, 10, 13]) for (const waters of [1, 2, 3]) for (const lands of [false, true]) for (const short of [0, 8 * DAY]) {
        const state = docked(['grund'], {}), [anvil] = state.rocks, add: readonly Kind[] = ['habitat', 'habitat', 'habitat', 'life', 'life', ...Array.from({ length: 6 }, () => 'solar' as const), ...Array.from({ length: waters }, () => 'water' as const)];
        anvil.buildings.push(...add.map((kind, n) => ({ ...newBuilding(500 + n, kind, 60 + n, DAY), on: true })));
        // Whoever has been short of air or water for long goes with the hauler, before the Elder's people count.
        Object.assign(anvil, { people, short });
        // A little before it lands, or just after, when everybody is off it.
        state.tick = 31 * DAY - 9;
        if (lands) while (!hauler(state).docked) step(state);
        const credits = takings(state).deals[0]?.credits, sheet = render(<MoneySheet session={new Session(state, ['hello', 'hauler', 'grow'], false)} />), have = Number(/to spare, you (?:will )?have (\d+)/.exec([...sheet.container.querySelectorAll('small')].map(({ textContent }) => textContent).join('|'))?.[1]), said: string[] = [];
        sheet.unmount();
        while (!said.some((type) => type.startsWith('deal'))) said.push(...step(state).map(({ type }) => type));
        const kept = said.includes('dealKept');
        seen.add(`${String(kept)} ${String(said.includes('movedIn'))}`);
        expect([credits, have >= 6], `${people} people, ${waters} waterworks, short for ${short}`).toEqual([kept ? 70 : 0, kept]);
      }
      expect(seen).toEqual(new Set(['true true', 'true false', 'false true', 'false false']));
    });
    it('and say nothing of crates that are not there', () => {
      expect(takings(docked(['kryll'], {}))).toMatchObject({ store: 0, deals: [{ who: 'kryll', credits: 0 }] });
    });
    it('and count Helion’s thanks for a full hold in the open belt', () => {
      const state = docked([], { greyline: 0 });
      Object.assign(state, { mode: 'quick', tick: 28 * DAY });
      const { crates } = askOf(state, state.quick.hauler);
      state.rocks[0].stores.greyline = crates - 1;
      expect(takings(state).bonus).toBe(0);
      const short = takings(state).store;
      state.rocks[0].stores.greyline = crates;
      expect(takings(state).bonus).toBe(FULL_PAY);
      expect(takings(state).store).toBeGreaterThan(short + FULL_PAY);
    });
  });
  it('take half of an order’s pay for the tab, and half of a good day', () => {
    const state = grown(8, {}, ['life', 'habitat', 'water']), balance = balanceOf(state);
    expect(balance).toBeGreaterThan(0);
    state.tab = 40;
    state.tick -= 1;
    step(state);
    expect([state.credits, state.tab]).toEqual([100 + balance / 2, 40 - balance / 2]);
    state.orders.open = [{ id: 0, who: 'kryll', ore: 'greyline', crates: 1, sent: 0, unpaid: 0, pay: 20, due: state.tick + DAY, passed: false }];
    state.rocks[0].stores.greyline = 1;
    const { credits, tab } = state;
    apply(state, { type: 'deliver', rock: 0, order: 0, crates: 1 });
    expect([state.credits - credits, tab - state.tab]).toEqual([10, 10]);
  });
  it('halve the rent from when the tab is full until it is down to half', () => {
    const state = grown(8), events: string[] = [], day = (): void => { state.tick = Math.ceil(state.tick / DAY) * DAY - 1; events.push(...step(state).map(({ type }) => type)); state.tick += 1; };
    // More buildings than eight people pay for, at a credit each.
    const taken = new Set(state.rocks[0].buildings.map(({ cell }) => cell));
    for (const cell of Array.from({ length: CELLS }, (_, n) => n).filter((n) => !taken.has(n)).slice(0, 6)) { state.rocks[0].buildings.push({ ...newBuilding(state.nextId, 'vault', cell, DAY), on: true }); state.nextId += 1; }
    Object.assign(state, { credits: 0, tab: TAB.most - 1, rules: { ...state.rules, seats: 0 } });
    expect(daily(state, state.rocks[0])).toMatchObject({ rent: 8, halved: false });
    day();
    expect([state.tab, state.crewUnpaid]).toEqual([TAB.most, true]);
    expect(daily(state, state.rocks[0])).toMatchObject({ rent: 4, halved: true });
    expect(readRun(JSON.parse(JSON.stringify(state)))).toEqual(state);
    expect(readRun({ ...state, crewUnpaid: undefined })?.crewUnpaid).toBe(false);
    state.tick = 32 * DAY + 1;
    state.rocks[0].stores.greyline = 12;
    apply(state, { type: 'load', rock: 0, ore: 'greyline', crates: 3 });
    expect([state.tab > TAB.paid, state.crewUnpaid]).toEqual([true, true]);
    events.push(...apply(state, { type: 'load', rock: 0, ore: 'greyline', crates: 9 }).map(({ type }) => type));
    expect([state.tab <= TAB.paid, state.crewUnpaid]).toEqual([true, false]);
    expect(events.filter((type) => type === 'crewPaid')).toHaveLength(1);
    expect(daily(state, state.rocks[0]).rent).toBe(8);
  });
  it('are no trap: one mine gets a crew that is unpaid, and owes Marlow as well, paid again within two haulers', () => {
    for (const owed of [0, 15]) for (const condition of [null, 'festival'] as const) {
      const state = grown(6, { condition }, ['life', 'vault']);
      Object.assign(state, { credits: 0, tab: TAB.most, crewUnpaid: true, loan: { taken: owed > 0, owed } });
      // From when one has just left, with nothing in the store.
      while (!step(state).some(({ type }) => type === 'undocked'));
      state.rocks[0].stores = { greyline: 0, ember: 0, verdite: 0, nightglass: 0 };
      let visits = 0;
      while (state.crewUnpaid && visits < 3) {
        if (step(state).some(({ type }) => type === 'undocked')) visits += 1;
        if (hauler(state).docked) for (const ore of ['greyline', 'ember', 'verdite', 'nightglass'] as const) apply(state, { type: 'load', rock: 0, ore, crates: 99 });
      }
      expect(visits, `${owed} owed, ${condition ?? 'quiet'}`).toBeLessThan(2);
    }
  });
  it('are those of the next day to be paid, also on the last day of a red alert', () => {
    const state = grown(8);
    state.tick += 5;
    state.rocks[0].crossUntil = state.tick + 20;
    const before = state.credits, balance = balanceOf(state);
    state.tick = 31 * DAY - 1;
    step(state);
    expect(state.credits - before).toBe(balance);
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
  /** Room for all who will come but in one respect, so that only that is missing. */
  const lacksWater = (setup: Partial<Setup> = {}): GameState => { const state = grown(8, setup, ['habitat', 'habitat', 'life', 'life', 'solar', 'solar']); state.rules = { ...state.rules, seats: 2 }; return state; };
  it('says what a festival crowd pays, and names what to add when that lasts', () => {
    expect(says(lacksWater({ condition: 'festival' }))).toMatch(/^Losing \d a day\. Each pays ½, or 3 with room to spare\. Add a waterworks\.$/);
  });
  it('names no building when the next hauler fills the room it makes, and gives way to other advice', () => {
    expect(says(grown(8, { condition: 'festival' }, ['life', 'habitat']))).not.toMatch(/Losing|Add a/);
  });
  it('puts solar first when what it names has no power', () => {
    const state = lacksWater({ condition: 'festival' }), [anvil] = state.rocks, spare = (): number => { const s = supply(state, anvil, true); return s.power - s.powerUsed; };
    while (spare() > 0) anvil.buildings.push({ ...newBuilding(state.nextId++, 'habitat', -state.nextId, DAY), on: true });
    if (spare() < 0) anvil.buildings.pop();
    expect(says(state)).toMatch(/Add solar, then a waterworks\.$/);
  });
  it('makes nothing worse for whoever follows it, one hauler on', () => {
    let named = 0;
    const times = <T,>(n: number, what: T): T[] => Array.from({ length: n }, () => what);
    for (const condition of ['festival', null] as const) for (let people = 2; people <= 14; people += 2) for (let homes = 0; homes <= 4; homes += 1) for (let domes = 0; domes <= 2; domes += 1) for (const solar of [0, 3]) {
      const state = grown(people, { condition }, [...times(homes, 'habitat' as const), ...times(domes, 'life' as const), 'water', 'water', ...times(solar, 'solar' as const)]), [anvil] = state.rocks;
      if (balanceOf(state) >= 0) continue;
      const line = moneyAdvice(state, anvil), kind = (['habitat', 'life', 'water'] as const).find((what) => line?.includes(`a ${BUILDINGS[what].name.toLowerCase()}`));
      if (kind === undefined) continue;
      named += 1;
      const now = balanceOf(state), other = structuredClone(state);
      const adds: readonly Kind[] = line?.includes('solar') === true ? ['solar', kind] : [kind];
      for (const [run, add] of [[state, adds], [other, []]] as const) {
        run.credits = 5000;
        for (const what of add) {
          const spots = Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => canBuild(run, run.rocks[0], what, cell)), cell = spots.sort((a, b) => worth(run.rocks[0], what, b) - worth(run.rocks[0], what, a))[0];
          expect(cell, `${what} for ${people} in ${homes + 1} habitats`).toBeDefined();
          apply(run, { type: 'build', rock: 0, kind: what, cell: cell ?? 0 });
        }
        while (!step(run).some(({ type }) => type === 'docked'));
        step(run);
      }
      expect(balanceOf(state), `${line ?? ''} ${people} in ${homes + 1} habitats`).toBeGreaterThan(Math.max(now, balanceOf(other)));
    }
    expect(named).toBeGreaterThan(5);
  }, 120_000);
  it('says why a crew is unpaid, and what helps', () => {
    const state = Object.assign(grown(8), { tab: 50, crewUnpaid: true });
    expect(says(state)).toBe('The crew is unpaid and pays half rent. Sell ore until Helion’s tab is down to 30.');
    expect(howToRaise(state, state.rocks[0])).toBe('Sell ore for about 40 credits. Half of it pays Helion’s tab, and at 30 the crew is content again.');
    state.loan = { taken: true, owed: 9 };
    expect(howToRaise(state, state.rocks[0])).toMatch(/^The next 9 crates repay Marlow\. After those, sell ore/);
    state.loan = { taken: true, owed: 1 };
    expect(howToRaise(state, state.rocks[0])).toMatch(/^The next crate repays Marlow\. After that, sell ore/);
    render(<MoneySheet session={new Session(state, ['hello', 'hauler', 'grow', 'tab-full'], false)} />);
    screen.getByText(/The first repays Marlow/);
  });
  it('counts from the end of a red alert', () => {
    const state = grown(8), [anvil] = state.rocks;
    anvil.crossUntil = state.tick + 3 * DAY;
    expect(howToRaise(state, anvil)).toContain('from 8 to 16 a day once the red alert is forgotten');
    anvil.tanks = { air: state.tick + 9 * DAY, water: state.tick + 9 * DAY };
    expect(howToRaise(state, anvil)).toMatch(/rent falls from 16 to 10 a day once the red alert is forgotten\./);
  });
  it('says when the credits run out, if no hauler comes before that, and what happens then', () => {
    const poor = (credits: number): GameState => { const state = grown(2, {}, ['life', 'life']); state.tick = 13 * DAY + 40; state.credits = credits; return state; };
    const loses = -balanceOf(poor(1)), state = poor(2 * loses), told = /^Losing \d+ a day\. In (\d) days upkeep goes on Helion’s tab\.$/.exec(says(state));
    expect(loses).toBeGreaterThan(0);
    // On that day, and not a day sooner.
    let days = 0;
    for (let opened = false; !opened && days < 9;) { const events = step(state); if (events.some(({ type }) => type === 'day')) days += 1; opened = events.some(({ type }) => type === 'tabOpened'); }
    expect(Number(told?.[1])).toBe(days);
    // The hauler comes in seven days.
    expect(says(poor(9 * loses))).not.toContain('Losing');
    const friend = poor(2 * loses);
    friend.rules = { ...friend.rules, sellToOdo: true };
    friend.rocks[0].stores.ember = 2;
    expect(says(friend)).toMatch(/upkeep goes on Helion’s tab\. Odo buys ore: open Trade\.$/);
  });
  it('does not take the halved rent of a red alert to last', () => {
    // Four people in a quiet habitat pay for the buildings, but not at half the rent.
    const alarmed = (until: number, credits: number): GameState => { const state = grown(8, {}, ['life']); state.tick = 13 * DAY + 40; state.credits = credits; state.rocks[0].crossUntil = until; return state; };
    expect(balanceOf(alarmed(0, 9))).toBeGreaterThanOrEqual(0);
    const loses = -balanceOf(alarmed(16 * DAY, 9));
    expect(loses).toBeGreaterThan(0);
    // It ends on day 17, and the credits would last for five days.
    expect(runsOut(alarmed(16 * DAY, 5 * loses))).toBeNull();
    // The tab opens at the end of day 15, while it lasts.
    expect(runsOut(alarmed(16 * DAY, loses))).toBe(`Losing ${loses} a day. In 2 days upkeep goes on Helion’s tab.`);
    // At the end of the very day it is forgotten, everybody pays in full.
    expect(runsOut(alarmed(15 * DAY, loses))).toBeNull();
  });
  /** A rock with a cell that touches two seams, and what puts a building on it that runs. */
  function twoSeams(): { readonly state: GameState; readonly beside: number; readonly pair: readonly number[]; readonly put: (kind: Kind, cell: number) => Building } {
    const state = newGame('1', 4), [anvil] = state.rocks, cells = Array.from({ length: CELLS }, (_, cell) => cell);
    const seams = (cell: number): number[] => cells.filter((other) => touches(other, cell) && fits(state, anvil, 'mine', other)), beside = cells.find((cell) => fits(state, anvil, 'refinery', cell) && seams(cell).length >= 2);
    if (beside === undefined) throw new Error('No place for a refinery');
    const put = (kind: Kind, cell: number): Building => { const b = { ...newBuilding(state.nextId, kind, cell, DAY), on: true }; anvil.buildings.push(b); state.nextId += 1; return b; };
    anvil.people = 6;
    return { state, beside, pair: seams(beside).slice(0, 2), put };
  }
  it('asks for a refinery where it touches two mines, before a third mine', () => {
    const { state, pair: [first = 0, second = 0], put } = twoSeams(), [anvil] = state.rocks, dig = (cell: number): void => { put('mine', cell); };
    dig(first);
    expect(says(state)).toBe('You could run another mine.');
    dig(second);
    expect(says(state)).toBe('Add solar, then a refinery. It doubles the 2 mines it touches.');
    // Nobody to run it.
    anvil.people = 4;
    expect(says(state)).not.toContain('refinery');
  });
  it('asks for no second refinery for the same two mines, whatever holds up the first', () => {
    const { state, beside, pair, put } = twoSeams(), [anvil] = state.rocks;
    for (const cell of pair) put('mine', cell);
    anvil.people = 12;
    expect(refineryPays(state, anvil)).toBe(true);
    const first = put('refinery', beside);
    for (const held of [{ on: false, built: 0 }, { on: false, built: DAY, hurt: true }, { on: false, built: DAY, hurt: false }, { on: true }]) {
      Object.assign(first, held);
      expect(refineryPays(state, anvil), JSON.stringify(held)).toBe(false);
    }
  });
  it('asks for no refinery beside a mine that has run dry', () => {
    const { state, pair: [first = 0, second = 0], put } = twoSeams(), [anvil] = state.rocks;
    put('mine', first); put('mine', second);
    expect(refineryPays(state, anvil)).toBe(true);
    const dry = { ...anvil, site: { ...anvil.site, seams: anvil.site.seams.map((seam, cell) => (cell === second ? null : seam)) } };
    expect(refineryPays(state, dry)).toBe(false);
  });
  it('speaks of the unpaid crew, and of a mine that can be paid, before it saves for a refinery', () => {
    const { state, pair, put } = twoSeams(), [anvil] = state.rocks, ground = anvil.site.seams.flatMap((_, cell) => (fits(state, anvil, 'solar', cell) ? [cell] : [])).slice(-2);
    for (const cell of pair) put('mine', cell);
    for (const cell of ground) put('solar', cell);
    state.credits = BUILDINGS.refinery.cost;
    expect(says(state)).toBe('Add a refinery. It doubles the 2 mines it touches.');
    state.credits = BUILDINGS.mine.cost;
    expect(says(state)).toBe('You could run another mine.');
    state.credits -= 1;
    expect(says(state)).toBe('Save 161 more credits for a refinery. It doubles the 2 mines it touches.');
    Object.assign(state, { crewUnpaid: true, tab: 50 });
    for (const credits of [100, BUILDINGS.refinery.cost]) { state.credits = credits; expect(says(state)).toContain('The crew is unpaid'); }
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
it('Marlow rings once when the tab is full, and the header says unpaid until the crew is content', () => {
  for (const mode of ['contract', 'quick'] as const) {
    const state = Object.assign(grown(8), { mode, tab: TAB.most, credits: 5 }), session = new Session(state, ['hello', 'hauler', 'grow'], false), header = render(<Header session={session} />);
    expect(session.call).toBeNull();
    expect(header.container.querySelector('.purse')?.textContent).not.toMatch(/unpaid/i);
    state.crewUnpaid = true;
    session.advance(0.1);
    expect(session.call).toMatchObject({ who: 'marlow', id: 'tab-full' });
    session.answer();
    session.advance(0.1);
    expect(session.call).toBeNull();
    header.rerender(<Header session={session} />);
    expect(header.container.querySelector('.purse .red')?.textContent).toMatch(/unpaid/i);
    header.unmount();
  }
});
describe('a sheet over the game', () => {
  it.each(['money', 'menu'] as const)('the %s gives the keyboard back to what opened it, and closes with Escape', (which) => {
    const session = new Session(grown(8), ['hello', 'hauler', 'grow'], false), opener = document.body.appendChild(document.createElement('button')), game = { profile: newProfile(1) } as unknown as Game;
    opener.focus();
    const Shown = (): ReactElement | null => { useSession(session); return which === 'money' ? session.money ? <MoneySheet session={session} /> : null : session.menu ? <MenuSheet game={game} session={session} /> : null; };
    render(<Shown />);
    act(() => { if (which === 'money') session.setMoney(true); else session.setMenu(true); });
    expect(document.activeElement?.textContent).toBe('Back to the rock');
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect([session.money, session.menu]).toEqual([false, false]);
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});
it('the first call of a contract names the sky over it, and no other call does', () => {
  const session = new Session(newGame('2', 4, { ...PLAIN, condition: 'frost' }), [], false);
  expect(session.call).toMatchObject({ id: 'notice', plain: 'Deep frost: Ice is everywhere. Habitats use double power.' });
  session.answer();
  session.state.tick = 2 * DAY;
  session.advance(0.1);
  expect(session.call?.id).toBe('guard');
  expect(session.call?.plain).toBeUndefined();
  expect(new Session(newGame('2', 4), [], false).call?.plain).toBeUndefined();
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
    expect(card(12, 30)).toBe('Brings 5 a day for 1 worker. Pays for itself in 41 days.');
    expect(card(8, 70)).toBe('Brings 2 a day for 1 worker. Pays for itself in 101 days, but only 29 are left.');
    expect(card(4, 30)).toBe('Earns nothing until more people fill the habitats here.');
    expect(card(12, 30, ({ rocks: [anvil] }, cell) => { anvil.buildings.push({ ...newBuilding(99, 'mine', cell, DAY), on: true }); })).toMatch(/^Touches no quiet habitat/);
    // It is lost once the day after the last has begun: day 100 is still paid for.
    expect(card(12, 58)).not.toContain('left');
    expect(card(12, 59)).toContain('but only 40 are left');
    // What it says is what the rules then pay.
    const state = served(12), [anvil] = state.rocks, canteen = anvil.buildings.pop(), before = balanceOf(state), { brings } = canteenHere(state, anvil, canteen?.cell ?? 0);
    if (canteen !== undefined) anvil.buildings.push(canteen);
    expect(balanceOf(state) - before).toBe(brings);
  });
  it('says on its card that repairs or power come first, when it would earn nothing before', () => {
    const card = (hurts: string | null, change: (state: GameState) => void = () => undefined): string => {
      const state = served(12), [anvil] = state.rocks, { cell = 0 } = anvil.buildings.pop() ?? {};
      // The habitats use all the power that the canteen leaves, so that it needs every panel.
      const { power } = supply(state, anvil);
      state.rules = { ...state.rules, habitatPower: Math.floor((power - BUILDINGS.canteen.power) / 2) };
      for (const b of anvil.buildings) if (b.kind === hurts) Object.assign(b, { hurt: true, on: false });
      change(state);
      return effectHere(state, anvil, 'canteen', cell);
    };
    expect(card('habitat')).toBe('Repair what is damaged first. Until then it earns nothing here.');
    expect(card('solar')).toBe('Repair what is damaged first. Until then it earns nothing here.');
    expect(card(null, ({ rocks: [anvil] }) => { anvil.buildings = anvil.buildings.filter(({ kind }) => kind !== 'solar'); })).toBe('Needs more power first. Until then it earns nothing here.');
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
