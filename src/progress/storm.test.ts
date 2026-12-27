/** The way into the court, saved and read back. What it does is in src/game/storm.test.ts. */
import { describe, expect, it } from 'vitest';
import { DAY } from '@game/content';
import { goalOf } from '@game/goal';
import { newGame } from '@game/newGame';
import { PLAIN } from '@game/rules';
import { colonyAt, type GameState } from '@game/state';
import { apply, step } from '@game/step';
import { NEW_TALE } from '@game/tale';
import { readRun } from './check';

/** The choice has come, and there are three ships to storm with. */
function met(contract: '5a' | '5b'): GameState {
  const state = newGame(contract, 4, { ...PLAIN, tale: NEW_TALE });
  if (contract === '5a') state.fleet.sunk = ['Contempt of Court']; else state.barrage.best = 6;
  if (state.fleet.contempt !== null) Object.assign(state.fleet.contempt, { hp: 0, next: null });
  step(state);
  for (const n of [1, 2]) { state.fleet.ships.push({ id: state.nextId, name: `Ship ${n}`, hull: 'fighter', parts: ['gun', 'gun'], whole: 1, at: 0, ready: 0, stays: false, flown: false }); state.nextId += 1; }
  state.credits = 1000;
  return state;
}
describe('a save', () => {
  it('is refused when its contract ends at a court that is not there', () => {
    const state = newGame('5a', 4, { ...PLAIN, tale: NEW_TALE }), older = JSON.parse(JSON.stringify(state)) as Partial<GameState>;
    expect(readRun(older)).not.toBeNull();
    delete older.storm;
    older.rocks = [state.rocks[0]];
    expect(readRun(older)).toBeNull();
    // The old story has no court at the end of this one.
    const old = JSON.parse(JSON.stringify(newGame('5a', 4))) as Partial<GameState>;
    delete old.storm;
    expect(readRun(old)).not.toBeNull();
  });
  it('goes on exactly where it was, at any moment of either way', () => {
    for (const contract of ['5a', '5b'] as const) for (const type of ['askCourt', 'stormCourt'] as const) {
      const state = met(contract), seen = new Set<string>();
      const check = (): void => {
        const read = readRun(JSON.parse(JSON.stringify(state)));
        expect(read).toEqual(state);
        if (read === null) return;
        // What it goes on to do is the same, too.
        const then = structuredClone(state);
        for (let n = 0; n < 40; n += 1) { step(read); step(then); }
        expect(read).toEqual(then);
      };
      check();
      apply(state, { type });
      if (type === 'stormCourt' && contract === '5a') apply(state, { type: 'sendFleet', from: 0, to: 2 });
      for (let n = 0; n < 14 * DAY && state.storm.phase !== 'open'; n += 1) { if (n % 97 === 0) { seen.add(state.storm.phase); check(); } step(state); }
      const court = colonyAt(state, state.storm.rock ?? NaN);
      if (type === 'stormCourt' && contract === '5b' && court !== undefined) court.buildings = court.buildings.filter(({ kind }) => kind === 'command');
      step(state);
      check();
      expect(goalOf(state).text).not.toBe('');
      expect(seen.size).toBeGreaterThan(0);
    }
  }, 60_000);
});
