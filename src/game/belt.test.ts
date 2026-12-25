import { describe, expect, it } from 'vitest';
import { addColony, beltRock, homes, moveTrip, promise, scoutTrip, settleTrip, SETTLERS, siteOf, TOLL, tollFor, type BeltRock } from './belt';
import { DAY, ORES, TANK } from './content';
import { FREIGHTER, freightTrip, halve, makes, waitsFor } from './freight';
import { FINDS } from '../story/finds';
import { digging, storeSize } from './colony';
import { isRich, RICH_DAYS } from './finds';
import { newGame } from './newGame';
import { launch, stepRaid } from './raid';
import { PLAIN, type Setup } from './rules';
import { SHAPES, type ShapeId } from './shapes';
import { colonyAt, each, newBuilding, newColony, type GameState } from './state';
import { apply, step } from './step';
import type { GameEvent } from './systems';

function shaped(shape: ShapeId, setup: Partial<Setup> = {}): GameState {
  for (let seed = 1; ; seed += 1) { const state = newGame('3a', seed, { ...PLAIN, ...setup }); if (state.belt.shape === shape) return state; }
}
function days(state: GameState, n: number): GameEvent[] { return Array.from({ length: n * DAY }, () => step(state)).flat(); }
const types = (events: readonly GameEvent[]): string[] => events.map(({ type }) => type);
/** The nearest rock that has nightglass. */
function violet(state: GameState): BeltRock {
  const rock = state.belt.map.filter(({ rich, owner }) => owner === null && rich.includes('nightglass')).sort((a, b) => scoutTrip(state, 0, a.id).days - scoutTrip(state, 0, b.id).days)[0];
  if (rock === undefined) throw new Error('No nightglass');
  return rock;
}
/** With a second colony that nobody bothers. */
function settled(shape: ShapeId = 'ring', setup: Partial<Setup> = {}): { state: GameState; to: number } {
  const state = shaped(shape, setup), rock = violet(state);
  state.belt.mines = []; state.belt.seeker = null;
  state.credits = 5000; state.rocks[0].people = 12; rock.seen = true;
  apply(state, { type: 'settle', rock: 0, to: rock.id });
  days(state, 14);
  state.raid.coming = [];
  state.belt.journeys = state.belt.journeys.filter(({ kind }) => kind !== 'raid');
  return { state, to: rock.id };
}

describe('the shapes', () => {
  it('come up for every seed, with a wild rock of nightglass near and one far, and none on Anvil', () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 80; seed += 1) {
      const { belt, rocks: [anvil] } = newGame('3a', seed);
      seen.add(belt.shape ?? '');
      expect(belt.map.filter(({ owner, rich }) => owner === null && rich.includes('nightglass')).length).toBeGreaterThanOrEqual(2);
      expect(anvil.site.seams).not.toContain('nightglass');
      expect(anvil.site.seams).toContain('ice');
    }
    expect([...seen].sort()).toEqual([...SHAPES].sort());
  });
  it('turn on a slow orbit, the inner rocks faster, and nothing leaves the map', () => {
    const state = shaped('orbit'), before = state.belt.map.map(({ x, y }) => ({ x, y }));
    days(state, 40);
    const gone = state.belt.map.map(({ x, y }, n) => Math.abs(x - (before[n]?.x ?? 0)) + Math.abs(y - (before[n]?.y ?? 0)));
    expect(Math.min(...gone)).toBeGreaterThan(5);
    for (const { x, y } of state.belt.map) { expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(100); expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(140); }
    const other = shaped('ring'), still = other.belt.map.map(({ x }) => x);
    days(other, 5);
    expect(other.belt.map.map(({ x }) => x)).toEqual(still);
  });
  it('make whoever holds the middle of a drift a toll keeper, and us when we hold it', () => {
    const state = shaped('drift'), order = [...state.belt.map].sort((a, b) => a.y - b.y), middle = order[Math.floor(order.length / 2)], far = order[1];
    if (middle === undefined || far === undefined) throw new Error('No drift');
    expect(tollFor(state, 0, far.id)).toBe(0);
    middle.owner = 'hollum';
    expect(tollFor(state, 0, far.id)).toBe(TOLL);
    state.relations.trust.hollum = 0;
    expect(tollFor(state, 0, far.id)).toBe(TOLL * 3);
    middle.owner = 'us';
    expect(tollFor(state, 0, far.id)).toBe(0);
  });
  it('leave wrecks in a wreck field, with scrap for whoever looks first', () => {
    const state = shaped('wrecks'), wreck = state.belt.map.find(({ look }) => look === 'map-wreck');
    if (wreck === undefined) throw new Error('No wreck');
    wreck.seen = true;
    expect(settleTrip(state, 0, wreck.id).trouble).toContain('wreck');
    const { credits } = state, { salvage } = wreck;
    state.belt.mines = [];
    apply(state, { type: 'scout', rock: 0, to: wreck.id });
    const events = days(state, scoutTrip(state, 0, wreck.id).days);
    expect(events).toContainEqual({ type: 'salvage', rock: wreck.id, credits: salvage });
    expect(state.credits).not.toBe(credits);
    expect(wreck.salvage).toBe(0);
  });
});

