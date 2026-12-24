import { describe, expect, it } from 'vitest';
import { CELLS, COMMAND_CELL, distance, goodCorners } from './board';
import { addColony, beltRock, daysTo, siteOf } from './belt';
import { BUILD_TICKS, DAY, ORES, type Kind } from './content';
import { CONTRACTS, type ContractId } from './contracts';
import { newShip } from './hulls';
import { inSight, sendOff, whereIs } from './journeys';
import { newGame } from './newGame';
import { launch, nextRaid, planRaid, strike, targetsOver } from './raid';
import { atPeace, changeTrust, provoke } from './relations';
import { newRival } from './rival';
import { PLAIN } from './rules';
import { colonyAt, newBuilding, newColony, type Colony, type GameState } from './state';
import { step } from './step';
import type { GameEvent } from './systems';

const MAPPED = (Object.keys(CONTRACTS) as ContractId[]).filter((id) => CONTRACTS[id].belt !== undefined);
function run(state: GameState, ticks: number): GameEvent[] {
  const events: GameEvent[] = [];
  for (let n = 0; n < ticks; n += 1) events.push(...step(state));
  return events;
}
const rivalIn = (state: GameState): Colony => {
  const found = state.rocks.find((colony) => colony.owner !== 'us');
  if (found === undefined) throw new Error('No rival here');
  return found;
};
function put(state: GameState, colony: Colony, kind: Kind, cell: number): void { colony.buildings.push(newBuilding((state.nextId += 1) - 1, kind, cell, BUILD_TICKS)); }

describe('the map', () => {
  it('is not there in the first two contracts, and takes no random number from any', () => {
    for (const id of ['1', '2'] as const) expect(newGame(id, 5).belt.map).toEqual([]);
    expect(newGame('4', 5).rng).toBe(newGame('2', 5).rng);
  });
  it('has room for a finger between its rocks, every ore on some free rock, and ice on one', () => {
    for (const id of MAPPED) for (let seed = 0; seed < 60; seed += 1) {
      const { belt: { map } } = newGame(id, seed), free = map.filter((rock) => rock.owner === null);
      expect(map.filter((rock) => rock.look !== 'map-wreck')).toHaveLength(CONTRACTS[id].belt?.rocks ?? 0);
      expect(map[0]).toMatchObject({ id: 0, name: 'Anvil', owner: 'us' });
      expect(new Set(map.map((rock) => rock.name)).size).toBe(map.length);
      for (const a of map) {
        expect(a.x >= 0 && a.x <= 100 && a.y >= 0 && a.y <= 140).toBe(true);
        for (const b of map) if (a !== b) expect(distance(a, b)).toBeGreaterThan(14);
      }
      expect(new Set(free.flatMap((rock) => rock.rich))).toEqual(new Set(ORES));
      expect(free.some((rock) => rock.ice)).toBe(true);
    }
  });
  it('gives each rock the ground it promises, the same every time', () => {
    const state = newGame('3a', 8);
    for (const rock of state.belt.map.slice(1)) {
      const site = siteOf(state, rock);
      expect(siteOf(state, rock)).toEqual(site);
      expect(site.seams.includes('ice')).toBe(rock.ice);
      for (const ore of rock.rich) expect(site.seams.filter((seam) => seam === ore).length).toBeGreaterThanOrEqual(3);
      expect(goodCorners(site.seams).length).toBeGreaterThanOrEqual(3);
    }
  });
  it('knows how long a way is, and who has settled where', () => {
    const state = newGame('3a', 8), free = state.belt.map.find((rock) => rock.owner === null);
    if (free === undefined) throw new Error('No free rock');
    expect(daysTo(state, 0, free.id, 10)).toBeCloseTo(distance(state.belt.map[0] ?? free, free) / 10);
    expect(daysTo(state, 0, 99, 10)).toBe(Infinity);
    addColony(state, newColony(free.id, 'us', siteOf(state, free), 4, state.nextId));
    expect(beltRock(state, free.id)).toMatchObject({ owner: 'us', seen: true });
    expect(colonyAt(state, free.id)?.people).toBe(4);
  });
});

