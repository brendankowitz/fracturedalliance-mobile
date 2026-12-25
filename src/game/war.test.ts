import { describe, expect, it } from 'vitest';
import { DANGER_MONEY, fallOf, firesOn, foresee, greatShield, grounded, loadedNow, OUR_DAYS, siloRoom, WARHEADS } from './barrage';
import { CELLS, ground, turnBetween, type Point } from './board';
import { BUILD_TICKS, DAY, type Kind } from './content';
import { headingOf } from './angle';
import { addColony, scoutTrip, siteOf } from './belt';
import { bringContempt, BROADSIDE } from './contempt';
import { craftAt, FLAGSHIP, lateFeeStays, MEDALS_FOR, sailors, scramble, shipCost, stuck } from './fleet';
import { stored } from './colony';
import { newWarship, partDoes, RACK, RAM, SHIELD_PART } from './hulls';
import { newGame } from './newGame';
import { PLAIN } from './rules';
import { createRng } from './rng';
import { hauler } from './trade';
import { ALTITUDE, launch, planRaid, warning } from './raid';
import { dayOf, isEnemy, newBuilding, newColony, type Colony, type GameState, type Ship } from './state';
import { apply, step } from './step';
import type { GameEvent } from './systems';
import { apart, berthOf, harm } from './war';

const dry = (): GameState => newGame('5a', 4);
function put(state: GameState, colony: Colony, kind: Kind, cell: number): void {
  colony.buildings.push(newBuilding(state.nextId, kind, cell, BUILD_TICKS));
  state.nextId += 1;
}
/** Runs until something has happened, or for so many ticks. */
function until(state: GameState, done: (events: readonly GameEvent[]) => boolean, most = 6000): GameEvent[] {
  const all: GameEvent[] = [];
  for (let n = 0; n < most; n += 1) { const events = step(state); all.push(...events); if (done(events)) break; }
  return all;
}
const theirs = (state: GameState): Colony => { const colony = state.rocks.find(({ owner }) => owner !== 'us'); if (colony === undefined) throw new Error('Nobody lives there'); return colony; };
const first = (colony: Colony): Ship => { const [ship] = colony.ships; if (ship === undefined) throw new Error('No ship'); return ship; };
const HERE: Point & { heading: number } = { x: 0, y: -100, heading: 0 };

describe('the fleet', () => {
  it('starts with Late Fee, and builds ships with no more parts than the hull has room for', () => {
    const state = dry();
    expect(craftAt(state, 0).map(({ name }) => name)).toEqual([FLAGSHIP]);
    state.credits = 5000;
    apply(state, { type: 'buildShip', rock: 0, hull: 'fighter', parts: ['gun', 'gun', 'gun'] });
    expect(state.fleet.ships).toHaveLength(1);
    apply(state, { type: 'buildShip', rock: 0, hull: 'fighter', parts: ['gun', 'rack'] });
    expect(state.credits).toBe(5000 - shipCost('fighter', ['gun', 'rack']));
    expect(until(state, (events) => events.some(({ type }) => type === 'shipBuilt'))).toContainEqual({ type: 'shipBuilt', ship: state.fleet.ships[1]?.id });
  });
  it('never has more than six ships', () => {
    const state = dry();
    state.credits = 90_000;
    for (let n = 0; n < 9; n += 1) apply(state, { type: 'buildShip', rock: 0, hull: 'scout', parts: [] });
    expect(state.fleet.ships).toHaveLength(6);
  });
  it('gives Late Fee a bigger hull only for medals, and a plain one when it is lost', () => {
    const state = dry(), flagship = craftAt(state, 0)[0];
    apply(state, { type: 'refitFlagship', hull: 'fighter' });
    expect(state.fleet.flagship.hull).toBe('scout');
    state.fleet.flagship = { hull: 'scout', scars: 2, medals: MEDALS_FOR.fighter };
    apply(state, { type: 'refitFlagship', hull: 'fighter' });
    expect(flagship?.hull).toBe('fighter');
    launch(state, state.rocks[0], { who: 'kryll', ships: 1, volleys: 1 }, []);
    const flying = state.rocks[0].ships.find(({ side }) => side === 'us');
    state.rocks[0].shots.push({ side: 'kryll', kind: 'ship', sky: true, damage: 999, from: HERE, to: HERE, target: flying?.id ?? 0, life: 1, age: 0 });
    until(state, (events) => events.some(({ type }) => type === 'shipLost') || state.fleet.flagship.medals === 0, 3);
    expect(state.fleet.flagship).toEqual({ hull: 'scout', scars: 0, medals: 0 });
    expect(state.fleet.ships.map(({ name }) => name)).toEqual([FLAGSHIP]);
  });
  it('flies to a rival, breaks the peace, fights whoever comes up, and comes home', () => {
    const state = dry(), rival = theirs(state);
    state.credits = 9000;
    if (state.fleet.contempt !== null) state.fleet.contempt.next = null;
    for (let n = 0; n < 4; n += 1) apply(state, { type: 'buildShip', rock: 0, hull: 'fighter', parts: ['gun', 'rack'] });
    until(state, () => state.fleet.ships.every(({ ready }) => ready <= state.tick));
    expect(stuck(state, 0, rival.rock)).toBeNull();
    apply(state, { type: 'sendFleet', from: 0, to: rival.rock });
    const seen = until(state, (events) => events.some(({ type }) => type === 'fleetHome'), 12_000);
    expect(seen.some(({ type }) => type === 'shipDown')).toBe(true);
    expect(rival.buildings.some(({ hurt }) => hurt)).toBe(true);
    expect(craftAt(state, 0).length).toBeGreaterThan(0);
  });
});

