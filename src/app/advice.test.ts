import { describe, expect, it } from 'vitest';
import { DAY } from '@game/content';
import { CONTRACTS } from '@game/contracts';
import { newGame } from '@game/newGame';
import { newBuilding, type GameState } from '@game/state';
import { step } from '@game/step';
import { advice, raidWatch } from './advice';

/** A Company colony on the morning of a day, with something damaged and no money to mend it. */
function battered(day: number, raids: number): GameState {
  const state = newGame('2', 4), [anvil] = state.rocks, cell = anvil.site.seams.findIndex((seam, c) => seam === null && !anvil.site.craters.includes(c));
  anvil.buildings.push({ ...newBuilding(2, 'solar', cell, 180), hurt: true });
  return Object.assign(state, { nextId: 3, tick: (day - 1) * DAY, raid: { sent: raids, coming: [] }, credits: 0 });
}

describe('the raid watch', () => {
  it('warns a damaged colony of every raid, and leaves the advice line to the repairs', () => {
    CONTRACTS['2'].raids.forEach(({ day }, n) => {
      const state = battered(day - 2, n);
      expect(raidWatch(state)).toEqual({ text: `Raid ${n + 1} in 2 days`, near: true });
      expect(advice(state, state.rocks[0])).toContain('No money for repairs');
    });
  });
  it('counts down all the way to the raid, then says that it is here, then looks to the next', () => {
    const state = battered(20, 0);
    let last = Infinity;
    while (state.raid.sent === 0) {
      const days = Number(/in (\d+) day/.exec(raidWatch(state)?.text ?? '')?.[1]);
      expect(days).toBeLessThanOrEqual(last);
      last = days;
      step(state);
    }
    expect(last).toBe(1);
    expect(raidWatch(state)).toEqual({ text: 'Raiders here', near: true });
    state.rocks[0].ships = [];
    expect(raidWatch(state)).toEqual({ text: 'Raid 2 in 23 days', near: false });
  });
  it('says when the last raid is over, and is silent where there are none', () => {
    expect(raidWatch(battered(80, 3))).toEqual({ text: 'No more raids', near: false });
    expect(raidWatch(newGame('1', 4))).toBeNull();
  });
});