describe('journeys', () => {
  it('cross the map in a straight line, and arrive once, on their day', () => {
    const state = newGame('3a', 8), events: GameEvent[] = [], to = 2;
    const sent = sendOff(state, { kind: 'settlers', side: 'us', from: 0, to, due: 3 * DAY, load: { people: 4, kit: true, struck: false } }, events);
    expect(events).toEqual([{ type: 'setOff', journey: sent }]);
    expect(whereIs(state, sent)).toMatchObject({ x: beltRock(state, 0)?.x, y: beltRock(state, 0)?.y });
    expect(run(state, 3 * DAY - 1).filter((event) => event.type === 'arrived')).toEqual([]);
    expect(step(state)).toContainEqual({ type: 'arrived', journey: sent });
    expect(whereIs(state, sent)).toMatchObject({ x: beltRock(state, to)?.x, y: beltRock(state, to)?.y });
    expect(state.belt.journeys).toEqual([]);
  });
  it('of others are seen only near what we know', () => {
    const state = newGame('4', 8), dark = state.belt.map.filter((rock) => !rock.seen);
    const [from, to] = dark.map((rock) => rock.id);
    if (from === undefined || to === undefined) throw new Error('Too few dark rocks');
    expect(inSight(state, sendOff(state, { kind: 'scout', side: 'hollum', from, to, due: 99, load: {} }, []))).toBe(false);
    expect(inSight(state, sendOff(state, { kind: 'scout', side: 'hollum', from, to: 0, due: 99, load: {} }, []))).toBe(true);
  });
});

describe('rivals', () => {
  it('stand on rocks of their own, better built the stronger they are', () => {
    const state = newGame('4', 8), rock = rivalIn(state).rock;
    const sizes = [1, 2, 3, 4, 5].map((strength) => newRival(state, rock, 'grund', strength).buildings.length);
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    expect(new Set(sizes).size).toBe(5);
    const strong = newRival(state, rock, 'grund', 5);
    expect(new Set(strong.buildings.map((b) => b.cell)).size).toBe(strong.buildings.length);
    expect(strong.buildings.filter((b) => b.kind === 'turret')).toHaveLength(5);
  });
  it('mend what is damaged slowly, and only while they have a command centre', () => {
    const state = newGame('4', 8), rival = rivalIn(state), hurt = (): number => rival.buildings.filter((b) => b.hurt).length;
    for (const b of rival.buildings.slice(1, 4)) b.hurt = true;
    run(state, DAY * 10);
    expect(hurt()).toBe(1);
    rival.buildings.shift();
    run(state, DAY * 10);
    expect(hurt()).toBe(1);
  });
  it('fight back with their turrets, and are broken when their command falls', () => {
    const state = newGame('5a', 8), rival = rivalIn(state);
    launch(state, rival, { who: 'us', ships: 3, volleys: 3 }, []);
    expect(rival.ships.map((ship) => ship.side)).toEqual(['us', 'us', 'us']);
    const events = run(state, DAY * 4);
    expect(events.some((event) => event.type === 'fired' && event.side === 'kryll' && event.rock === rival.rock)).toBe(true);
    expect(events.some((event) => event.type === 'hit' && event.rock === rival.rock)).toBe(true);
    state.raid.coming.push({ who: 'grund', rock: rival.rock, ships: 1, volleys: 1, due: 0 });
    rival.buildings = [newBuilding(1, 'command', COMMAND_CELL, BUILD_TICKS)];
    rival.buildings.forEach((b) => { b.hurt = true; });
    const fallen: GameEvent[] = [];
    for (let n = 0; n < DAY * 4 && state.relations.broken.length === 0; n += 1) fallen.push(...step(state));
    expect(fallen).toContainEqual({ type: 'fallen', rock: rival.rock, owner: 'kryll' });
    expect(state.relations.broken).toEqual(['kryll']);
    expect(state.result).toBeNull();
  });
});