describe('Late Fee', () => {
  it('goes out one trip at a time, lights the rock it reaches, and comes home', () => {
    const state = shaped('ring'), to = violet(state);
    to.find = false;
    const { days: far } = scoutTrip(state, 0, to.id);
    apply(state, { type: 'scout', rock: 0, to: to.id });
    expect(scoutTrip(state, 0, to.id).trouble).toMatch(/^Late Fee is out/);
    expect(to.seen).toBe(false);
    expect(days(state, far)).toContainEqual({ type: 'lit', rock: to.id });
    expect(to.seen).toBe(true);
    days(state, far + 1);
    expect(state.belt.journeys.filter(({ side }) => side === 'us')).toEqual([]);
    expect(scoutTrip(state, 0, to.id).trouble).toBe('Late Fee has seen it all');
  });
  it('takes twice as long through a minefield, and leaves it clear', () => {
    const state = shaped('ring', { condition: 'minefield' }), to = violet(state), home = beltRock(state, 0);
    expect(state.belt.mines.length).toBeGreaterThan(1);
    if (home === undefined) return;
    state.belt.mines = [];
    const quick = scoutTrip(state, 0, to.id).days;
    state.belt.mines = [{ x: (home.x + to.x) / 2, y: (home.y + to.y) / 2 }];
    const slow = scoutTrip(state, 0, to.id).days;
    expect(slow).toBeGreaterThanOrEqual(quick * 2 - 1);
    to.seen = true;
    expect(settleTrip(state, 0, to.id).risk).toContain('Mines');
    to.seen = false;
    apply(state, { type: 'scout', rock: 0, to: to.id });
    expect(types(days(state, slow))).toContain('swept');
    expect(state.belt.mines).toEqual([]);
  });
  it('knows the three nearest rocks already for the cartographer', () => {
    const plain = newGame('3a', 4), drawn = newGame('3a', 4, { ...PLAIN, captain: 'cartographer' }), seen = (s: GameState): number => s.belt.map.filter((rock) => rock.seen).length;
    expect(seen(drawn)).toBe(seen(plain) + 3);
  });
});

describe('settling', () => {
  it('costs a kit and people, and makes a colony with needs of its own', () => {
    const state = shaped('ring'), rock = violet(state);
    state.belt.mines = [];
    expect(settleTrip(state, 0, rock.id).trouble).toBe('Send Late Fee to look first');
    rock.seen = true;
    state.rocks[0].people = SETTLERS.people;
    expect(settleTrip(state, 0, rock.id).trouble).toContain('more people');
    state.rocks[0].people = 10; state.credits = SETTLERS.kit;
    apply(state, { type: 'settle', rock: 0, to: rock.id });
    expect([state.credits, state.rocks[0].people]).toEqual([0, 10 - SETTLERS.people]);
    days(state, settleTrip(state, 0, rock.id).days);
    expect(colonyAt(state, rock.id)).toMatchObject({ owner: 'us', people: SETTLERS.people, buildings: [{ kind: 'command' }] });
    expect(colonyAt(state, rock.id)?.site.seams).toContain('nightglass');
    expect(rock.owner).toBe('us');
    expect(moveTrip(state, 0, rock.id).people).toBeLessThanOrEqual(SETTLERS.people);
  });
  it('sends the people home, and the kit back, when somebody was quicker', () => {
    const state = shaped('ring'), rock = violet(state);
    state.belt.mines = []; rock.seen = true; state.rocks[0].people = 10; state.credits = SETTLERS.kit;
    apply(state, { type: 'settle', rock: 0, to: rock.id });
    rock.owner = 'hollum';
    expect(types(days(state, settleTrip(state, 0, rock.id).days))).toContain('late');
    expect(state.credits).toBeGreaterThanOrEqual(SETTLERS.kit);
    expect(homes(state)).toHaveLength(1);
  });
  it('ends when the command centre goes, and whoever is left flies to Anvil', () => {
    const { state, to } = settled(), colony = colonyAt(state, to);
    if (colony === undefined) throw new Error('No colony');
    apply(state, { type: 'freight', rock: to, to: 0, cargo: 'ore' });
    colony.buildings = [];
    expect(types(days(state, 1))).toContain('given up');
    expect(homes(state)).toHaveLength(1);
    expect(state.belt.routes).toEqual([]);
    expect(beltRock(state, to)?.owner).toBeNull();
    expect(state.belt.journeys).toContainEqual(expect.objectContaining({ kind: 'settlers', to: 0 }));
  });
});

