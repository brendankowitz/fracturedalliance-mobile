import { describe, expect, it } from 'vitest';
import { ENGINE_CELLS } from './board';
import { costOf, fits, refundOf } from './colony';
import { DAY } from './content';
import { newGame } from './newGame';
import { strike } from './raid';
import { PLAIN } from './rules';
import { newBuilding, type Building, type GameState } from './state';
import { apply, step } from './step';

const [ONE = 0, OTHER = 0] = ENGINE_CELLS;
/** Contract 6 with engines to build, power for them, and a blueprint that gives the first one away. */
function cold(): GameState {
  const state = newGame('6', 3, { ...PLAIN, blueprints: ['cold'] }), [anvil] = state.rocks;
  state.credits = 5000;
  anvil.people = 40;
  for (let n = 0; n < 10; n += 1) anvil.buildings.push(newBuilding(900 + n, 'solar', n, 9999));
  state.nextId = 1000;
  // Engines are not to be had before this.
  state.tick = 7 * DAY;
  step(state);
  return state;
}
const engines = (state: GameState): Building[] => state.rocks[0].buildings.filter(({ kind }) => kind === 'engine');

describe('what a building pays back', () => {
  it('is nothing for an engine that was free, whole or damaged, however often it is built', () => {
    const state = cold(), before = state.credits;
    for (const hurt of [false, true, false]) {
      apply(state, { type: 'build', rock: 0, kind: 'engine', cell: ONE });
      const [engine] = engines(state);
      if (engine === undefined) throw new Error('Not built');
      engine.hurt = hurt;
      expect(refundOf(state, engine)).toBe(0);
      apply(state, { type: 'scrap', rock: 0, cell: ONE });
      expect(engines(state)).toHaveLength(0);
      expect(state.credits).toBe(before);
    }
  });
  it('is half for one that was paid for, also as the last one standing', () => {
    const state = cold();
    apply(state, { type: 'build', rock: 0, kind: 'engine', cell: ONE });
    apply(state, { type: 'build', rock: 0, kind: 'engine', cell: OTHER });
    apply(state, { type: 'scrap', rock: 0, cell: ONE });
    const { credits } = state;
    apply(state, { type: 'scrap', rock: 0, cell: OTHER });
    expect(state.credits).toBe(credits + costOf(state, 'engine') / 2);
  });
  it('is nothing for a gift of the open belt, and a cold engine does not use one up', () => {
    const state = newGame('3a', 3, PLAIN, 'quick'), [anvil] = state.rocks, cell = anvil.site.seams.findIndex((seam, n) => seam === null && fits(state, anvil, 'solar', n));
    state.quick.free = ['solar'];
    const { credits } = state;
    for (const hurt of [true, false]) {
      state.quick.free = ['solar'];
      apply(state, { type: 'build', rock: 0, kind: 'solar', cell });
      expect(state.quick.free).toEqual([]);
      for (const b of anvil.buildings) if (b.cell === cell) b.hurt = hurt;
      apply(state, { type: 'scrap', rock: 0, cell });
      expect(state.credits).toBe(credits);
    }
    const engine = cold();
    engine.quick.free = ['engine'];
    apply(engine, { type: 'build', rock: 0, kind: 'engine', cell: ONE });
    expect(engine.quick.free).toEqual(['engine']);
    apply(engine, { type: 'build', rock: 0, kind: 'engine', cell: OTHER });
    expect(engine.quick.free).toEqual([]);
    expect(engines(engine).map((b) => refundOf(engine, b))).toEqual([0, 0]);
  });
  it('is no insurance for what was free, and all of it for what was not', () => {
    const state = cold(), [anvil] = state.rocks;
    Object.assign(state, { rules: { ...state.rules, payback: 1 } });
    for (const cell of [ONE, OTHER]) apply(state, { type: 'build', rock: 0, kind: 'engine', cell });
    const { credits } = state;
    for (const cell of [ONE, OTHER]) for (let hit = 0; hit < 2; hit += 1) strike(state, anvil, cell, { x: 0, y: 0 }, []);
    expect(engines(state)).toHaveLength(0);
    expect(state.credits).toBe(credits + costOf(state, 'engine'));
  });
});
