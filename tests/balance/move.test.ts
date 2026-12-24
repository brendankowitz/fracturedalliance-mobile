import { describe, expect, it } from 'vitest';
import { distance, ENGINE_CELLS, type Point } from '@game/board';
import { beltRock, daysTo, drifted, TOLL, tollFor } from '@game/belt';
import { BUILD_TICKS, DAY, HAULER, ORES, type Kind } from '@game/content';
import { flightPlan, missesUs, MISSES, lieBeside } from '@game/move';
import { newGame } from '@game/newGame';
import { planRaid } from '@game/raid';
import { BLUEPRINT_IDS, CAPTAIN_IDS, CONDITION_IDS, PLAIN, type Setup } from '@game/rules';
import { newBuilding, underAttack, type GameState } from '@game/state';
import { apply, step } from '@game/step';
import type { GameEvent } from '@game/systems';
import { hauler } from '@game/trade';
import { BALANCED, play } from './player';

/** Contract 6 with engines that run and ember to burn, before the first hauler. */
function engined(engines: number, ember = 60, seed = 4, setup: Partial<Setup> = {}): GameState {
  const state = newGame('6', seed, { ...PLAIN, ...setup }), [anvil] = state.rocks;
  for (const cell of ENGINE_CELLS.slice(0, engines)) { anvil.buildings.push({ ...newBuilding(state.nextId, 'engine', cell, BUILD_TICKS), on: true }); state.nextId += 1; }
  for (let n = 0; n < 5; n += 1) { const cell = anvil.site.seams.findIndex((seam, at) => seam === null && !anvil.site.craters.includes(at) && !anvil.buildings.some((b) => b.cell === at)); anvil.buildings.push({ ...newBuilding(state.nextId, 'solar', cell, BUILD_TICKS), on: true }); state.nextId += 1; }
  anvil.stores.ember = ember;
  return state;
}
const anvilOf = (state: GameState): Point => { const rock = beltRock(state, 0); if (rock === undefined) throw new Error('No Anvil'); return rock; };
/** The first rock that can be flown to, the furthest first. */
const farRock = (state: GameState): number => [...state.belt.map].filter(({ id }) => id !== 0).sort((a, b) => distance(b, anvilOf(state)) - distance(a, anvilOf(state)))[0]?.id ?? 1;
function run(state: GameState, days: number, stop: (event: GameEvent) => boolean = () => false): GameEvent[] {
  const all: GameEvent[] = [];
  for (let n = 0; n < days * DAY; n += 1) { const events = step(state); all.push(...events); if (events.some(stop)) break; }
  return all;
}