describe('freight', () => {
  it('is set up once, and then carries the ore of the goal first', () => {
    const { state, to } = settled(), colony = colonyAt(state, to);
    if (colony === undefined) throw new Error('No colony');
    colony.stores.nightglass = 15; colony.stores.greyline = 9;
    const { credits } = state, room = state.rocks[0].stores.nightglass;
    apply(state, { type: 'freight', rock: to, to: 0, cargo: 'ore' });
    expect(credits - state.credits).toBe(FREIGHTER.cost);
    expect(types(days(state, freightTrip(state, to, 0, 'ore').days + 1))).toContain('delivered');
    expect(state.rocks[0].stores.nightglass).toBe(room + FREIGHTER.crates);
  });
  it('waits for room at the far end, and brings nothing home again', () => {
    const { state, to } = settled(), colony = colonyAt(state, to), [anvil] = state.rocks;
    if (colony === undefined) throw new Error('No colony');
    colony.stores.nightglass = 12;
    apply(state, { type: 'freight', rock: to, to: 0, cargo: 'ore' });
    days(state, 1);
    anvil.stores.greyline = storeSize(anvil);
    days(state, freightTrip(state, to, 0, 'ore').days + 3);
    const [route] = state.belt.routes;
    if (route === undefined) throw new Error('No route');
    expect(anvil.stores.nightglass).toBe(0);
    expect(waitsFor(state, route)).toContain('Waiting to unload');
    anvil.stores.greyline = 0;
    days(state, 1);
    expect(anvil.stores.nightglass).toBe(12);
    expect(route.aboard).toBeNull();
  });
  it('loses half a load to an old mine, once, where the mine is', () => {
    const { state, to } = settled(), colony = colonyAt(state, to), a = beltRock(state, 0), b = beltRock(state, to);
    if (colony === undefined || a === undefined || b === undefined) throw new Error('No colony');
    colony.stores.nightglass = 12;
    state.belt.mines = [{ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }];
    apply(state, { type: 'freight', rock: to, to: 0, cargo: 'ore' });
    const bangs = days(state, freightTrip(state, to, 0, 'ore').days + 1).filter(({ type }) => type === 'mined');
    expect(bangs).toEqual([expect.objectContaining({ people: 0, crates: 6 })]);
    expect(state.rocks[0].stores.nightglass).toBe(6);
  });
  it('carries water only from a rock that has some to spare', () => {
    const { state, to } = settled(), colony = colonyAt(state, to);
    apply(state, { type: 'freight', rock: 0, to, cargo: 'water' });
    const [route] = state.belt.routes;
    if (route === undefined || colony === undefined) throw new Error('No route');
    expect(waitsFor(state, route)).toContain('No water to spare');
    state.rocks[0].people = 2;
    state.rocks[0].buildings.push(newBuilding(900, 'water', state.rocks[0].site.seams.indexOf('ice'), 9 * DAY), newBuilding(901, 'solar', 1, 9 * DAY), newBuilding(902, 'solar', 2, 9 * DAY));
    days(state, freightTrip(state, 0, to, 'air').days + 1);
    expect(colony.tanks.water).toBeGreaterThan(state.tick);
  });
  it('warns of raiders before they are there, and they take nothing from a freighter that is held', () => {
    const { state, to } = settled(), colony = colonyAt(state, to);
    if (colony === undefined) throw new Error('No colony');
    apply(state, { type: 'freight', rock: to, to: 0, cargo: 'ore' });
    const [route] = state.belt.routes;
    if (route === undefined) throw new Error('No route');
    route.hunted = state.tick; state.relations.trust.hollum = 2;
    expect(types(days(state, 1))).toContain('ambush');
    expect((state.belt.ambush?.due ?? 0) - (state.belt.ambush?.seen ?? 0)).toBe(state.rules.raidWarningDays * DAY);
    const other = JSON.parse(JSON.stringify(state)) as GameState;
    apply(state, { type: 'hold', route: route.id });
    colony.stores.nightglass = 12;
    expect(types(days(state, 12))).not.toContain('robbed');
    const careless = colonyAt(other, to), events: GameEvent[] = [];
    for (let n = 0; n < 12; n += 1) { if (careless !== undefined) careless.stores.nightglass = 12; events.push(...days(other, 1)); }
    expect(types(events)).toContain('robbed');
  });
});

