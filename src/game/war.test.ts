import { describe, expect, it } from 'vitest';
import { fallOf, foresee, grounded, loadedNow, OUR_DAYS, siloRoom } from './barrage';
import { ground, type Point } from './board';
import { BUILD_TICKS, DAY, type Kind } from './content';
import { bringContempt, BROADSIDE } from './contempt';
import { craftAt, FLAGSHIP, MEDALS_FOR, shipCost, stuck } from './fleet';
import { newWarship, RACK, SHIELD_PART } from './hulls';
import { newGame } from './newGame';
import { launch, warning } from './raid';
import { isEnemy, newBuilding, type Colony, type GameState, type Ship } from './state';
import { apply, step } from './step';
import type { GameEvent } from './systems';
import { harm } from './war';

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
    harm(anvil, ship, SHIELD_PART.takes, HERE, []);
    expect([ship.hp, ship.shield]).toEqual([ship.most, 0]);
    harm(anvil, ship, 5, HERE, []);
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
    harm(anvil, boss, 4, HERE, []);
    const taken = shut - boss.hp;
    until(state, (events) => events.some(({ type }) => type === 'vented'));
    const open = boss.hp;
    harm(anvil, boss, 4, HERE, []);
    expect(open - boss.hp).toBe(taken * 8);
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
    if (last !== undefined) harm(anvil, last, 50, HERE, []);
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
    step(state);
    return state;
  };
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
    const shots = fallOf(state.barrage.stock, ['blast', 'decoy'], from, to), { flat } = foresee(state, target, shots);
    expect(shots.map(({ warhead }) => warhead)).toEqual(['decoy', 'blast', 'blast', 'blast']);
    expect([shots[1]?.cell, shots[3]?.cell]).toEqual([6, 11]);
    apply(state, { type: 'barrage', rock: target.rock, from, to, use: ['blast', 'decoy'] });
    const seen = until(state, (events) => events.some(({ type }) => type === 'salvoOver')), landed = seen.flatMap((event) => (event.type === 'landed' ? [event.cell] : []));
    expect(state.tick).toBeGreaterThan(OUR_DAYS * DAY);
    expect(landed.sort()).toEqual(shots.map(({ cell }) => cell).sort());
    expect(state.barrage.last).toMatchObject({ size: 4, down: 0, flattened: flat.length });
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
    const seen = until(state, (events) => events.some((event) => event.type === 'launched' && event.side === 'kryll')), left = state.tick;
    expect(seen.some(({ type }) => type === 'landed')).toBe(false);
    until(state, (events) => events.some(({ type }) => type === 'landed' || type === 'missileDown'));
    expect(state.tick - left).toBeGreaterThanOrEqual(warning(state));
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