describe('flying Anvil across the map', () => {
  it('takes the days and the ember that it said, and brings what it said within reach', () => {
    for (const engines of [1, 2, 3]) {
      const state = engined(engines), to = farRock(state), plan = flightPlan(state, { x: 0, y: 0 }, to), before = daysTo(state, 0, to, 8);
      expect(plan.trouble).toBeNull();
      apply(state, { type: 'fly', x: 0, y: 0, beside: to });
      const start = state.tick;
      run(state, 60, ({ type }) => type === 'arrived there');
      expect(Math.ceil((state.tick - start) / DAY)).toBe(plan.days);
      expect(state.rocks[0].stores.ember).toBe(60 - plan.ember);
      expect(distance(anvilOf(state), plan.at)).toBeLessThan(0.1);
      expect(daysTo(state, 0, to, 8)).toBeLessThan(Math.min(2.5, before));
    }
  });
  it('is faster with more engines, and a quarter faster for the racer', () => {
    const daysOf = (state: GameState): number => flightPlan(state, { x: 0, y: 0 }, farRock(state)).days;
    expect(daysOf(engined(3))).toBeLessThan(daysOf(engined(2)));
    expect(daysOf(engined(2))).toBeLessThan(daysOf(engined(1)));
    expect(daysOf(engined(2, 60, 4, { captain: 'racer' }))).toBeLessThan(daysOf(engined(2)));
  });
  it('stops where it is when the ember runs out, and said so', () => {
    const state = engined(2, 7), to = farRock(state), plan = flightPlan(state, { x: 0, y: 0 }, to);
    expect(plan).toMatchObject({ trouble: null, lasts: 3 });
    apply(state, { type: 'fly', x: 0, y: 0, beside: to });
    const events = run(state, 60, ({ type }) => type === 'ranDry');
    expect(events.at(-1)).toMatchObject({ type: 'ranDry' });
    expect(distance(anvilOf(state), plan.ends)).toBeLessThan(0.1);
    expect(state.burn.flight).toBeNull();
    expect(flightPlan(engined(2, 1), { x: 0, y: 0 }, to).trouble).toMatch(/ember/);
  });
  it('burns nothing in one cold engine', () => {
    const state = engined(1, 0, 4, { blueprints: ['cold'] }), to = farRock(state), plan = flightPlan(state, { x: 0, y: 0 }, to);
    expect(plan).toMatchObject({ trouble: null, ember: 0, lasts: plan.days });
    apply(state, { type: 'fly', x: 0, y: 0, beside: to });
    expect(run(state, 60, ({ type }) => type === 'arrived there').at(-1)).toMatchObject({ type: 'arrived there' });
    const two = engined(2, 60, 4, { blueprints: ['cold'] }), both = flightPlan(two, { x: 0, y: 0 }, farRock(two));
    expect(both.ember).toBe(both.days);
  });
  it('lets no hauler land while it burns, and is found again when it lies still', () => {
    const state = engined(1), to = farRock(state);
    expect(flightPlan(state, { x: 0, y: 0 }, to).missed).toBeGreaterThan(0);
    apply(state, { type: 'fly', x: 0, y: 0, beside: to });
    const events = run(state, 60, ({ type }) => type === 'arrived there'), wait = hauler(state).ticks;
    expect(events.filter(({ type }) => type === 'docked' || type === 'undocked' || type === 'left')).toEqual([]);
    expect(run(state, 20, ({ type }) => type === 'docked').at(-1)).toMatchObject({ type: 'docked' });
    expect(wait).toBeLessThan(13 * DAY);
    expect(flightPlan(state, { x: 50, y: 60 }, null).trouble).toMatch(/hauler/);
  });
  it('can be stopped, and carries on after a save', () => {
    const state = engined(2), to = farRock(state);
    apply(state, { type: 'fly', x: 0, y: 0, beside: to });
    run(state, 2);
    const again = JSON.parse(JSON.stringify(state)) as GameState;
    run(state, 2); run(again, 2);
    expect(again).toEqual(state);
    apply(state, { type: 'halt' });
    const here = { ...anvilOf(state) };
    run(state, 2);
    expect(distance(here, anvilOf(state))).toBe(0);
  });
  it('pays the same gate on a long drift, wherever Anvil lies', () => {
    const state = [...Array(60).keys()].map((seed) => engined(3, 90, seed)).find(({ belt }) => belt.shape === 'drift');
    if (state === undefined) throw new Error('No drift');
    const far = farRock(state);
    expect(tollFor(state, 0, far)).toBe(TOLL);
    apply(state, { type: 'fly', x: 0, y: 0, beside: far });
    run(state, 60, ({ type }) => type === 'arrived there');
    expect(tollFor(state, 0, far)).toBe(0);
  });
});