describe('what the review found', () => {
  /** A freighter with twelve crates of nightglass, on its way to Anvil. */
  function sailing(): { state: GameState; to: number; far: number } {
    const { state, to } = settled(), colony = colonyAt(state, to);
    if (colony === undefined) throw new Error('No colony');
    colony.stores.nightglass = 12;
    apply(state, { type: 'freight', rock: to, to: 0, cargo: 'ore' });
    days(state, 1);
    expect(state.belt.journeys).toContainEqual(expect.objectContaining({ kind: 'freighter', to: 0 }));
    return { state, to, far: freightTrip(state, to, 0, 'ore').days + 1 };
  }
  it('says a freighter has delivered only when crates have gone into the store', () => {
    const { state, far } = sailing(), [anvil] = state.rocks;
    anvil.stores.greyline = storeSize(anvil);
    expect(types(days(state, far + 2))).not.toContain('delivered');
    anvil.stores.greyline -= 5;
    expect(types(days(state, 1)).filter((type) => type === 'delivered')).toHaveLength(1);
    expect([anvil.stores.nightglass, state.belt.routes[0]?.aboard?.crates.nightglass]).toEqual([5, 7]);
  });
  it('gets to unload whatever fills the store, once the hauler has taken some of it', () => {
    for (const ore of ORES) {
      const { state, far } = sailing(), [anvil] = state.rocks;
      for (const other of ORES) anvil.stores[other] = 0;
      anvil.stores[ore] = storeSize(anvil);
      days(state, far);
      expect(state.belt.routes[0]?.aboard).not.toBeNull();
      for (let tick = 0; tick < 20 * DAY && state.belt.routes[0]?.aboard !== null; tick += 1) { apply(state, { type: 'load', rock: 0, ore, crates: 5 }); step(state); }
      expect(state.belt.routes[0]?.aboard, ore).toBeNull();
    }
  });
  it('delivers what is on its way when the last freighter is sold', () => {
    const { state, far } = sailing(), { credits } = state;
    apply(state, { type: 'sell', route: state.belt.routes[0]?.id ?? 0 });
    expect(state.credits).toBe(credits + FREIGHTER.cost / 2);
    days(state, far);
    expect(state.rocks[0].stores.nightglass).toBe(12);
    expect(state.belt.routes).toEqual([]);
  });
  it('sells a freighter once only, and one that waits to unload keeps its crates until it has', () => {
    const { state, far } = sailing(), [anvil] = state.rocks;
    anvil.stores.greyline = storeSize(anvil);
    days(state, far);
    const id = state.belt.routes[0]?.id ?? 0, { credits } = state;
    apply(state, { type: 'sell', route: id });
    apply(state, { type: 'sell', route: id });
    expect(state.credits).toBe(credits + FREIGHTER.cost / 2);
    anvil.stores.greyline = 0;
    days(state, 1);
    expect(anvil.stores.nightglass).toBe(12);
    expect(state.belt.routes).toEqual([]);
  });
  it('delivers what is on its way when the rock it came from falls', () => {
    const { state, to, far } = sailing(), colony = colonyAt(state, to);
    if (colony !== undefined) colony.buildings = [];
    days(state, far);
    expect(homes(state)).toHaveLength(1);
    expect(state.rocks[0].stores.nightglass).toBe(12);
    expect(state.belt.routes).toEqual([]);
  });
  it('brings the crates back when the rock they were going to falls', () => {
    const { state, to } = settled(), colony = colonyAt(state, to);
    state.rocks[0].stores.verdite = 9;
    apply(state, { type: 'freight', rock: 0, to, cargo: 'ore' });
    days(state, 3);
    expect(state.belt.journeys).toContainEqual(expect.objectContaining({ kind: 'freighter', to }));
    const left = state.rocks[0].stores.verdite;
    if (colony !== undefined) colony.buildings = [];
    days(state, freightTrip(state, 0, to, 'ore').days * 2 + 1);
    expect(state.rocks[0].stores.verdite).toBe(left + 9);
    expect(state.belt.routes).toEqual([]);
  });
  /** Twelve crates of nightglass at a berth with a full store: at Anvil, or at the second rock. */
  function waiting(from: 'second' | 'anvil'): { state: GameState; to: number; far: number } {
    const { state, to } = settled(), colony = colonyAt(state, to), [anvil] = state.rocks;
    if (colony === undefined) throw new Error('No colony');
    const [a, b, store] = from === 'second' ? [to, 0, colony] : [0, to, anvil], full = from === 'second' ? anvil : colony;
    for (const ore of ORES) anvil.stores[ore] = colony.stores[ore] = 0;
    store.stores.nightglass = 12;
    apply(state, { type: 'freight', rock: a, to: b, cargo: 'ore' });
    days(state, 1);
    full.stores.greyline = storeSize(full);
    const far = freightTrip(state, a, b, 'ore').days + 1;
    days(state, far);
    expect(state.belt.routes[0]?.aboard).not.toBeNull();
    return { state, to, far };
  }
  it('flies the crates home, all the way, when a rock falls under a waiting freighter', () => {
    const { state, to, far } = waiting('anvil'), colony = colonyAt(state, to);
    if (colony !== undefined) colony.buildings = [];
    step(state);
    expect(state.rocks[0].stores.nightglass).toBe(0);
    expect(state.belt.journeys).toContainEqual(expect.objectContaining({ kind: 'freighter', from: to, to: 0 }));
    days(state, far);
    expect(state.rocks[0].stores.nightglass).toBe(12);
    expect(state.belt.routes).toEqual([]);
  });
  it('unloads where it lies, also when the rock it was going to has been settled again', () => {
    const { state, to, far } = waiting('anvil'), [anvil] = state.rocks, colony = colonyAt(state, to), rock = beltRock(state, to);
    if (colony === undefined || rock === undefined) throw new Error('No colony');
    colony.buildings = [];
    anvil.stores.greyline = storeSize(anvil);
    days(state, far);
    expect(state.belt.routes[0]?.aboard).not.toBeNull();
    addColony(state, newColony(to, 'us', siteOf(state, rock), 4, state.nextId));
    step(state);
    expect(colonyAt(state, to)?.stores.nightglass).toBe(0);
    anvil.stores.greyline = 0;
    step(state);
    expect(anvil.stores.nightglass).toBe(12);
  });
  it('sets a minefield off once for each ship, also while the rocks go round', () => {
    let met = 0;
    for (let seed = 1; seed < 400; seed += 1) {
      const state = newGame('3a', seed, { ...PLAIN, condition: 'minefield' });
      if (state.belt.shape !== 'orbit') continue;
      state.belt.seeker = null; state.credits = 9000; state.rocks[0].people = 12;
      for (const rock of state.belt.map) {
        if (settleTrip(state, 0, rock.id).trouble === 'Send Late Fee to look first') rock.seen = true;
        const trip = settleTrip(state, 0, rock.id);
        if (trip.trouble !== null) continue;
        expect(trip.risk).toBe('There may be mines on the way');
        const copy = JSON.parse(JSON.stringify(state)) as GameState;
        apply(copy, { type: 'settle', rock: 0, to: rock.id });
        const bangs = types(days(copy, trip.days)).filter((type) => type === 'mined').length;
        expect(bangs, `seed ${seed}, rock ${rock.id}`).toBeLessThanOrEqual(1);
        met += bangs;
      }
    }
    expect(met).toBeGreaterThan(20);
  });
  it('does not let two rocks live for ever on water that neither makes', () => {
    const { state, to } = settled(), colony = colonyAt(state, to);
    if (colony === undefined) throw new Error('No colony');
    state.rocks[0].people = 8; colony.people = 8;
    state.rocks[0].tanks.water = colony.tanks.water = state.tick + 9 * DAY;
    expect([makes(state, state.rocks[0], 'water'), makes(state, colony, 'water')]).toEqual([false, false]);
  });
  it('never loses a lone command centre to the ships that Odo sends', () => {
    let hurt = 0;
    for (let seed = 1; seed < 31; seed += 1) for (const condition of [null, 'fragile'] as const) {
      const state = newGame('3a', seed), rock = violet(state);
      if (condition !== null) Object.assign(state, { rules: { ...state.rules, fragile: true } });
      state.belt.mines = []; state.credits = 5000; state.rocks[0].people = 12; rock.seen = true;
      apply(state, { type: 'settle', rock: 0, to: rock.id });
      const events = days(state, 45);
      expect(types(events), `seed ${seed}`).not.toContain('given up');
      if (events.some((event) => event.type === 'hit' && event.rock === rock.id)) hurt += 1;
    }
    // He is not harmless either.
    expect(hurt).toBeGreaterThan(5);
  });
  it('founds nothing with people who were only moving house', () => {
    const { state, to } = settled(), colony = colonyAt(state, to);
    if (colony === undefined) throw new Error('No colony');
    state.rocks[0].people = 9; colony.people = 1;
    apply(state, { type: 'move', rock: 0, to });
    const sent = 9 - state.rocks[0].people, { credits } = state;
    expect(sent).toBeGreaterThan(0);
    colony.people = 0; colony.buildings = [];
    const events = types(days(state, moveTrip(state, 0, to).days + 1));
    expect(events).not.toContain('settled');
    expect(homes(state)).toHaveLength(1);
    expect(state.credits - credits).toBeLessThan(SETTLERS.kit);
    expect(state.belt.journeys).toContainEqual(expect.objectContaining({ kind: 'settlers', to: 0, load: expect.objectContaining({ people: sent }) as unknown }));
  });
  it('always leaves a way to every rock with nightglass, however little Odo trusts us', () => {
    for (let seed = 1; seed < 60; seed += 1) {
      const state = newGame('3a', seed);
      if (state.belt.shape === 'drift') { const middle = [...state.belt.map].sort((a, b) => a.y - b.y)[Math.floor(state.belt.map.length / 2)]; if (middle !== undefined) middle.owner = 'hollum'; }
      state.relations.trust.hollum = 0; state.credits = 5000; state.rocks[0].people = 12;
      for (const rock of state.belt.map) {
        if (!rock.rich.includes('nightglass') || rock.owner !== null) continue;
        expect(scoutTrip(state, 0, rock.id).trouble).toBeNull();
        rock.seen = true;
        expect(settleTrip(state, 0, rock.id).trouble).toBeNull();
      }
    }
  });
});