describe('trust', () => {
  it('stays between nothing and five, and tells how far it moved', () => {
    const state = newGame('4', 8), events: GameEvent[] = [];
    changeTrust(state, 'hollum', 9, events);
    changeTrust(state, 'hollum', 1, events);
    changeTrust(state, 'hollum', -9, events);
    expect(events).toEqual([{ type: 'trust', who: 'hollum', n: 3 }, { type: 'trust', who: 'hollum', n: -5 }]);
  });
  it('comes back half as fast after a grudge', () => {
    const state = newGame('4', 8), { trust } = state.relations, seen: number[] = [];
    changeTrust(state, 'grund', -2, [], { grudge: true });
    for (let n = 0; n < 5; n += 1) { changeTrust(state, 'grund', 1, []); seen.push(trust.grund); }
    expect(seen).toEqual([0, 1, 1, 2, 3]);
  });
  it('is lost with everybody by breaking a truce, and not by fighting without one', () => {
    const state = newGame('4', 8), events: GameEvent[] = [];
    provoke(state, 'grund', events);
    expect(events).toEqual([]);
    state.relations.truce.grund = 0;
    expect(atPeace(state, 'grund')).toBe(true);
    provoke(state, 'grund', events);
    expect(state.relations.trust).toEqual({ kryll: 0, hollum: 1, grund: 0 });
    expect(events[0]).toEqual({ type: 'truceBroken', who: 'grund' });
    expect(atPeace(state, 'grund')).toBe(false);
  });
});

describe('raids by anyone', () => {
  it.each(['kryll', 'hollum', 'grund', 'helion'] as const)('%s ships cross the map in plain sight before they land', (who) => {
    const state = newGame('4', 8), warning = Math.ceil(state.rules.raidWarningDays * DAY), events: GameEvent[] = [];
    planRaid(state, { who, rock: 0, ships: 2, due: 1 }, events);
    const [journey] = state.belt.journeys;
    if (journey === undefined) throw new Error('Nothing set off');
    expect(journey).toMatchObject({ kind: 'raid', side: who, to: 0, due: warning });
    expect(inSight(state, journey)).toBe(true);
    expect(nextRaid(state)).toBe(warning);
    run(state, warning - 1);
    expect(state.rocks[0].ships).toEqual([]);
    step(state);
    expect(state.rocks[0].ships.map((ship) => ship.side)).toEqual([who, who, 'us']);
    expect(nextRaid(state)).toBeNull();
  });
  it('wait until it is time to set off', () => {
    // Before Vex could send any of their own over a demand.
    const state = newGame('4', 8), due = 14 * DAY;
    planRaid(state, { who: 'kryll', rock: 0, ships: 1, due }, []);
    expect(state.belt.journeys).toEqual([]);
    while (state.belt.journeys.length === 0) step(state);
    expect(due - state.tick).toBe(Math.ceil(state.rules.raidWarningDays * DAY));
  });
});