describe('a raid on a rock that moves', () => {
  const raided = (engines: number): GameState => { const state = engined(engines); planRaid(state, { who: 'grund', rock: 0, ships: 2 }, []); step(state); return state; };
  it('finds nothing when Anvil is a day away from where it lay, goes home, and holds nothing against us', () => {
    const state = raided(3), trust = structuredClone(state.relations), to = farRock(state);
    expect(flightPlan(state, { x: 0, y: 0 }, to).attack?.finds).toBe(false);
    apply(state, { type: 'fly', x: 0, y: 0, beside: to });
    const events = run(state, 6);
    expect(events).toContainEqual(expect.objectContaining({ type: 'missedUs', who: 'grund' }));
    expect(events.some(({ type }) => type === 'raid')).toBe(false);
    expect(state.relations).toEqual(trust);
  });
  it('finds us when we have not gone far enough, and said so', () => {
    const state = raided(1), to = farRock(state);
    expect(flightPlan(state, { x: 0, y: 0 }, to).attack?.finds).toBe(true);
    apply(state, { type: 'fly', x: 0, y: 0, beside: to });
    expect(run(state, 6).some(({ type }) => type === 'raid')).toBe(true);
  });
  it('still finds us at the very edge of where it looks, however the numbers are rounded, and the card and the raid agree', () => {
    const state = raided(3), here = { ...anvilOf(state) }, raid = state.belt.journeys.find(({ kind }) => kind === 'raid')?.id ?? 0;
    state.belt.map = state.belt.map.filter(({ id }) => id === 0);
    let beyond = 0;
    for (let n = 0; n < 200; n += 1) {
      const at = { x: here.x + MISSES * Math.cos(n / 10), y: here.y - MISSES * Math.abs(Math.sin(n / 10)) }, lies = { ...state, belt: { ...state.belt, map: state.belt.map.map((rock) => ({ ...rock, ...at })) } };
      if (at.x < 5 || at.x > 95 || at.y < 5) continue;
      if (distance(here, at) > MISSES) beyond += 1;
      expect(flightPlan(state, at, null).attack?.finds).toBe(true);
      expect(missesUs(lies, raid)).toBe(false);
    }
    expect(beyond).toBeGreaterThan(5);
  });
  it('sent later flies to the new place', () => {
    const state = raided(3);
    apply(state, { type: 'fly', x: 0, y: 0, beside: farRock(state) });
    run(state, 30, ({ type }) => type === 'arrived there');
    planRaid(state, { who: 'grund', rock: 0, ships: 1 }, []);
    expect(run(state, 6).some(({ type }) => type === 'raid')).toBe(true);
  });
});

describe('a flight on which every engine stops', () => {
  const underWay = (): GameState => { const state = engined(1); apply(state, { type: 'fly', x: 0, y: 0, beside: farRock(state) }); run(state, 2); return state; };
  const dark = (state: GameState, off: boolean): void => { for (const b of state.rocks[0].buildings) if (b.kind === 'engine') b.hurt = off; };
  it('waits a day for one to start again, says so, and then lies still where the hauler finds it', () => {
    const state = underWay();
    dark(state, true);
    const events = run(state, 3, ({ type }) => type === 'wentCold').map(({ type }) => type);
    expect(events).toContain('stalled');
    expect(events.filter((type) => type === 'stalled' || type === 'wentCold')).toEqual(['stalled', 'wentCold']);
    expect(state.burn.flight).toBeNull();
    expect(run(state, 30, ({ type }) => type === 'docked').at(-1)).toMatchObject({ type: 'docked' });
  });
  it('goes on when one starts again within the day', () => {
    const state = underWay();
    dark(state, true);
    const { x, y } = anvilOf(state);
    run(state, 0.8);
    expect(distance(anvilOf(state), { x, y })).toBeLessThan(0.1);
    dark(state, false);
    expect(run(state, 60, ({ type }) => type === 'arrived there').at(-1)).toMatchObject({ type: 'arrived there' });
  });
});