describe('a raid that goes on', () => {
  /** A raid of one that hides out of reach, so that it never ends. */
  const raided = (): GameState => {
    const state = dry(), [anvil] = state.rocks;
    state.credits = 9000;
    if (state.fleet.contempt !== null) state.fleet.contempt.next = null;
    for (const parts of [['gun', 'rack'], ['rack', 'rack']] as const) apply(state, { type: 'buildShip', rock: 0, hull: 'fighter', parts });
    until(state, () => state.fleet.ships.every(({ ready }) => ready < state.tick));
    launch(state, anvil, { who: 'kryll', ships: 1, volleys: 9 }, []);
    return state;
  };
  const hold = (state: GameState): void => { for (const ship of state.rocks[0].ships) if (ship.side !== 'us') { ship.x = 0; ship.y = -900; ship.hp = ship.most; } };
  it('sees no ship twice, whoever else is finished or comes home meanwhile', () => {
    const state = raided(), [anvil] = state.rocks, ours = (): Ship[] => anvil.ships.filter(({ side }) => side === 'us');
    expect(ours()).toHaveLength(3);
    apply(state, { type: 'withdraw', rock: 0 });
    for (let n = 0; n < 900 && ours().length > 0; n += 1) { hold(state); step(state); }
    expect(ours()).toHaveLength(0);
    const hurt = state.fleet.ships[1];
    if (hurt !== undefined) hurt.whole = 0.5;
    apply(state, { type: 'mendShip', ship: hurt?.id ?? 0 });
    expect(hurt?.whole).toBe(0.5);
    apply(state, { type: 'buildShip', rock: 0, hull: 'scout', parts: ['gun'] });
    for (let n = 0; n < 2 * DAY + 5; n += 1) { hold(state); step(state); }
    expect(ours().map(({ id }) => id)).toEqual([state.fleet.ships[3]?.id]);
    // And another raid on top of it changes nothing.
    launch(state, anvil, { who: 'grund', ships: 1, volleys: 1 }, []);
    expect(ours()).toHaveLength(1);
  });
  it('is over before anyone can be mended and load again', () => {
    const state = raided(), [anvil] = state.rocks;
    anvil.ships = anvil.ships.filter(({ side }) => side === 'us');
    for (const ship of anvil.ships) ship.racks = 0;
    step(state);
    launch(state, anvil, { who: 'kryll', ships: 1, volleys: 1 }, []);
    expect(anvil.ships.filter(({ racks }) => racks > 0)).toHaveLength(2);
  });
  it('sends the hauler out, and lets it back for the rest of its visit', () => {
    const state = raided(), docked = (): boolean => hauler(state).docked;
    until(state, () => { hold(state); return false; }, 10);
    while (state.tick % (12 * DAY) !== 9 * DAY) { hold(state); step(state); expect(docked()).toBe(false); }
    state.rocks[0].ships = [];
    const seen = until(state, docked, DAY);
    expect(docked()).toBe(true);
    expect(seen.some(({ type }) => type === 'movedIn')).toBe(false);
  });
});

it('takes a twin gun to get through the plates of the last act', () => {
  const shot = (act: number, parts: readonly ('gun' | 'rack')[]): number => {
    const state = dry(), [anvil] = state.rocks;
    if (state.fleet.contempt === null) throw new Error('No gunship');
    state.fleet.contempt.act = act;
    bringContempt(state, anvil);
    const boss = first(anvil), ship = newWarship(state, 'us', 'scout', { x: boss.x, y: boss.y + 200, heading: -Math.PI / 2 }, { parts });
    boss.y = -200;
    Object.assign(ship, { y: -20, foe: boss.id, coast: 99 });
    anvil.ships = [boss, ship];
    until(state, () => anvil.shots.some(({ side }) => side === 'us'), 60);
    return anvil.shots.find(({ side }) => side === 'us')?.damage ?? 0;
  };
  expect([shot(1, ['rack']), shot(1, ['gun'])]).toEqual([1, 1]);
  expect([shot(2, ['rack']), shot(2, ['gun'])]).toEqual([0.1, 1]);
});