describe('over a rock', () => {
  it('there is one flagship, however many raids overlap, and it turns back for the next', () => {
    const state = newGame('2', 8), [anvil] = state.rocks, flagships = (): number => anvil.ships.filter((ship) => ship.flagship).length;
    launch(state, anvil, { who: 'kryll', ships: 1, volleys: 1 }, []);
    // One of ours with the same hull is not the flagship.
    anvil.ships.push(newShip(state, 'us', 'scout', { x: 0, y: 0, heading: 0 }));
    launch(state, anvil, { who: 'grund', ships: 2, volleys: 1 }, []);
    expect(flagships()).toBe(1);
    const late = anvil.ships.find((ship) => ship.flagship);
    if (late === undefined) throw new Error('No flagship');
    late.mode = 'leave';
    launch(state, anvil, { who: 'kryll', ships: 1, volleys: 1 }, []);
    expect([flagships(), late.mode]).toEqual([1, 'attack']);
    anvil.ships = anvil.ships.filter((ship) => ship !== late);
    launch(state, anvil, { who: 'kryll', ships: 1, volleys: 1 }, []);
    expect(flagships()).toBe(1);
  });
  it('turrets shoot missiles down as they do ships', () => {
    const state = newGame('2', 8), [anvil] = state.rocks;
    anvil.people = 9;
    for (const cell of [7, 8]) put(state, anvil, cell === 7 ? 'turret' : 'solar', cell);
    anvil.missiles.push({ id: state.nextId, side: 'kryll', warhead: 'blast', target: 7, x: 20, y: 130, heading: 1.5, high: 200, hp: 9, salvo: 0, start: { x: 20, y: 130 }, bend: 0, age: 0, life: 1e6 });
    state.nextId += 1;
    const events = run(state, DAY);
    expect(events.filter((event) => event.type === 'fired').length).toBeGreaterThanOrEqual(3);
    expect(events.filter((event) => event.type === 'missileDown')).toHaveLength(1);
    expect(anvil.missiles).toEqual([]);
  });
  it('a turret reaches everything that has come over its rock, from any corner, and nothing that is still on its way', () => {
    for (const cell of [0, 5, 30, 35]) {
      const state = newGame('2', 8), [anvil] = state.rocks;
      anvil.people = 9;
      anvil.site = { ...anvil.site, craters: [], seams: anvil.site.seams.map(() => null) };
      put(state, anvil, 'turret', cell);
      put(state, anvil, 'solar', 8);
      const ship = newShip(state, 'kryll', 'raider', { x: 0, y: -420, heading: 0 });
      anvil.ships.push(ship);
      const shots = (x: number, y: number): number => {
        let fired = 0;
        for (let n = 0; n < 120; n += 1) { Object.assign(ship, { x, y, hp: 99, mode: 'away', coast: 9 }); fired += step(state).filter((event) => event.type === 'fired' && event.building !== null).length; }
        return fired;
      };
      expect(shots(0, -420)).toBe(0);
      const far = [shots(200, -300), shots(-200, -300), shots(200, 150), shots(-200, 150)];
      expect(Math.min(...far)).toBeGreaterThanOrEqual(3);
      expect(Math.max(...far) - Math.min(...far)).toBeLessThanOrEqual(3);
    }
  });
  it('turrets leave a ship to the rounds that will finish it, and take the next', () => {
    const state = newGame('2', 8), [anvil] = state.rocks;
    anvil.people = 9;
    for (const cell of [6, 7, 9, 10]) put(state, anvil, 'turret', cell);
    for (const cell of [24, 25, 26]) put(state, anvil, 'solar', cell);
    for (const [x, hp] of [[0, 1], [60, 50]] as const) anvil.ships.push({ ...newShip(state, 'kryll', 'raider', { x, y: -150, heading: 0 }), hp });
    const [dying, whole] = anvil.ships.map(({ id }) => id);
    let most = 0;
    const at: (number | undefined)[] = [];
    for (let n = 0; n < 90; n += 1) {
      step(state);
      for (const shot of anvil.shots) if (shot.age === 1) at.push(shot.target);
      most = Math.max(most, anvil.shots.filter(({ target, kind }) => target === dying && kind === 'turret').length);
    }
    expect(most).toBe(1);
    expect(at).toContain(whole);
  });
  it('turrets waste nothing on a wreck, though it is marked', () => {
    const state = newGame('2', 8), [anvil] = state.rocks;
    anvil.people = 9;
    for (const cell of [6, 7]) put(state, anvil, 'turret', cell);
    for (const cell of [24, 25, 26]) put(state, anvil, 'solar', cell);
    anvil.ships.push({ ...newShip(state, 'kryll', 'contempt', { x: 0, y: -150, heading: 0 }), mode: 'dying', hp: 1 }, newShip(state, 'kryll', 'raider', { x: 60, y: -150, heading: 0 }));
    const [wreck, raider] = anvil.ships.map(({ id }) => id);
    anvil.focus = wreck ?? null;
    expect(targetsOver(anvil).map(({ id }) => id)).toEqual([raider]);
  });
  it('a strike stops at a shield, unless it goes through', () => {
    const state = newGame('2', 8), [anvil] = state.rocks, from = { x: 0, y: 0 };
    anvil.people = 9;
    for (const [n, kind] of (['solar', 'solar', 'shield'] as const).entries()) put(state, anvil, kind, n);
    step(state);
    const events: GameEvent[] = [];
    strike(state, anvil, 1, from, events);
    strike(state, anvil, 1, from, events, { pierce: true });
    expect(events.map((event) => event.type)).toEqual(['shielded', 'hit']);
  });
});

it('a game with a map, rivals and journeys plays the same way twice, and through a save', () => {
  const start = (): GameState => {
    const state = newGame('6', 12, { ...PLAIN, blueprints: ['friends'], friend: 'grund' });
    planRaid(state, { who: 'hollum', rock: 0, ships: 3, volleys: 3, due: 6 * DAY }, []);
    return state;
  };
  const a = start();
  let b = start();
  run(a, 12 * DAY);
  run(b, 4 * DAY);
  expect(b.belt.journeys).toHaveLength(1);
  b = JSON.parse(JSON.stringify(b)) as GameState;
  run(b, 8 * DAY);
  expect(b).toEqual(a);
  expect(a.rocks.every((colony) => colony.buildings.every((building) => building.cell < CELLS))).toBe(true);
});