describe('finds', () => {
  it('turn up where a scout goes, and none comes twice until all have been seen', () => {
    const state = shaped('ring'), startable = FINDS.filter((find) => find.startable), seen: string[] = [];
    for (let n = 0; n < startable.length + 1; n += 1) {
      const rock = violet(state);
      rock.find = true;
      state.belt.journeys = []; state.belt.mines = []; state.credits = 500; state.belt.seeker = null; state.finds.coming = [];
      apply(state, { type: 'scout', rock: 0, to: rock.id });
      for (let tick = 0; state.finds.open === null && tick < 20 * DAY; tick += 1) { step(state); state.result = null; }
      seen.push(state.finds.open?.id ?? '');
      apply(state, { type: 'found', choice: -1 });
    }
    expect(new Set(seen.slice(0, startable.length)).size).toBe(startable.length);
    expect(startable.map(({ id }) => id)).toContain(seen.at(-1));
  });
  it('go on somewhere else, some days later', () => {
    const state = shaped('ring');
    state.finds.open = { id: 'ferry', rock: 3 };
    apply(state, { type: 'found', choice: 0 });
    expect(state.finds.coming).toMatchObject([{ id: 'ferry-window', due: 4 * DAY }]);
    expect(state.finds.coming[0]?.rock).not.toBe(3);
    expect(days(state, 5)).toContainEqual(expect.objectContaining({ type: 'find', id: 'ferry-window' }));
  });
  it('make mines dig double for 40 days, and then as before', () => {
    const state = newGame('3a', 2), [anvil] = state.rocks;
    anvil.buildings.push(newBuilding(900, 'mine', anvil.site.seams.findIndex((seam) => seam !== null && seam !== 'ice'), 9 * DAY));
    const usual = digging(state, anvil);
    apply(state, { type: 'effect', rock: 0, effect: { rich: true } });
    expect(digging(state, anvil)).toBe(usual * 2);
    state.tick += RICH_DAYS * DAY;
    expect([isRich(state, 0), digging(state, anvil)]).toEqual([false, usual]);
  });
});