describe('what the card promises', () => {
  const seeds = Array.from({ length: 120 }, (_, n) => n);
  const setups: readonly Partial<Setup>[] = [{}, ...CAPTAIN_IDS.map((captain) => ({ captain })), ...BLUEPRINT_IDS.map((id) => ({ blueprints: [id] })), ...CONDITION_IDS.map((condition) => ({ condition }))];
  /** Some flight, that begins at some tick of some day, with some ember and perhaps with a raid on its way. */
  const some = (seed: number): { state: GameState; to: Point; beside: number | null } => {
    const state = engined(1 + (seed % 3), 2 + ((seed * 7) % 40), seed, setups[seed % setups.length]), rocks = state.belt.map.filter(({ id }) => id !== 0), rock = rocks[(seed * 5) % rocks.length];
    // Nobody settles, shoots or digs meanwhile, so that only the flight counts.
    state.belt.seeker = null;
    state.belt.mines = [];
    for (let n = 0; n < (seed * 97) % (9 * DAY); n += 1) step(state);
    if (seed % 2 === 0) { planRaid(state, { who: 'grund', rock: 0, ships: 2 }, []); for (let n = 0; n <= seed; n += 1) step(state); }
    return { state, to: { x: 10 + ((seed * 31) % 80), y: 10 + ((seed * 53) % 120) }, beside: seed % 5 === 0 ? null : rock?.id ?? 1 };
  };
  it('is what happens, to the day, the crate and the raid, on every kind of belt, with every captain and blueprint and under every sky', () => {
    const shapes = new Set<string | null>();
    let short = 0, missed = 0, found = 0;
    for (const seed of seeds) {
      const { state, to, beside } = some(seed), plan = flightPlan(state, to, beside), before = state.rocks[0].stores.ember, start = state.tick;
      if (plan.trouble !== null) continue;
      apply(state, { type: 'fly', ...to, beside });
      const events: GameEvent[] = [];
      let over = 0, raided: boolean | null = null, haulers = 0;
      for (let n = 0; n < 60 * DAY && (over === 0 || (plan.attack !== null && raided === null)); n += 1) {
        for (const event of step(state)) {
          events.push(event);
          if (event.type === 'arrived there' || event.type === 'ranDry') over = state.tick - start;
          if (event.type === 'missedUs') raided = false;
          // They have found us, and that is all that is asked here.
          if (event.type === 'raid') { raided = true; state.rocks[0].ships = []; }
        }
        if (over === 0 && (state.tick - (HAULER.first - 1) * DAY) % (state.rules.haulerEvery * DAY) === 0) haulers += 1;
        if (over === state.tick - start) {
          expect(distance(anvilOf(state), plan.ends), `seed ${seed}`).toBeLessThan(1e-3);
          if (plan.lasts === plan.days && beside !== null) expect(Math.abs(distance(anvilOf(state), beltRock(state, beside) ?? to) - 18), `seed ${seed}`).toBeLessThan(0.4);
        }
      }
      expect(over, `seed ${seed}`).toBe(plan.flown);
      expect(Math.ceil(over / DAY), `seed ${seed}`).toBe(Math.min(plan.days, plan.lasts));
      expect(events.some(({ type }) => type === 'ranDry'), `seed ${seed}`).toBe(plan.lasts < plan.days);
      expect(before - state.rocks[0].stores.ember, `seed ${seed}`).toBe((plan.ember / plan.days) * plan.lasts);
      // Under some skies a raid is seen late, and nobody can promise anything about one that is not in sight yet.
      if (plan.attack !== null) expect(raided, `seed ${seed}`).toBe(plan.attack.finds);
      expect(plan.missed, `seed ${seed}`).toBe(haulers);
      shapes.add(state.belt.shape);
      short += Number(plan.lasts < plan.days); missed += Number(raided === false); found += Number(raided === true);
    }
    expect(shapes.size).toBeGreaterThan(3);
    expect(shapes).toContain('orbit');
    expect(Math.min(short, missed, found)).toBeGreaterThan(2);
  });
  it('holds when a flight takes whole days to the tick', () => {
    const state = engined(1, 5), { x, y } = anvilOf(state), at = { x, y: y - 8 };
    state.belt.map = state.belt.map.filter(({ id }) => id === 0);
    expect(flightPlan(state, at, null)).toMatchObject({ days: 2, ember: 2 });
    apply(state, { type: 'fly', ...at, beside: null });
    run(state, 9, ({ type }) => type === 'arrived there');
    expect(state.rocks[0].stores.ember).toBe(3);
  });
  it('lays Anvil where a slow orbit never carries it off the map', () => {
    for (const seed of seeds) {
      const state = engined(3, 90, seed);
      if (state.belt.shape !== 'orbit') continue;
      for (const to of [{ x: 8, y: 8 }, { x: 92, y: 130 }, { x: 92, y: 9 }]) {
        const { at } = flightPlan(state, to, null);
        for (let day = 0; day < 700; day += 5) { const { x, y } = drifted(state, at, day * DAY); expect(Math.min(x, 100 - x, y, 140 - y)).toBeGreaterThan(6.9); }
      }
    }
  });
});