it('lets a drill dent the gunship a little, whether its vents are open or not, and go straight through a raider', () => {
  const state = dry(), [anvil] = state.rocks, boss = newWarship(state, 'kryll', 'contempt', HERE), raider = newWarship(state, 'kryll', 'raider', HERE), it = state.fleet.contempt;
  if (it === null) throw new Error('No gunship');
  const dent = (vent: number, act: number): number => { Object.assign(boss, { hp: boss.most, vent }); it.act = act; harm(state, anvil, boss, RAM.damage, HERE, [], 'ram'); return boss.most - boss.hp; };
  expect([dent(0, 0), dent(99, 0), dent(99, 1)]).toEqual([dent(0, 1), dent(0, 1), dent(0, 1)]);
  expect(dent(99, 0)).toBeLessThan(1);
  expect(dent(99, 2)).toBeLessThan(0.1);
  harm(state, anvil, raider, RAM.damage, HERE, [], 'ram');
  expect(raider.most - raider.hp).toBe(RAM.damage);
});
it('never sends the gunship out so weak that the first scratch sends it home', () => {
  const state = dry(), it = state.fleet.contempt;
  if (it?.next == null) throw new Error('No gunship');
  Object.assign(it, { act: 1, hp: 70 });
  state.tick = it.next - warning(state) - 1;
  until(state, (events) => events.some(({ type }) => type === 'raid'));
  const boss = state.rocks[0].ships.find(({ hull }) => hull === 'contempt');
  until(state, () => false, 200);
  expect(boss?.mode).toBe('attack');
});
it('keeps the raids of two rivals a day apart, but not in the contracts that came before the war', () => {
  const apart = (state: GameState): number => {
    for (const who of ['kryll', 'hollum', 'grund'] as const) planRaid(state, { who, rock: 0, ships: 1, due: state.tick + 9 * DAY }, []);
    const due = [...state.raid.coming, ...state.belt.journeys].map((raid) => raid.due).sort((a, b) => a - b);
    return Math.min(...due.slice(1).map((tick, n) => tick - (due[n] ?? 0)));
  };
  expect(apart(dry())).toBeGreaterThanOrEqual(DAY);
  expect(apart(newGame('4', 4))).toBe(0);
});

describe('two rocks of ours', () => {
  /** A second home, with ships that have gone there. */
  const second = (): { readonly state: GameState; readonly there: Colony } => {
    const state = dry(), rock = state.belt.map.find(({ owner, look }) => owner === null && look !== 'map-wreck');
    if (rock === undefined) throw new Error('No free rock');
    if (state.fleet.contempt !== null) state.fleet.contempt.next = null;
    const there = newColony(rock.id, 'us', siteOf(state, rock), 4, 5000);
    addColony(state, there);
    put(state, there, 'solar', 0);
    apply(state, { type: 'sendFleet', from: 0, to: rock.id });
    until(state, (events) => events.some(({ type }) => type === 'fleetHome'), 60 * DAY);
    return { state, there };
  };
  it('are each defended by the ships that are there', () => {
    const { state, there } = second(), [anvil] = state.rocks, ours = (colony: Colony): number => colony.ships.filter(({ side }) => side === 'us').length;
    expect(craftAt(state, there.rock)).toHaveLength(1);
    launch(state, there, { who: 'kryll', ships: 1, volleys: 1 }, []);
    launch(state, anvil, { who: 'kryll', ships: 1, volleys: 1 }, []);
    expect([ours(there), ours(anvil)]).toEqual([1, 0]);
    // The hauler only calls at Anvil, and only a battle there keeps it away.
    anvil.ships = [];
    step(state);
    expect(state.fleet.away).toBeNull();
  });
  it('send their ships home when one of them is lost', () => {
    const { state, there } = second();
    there.buildings = [];
    until(state, () => craftAt(state, 0).length === 1, 60 * DAY);
    expect(craftAt(state, 0)).toHaveLength(1);
  });
  /** The same, with a fleet that still has to get there. */
  const underway = (seed: number): { readonly state: GameState; readonly there: Colony } => {
    const state = newGame('5a', seed), rock = state.belt.map.find(({ owner, look }) => owner === null && look !== 'map-wreck');
    if (rock === undefined) throw new Error('No free rock');
    if (state.fleet.contempt !== null) state.fleet.contempt.next = null;
    const there = newColony(rock.id, 'us', siteOf(state, rock), 4, 5000);
    addColony(state, there);
    apply(state, { type: 'sendFleet', from: 0, to: rock.id });
    return { state, there };
  };
  it.each([4, 138])('turn a fleet round when the rock it flies to is lost on the way (seed %i)', (seed) => {
    const { state, there } = underway(seed);
    step(state);
    there.buildings = [];
    const events = until(state, () => craftAt(state, 0).length === 1, 60 * DAY);
    expect(events).toContainEqual({ type: 'fleetTurned', rock: there.rock });
    expect(craftAt(state, 0)).toHaveLength(1);
    expect(sailors(state, 0)).toHaveLength(1);
  });
  it('bring a fleet to Anvil when the rock that it left is lost while it fights, or is called back', () => {
    for (const recall of [false, true]) {
      const { state, there } = second(), target = theirs(state).rock;
      apply(state, { type: 'sendFleet', from: there.rock, to: target });
      there.buildings = [];
      until(state, (events) => events.some(({ type }) => type === 'raid'), 60 * DAY);
      if (recall) apply(state, { type: 'withdraw', rock: target });
      else theirs(state).ships = theirs(state).ships.filter(({ side }) => side === 'us');
      until(state, () => state.fleet.ships.every(({ at }) => at === 0), 90 * DAY);
      expect(craftAt(state, 0)).toHaveLength(1);
    }
  });
  it('bring Late Fee to Anvil when the rock that it scouts from is lost', () => {
    const { state, there } = second(), dark = state.belt.map.find(({ seen }) => !seen)?.id ?? 0;
    apply(state, { type: 'scout', rock: there.rock, to: dark });
    expect(craftAt(state, there.rock)).toEqual([]);
    // Once on its way back, too.
    until(state, (events) => events.some(({ type }) => type === 'lit'), 60 * DAY);
    there.buildings = [];
    until(state, () => craftAt(state, 0).length === 1, 90 * DAY);
    expect(craftAt(state, 0)).toHaveLength(1);
  });
  it('do not leave in the middle of a raid that they have fought in, or their racks would be full again', () => {
    const state = dry(), [craft] = craftAt(state, 0);
    if (craft === undefined) throw new Error('No ship');
    craft.flown = true;
    expect(stuck(state, 0, theirs(state).rock)).toBe('No ship is ready to go');
    // A trip to look at a rock would do the same.
    if (craft.name === FLAGSHIP) expect(lateFeeStays(state, 0)).toBe('Late Fee stays until the raid is over');
    step(state);
    expect(lateFeeStays(state, 0)).toBeNull();
    expect(stuck(state, 0, theirs(state).rock)).toBeNull();
  });
  it('do not have Late Fee in the fleet while it is out scouting', () => {
    const state = dry(), dark = state.belt.map.find(({ seen }) => !seen)?.id ?? 0;
    apply(state, { type: 'scout', rock: 0, to: dark });
    expect(sailors(state, 0)).toEqual([]);
    expect(stuck(state, 0, theirs(state).rock)).toBe('No ship is ready to go');
    until(state, () => craftAt(state, 0).length === 1, 60 * DAY);
    apply(state, { type: 'sendFleet', from: 0, to: theirs(state).rock });
    expect(scoutTrip(state, 0, state.belt.map.find(({ seen }) => !seen)?.id ?? 0).trouble).toBe('Late Fee is with the fleet');
  });
});