describe('what a reader of the code found', () => {
  const full = { route: 1, crates: each(() => 1), tank: null, struck: false } as const;
  it('takes nothing out of a store that is over its limit to put it in a freighter', () => {
    const { state, to } = settled(), there = colonyAt(state, to);
    if (there === undefined) throw new Error('No colony');
    there.stores.greyline = storeSize(there) + 30;
    state.belt.routes = [{ id: 90, from: 0, to, cargo: 'ore', held: true, since: 0, hunted: Infinity, lent: false, sold: false, aboard: { rock: to, crates: { ...each(() => 0), ember: 5 } } }];
    const before = { ...there.stores };
    step(state);
    expect(there.stores.greyline).toBeGreaterThanOrEqual(before.greyline);
    expect(there.stores.ember).toBe(before.ember);
    expect(state.belt.routes[0]?.aboard?.crates.ember).toBe(5);
  });
  it('loses half of a mixed load to a mine, whatever it is made of', () => {
    for (const crates of [full.crates, { ...full.crates, greyline: 7 }, { ...each(() => 0), ember: 5 }]) {
      const many = ORES.reduce((sum, ore) => sum + crates[ore], 0), [left, lost] = halve({ ...full, crates });
      expect(lost).toBe(Math.floor(many / 2));
      expect(ORES.reduce((sum, ore) => sum + left.crates[ore], 0)).toBe(many - lost);
      expect(Math.min(...ORES.map((ore) => left.crates[ore]))).toBeGreaterThanOrEqual(0);
    }
  });
  it('brings half a tank after a mine', () => {
    const left = [false, true].map((struck) => {
      const { state, to } = settled();
      state.belt.routes = [{ id: 90, from: 0, to, cargo: 'air', held: true, since: 0, hunted: Infinity, lent: false, sold: false, aboard: null }];
      state.belt.journeys = [{ id: 91, kind: 'freighter', side: 'us', from: 0, to, left: state.tick, due: state.tick + 1, load: { route: 90, crates: each(() => 0), tank: 'air', struck } }];
      step(state);
      return (colonyAt(state, to)?.tanks.air ?? 0) - state.tick;
    });
    expect(left).toEqual([TANK.days * DAY, (TANK.days * DAY) / 2]);
  });
  it('pays the toll on the way back too', () => {
    const state = shaped('drift'), middle = [...state.belt.map].sort((a, b) => a.y - b.y)[Math.floor(state.belt.map.length / 2)];
    if (middle === undefined) throw new Error('No gate');
    middle.owner = 'hollum';
    const far = state.belt.map.find(({ id, owner }) => owner === null && tollFor(state, 0, id) > 0);
    if (far === undefined) throw new Error('Nothing beyond it');
    addColony(state, newColony(far.id, 'us', siteOf(state, far), 4, state.nextId)); state.nextId += 1;
    state.belt.seeker = null; state.credits = 5000;
    state.belt.routes = [{ id: 90, from: 0, to: far.id, cargo: 'ore', held: true, since: 0, hunted: Infinity, lent: false, sold: false, aboard: { rock: far.id, crates: { ...each(() => 0), ember: 1 } } }];
    expect(step(state).filter(({ type }) => type === 'toll')).toHaveLength(1);
  });
  it('finds what is odd about a rock that was only seen from afar, when people land on it', () => {
    const state = shaped('ring'), rock = violet(state);
    state.belt.mines = []; state.belt.seeker = null; state.credits = 5000; state.rocks[0].people = 12; rock.seen = true; rock.find = true;
    apply(state, { type: 'settle', rock: 0, to: rock.id });
    expect(types(days(state, 14))).toContain('find');
    expect(rock.find).toBe(false);
  });
  it('stops the double digging on whichever rock it was', () => {
    const { state, to } = settled();
    apply(state, { type: 'effect', rock: 0, effect: { rich: true } });
    apply(state, { type: 'effect', rock: to, effect: { rich: false } });
    expect(isRich(state, 0)).toBe(false);
  });
  it('moves trust when a choice says that it does', () => {
    const state = newGame('3a', 3), { hollum } = state.relations.trust;
    expect(types(apply(state, { type: 'effect', rock: 0, effect: { trust: { who: 'hollum', n: 1 } } }))).toContain('trust');
    expect(state.relations.trust.hollum).toBe(hollum + 1);
  });
});

