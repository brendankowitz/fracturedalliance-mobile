import { describe, expect, it } from 'vitest';
import { bringContempt } from '@game/contempt';
import { DAY } from '@game/content';
import { CONTRACTS } from '@game/contracts';
import { newGame } from '@game/newGame';
import { launch, planRaid, warning } from '@game/raid';
import { PLAIN } from '@game/rules';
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
  it('says nothing of a raid that dust or loud neighbours hide, until it is close', () => {
    for (const setup of [{ condition: 'dust' }, { blueprints: ['loud'] }] as const) {
      const state = newGame('2', 4, { ...PLAIN, ...setup }), due = 21 * DAY;
      state.tick = due - warning(state) - 1;
      expect(raidWatch(state)).toEqual({ text: 'No raid in sight', near: false });
      state.tick += 1;
      expect(raidWatch(state)).toEqual({ text: 'Raid 1 in 2 days', near: true });
    }
    const quick = newGame('2', 4, { ...PLAIN, condition: 'dust' }, 'quick');
    planRaid(quick, { who: 'kryll', rock: 0, ships: 2 }, []);
    expect(raidWatch(quick)).toBeNull();
    quick.tick += warning(quick);
    expect(raidWatch(quick)?.near).toBe(true);
  });
  it('says when the last raid is over, and is silent where there are none', () => {
    expect(raidWatch(battered(80, 3))).toEqual({ text: 'No more raids', near: false });
    expect(raidWatch(newGame('1', 4))).toBeNull();
  });
});

it('calls raiders by the name of whoever sent them, once that is somebody we can talk to', () => {
  const said = (contract: '2' | '4'): string => {
    const state = newGame(contract, 4), [anvil] = state.rocks;
    planRaid(state, { who: 'kryll', rock: 0, ships: 1 }, []);
    while (anvil.ships.length === 0) step(state);
    return advice(state, anvil);
  };
  expect(said('2')).toContain('Kryll raiders!');
  expect(said('4')).toContain('Vex’s raiders!');
});
describe('the threats of the war', () => {
  it('counts down to the gunship, warns of it once it is on the map, and says when it is here', () => {
    const state = newGame('5a', 4), seen = new Set<string>();
    while (!state.rocks[0].ships.some(({ hull }) => hull === 'contempt')) { seen.add(`${raidWatch(state)?.text.replace(/\d+/, 'n') ?? ''} ${String(raidWatch(state)?.near)}`); step(state); }
    expect([...seen].filter((text) => text.includes('days'))).toEqual(['Gunship in n days false', 'Gunship in n days true']);
    expect(raidWatch(state)).toEqual({ text: 'Gunship here', near: true });
  });
  it('calls raiders over a rock of ours raiders, while our fleet fights the gunship at its lair', () => {
    const state = newGame('5a', 4), lair = state.rocks.find(({ owner }) => owner === 'kryll');
    if (lair === undefined) throw new Error('No lair');
    bringContempt(state, lair);
    launch(state, state.rocks[0], { who: 'hollum', ships: 1, volleys: 2 }, []);
    expect(raidWatch(state)).toEqual({ text: 'Raiders here', near: true });
  });
  it('names a raid that comes before them, but not one that dust hides', () => {
    for (const [contract, what] of [['5a', 'Gunship'], ['5b', 'Missiles']] as const) for (const condition of [null, 'dust'] as const) {
      const state = newGame(contract, 4, { ...PLAIN, condition });
      expect(raidWatch(state)?.text).toMatch(what);
      state.raid.coming = [{ who: 'hollum', rock: 0, ships: 2, volleys: 2, due: state.tick + 10 * DAY }];
      expect(raidWatch(state)).toMatchObject({ text: condition === null ? 'Raid in 10 days' : expect.stringContaining(what) as string, near: false });
      state.tick += 10 * DAY - warning(state);
      expect(raidWatch(state)).toMatchObject({ text: expect.stringMatching(/^Raid in/) as string, near: true });
      // One that comes later waits its turn.
      state.raid.coming = [{ who: 'hollum', rock: 0, ships: 2, volleys: 2, due: 100 * DAY }];
      expect(raidWatch(state)?.text).toMatch(what);
    }
  });
  it('gives the full warning of missiles, and says that the rings show where they land', () => {
    const state = newGame('5b', 4);
    expect(raidWatch(state)).toMatchObject({ near: false });
    while (state.barrage.sent === 0) step(state);
    expect(raidWatch(state)).toEqual({ text: `Missiles in ${Math.ceil(state.rules.raidWarningDays)} days`, near: true });
    expect(advice(state, state.rocks[0])).toContain('where the rings are');
  });
});