it('has a berth for a present, or turns it down', () => {
  const state = dry(), present = { type: 'effect', rock: 0, effect: { ship: 'fighter' } } as const;
  for (let n = 0; n < 8; n += 1) apply(state, present);
  expect(state.fleet.ships).toHaveLength(6);
});

describe('a battle', () => {
  it('goes nose first and never jumps', () => {
    const state = dry(), [anvil] = state.rocks;
    launch(state, anvil, { who: 'kryll', ships: 6, volleys: 3 }, []);
    let was = new Map<number, Ship>();
    for (let n = 0; n < 1500; n += 1) {
      step(state);
      for (const ship of anvil.ships) {
        const old = was.get(ship.id);
        if (old === undefined) continue;
        expect((ship.x - old.x) ** 2 + (ship.y - old.y) ** 2).toBeLessThan(9 ** 2);
        expect(Math.abs(ship.heading - old.heading)).toBeLessThan(0.14);
      }
      was = new Map(anvil.ships.map((ship) => [ship.id, { ...ship }]));
    }
  });
  it('lets a shield part soak up hits before the hull feels one', () => {
    const state = dry(), [anvil] = state.rocks, ship = newWarship(state, 'us', 'fighter', HERE, { parts: ['shield'] });
    anvil.ships.push(ship);
    harm(state, anvil, ship, SHIELD_PART.takes, HERE, []);
    expect([ship.hp, ship.shield]).toEqual([ship.most, 0]);
    harm(state, anvil, ship, 5, HERE, []);
    expect(ship.hp).toBe(ship.most - 5);
  });
  it('looses every rack once, when told, and each missile finds somebody', () => {
    const state = dry(), [anvil] = state.rocks;
    anvil.ships.push(newWarship(state, 'us', 'fighter', HERE, { parts: ['rack'] }), newWarship(state, 'kryll', 'raider', { x: 90, y: -200, heading: 2 }));
    apply(state, { type: 'fireRacks', rock: 0 });
    expect(anvil.rockets).toHaveLength(RACK.missiles);
    apply(state, { type: 'fireRacks', rock: 0 });
    expect(anvil.rockets).toHaveLength(RACK.missiles);
    expect(until(state, () => anvil.rockets.length === 0).filter(({ type }) => type === 'rocketHit')).toHaveLength(RACK.missiles);
  });
  it('looses them all at the ship that was marked, or else at the gunship, however many others are nearer', () => {
    for (const marked of [true, false]) {
      const state = dry(), [anvil] = state.rocks, raiders = [30, 60, 90, 120].map((x) => newWarship(state, 'kryll', 'raider', { x, y: -150, heading: 2 })), far = raiders[3];
      anvil.ships.push(newWarship(state, 'us', 'fighter', HERE, { parts: ['rack'] }), ...raiders);
      bringContempt(state, anvil);
      const gunship = anvil.ships.find(({ hull }) => hull === 'contempt');
      if (gunship === undefined || far === undefined) throw new Error('Nobody came');
      gunship.y = -300;
      if (marked) anvil.focus = far.id;
      apply(state, { type: 'fireRacks', rock: 0 });
      expect(anvil.rockets.map(({ foe }) => foe)).toEqual(new Array(RACK.missiles).fill(marked ? far.id : gunship.id));
    }
  });
  it('looses them twice, from ships that break sooner, for whoever flies a glass cannon', () => {
    const state = newGame('5a', 4, { ...PLAIN, blueprints: ['glass'] }), [anvil] = state.rocks, ship = newWarship(state, 'us', 'fighter', HERE, { parts: ['rack'] });
    expect(ship.most).toBe(newWarship(dry(), 'us', 'fighter', HERE, {}).most / 2);
    expect(partDoes(state, 'rack')).toContain('twice');
    anvil.ships.push(ship, newWarship(state, 'grund', 'raider', { x: 90, y: -200, heading: 2 }));
    for (let n = 0; n < 3; n += 1) apply(state, { type: 'fireRacks', rock: 0 });
    expect(anvil.rockets).toHaveLength(2 * RACK.missiles);
  });
  it('leaves something in the hold of whoever is shot down, for those with the rights to it', () => {
    for (const [blueprints, crates] of [[[], 0], [['salvage'], 3]] as const) {
      const state = newGame('5a', 4, { ...PLAIN, blueprints }), [anvil] = state.rocks, before = stored(anvil), raider = newWarship(state, 'kryll', 'raider', HERE, {});
      harm(state, anvil, raider, 99, HERE, []);
      expect(stored(anvil) - before).toBe(crates);
      harm(state, anvil, newWarship(state, 'us', 'scout', HERE, {}), 99, HERE, []);
      expect(stored(anvil) - before).toBe(crates);
    }
  });
  it('is left by our ships when they are told to withdraw', () => {
    const state = dry(), [anvil] = state.rocks;
    launch(state, anvil, { who: 'kryll', ships: 2, volleys: 3 }, []);
    for (let n = 0; n < 60; n += 1) step(state);
    apply(state, { type: 'withdraw', rock: 0 });
    until(state, () => !anvil.ships.some(({ side }) => side === 'us'), 600);
    expect(anvil.ships.every((ship) => isEnemy(anvil, ship))).toBe(true);
  });
});