describe('what head office lends', () => {
  const until = (state: GameState, day: number): GameEvent[] => { const events: GameEvent[] = []; while (state.tick < (day - 1) * DAY) { events.push(...step(state)); state.rocks[0].buildings.forEach((b) => { b.hurt = false; }); } return events; };
  it('is a small rock and a freighter in contract 4, once, and only to whoever was promised them', () => {
    const state = newGame('4', 8), other = newGame('4', 8);
    promise(state);
    expect(types(until(state, 61))).not.toContain('lent');
    const { credits } = state;
    expect(types([...until(state, 62), ...step(state)]).filter((type) => type === 'lent')).toHaveLength(1);
    expect(state.credits).toBeLessThan(credits + 50);
    const [, second] = homes(state), [route] = state.belt.routes;
    expect(second?.people).toBe(SETTLERS.people);
    expect(beltRock(state, second?.rock ?? -1)).toMatchObject({ owner: 'us', seen: true });
    expect(route).toMatchObject({ from: second?.rock, to: 0, cargo: 'ore', lent: true, sold: false });
    until(other, 64);
    expect([homes(other).length, other.belt.routes]).toEqual([1, []]);
  });
  it('is not promised where there is no such contract', () => {
    const state = newGame('3a', 8);
    promise(state);
    expect(state.belt.lends).toBeNull();
  });
  it('can be given back, but not sold for money', () => {
    const state = newGame('4', 8);
    promise(state);
    until(state, 63);
    const { credits } = state;
    apply(state, { type: 'sell', route: state.belt.routes[0]?.id ?? 0 });
    expect(state.credits).toBe(credits);
    step(state);
    expect(state.belt.routes).toEqual([]);
  });
});

