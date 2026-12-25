/** The great tide, from its warning to what it leaves behind. */
import { describe, expect, it } from 'vitest';
import { readRun } from '@progress/check';
import { nextCall, NO_CHARTER } from './story';
import { crisisTells, crisisWatch } from './tells/crisis';
import { ENGINE_CELLS } from '@game/board';
import { fits, ruleOf } from '@game/colony';
import { BUILD_TICKS, DAY } from '@game/content';
import { crisisOf, isTruce } from '@game/crisis';
import { newGame } from '@game/newGame';
import { askOf, MISSES, rest, setupOf } from '@game/quick';
import { contractOf, newBuilding, type GameState } from '@game/state';
import { apply, step } from '@game/step';
import { forecast } from '@game/tide';
import { askedFor } from '@game/trade';

/** The first belt that has the tide, in which hauler 7 is about to leave. */
const SEED = Array.from({ length: 20 }, (_, n) => n).find((seed) => crisisOf(seed) === 'tide') ?? 0;
function belt(): GameState {
  const state = newGame('2', SEED, { ...setupOf(SEED), shape: 'ring', condition: null }, 'quick');
  state.quick.hauler = 7;
  return state;
}
/** Steps for as long as it is so, with nothing else to end the round. */
function during(state: GameState, going: (state: GameState) => boolean): GameState {
  for (let t = 0; going(state); t += 1) {
    if (t > 60 * DAY) throw new Error('It never ends');
    const { missed } = state.quick;
    step(state);
    if (state.crisis.over === null) state.quick.missed = Math.min(missed, MISSES - 1);
    state.finds.open = null;
  }
  return state;
}
const warned = (): GameState => during(belt(), ({ crisis: { now } }) => now === null);
const falling = (): GameState => during(warned(), ({ tick, crisis: { due } }) => tick <= due);
/** So many engines that always have what they need, and so much ember. */
function burn(state: GameState, engines: number, ember: number): void {
  const [anvil] = state.rocks;
  anvil.buildings = [newBuilding(state.nextId, 'command', 14, BUILD_TICKS), ...[0, 1, 2, 3].map((cell) => newBuilding(state.nextId + 4 + cell, 'solar', cell, BUILD_TICKS)), ...ENGINE_CELLS.slice(0, engines).map((cell, n) => ({ ...newBuilding(state.nextId + n + 1, 'engine', cell, BUILD_TICKS), on: true }))];
  state.nextId += 8;
  Object.assign(anvil.stores, { greyline: 0, ember, verdite: 0, nightglass: 0 });
  anvil.people = 40;
}
/** To the end of it, with the power and the people that so few buildings could not give. */
const through = (state: GameState): GameState => during(state, (s) => { for (const b of s.rocks[0].buildings) { b.on = true; b.hurt = false; } s.rocks[0].people = 40; return s.crisis.over === null; });