describe('Contempt of Court', () => {
  it('lights its lamps well before every broadside, then opens its vents, which is when it can be hurt', () => {
    const state = dry(), [anvil] = state.rocks;
    bringContempt(state, anvil);
    const boss = first(anvil);
    until(state, (events) => events.some(({ type }) => type === 'marked'));
    let ticks = 0;
    until(state, (events) => { ticks += 1; return events.some((event) => event.type === 'fired' && event.side === 'kryll'); });
    expect(ticks).toBeGreaterThanOrEqual(BROADSIDE.warns);
    const shut = boss.hp;
    harm(state, anvil, boss, 4, HERE, []);
    const taken = shut - boss.hp;
    until(state, (events) => events.some(({ type }) => type === 'vented'));
    const open = boss.hp;
    harm(state, anvil, boss, 4, HERE, []);
    expect(open - boss.hp).toBeGreaterThan(taken * 8);
  });
  it('fires every broadside forwards, and at nothing inside its muzzles', () => {
    let shots = 0;
    for (let seed = 1; seed <= 12; seed += 1) {
      const state = newGame('5a', seed), [anvil] = state.rocks;
      state.credits = 9000;
      for (let n = 0; n < 5; n += 1) { apply(state, { type: 'buildShip', rock: 0, hull: 'fighter', parts: ['gun'] }); put(state, anvil, 'solar', [1, 8, 20, 27, 33][n] ?? 0); }
      for (const craft of state.fleet.ships) craft.ready = 0;
      bringContempt(state, anvil);
      scramble(state, anvil);
      for (let n = 0; n < 1200 && state.result === null; n += 1) {
        step(state);
        const boss = anvil.ships.find(({ hull }) => hull === 'contempt');
        for (const { kind, from, to, age } of anvil.shots) if (kind === 'slug' && age === 1 && boss !== undefined) { shots += 1; expect(Math.abs(turnBetween(boss.heading, headingOf((to.y - from.y) / 0.625, to.x - from.x)))).toBeLessThan(0.6); }
      }
    }
    expect(shots).toBeGreaterThan(100);
  });
  it('holds its fire until its nose has come round', () => {
    const state = dry(), [anvil] = state.rocks;
    bringContempt(state, anvil);
    const boss = first(anvil);
    until(state, (events) => events.some(({ type }) => type === 'marked'));
    until(state, () => { boss.x = 0; boss.y = -250; if (boss.charge > 40) boss.heading = -Math.PI / 2; return boss.charge <= 40; });
    let held = 0;
    until(state, (events) => { held += 1; return events.some(({ type }) => type === 'broadside' || type === 'vented'); });
    expect(held).toBeGreaterThan(40);
    const mark = ground(boss.target ?? 0);
    expect(Math.abs(turnBetween(boss.heading, headingOf(mark.y - 14 / 0.625 + ALTITUDE / 0.625 - boss.y, mark.x - boss.x)))).toBeLessThan(0.2);
  });
  it('is only ever in one place', () => {
    const state = dry(), [anvil] = state.rocks, home = theirs(state), there = (): number => state.rocks.flatMap(({ ships }) => ships).filter(({ hull }) => hull === 'contempt').length;
    bringContempt(state, anvil);
    const boss = first(anvil);
    boss.mode = 'leave';
    if (state.fleet.contempt !== null) state.fleet.contempt.next = state.tick + 9999;
    bringContempt(state, home);
    expect(there()).toBe(1);
    anvil.ships = [];
    bringContempt(state, home);
    expect(there()).toBe(1);
  });
  it('is flown round, and never over, and so is every other big ship', () => {
    let close = 0, pairs = 0;
    for (let seed = 1; seed <= 8; seed += 1) {
      const state = newGame('5a', seed), [anvil] = state.rocks;
      state.credits = 90_000;
      for (const hull of ['bastion', 'bastion', 'fighter', 'fighter', 'scout'] as const) apply(state, { type: 'buildShip', rock: 0, hull, parts: ['gun'] });
      for (const cell of [1, 8, 20, 27, 33]) put(state, anvil, 'solar', cell);
      for (const craft of state.fleet.ships) craft.ready = 0;
      bringContempt(state, anvil);
      scramble(state, anvil);
      for (let n = 0; n < 1200 && state.result === null; n += 1) {
        step(state);
        const up = anvil.ships.filter(({ mode, y }) => mode !== 'leave' && mode !== 'dying' && y > -430 && y < 230);
        for (const a of up) for (const b of up) {
          const room = a.id < b.id ? berthOf(a, b) : null;
          if (room === null) continue;
          pairs += 1;
          if (apart(a, b) < room * 0.85) close += 1;
        }
      }
    }
    expect(pairs).toBeGreaterThan(10_000);
    expect(close / pairs).toBeLessThan(0.01);
  });
  it('goes home at the end of each act, and falls apart at the end of the last', () => {
    const state = dry(), [anvil] = state.rocks;
    bringContempt(state, anvil);
    const boss = first(anvil);
    boss.hp = boss.most * 0.6;
    expect(until(state, (events) => events.some(({ type }) => type === 'dented'), 5).some(({ type }) => type === 'dented')).toBe(true);
    expect([boss.mode, state.fleet.contempt?.act]).toEqual(['leave', 1]);
    until(state, () => anvil.ships.every(({ hull }) => hull !== 'contempt'));
    if (state.fleet.contempt !== null) Object.assign(state.fleet.contempt, { act: 2, hp: 1 });
    bringContempt(state, anvil);
    const last = anvil.ships.find(({ hull }) => hull === 'contempt');
    if (last !== undefined) harm(state, anvil, last, 50, HERE, []);
    expect(until(state, (events) => events.some(({ type }) => type === 'sunk'), 200)).toContainEqual(expect.objectContaining({ type: 'sunk', rock: 0, ship: 'Contempt of Court' }));
    expect(state.result).toBe('won');
  });
});

