import { describe, expect, it } from 'vitest';
import { addColony, siteOf } from '@game/belt';
import { bringContempt } from '@game/contempt';
import { fits, supply } from '@game/colony';
import { BUILDINGS, DAY, type Kind } from '@game/content';
import { CONTRACTS } from '@game/contracts';
import { newGame } from '@game/newGame';
import { launch, planRaid, warning } from '@game/raid';
import { PLAIN } from '@game/rules';
import { newBuilding, newColony, type GameState } from '@game/state';
import { step } from '@game/step';
import { advice, raidWatch } from './advice';
import { toAdd } from './tells/build';
import { raidTells } from './tells/raid';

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

describe('the store and the hauler', () => {
  /** Mines that run, and so many crates in the store. */
  function mining(crates: number, credits: number, day: number): GameState {
    const state = newGame('1', 4), [anvil] = state.rocks;
    for (let n = 0; n < 2; n += 1) anvil.buildings.push({ ...newBuilding(state.nextId + n, 'mine', anvil.site.seams.findIndex((_, cell) => fits(state, anvil, 'mine', cell)), DAY), on: true });
    return Object.assign(state, { nextId: state.nextId + 2, credits, tick: (day - 1) * DAY, rocks: [{ ...anvil, stores: { ...anvil.stores, ember: crates } }] });
  }
  const said = (state: GameState): string => advice(state, state.rocks[0]);
  it('names the way out of a full store while it can be paid for and is still in time', () => {
    const { cost } = BUILDINGS.vault;
    expect(said(mining(12, cost, 3))).toBe('The store is full. A vault holds 20 more. Next hauler in 5 days.');
    expect(said(mining(12, cost - 1, 3))).toBe('The store is full. Next hauler in 5 days.');
    expect(said(mining(12, cost, 7))).toBe('The store is full. Next hauler in 1 day.');
  });
  it('asks for a visit to Trade only while it is worth one, or it is the last chance', () => {
    expect(said(mining(3, 50, 9))).toBe('Hauler here for 4 days. Open Trade to load it.');
    expect(said(mining(2, 50, 9))).not.toContain('Open Trade');
    expect(said(mining(2, 50, 12))).toBe('Hauler here for 1 day. Open Trade to load it.');
    // Two crates that complete the contract are worth one at any time.
    expect(said(Object.assign(mining(2, 50, 9), { shipped: 238 }))).toBe('Hauler here for 4 days. Open Trade to load it.');
    expect(said(Object.assign(mining(2, 50, 9), { shipped: 237 }))).not.toContain('Open Trade');
  });
  it('says what is missing for the building it asks for', () => {
    const state = mining(0, 5000, 2), [anvil] = state.rocks, crowded = (credits: number): string | null => toAdd({ ...state, credits }, anvil, 'habitat');
    const { cost } = BUILDINGS.habitat;
    // The two mines take all the power there is.
    expect(crowded(cost)).toBe('Add solar, then a habitat.');
    anvil.buildings.push({ ...newBuilding(state.nextId, 'solar', anvil.site.seams.findIndex((_, cell) => fits(state, anvil, 'solar', cell)), DAY), on: true });
    expect(crowded(cost)).toBe('Add a habitat.');
    expect(crowded(cost - 1)).toBe('Save 1 more credit for a habitat.');
    expect(crowded(cost - 40)).toBe('Save 40 more credits for a habitat.');
  });
});