describe('Late Fee in a contract without a dock', () => {
  const raid = (state: GameState, rock = 0): void => { const colony = colonyAt(state, rock); if (colony !== undefined) launch(state, colony, { who: 'kryll', ships: 2, volleys: 2 }, []); };
  const defends = (state: GameState, rock = 0): boolean => colonyAt(state, rock)?.ships.some(({ flagship }) => flagship) === true;

  it('defends its rock when it is at home, and does not leave until that is over', () => {
    const state = shaped('ring'), to = violet(state);
    raid(state);
    expect(defends(state)).toBe(true);
    expect(scoutTrip(state, 0, to.id).trouble).toBe('Late Fee stays until the raid is over');
    const [anvil] = state.rocks;
    for (let n = 0; n < 60 * 30 && anvil.ships.length > 0; n += 1) stepRaid(state, anvil, []);
    expect(scoutTrip(state, 0, to.id).trouble).toBeNull();
  });
  it('does not defend while it is out scouting, and joins the raid when it comes home', () => {
    const state = shaped('ring'), to = violet(state);
    state.belt.mines = []; state.raid.coming = [];
    apply(state, { type: 'scout', rock: 0, to: to.id });
    raid(state);
    expect(defends(state)).toBe(false);
    const trip = state.belt.journeys.find(({ kind, side }) => kind === 'scout' && side === 'us');
    if (trip === undefined) throw new Error('No scout');
    Object.assign(trip, { from: to.id, to: 0, due: state.tick + 1 });
    step(state); step(state);
    expect(defends(state)).toBe(true);
  });
  it('is over one rock only', () => {
    const { state, to } = settled();
    raid(state); raid(state, to);
    expect([defends(state), defends(state, to)]).toEqual([true, false]);
    // Once it is free, it goes to the other, where they are still about, and not after those who are only leaving.
    state.rocks[0].ships = state.rocks[0].ships.filter(({ flagship }) => !flagship);
    for (const ship of state.rocks[0].ships) ship.mode = 'leave';
    step(state);
    expect([defends(state), defends(state, to)]).toEqual([false, true]);
  });
});