describe('the great tide', () => {
  it.each([[2, 1], [2, 2], [3, 1], [3, 2], [3, 3]])('is one of %i, each as likely, whether we look at every code or at every %ith', (among, apart) => {
    const ids = Array.from({ length: 600 }, (_, n) => crisisOf(n * apart, among));
    for (const id of (['recall', 'tide', 'caretakers'] as const).slice(0, among)) {
      expect(ids.filter((one) => one === id).length / 600).toBeGreaterThan(0.8 / among);
      expect(ids.filter((one) => one === id).length / 600).toBeLessThan(1.2 / among);
    }
    // Codes next to each other tell nothing about each other.
    expect(ids.filter((id, n) => id === ids[n + 1]).length / 600).toBeGreaterThan(0.8 / among);
    expect(ids.filter((id, n) => id === ids[n + 1]).length / 600).toBeLessThan(1.2 / among);
  });
  it('tells what an engine burns, and keeps Burn on once it is', () => {
    const state = falling();
    expect(ruleOf(state, 'engine')).toBe('Holds us in the great tide. Burns 0.5 ember a day while it lasts, and 1 with Burn on.');
    state.crisis.news = ['middle'];
    expect(nextCall(state, [], NO_CHARTER)?.plain).toContain('Tap Burn, and');
    apply(state, { type: 'burnHard' });
    expect(nextCall(state, [], NO_CHARTER)?.plain).toContain('Keep Burn on');
  });
  it('ends a red alert, lets engines be built on the three squares only, and has Odo sell ember at cost', () => {
    const state = belt(), before = askedFor(state, 'ember', 5), other = askedFor(state, 'greyline', 5);
    expect(contractOf(state).buildings).not.toContain('engine');
    state.rocks[0].alert = true;
    during(state, ({ crisis: { now } }) => now === null);
    expect(state.rocks[0].alert).toBe(false);
    expect(isTruce(state)).toBe(true);
    expect(contractOf(state).buildings).toContain('engine');
    state.rocks[0].buildings = state.rocks[0].buildings.filter(({ cell }) => !ENGINE_CELLS.includes(cell));
    expect(Array.from({ length: 36 }, (_, cell) => cell).filter((cell) => fits(state, state.rocks[0], 'engine', cell)).sort()).toEqual([...ENGINE_CELLS].sort());
    state.prices.ember.level = state.prices.greyline.level = 1;
    expect(askedFor(state, 'ember', 5) / before).toBeLessThan(0.75 * (askedFor(state, 'greyline', 5) / other));
  });
  it('fills a hauler with everything else before the ember', () => {
    const state = warned(), [anvil] = state.rocks;
    Object.assign(anvil.stores, { greyline: 200, ember: 200, verdite: 200, nightglass: 200 });
    // Only what it has named itself.
    const { some } = askOf(state, state.quick.hauler);
    expect(rest(state, anvil)?.filter(({ ore }) => ore === 'ember').reduce((sum, { crates }) => sum + crates, 0)).toBe(some?.ore === 'ember' ? some.crates : 0);
  });
  // The table that the calls and the advice rest on.
  it.each([
    [0, 99, false, 'lost'], [1, 99, false, 'lost'], [1, 99, true, 'held'], [1, 4, true, 'lost'], [2, 99, false, 'held'], [2, 4, false, 'lost'], [3, 99, false, 'held'],
  ] as const)('with %i engines, %i ember, and burning hard %s, it is %s, as was forecast', (engines, ember, hard, over) => {
    const state = falling();
    burn(state, engines, ember);
    if (hard) apply(state, { type: 'burnHard' });
    expect(forecast(state, engines, hard) < 1 ? 'held' : 'lost').toBe(over);
    // Fire and ember are read back as they are at any moment of it.
    for (let t = 0; t < 7; t += 1) { step(state); expect(readRun(JSON.parse(JSON.stringify(state)))).toEqual(state); }
    expect(through(state).crisis.over).toBe(over);
  });
  it('takes ten ember for two engines, and not an eleventh', () => {
    for (const ember of [10, 14]) {
      const state = warned();
      const went: string[] = [];
      while (state.tick < state.crisis.due - 1) step(state);
      burn(state, 2, ember);
      while (state.crisis.over === null) { for (const b of state.rocks[0].buildings) b.on = true; state.rocks[0].people = 40; state.finds.open = null; went.push(...step(state).map(({ type }) => type)); }
      expect([state.crisis.over, state.rocks[0].stores.ember, went.includes('enginesOut')], String(ember)).toEqual(['held', ember - 10, false]);
    }
  });
  it('is forecast to the last of the ember', () => {
    for (const slip of [0.05, 0.09, 0.1, 0.11, 0.15]) {
      const state = falling();
      burn(state, 2, 10);
      apply(state, { type: 'burnHard' });
      state.crisis.slip = slip;
      const worst = forecast(state, 2, true);
      let most = 0;
      while (state.crisis.over === null) { for (const b of state.rocks[0].buildings) b.on = true; state.rocks[0].people = 40; state.finds.open = null; step(state); most = Math.max(most, state.crisis.slip); }
      expect(Math.abs(worst - most), `${slip}: ${worst} and ${most}`).toBeLessThan(worst > 1 ? 1 : 0.01);
      expect(state.crisis.over).toBe(worst < 1 ? 'held' : 'lost');
    }
  });
  it('cannot be burned against before it is here', () => {
    const state = warned();
    apply(state, { type: 'burnHard' });
    expect(state.crisis.hard).toBe(false);
  });
  it.each([[0, 1], [1, 2], [2, 2]])('lost after %i misses, leaves %i, breaks three buildings, and never ends the round', (missed, left) => {
    const state = falling();
    state.quick.missed = missed;
    during(state, ({ crisis: { over } }) => { state.quick.full = true; state.quick.missed = missed; for (const b of state.rocks[0].buildings) b.hurt = false; return over === null; });
    expect(state.crisis).toMatchObject({ over: 'lost', lamp: left > missed });
    expect(state.result).toBeNull();
    expect(isTruce(state)).toBe(false);
  });
  it('says what is wrong and what helps, and is silent while we hold', () => {
    const state = falling(), [anvil] = state.rocks, urgent = (): string | null | undefined => crisisTells.urgent?.(state, anvil);
    burn(state, 0, 0);
    expect(urgent()).toContain('Build an engine');
    burn(state, 1, 0);
    state.crisis.fuel = 0;
    expect(urgent()).toBe('The engines have no ember. Odo sells it at cost.');
    state.quick.stock = 0;
    expect(urgent()).toBe('The engines have no ember. Odo has more after the next hauler.');
    for (const b of anvil.buildings) if (b.kind === 'engine') Object.assign(b, { built: 1, on: false });
    expect(urgent()).toBe('The engine is still being built.');
    for (const b of anvil.buildings) if (b.kind === 'engine') b.built = BUILD_TICKS;
    expect(urgent()).toContain('No engine runs');
    burn(state, 1, 99);
    expect(urgent()).toContain('Tap Burn');
    apply(state, { type: 'burnHard' });
    expect(urgent()).toBeNull();
    anvil.stores.ember = 3;
    expect(urgent()).toMatch(/^The ember lasts .* Odo has more after/);
    state.quick.stock = 5;
    expect(urgent()).toMatch(/^The ember lasts .* Odo sells it at cost/);
    anvil.stores.ember = 99;
    state.crisis.slip = 0.6;
    expect(urgent()).toContain('one more engine');
    state.crisis.slip = 0.999;
    burn(state, 0, 0);
    expect(crisisWatch(state)).toMatchObject({ text: 'Slipped 99%', near: true });
  });
  it('rings with each call once, and is read back whole from a save', () => {
    const state = belt(), rang: string[] = [];
    during(state, () => {
      const call = nextCall(state, [], NO_CHARTER);
      if (call?.id.startsWith('tide') === true) {
        rang.push(call.id);
        let last = call;
        for (let after = last.replies[0]?.after; after !== undefined; after = last.replies[0]?.after) last = after;
        for (const command of last.replies[0]?.then ?? []) apply(state, command);
        expect(readRun(JSON.parse(JSON.stringify(state)))).toEqual(state);
      }
      if (state.crisis.over === null && state.tick >= state.crisis.due && state.crisis.now === 'tide') for (const b of state.rocks[0].buildings) b.hurt = false;
      state.quick.missed = 0;
      return !['tide-held', 'tide-lost'].includes(rang.at(-1) ?? '');
    });
    expect(rang[0]).toBe('tide-warning');
    expect(rang).toEqual([...new Set(rang)]);
    expect(rang.slice(0, 3)).toEqual(['tide-warning', 'tide-truce', 'tide-arrival']);
  });
  it('spares a round that was warned of the recall before there was a tide', () => {
    const state = warned();
    state.crisis.now = 'recall';
    const saved = JSON.parse(JSON.stringify(state)) as { crisis: Record<string, unknown> };
    for (const added of ['slip', 'hard', 'fuel', 'lit']) Reflect.deleteProperty(saved.crisis, added);
    expect(readRun(saved)?.crisis).toEqual(state.crisis);
  });
});