it('comes to rest on the near side of a rock it ran into', () => {
  const state = engined(1), rock = beltRock(state, farRock(state));
  if (rock === undefined) throw new Error('No rock');
  state.belt.map = state.belt.map.filter(({ id }) => id === 0 || id === rock.id);
  for (const { x, y } of [{ x: 0, y: 1 }, { x: 0, y: -1 }, { x: -1, y: 0 }]) {
    Object.assign(rock, { x: 50, y: 70 });
    Object.assign(anvilOf(state), { x: 50 + x * 20, y: 70 + y * 20 });
    lieBeside(state, rock.id);
    expect(distance(anvilOf(state), { x: 50 + x * 18, y: 70 + y * 18 })).toBeLessThan(0.1);
  }
});

describe('running from every raid in contract 6', () => {
  const RAIDS = [22, 38, 54, 70, 86, 102, 118], LAST = 130 * DAY;
  /** Raids of the size of contract 2, from the ones we would not stand by. */
  const raid = (state: GameState): void => { for (const [n, day] of RAIDS.entries()) if (state.tick === day * DAY) planRaid(state, { who: 'grund', rock: 0, ships: Math.min(5, 2 + n), volleys: 3 }, []); };
  /** Goes wherever is far enough, and stays there. */
  const dodge = (state: GameState): void => {
    raid(state);
    const coming = state.belt.journeys.find(({ kind, to }) => kind === 'raid' && to === 0);
    if (coming === undefined || state.burn.flight !== null || missesUs(state, coming.id) || underAttack(state.rocks[0])) return;
    const { x, y } = anvilOf(state), far = MISSES + 2;
    for (const [dx, dy] of [[0, -far], [far, 0], [-far, 0], [0, far]] as const) if (flightPlan(state, { x: x + dx, y: y + dy }, null).attack?.finds === false) apply(state, { type: 'fly', x: x + dx, y: y + dy, beside: null });
  };
  /** What a colony brings to contract 6 is not known yet, so both start with the same good purse. */
  const RICH = 5000;
  const POWERED: readonly Kind[] = ['solar', ...BALANCED.slice(0, 12), 'solar', 'habitat'];
  const seeds = [1, 2, 3, 4, 5, 6];
  /** Everything goes to the hauler, except the ember that the engines need. */
  const sell = (state: GameState, keep: number): void => {
    if (hauler(state).docked) for (const ore of ORES) apply(state, { type: 'load', rock: 0, ore, crates: Math.max(0, Math.min(5, state.rocks[0].stores[ore] - (ore === 'ember' ? keep : 0))) });
  };
  const earned = (list: readonly Kind[], also: (state: GameState) => void, keepEmber = 0): { credits: number; hits: number }[] =>
    seeds.map((seed) => { const start = newGame('6', seed); start.credits = RICH; const { state, hits } = play(start, list, 0.5, true, LAST, { manage: (now) => { also(now); sell(now, keepEmber); } }); return { credits: state.credits, hits }; });
  it('costs more than two turrets do', () => {
    const sum = (of: { credits: number }[]): number => of.reduce((all, { credits }) => all + credits, 0) / of.length;
    const runner = earned([...POWERED, 'engine', 'engine', ...BALANCED.slice(12)], dodge, 12), guard = earned([...POWERED, 'turret', 'turret', ...BALANCED.slice(12)], raid);
    // Both the ember and the missed haulers count: with turrets a colony ends about twice as rich.
    expect(sum(runner)).toBeLessThan(0.7 * sum(guard));
  });
});
