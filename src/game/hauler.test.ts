import { describe, expect, it } from 'vitest';
import { fits } from './colony';
import { DAY, HAULER, RESERVE_DAYS } from './content';
import { newWarship } from './hulls';
import { newGame } from './newGame';
import { newBuilding, type GameState, type Rival } from './state';
import { spareWater } from './relations';
import { step } from './step';
import { waterLeft } from './takings';
import type { GameEvent } from './systems';
import { hauler, lastTied, staysFor } from './trade';

/** The first visit begins at START, and lasts STAYS. */
const START = (HAULER.first - 1) * DAY, STAYS = HAULER.stays * DAY, EVERY = HAULER.every * DAY;
type Raids = readonly (readonly [from: number, to: number])[];
interface Seen { readonly at: number; readonly type: GameEvent['type'] }

/** A contract at war where nobody comes of their own accord, a little before the first hauler. */
function quiet(deals: readonly Rival[] = []): GameState {
  const state = newGame('5a', 4);
  if (state.fleet.contempt !== null) state.fleet.contempt.next = null;
  state.relations.deals = deals.map((who) => ({ who, sent: 0, kept: 0, missed: 0, fresh: false }));
  state.tick = START - 300;
  return state;
}
/** Runs on to a tick after START. Raiders hang over Anvil in every raid, and do nothing. */
function run(state: GameState, to: number, raids: Raids = [], each: () => void = () => undefined): Seen[] {
  const seen: Seen[] = [], [anvil] = state.rocks;
  while (state.tick < START + to) {
    const now = state.tick + 1 - START;
    anvil.ships = raids.some(([from, until]) => now >= from && now < until) ? [newWarship(state, 'kryll', 'raider', { x: 0, y: -200, heading: 0 })] : [];
    for (const b of anvil.buildings) b.hurt = false;
    seen.push(...step(state).map(({ type }) => ({ at: state.tick - START, type })));
    each();
  }
  return seen;
}
const times = (seen: readonly Seen[], type: GameEvent['type']): number[] => seen.filter((event) => event.type === type).map(({ at }) => at);
const settled = (seen: readonly Seen[]): Seen[] => seen.filter(({ type }) => type === 'dealKept' || type === 'dealMissed' || type === 'dealEnded');

describe('A visit that a raid cuts in two', () => {
  it('settles a deal once, when it is over, and remembers what was sent before the raid', () => {
    const state = quiet(['kryll']), { kryll } = state.relations.trust;
    state.rocks[0].stores.greyline = 4;
    expect(settled(run(state, 1000, [[200, 400]]))).toEqual([{ at: STAYS, type: 'dealKept' }]);
    expect(state.relations).toMatchObject({ trust: { kryll }, deals: [{ sent: 0, kept: 1, missed: 0 }] });
  });
  it('takes the rest of what was promised when the hauler is back', () => {
    const state = quiet(['kryll']), { stores } = state.rocks[0];
    stores.greyline = 2;
    run(state, 300, [[200, 400]]);
    expect(state.relations.deals[0]?.sent).toBe(2);
    stores.greyline = 2;
    expect(settled(run(state, 1000, [[200, 400]]))).toEqual([{ at: STAYS, type: 'dealKept' }]);
  });
  it('counts one miss when there was nothing to send, also if the hauler does not come back', () => {
    for (const raid of [[200, 400], [200, 800]] as const) {
      const state = quiet(['kryll']);
      state.rocks[0].stores.greyline = 0;
      expect(settled(run(state, 1000, [raid], () => { state.rocks[0].stores.greyline = 0; }))).toEqual([{ at: STAYS, type: 'dealMissed' }]);
    }
  });
  it('lets people in once and out once', () => {
    const inOnce = quiet();
    inOnce.rocks[0].people = 0;
    expect(times(run(inOnce, 1000, [[200, 400]]), 'movedIn')).toEqual([0]);
    const state = quiet(), out = run(state, 1000, [[200, 400]], () => { state.rocks[0].people = 90; state.rocks[0].short = RESERVE_DAYS * DAY; });
    expect(times(out, 'left')).toEqual([STAYS]);
  });
});

describe('A hauler that turned round at the dock', () => {
  const whole: Raids = [[-20, 800]];
  it('settles nothing, takes nobody away and counts as no miss', () => {
    const state = quiet(['kryll', 'grund']), seen = run(state, EVERY - 10, whole, () => { state.rocks[0].people = 90; state.rocks[0].short = RESERVE_DAYS * DAY; });
    expect(seen.filter(({ type }) => ['docked', 'undocked', 'left', 'dealMissed', 'dealKept', 'dealEnded'].includes(type))).toEqual([]);
  });
  it('still settles once if it ties up later in its visit', () => {
    const state = quiet(['kryll']);
    state.rocks[0].people = 0;
    const seen = run(state, 1000, [[-20, 300]]);
    expect(settled(seen)).toHaveLength(1);
    expect([times(seen, 'docked'), times(seen, 'movedIn'), times(seen, 'undocked')]).toEqual([[462], [462], [STAYS]]);
  });
});