describe('before and during a raid', () => {
  /** Contract 2 on a day, with so many pop guns that work. */
  function guarded(day: number, guns: number, credits = 5000): GameState {
    const state = newGame('2', 4), [anvil] = state.rocks;
    for (let n = 0; n < guns; n += 1) { anvil.buildings.push({ ...newBuilding(state.nextId, 'popgun', anvil.site.seams.findIndex((_, cell) => fits(state, anvil, 'popgun', cell)), DAY), on: true }); state.nextId += 1; }
    return Object.assign(state, { credits, tick: (day - 1) * DAY });
  }
  const said = (state: GameState): string => advice(state, state.rocks[0]);
  it('asks for as many guns as there will be ships, from eight days before', () => {
    expect(said(guarded(13, 0))).not.toContain('Raid');
    expect(said(guarded(14, 0))).toBe('Raid in 8 days. Add a pop gun.');
    expect(said(guarded(21, 1))).toBe('Raid in 1 day. Add a pop gun.');
    expect(said(guarded(21, 2))).not.toContain('Raid');
  });
  it('asks nothing about a raid that dust still hides', () => {
    const state = guarded(17, 0), dusty: GameState = { ...state, rules: { ...state.rules, raidWarningDays: 2 } };
    expect([said(state), said(dusty)].map((line) => line.startsWith('Raid in 5 days'))).toEqual([true, false]);
    expect(said({ ...dusty, tick: 19 * DAY })).toBe('Raid in 2 days. Add a pop gun.');
  });
  it('asks before a raid that Vex has announced, too', () => {
    const state = newGame('4', 4);
    Object.assign(state, { credits: 5000, tick: 20 * DAY });
    expect(said(state)).not.toContain('Raid');
    state.raid.coming.push({ who: 'kryll', rock: 0, ships: 2, volleys: 2, due: 23 * DAY });
    expect(said(state)).toBe('Raid in 3 days. Add a pop gun.');
  });
  it('asks for guns on the rock that is raided, whichever other one comes first', () => {
    const state = newGame('4', 4), rock = state.belt.map.find(({ owner, id }) => owner === null && id !== 0);
    if (rock === undefined) throw new Error('No free rock');
    const free = rock.id;
    addColony(state, newColony(free, 'us', siteOf(state, rock), 4, state.nextId));
    Object.assign(state, { credits: 5000, tick: 20 * DAY });
    state.raid.coming.push({ who: 'kryll', rock: free, ships: 2, volleys: 2, due: 22 * DAY }, { who: 'kryll', rock: 0, ships: 2, volleys: 2, due: 23 * DAY });
    expect(said(state)).toBe('Raid in 3 days. Add a pop gun.');
  });
  it('says what is short for a gun, but sends the crates off first', () => {
    const state = guarded(20, 0, 100);
    expect(said(state)).toMatch(/^Raid in 2 days\. Save \d+ more credits for a pop gun\.$/);
    state.rocks[0].stores.ember = 9;
    expect(said(state)).toContain('Open Trade to load it.');
  });
  it('names the Alert button while raiders are here, but only to whoever has a gun for it', () => {
    for (const guns of [0, 1]) {
      const state = guarded(30, guns), [anvil] = state.rocks;
      launch(state, anvil, { who: 'kryll', ships: 2, volleys: 1 }, []);
      expect(said(state)).toBe(guns === 0 ? 'Kryll raiders! Tap one and every gun goes for it.' : 'Kryll raiders! Tap Alert: turrets fire twice as fast.');
      anvil.alert = true;
      expect(said(state)).toBe('Red alert: turrets fire twice as fast, mines stop.');
    }
  });
  it('does not name it in the great tide, when Burn has its place', () => {
    const state = guarded(30, 1);
    launch(state, state.rocks[0], { who: 'kryll', ships: 2, volleys: 1 }, []);
    expect(raidTells.urgent?.(state, state.rocks[0])).toContain('Tap Alert');
    Object.assign(state.crisis, { now: 'tide', over: null });
    expect(raidTells.urgent?.(state, state.rocks[0])).toBe('Kryll raiders! Tap one and every gun goes for it.');
  });
  it('asks for guns only after everything that cannot wait', () => {
    const smoking = guarded(20, 0), thirsty = guarded(20, 0), docked = guarded(20, 0), command = smoking.rocks[0].buildings.find(({ kind }) => kind === 'command');
    if (command === undefined) throw new Error('No command');
    command.hurt = true;
    expect(said(smoking)).toBe('Tap whatever is smoking to repair it.');
    thirsty.rocks[0].people = 40;
    expect(said(thirsty)).toMatch(/^Not enough (air|water)\./);
    docked.rocks[0].stores.ember = 9;
    expect(said(docked)).toContain('Open Trade to load it.');
    const sides = newGame('6', 4), hurt = sides.rocks[0].buildings.find(({ kind }) => kind === 'command');
    if (hurt === undefined) throw new Error('No command');
    hurt.hurt = true;
    Object.assign(sides, { credits: 5000, tick: 20 * DAY });
    sides.raid.coming.push({ who: 'hollum', rock: 0, ships: 2, volleys: 2, due: 23 * DAY });
    expect(said(sides)).toMatch(/^Our command is damaged\./);
  });
  it('asks for no gun that nobody could run, or that has no ground', () => {
    const state = guarded(19, 0), [anvil] = state.rocks, workless = (people: number): string => { anvil.people = people; return said(state); };
    anvil.people = 4;
    for (const kind of ['mine', 'mine'] as const) { anvil.buildings.push({ ...newBuilding(state.nextId, kind, anvil.site.seams.findIndex((_, cell) => fits(state, anvil, kind, cell)), DAY), on: true }); state.nextId += 1; }
    expect(supply(state, anvil, true).workersUsed).toBe(4);
    expect(workless(4)).not.toContain('Raid');
    const full = guarded(19, 0), [ours] = full.rocks;
    full.rocks[0] = { ...ours, site: { ...ours.site, seams: ours.site.seams.map((seam) => seam ?? 'ember') } };
    expect(said(full)).not.toContain('Raid');
  });
  it('asks first for the people to run a gun, while the hauler can still bring them before the raid', () => {
    // It lands on day 20, and the raid is on day 22.
    const state = guarded(14, 0), [anvil] = state.rocks, add = (kind: Kind): void => { anvil.buildings.push({ ...newBuilding(state.nextId, kind, anvil.site.seams.findIndex((_, cell) => fits(state, anvil, kind, cell)), DAY), on: true }); state.nextId += 1; };
    add('mine'); add('mine');
    expect(said(state)).toBe('Raid in 8 days. A pop gun needs a worker. Add solar, then a habitat.');
    add('solar');
    expect(said(state)).toBe('Raid in 8 days. A pop gun needs a worker. Add a habitat.');
    add('habitat');
    expect(said(state)).toBe('Raid in 8 days. The hauler brings a crew for a pop gun in 6 days.');
    // Too late for anybody to put up the gun.
    state.tick = 22 * DAY - 2 * DAY;
    expect(said(state)).not.toContain('Raid');
  });
});