describe('a barrage', () => {
  const armed = (): GameState => {
    const state = newGame('5b', 4), [anvil] = state.rocks;
    put(state, anvil, 'silo', 0);
    put(state, anvil, 'solar', 1);
    put(state, anvil, 'solar', 2);
    state.credits = 5000;
    // By now the great shield has worn off.
    state.barrage.sent = 9;
    step(state);
    return state;
  };
  it('does not fire what stood in a silo that was taken down while the game stood still', () => {
    const state = armed(), annex = theirs(state), [anvil] = state.rocks;
    put(state, anvil, 'silo', 3);
    state.barrage.stock.blast = 2 * state.rules.siloHolds;
    apply(state, { type: 'scrap', rock: 0, cell: 3 });
    apply(state, { type: 'barrage', rock: annex.rock, from: ground(0), to: ground(4), use: ['blast'] });
    expect(state.barrage.salvos.at(-1)?.size).toBe(state.rules.siloHolds);
  });
  it('leaves the ground of the Annex whole, so that it can always be six buildings again, silos first', () => {
    const state = armed(), annex = theirs(state), { plan } = state.barrage, silo = plan.find(({ kind }) => kind === 'silo')?.cell ?? 0, craters = annex.site.craters.length;
    annex.buildings = [];
    state.barrage.stock.blast = 6;
    apply(state, { type: 'barrage', rock: annex.rock, from: ground(silo), to: ground(silo), use: ['blast'] });
    until(state, (events) => events.some(({ type }) => type === 'salvoOver'));
    expect(annex.site.craters).toHaveLength(craters);
    annex.buildings = [];
    const sent = state.barrage.sent, day = firesOn(state);
    until(state, () => annex.buildings.length > 0, 5 * DAY);
    expect(annex.buildings.map(({ kind }) => kind)).toEqual(['silo']);
    state.barrage.next = 0;
    until(state, () => state.barrage.sent > sent, 5 * DAY);
    expect(state.barrage.sent).toBe(sent + 1);
    expect(day).toBeGreaterThanOrEqual(dayOf(state) - 1);
    until(state, () => annex.buildings.length >= 6, 30 * DAY);
    expect(annex.buildings.length).toBeGreaterThanOrEqual(6);
  });
  it('loads what there is room for, and nothing more', () => {
    const state = armed();
    expect(siloRoom(state)).toBe(6);
    apply(state, { type: 'loadSilo', add: ['blast', 'blast', 'blast', 'blast', 'blast', 'blast', 'blast'] });
    expect(loadedNow(state)).toBe(0);
    apply(state, { type: 'loadSilo', add: ['blast', 'scatter', 'decoy'] });
    expect([loadedNow(state), state.credits]).toEqual([3, 5000 - 60 - 50 - 20]);
  });
  it('falls evenly along the line, decoys first, on the cells the preview showed', () => {
    const state = armed(), target = theirs(state), from = ground(6), to = ground(11);
    target.buildings = target.buildings.filter(({ kind }) => kind !== 'turret' && kind !== 'shield');
    state.barrage.stock = { blast: 3, scatter: 0, burner: 0, breaker: 0, decoy: 1 };
    const shots = fallOf(state.barrage.stock, ['blast', 'decoy'], from, to), { flat } = foresee(state, target.rock, shots);
    expect(shots.map(({ warhead }) => warhead)).toEqual(['decoy', 'blast', 'blast', 'blast']);
    expect([shots[1]?.cell, shots[3]?.cell]).toEqual([6, 11]);
    apply(state, { type: 'barrage', rock: target.rock, from, to, use: ['blast', 'decoy'] });
    const seen = until(state, (events) => events.some(({ type }) => type === 'salvoOver')), landed = seen.flatMap((event) => (event.type === 'landed' ? [event.cell] : []));
    expect(state.tick).toBeGreaterThan(OUR_DAYS * DAY);
    expect(landed.sort()).toEqual(shots.map(({ cell }) => cell).sort());
    expect(state.barrage.last).toMatchObject({ size: 4, down: 0, flat });
  });
  it('leaves the truce alone when the target is the Annex, and says why it cannot be fired', () => {
    const state = armed(), target = theirs(state);
    state.relations.truce.kryll = 0;
    expect(grounded(state, target.rock)).toBe('The silos are empty');
    apply(state, { type: 'loadSilo', add: ['blast'] });
    expect(grounded(state, target.rock)).toBeNull();
    apply(state, { type: 'barrage', rock: target.rock, from: ground(3), to: ground(9), use: ['blast'] });
    expect(state.relations.truce.kryll).toBe(0);
  });
  it('is always seen coming when it is theirs, for the whole warning', () => {
    const state = armed();
    state.barrage.sent = 0;
    const seen = until(state, (events) => events.some((event) => event.type === 'launched' && event.side === 'kryll')), left = state.tick;
    expect(seen.some(({ type }) => type === 'landed')).toBe(false);
    until(state, (events) => events.some(({ type }) => type === 'landed' || type === 'missileDown'));
    expect(state.tick - left).toBeGreaterThanOrEqual(warning(state));
  });
  it('says exactly what will happen, for the first barrage and every one after it, if nothing is shot down', () => {
    let hits = 0, saved = 0;
    for (let seed = 1; seed <= 12; seed += 1) {
      const state = newGame('5b', seed), rng = createRng(seed), pick = (most: number): number => Math.floor(rng.next() * most), { rock } = theirs(state), [anvil] = state.rocks;
      state.barrage.sent = pick(5) + 1;
      for (let round = 0; round < 5; round += 1) {
        // Their answers would end the test, so our side is always as good as new.
        anvil.buildings = anvil.buildings.filter(({ kind }) => kind === 'command');
        for (const b of anvil.buildings) b.hurt = false;
        anvil.people = 4;
        anvil.missiles = [];
        state.barrage.best = 0;
        state.result = null;
        put(state, anvil, 'silo', 0);
        step(state);
        state.barrage.stock = { blast: pick(9), scatter: pick(9), burner: pick(4), breaker: pick(3), decoy: pick(8) };
        const from = ground(pick(CELLS)), to = ground(pick(CELLS)), words = foresee(state, rock, fallOf(state.barrage.stock, WARHEADS, from, to));
        apply(state, { type: 'barrage', rock, from, to, use: WARHEADS });
        const { id } = state.barrage.salvos.at(-1) ?? { id: 0 };
        const over = until(state, (events) => { state.result = null; for (const colony of state.rocks) for (const missile of colony.missiles) if (missile.side === 'us') missile.hp = Infinity; return events.some((event) => event.type === 'salvoOver' && event.salvo.id === id); });
        const real = over.flatMap((event) => (event.type === 'salvoOver' && event.salvo.id === id ? [event.salvo] : []))[0];
        expect(real).toMatchObject(words);
        hits += words.flat.length + words.hurt.length;
        saved += words.soaked;
        for (let n = pick(600); n > 0; n -= 1) step(state);
      }
    }
    expect(Math.min(hits, saved)).toBeGreaterThan(20);
  }, 60_000);
  it('does no more than was promised when the Annex shoots, with a missile catcher too', () => {
    let down = 0;
    // One in thousands can do one more: with fewer missiles before it, a scatter finds more still standing beside it.
    for (let seed = 1; seed <= 25; seed += 1) {
      const state = newGame('5b', seed), rng = createRng(seed), pick = (most: number): number => Math.floor(rng.next() * most), annex = theirs(state), [anvil] = state.rocks;
      expect(annex.buildings.filter(({ kind }) => kind === 'catcher')).toHaveLength(1);
      state.barrage.sent = pick(5) + 1;
      put(state, anvil, 'silo', 0);
      put(state, anvil, 'solar', 1);
      step(state);
      state.barrage.stock = { blast: pick(9), scatter: pick(9), burner: pick(4), breaker: pick(3), decoy: pick(8) };
      const from = ground(pick(CELLS)), to = ground(pick(CELLS)), words = foresee(state, annex.rock, fallOf(state.barrage.stock, WARHEADS, from, to));
      apply(state, { type: 'barrage', rock: annex.rock, from, to, use: WARHEADS });
      const { id } = state.barrage.salvos.at(-1) ?? { id: 0 };
      const real = until(state, (events) => { state.result = null; return events.some((event) => event.type === 'salvoOver' && event.salvo.id === id); }).flatMap((event) => (event.type === 'salvoOver' && event.salvo.id === id ? [event.salvo] : []))[0];
      expect(real?.flat.length).toBeLessThanOrEqual(words.flat.length);
      down += real?.down ?? 0;
    }
    expect(down).toBeGreaterThan(20);
  }, 60_000);
  it('counts only what it did itself, and only its own missiles, when two are over one rock', () => {
    const state = armed(), { rock, buildings } = theirs(state), [far] = buildings;
    if (far !== undefined) far.hurt = true;
    const fire = (cell: number): void => { state.barrage.stock.blast = 2; apply(state, { type: 'barrage', rock, from: ground(cell), to: ground(cell), use: ['blast'] }); };
    fire(6);
    for (let n = 0; n < 8; n += 1) step(state);
    fire(7);
    const [one, two] = state.barrage.salvos.map(({ id }) => id), sky = theirs(state);
    const over = until(state, () => {
      // One of the second is shot down in the very tick that one of the first lands.
      if (sky.missiles.some(({ salvo, age, life }) => salvo === one && age === life - 1) && sky.missiles.filter(({ salvo }) => salvo === two).length === 2) sky.missiles = sky.missiles.filter(({ salvo }, n, all) => salvo !== two || all.findIndex((other) => other.salvo === two) !== n);
      return state.barrage.salvos.every(({ side }) => side !== 'us');
    }).flatMap((event) => (event.type === 'salvoOver' && event.salvo.side === 'us' ? [event.salvo] : []));
    expect(over).toHaveLength(2);
    expect(over.find(({ id }) => id === two)?.down).toBeGreaterThanOrEqual(1);
    for (const salvo of over) { expect(salvo.size - salvo.down).toBeGreaterThanOrEqual(0); expect(salvo.hurt).not.toContain(far?.cell); expect(salvo.left).toBe(0); }
  });
  it('gets nowhere before the Annex has fired, and is stopped by its great shield less each time after that', () => {
    const state = armed(), { rock } = theirs(state), stops = [0, 1, 2, 3, 4, 9].map((sent) => { state.barrage.sent = sent; return greatShield(state, rock); });
    expect(stops).toEqual([Infinity, 12, 6, 3, 0, 0]);
    state.barrage.sent = 0;
    state.barrage.stock.blast = 6;
    expect(grounded(state, rock)).toBe('Nothing gets in until they fire');
    apply(state, { type: 'barrage', rock, from: ground(3), to: ground(9), use: ['blast'] });
    expect([state.barrage.salvos, state.barrage.stock.blast]).toEqual([[], 6]);
    state.barrage.sent = 2;
    expect(foresee(state, rock, fallOf(state.barrage.stock, WARHEADS, ground(3), ground(9)))).toEqual({ flat: [], hurt: [], soaked: 6 });
  });
  it('leaves whoever has lost everything a way back', () => {
    const state = newGame('5b', 4), [anvil] = state.rocks;
    state.credits = 0;
    until(state, (events) => events.some((event) => event.type === 'salvoOver'), 40 * DAY);
    expect(state.credits).toBeGreaterThanOrEqual(DANGER_MONEY);
    until(state, () => false, 100 * DAY);
    expect(anvil.buildings.map(({ kind }) => kind)).toEqual(['command']);
  });
  it('never takes our command centre with what flies off the building beside it', () => {
    const state = armed(), [anvil] = state.rocks, command = anvil.buildings.find(({ kind }) => kind === 'command');
    if (command === undefined) throw new Error('No command centre');
    const beside = command.cell + 1;
    anvil.buildings = [command];
    put(state, anvil, 'solar', beside);
    state.barrage.sent = 0;
    until(state, () => anvil.missiles.length > 0, 20_000);
    command.hurt = true;
    for (const missile of anvil.missiles) Object.assign(missile, { warhead: 'scatter', target: beside, hp: Infinity });
    const seen = until(state, () => anvil.missiles.length === 0);
    expect(seen.some((event) => event.type === 'hit' || event.type === 'destroyed')).toBe(true);
    expect(anvil.buildings).toContain(command);
  });
  it('sets fires that jump to the building beside them, until they are mended', () => {
    const state = armed(), [anvil] = state.rocks, hurt = anvil.buildings.find(({ cell }) => cell === 1);
    if (hurt !== undefined) hurt.hurt = true;
    state.barrage.fires.push({ rock: 0, cell: 1, next: state.tick + 5 });
    expect(until(state, (events) => events.some(({ type }) => type === 'spread'), 10).some(({ type }) => type === 'spread')).toBe(true);
    for (const b of anvil.buildings) b.hurt = false;
    step(state);
    expect(state.barrage.fires).toEqual([]);
  });
});