describe('Two raids in one visit', () => {
  /** The ticks in which it lay at the dock while raiders were overhead, but for the one in which they came. */
  const caught = (raids: Raids): number[] => {
    const state = quiet(), at: number[] = [];
    run(state, EVERY - 10, raids, () => { const now = state.tick - START; if (hauler(state).docked && raids.some(([from, to]) => now > from && now < to)) at.push(now); });
    return at;
  };
  it('never leave it at the dock under fire', () => {
    expect(caught([[200, 300], [400, 500]])).toEqual([]);
    expect(caught([[540, 640], [700, 800]])).toEqual([]);
    expect(caught([[540, 640], [700, 1100]])).toEqual([]);
  });
  it('says how long it still stays, also when it is back from a battle', () => {
    const state = quiet();
    run(state, 500, [[200, 300]]);
    expect(hauler(state).docked).toBe(true);
    const left = staysFor(state);
    expect(times(run(state, STAYS + 10, []), 'visitOver')).toEqual([500 + left]);
  });
  it('let it cast off once for every time it has tied up', () => {
    for (const raids of [[[200, 300], [400, 500]], [[540, 640], [700, 800]], [[100, 120], [400, 420]], [[-20, 30], [100, 200]], [[-200, -100], [-50, 10], [100, 600]]] satisfies Raids[]) {
      const state = quiet(['kryll']), seen = run(state, EVERY - 10, raids), ties = times(seen, 'docked');
      const leaves = times(seen, 'undocked');
      expect(leaves).toHaveLength(ties.length);
      ties.forEach((at, n) => { expect(at).toBeLessThan(leaves[n] ?? 0); });
      expect(settled(seen)).toHaveLength(ties.length > 0 ? 1 : 0);
    }
  });
});

/** One test for each set of raids, so that a busy machine has time for every one of them. */
describe('An older save, which kept no `tied`', () => {
  // With a second raid while it is on its way back in, the older save cannot tell a hauler that casts off from one that turns round. All that counts is the same.
  const counts = (seen: readonly Seen[]): Seen[] => seen.filter(({ type }) => type !== 'undocked');
  const visits: Raids[] = [[], [[200, 400]], [[200, 800]], [[-20, 300]], [[-20, 800]], [[540, 640], [700, 800]], [[100, 120], [400, 420]]];
  it.each(visits.map((raids) => [JSON.stringify(raids), raids] as const))('knows whether the hauler had been here in this visit, with raids %s', (_, raids) => {
    for (let at = -100; at < 1000; at += 50) for (const later of [0, 1]) {
      const kept = quiet(['kryll']);
      run(kept, at + later, raids);
      const old = JSON.parse(JSON.stringify(kept)) as GameState;
      old.fleet.tied = null;
      old.fleet.tied = lastTied(old);
      const rest = run(kept, EVERY - 10, raids), again = run(old, EVERY - 10, raids);
      expect(raids.length > 1 ? counts(again) : again, `saved at ${at + later}`).toEqual(raids.length > 1 ? counts(rest) : rest);
    }
  });
});

describe('The water that is left when the hauler goes', () => {
  /** Twelve people with water for twenty, and air for as many only while a tank lasts. */
  function breathing(days: number): GameState {
    const state = quiet(), [anvil] = state.rocks, cell = anvil.site.seams.findIndex((_, spot) => fits(state, anvil, 'water', spot));
    anvil.buildings.push({ ...newBuilding(state.nextId, 'water', cell, DAY), on: true });
    state.nextId += 1;
    anvil.people = 12;
    state.tick = START - 7 * DAY;
    anvil.tanks.air = state.tick + Math.round(days * DAY);
    return state;
  }
  /** Eight people, as many as there is air for without a tank, room for more, and a hauler that stays ten days. The tank ends so many days after it is due. */
  function roomy(days: number): GameState {
    const state = breathing(0), [anvil] = state.rocks;
    state.rules = { ...state.rules, haulerStays: 10 };
    const cells = anvil.site.seams.flatMap((_, cell) => (fits(state, anvil, 'habitat', cell) ? [cell] : [])).slice(0, 3);
    for (const cell of cells) { anvil.buildings.push({ ...newBuilding(state.nextId, 'habitat', cell, DAY), on: true }); state.nextId += 1; }
    anvil.people = 8;
    anvil.tanks.air = START + Math.round(days * DAY);
    return state;
  }
  it.each([[0.5, true], [3, true], [6.5, true], [9, false], [20, false]] as const)('is told as it will be when a tank of air lasts %s days', (days, go) => {
    const state = breathing(days), told = waterLeft(state), seen = run(state, STAYS + 1);
    expect(times(seen, 'visitOver')).toHaveLength(1);
    expect(times(seen, 'left')).toHaveLength(go ? 1 : 0);
    expect(told).toBe(spareWater(state));
  });
  it.each([[-1, 0], [0, 0], [2, 6], [4.5, 6], [6, 6], [9, 6]] as const)('counts whoever gets off and has had enough before it goes, when a tank of air ends %s days after it lands', (days, come) => {
    const state = roomy(days), [anvil] = state.rocks, stays = 10 * DAY;
    const told = waterLeft(state), seen = run(state, stays - 1), here = anvil.people;
    expect(here).toBe(8 + come);
    seen.push(...run(state, stays + 1));
    expect(times(seen, 'left')).toHaveLength(come > 0 && days <= 5 ? 1 : 0);
    expect(told).toBe(spareWater(state));
  });
  it.each([[3, 0, false], [5, 6, true], [6, 6, false], [7, 6, false]] as const)('counts only the rest of a visit that a battle held up, when a tank of air ends %s days after it was due', (days, come, go) => {
    const state = roomy(days), battle: Raids = [[-20, 4 * DAY]], seen = run(state, 4 * DAY + 1, battle);
    expect(hauler(state).docked).toBe(false);
    const told = waterLeft(state);
    seen.push(...run(state, 10 * DAY + 1, battle));
    expect(times(seen, 'docked')).toHaveLength(1);
    expect(times(seen, 'movedIn')).toHaveLength(come > 0 ? 1 : 0);
    expect(times(seen, 'left')).toHaveLength(go ? 1 : 0);
    expect(told).toBe(spareWater(state));
  });
});
