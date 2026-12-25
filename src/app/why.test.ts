import { describe, expect, it } from 'vitest';
import { fits, oreUnder } from '@game/colony';
import { DAY, type Kind, type Ore } from '@game/content';
import type { ContractId } from '@game/contracts';
import { newWarship } from '@game/hulls';
import { newGame } from '@game/newGame';
import { deadlineOf, newBuilding, type GameState } from '@game/state';
import { whyLost } from './why';

function add(state: GameState, kind: Kind, on = true): void {
  const [anvil] = state.rocks;
  anvil.buildings.push({ ...newBuilding(state.nextId, kind, anvil.site.seams.findIndex((_, cell) => fits(state, anvil, kind, cell)), DAY), on });
  state.nextId += 1;
}
describe('the deadline', () => {
  /** A contract that ran out, with mines that worked and crates in the store. */
  function late(contract: ContractId, shipped: number, mines: number, ember: number): string | null {
    const state = newGame(contract, 4);
    for (let n = 0; n < mines; n += 1) add(state, 'mine');
    state.shipped = shipped;
    state.rocks[0].stores.ember = ember;
    return whyLost(state, 'late');
  }
  it('says when the crates were there and only the hauler was not', () => {
    expect(late('1', 231, 3, 9)).toBe('The last 9 crates were in the store, waiting for a hauler.');
    expect(late('1', 239, 3, 9)).toBe('The last crate was in the store, waiting for a hauler.');
  });
  /** The same at the last tick of the contract itself, which is when anybody reads it. */
  function atTheEnd(contract: ContractId, shipped: number, mines: number, stores: Partial<Record<Ore, number>>, change: (state: GameState) => void = () => undefined): string | null {
    const state = newGame(contract, 4);
    for (let n = 0; n < mines; n += 1) add(state, 'mine');
    state.shipped = shipped;
    Object.assign(state.rocks[0].stores, stores);
    state.tick = deadlineOf(state) * DAY;
    change(state);
    return whyLost(state, 'late');
  }
  it('does not blame the hauler that was at the dock, or had only just left', () => {
    // It casts off with the last tick of contract 2, and is at the dock at the end of 3a and 4.
    expect(atTheEnd('2', 231, 3, { ember: 9 })).toBe('The last 9 crates were in the store, and the last hauler left without them.');
    expect(atTheEnd('2', 239, 3, { ember: 9 })).toBe('The last crate was in the store, and the last hauler left without it.');
    expect(atTheEnd('3a', 0, 0, { nightglass: 20 })).toBe('The last 20 crates were in the store with the hauler at the dock, but nobody loaded them.');
    expect(atTheEnd('4', 311, 3, { ember: 9 })).toBe('The last 9 crates were in the store with the hauler at the dock, but nobody loaded them.');
  });
  it('blames nobody for crates that may have come after the last hauler', () => {
    // Four days before the end of contract 1, and three mines dig 12 crates in that time.
    expect(atTheEnd('1', 228, 3, { ember: 12 })).toBe('The last 12 crates were in the store, waiting for a hauler.');
    expect(atTheEnd('1', 239, 3, { ember: 12 })).toBe('The last crate was in the store, waiting for a hauler.');
    expect(atTheEnd('1', 239, 3, { ember: 9, verdite: 4 })).toBe('The last crate was in the store, and the last hauler left without it.');
    // A raider shot down since then may have left them.
    expect(atTheEnd('2', 231, 0, { ember: 9 }, (state) => { state.relations.raids.kryll.last = state.tick; })).toBe('The last 9 crates were in the store, waiting for a hauler.');
  });
  it('says nothing of mines that stood still where there are none', () => { expect(late('1', 128, 0, 12)).toBeNull(); });
  it('says when the store was full', () => { expect(late('1', 128, 2, 12)).toBe('The store was full, so the mines stood still. A vault holds 20 more.'); });
  it('says when the mines were too few, and nothing when they were not', () => {
    expect(late('1', 128, 2, 3)).toBe('At the end the mines dug 2 crates a day. It takes 2.4, from the first day on.');
    expect(late('1', 128, 3, 3)).toBeNull();
    expect(late('1', 128, 0, 3)).toBeNull();
  });
  it('says when nobody was digging the one ore that was wanted', () => {
    const state = newGame('3a', 4);
    expect(whyLost(state, 'late')).toBe('No mine of ours was digging nightglass.');
    const [anvil] = state.rocks, seams = [...anvil.site.seams], cell = seams.findIndex((_, spot) => fits(state, anvil, 'mine', spot));
    seams[cell] = 'nightglass';
    state.rocks[0] = { ...anvil, site: { ...anvil.site, seams } };
    add(state, 'mine');
    expect(oreUnder(state.rocks[0], cell)).toBe('nightglass');
    expect(whyLost(state, 'late')).toBeNull();
  });
  it('has nothing to add to orders, or for whoever gave up', () => {
    expect([late('3b', 0, 1, 12), whyLost(newGame('1', 4), 'gaveUp')]).toEqual([null, null]);
  });
});
describe('the command building', () => {
  function fallen(guns: 'none' | 'off' | 'on', alert: boolean, raided = true): string | null {
    const state = newGame('2', 4), [anvil] = state.rocks;
    if (guns !== 'none') add(state, 'popgun', guns === 'on');
    anvil.alert = alert;
    if (raided) anvil.ships.push(newWarship(state, 'kryll', 'raider', { x: 0, y: -200, heading: 0 }));
    return whyLost(state, 'command');
  }
  it('says when there was no turret at work, and when the alarm was off', () => {
    expect(fallen('none', true)).toBe('In the end no turret was working to shoot back.');
    expect(fallen('off', false)).toBe('In the end no turret was working to shoot back.');
    expect(fallen('on', false)).toBe('The red alert was off. With it on, turrets fire twice as fast.');
  });
  it('says nothing where it cannot tell', () => { expect([fallen('on', true), fallen('none', false, false)]).toEqual([null, null]); });
});
