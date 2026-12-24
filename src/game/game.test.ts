import { describe, expect, it } from 'vitest';
import { CELLS, COMMAND_CELL, dealSite, goodCorners, ground, neighbours, turnBetween, cellAt, FLAT } from './board';
import { digging, doubledMines, effectHere, fits, lacking, roomIn, stored, storeSize, supply } from './colony';
import { BUILD_TICKS, DAY, HAULER, LOAN, type Kind } from './content';
import type { ContractId } from './contracts';
import { newGame } from './newGame';
import { ALTITUDE, inPicture, muzzle, nextRaid } from './raid';
import { at, dayOf, newBuilding, type Building, type Colony, type GameState } from './state';
import { apply, step } from './step';
import type { GameEvent } from './systems';
import { hauler, priceOf } from './trade';
import { TURRETS, type TurretKind } from './turrets';

const anvilOf = (state: GameState): Colony => state.rocks[0];
/** A bare rock with chosen seams, so that a test says exactly what stands where. */
function bare(contract: ContractId = '1', seams: Record<number, 'ember' | 'ice'> = {}): GameState {
  const state = newGame(contract, 1);
  state.credits = 9000;
  Object.assign(anvilOf(state), { people: 30, site: { craters: [], seams: Array.from({ length: CELLS }, (_, c) => seams[c] ?? null) } });
  return state;
}
function put(state: GameState, kind: Kind, cell: number): Building {
  const b = newBuilding(state.nextId, kind, cell, BUILD_TICKS);
  state.nextId += 1;
  anvilOf(state).buildings.push(b);
  return b;
}
function run(state: GameState, ticks: number): GameEvent[] {
  const events: GameEvent[] = [];
  for (let n = 0; n < ticks; n += 1) events.push(...step(state));
  return events;
}

describe('the rock', () => {
  it('always has ice, room for a refinery, and free ground under command', () => {
    for (let seed = 0; seed < 200; seed += 1) {
      const site = dealSite(seed);
      expect(site.seams.filter((s) => s === 'ice')).toHaveLength(2);
      expect(goodCorners(site.seams).length).toBeGreaterThanOrEqual(3);
      expect(site.seams[COMMAND_CELL]).toBeNull();
      for (const crater of site.craters) expect(site.seams[crater]).toBeNull();
    }
  });
  it('finds the cell that was tapped', () => {
    for (let cell = 0; cell < CELLS; cell += 1) {
      const p = ground(cell);
      expect(cellAt(p.x + 9, p.y * FLAT - 5)).toBe(cell);
    }
    expect(cellAt(0, 300)).toBeNull();
  });
});

describe('building', () => {
  it('puts mines on ore, waterworks on ice and nothing else on either', () => {
    const state = bare('1', { 0: 'ember', 1: 'ice' });
    expect([fits(state, anvilOf(state), 'mine', 0), fits(state, anvilOf(state), 'mine', 1), fits(state, anvilOf(state), 'mine', 2)]).toEqual([true, false, false]);
    expect([fits(state, anvilOf(state), 'water', 0), fits(state, anvilOf(state), 'water', 1), fits(state, anvilOf(state), 'solar', 0)]).toEqual([false, true, false]);
  });
  it('says what is missing', () => {
    const state = newGame('1', 1);
    expect(lacking(state, anvilOf(state), 'refinery')).toBeNull();
    anvilOf(state).people = 1;
    expect(lacking(state, anvilOf(state), 'mine')).toBe('Needs 1 more worker');
    anvilOf(state).people = 4; state.credits = 100;
    expect(lacking(state, anvilOf(state), 'mine')).toBe('Short 160 cr');
    put(state, 'refinery', 0);
    expect(lacking(state, anvilOf(state), 'habitat')).toBe('Short 120 cr');
    expect(lacking(state, anvilOf(state), 'mine')).toBe('Needs 1 more power');
  });
  it('takes the money once, and a day to finish', () => {
    const state = bare();
    expect(apply(state, { type: 'build', rock: 0, kind: 'solar', cell: 0 })).toEqual([{ type: 'placed', rock: 0, cell: 0 }]);
    expect(apply(state, { type: 'build', rock: 0, kind: 'solar', cell: 0 })).toEqual([]);
    expect(state.credits).toBe(8860);
    expect(supply(state, anvilOf(state)).power).toBe(4);
    run(state, BUILD_TICKS);
    expect(supply(state, anvilOf(state)).power).toBe(8);
  });
  it('refuses what the contract does not offer', () => {
    expect(apply(bare('1'), { type: 'build', rock: 0, kind: 'popgun', cell: 0 })).toEqual([]);
    expect(apply(bare('2'), { type: 'build', rock: 0, kind: 'popgun', cell: 0 })).toHaveLength(1);
  });
  it('gives back half when scrapped, and never scraps command', () => {
    const state = bare();
    put(state, 'solar', 0);
    apply(state, { type: 'scrap', rock: 0, cell: 0 });
    apply(state, { type: 'scrap', rock: 0, cell: COMMAND_CELL });
    expect(state.credits).toBe(9070);
    expect(anvilOf(state).buildings).toHaveLength(1);
  });
});

describe('the colony', () => {
  it('is only as big as the smallest of housing, air and water', () => {
    const state = bare();
    put(state, 'habitat', 30); put(state, 'habitat', 35);
    expect(roomIn(supply(state, anvilOf(state)))).toBe(8);
    put(state, 'life', 0); put(state, 'water', 1);
    expect(roomIn(supply(state, anvilOf(state)))).toBe(16);
  });
  it('houses half as many beside a mine', () => {
    const state = bare('1', { 0: 'ember' });
    put(state, 'habitat', 1);
    expect(supply(state, anvilOf(state)).housing).toBe(10);
    put(state, 'mine', 0);
    expect(supply(state, anvilOf(state)).housing).toBe(7);
    expect(effectHere(state, anvilOf(state), 'habitat', 7)).toBe('Noisy: houses only 3');
  });
  it('switches off the newest buildings first in a power cut', () => {
    const state = bare('1', { 0: 'ember', 1: 'ember', 2: 'ember' });
    const mines = [0, 1, 2].map((cell) => put(state, 'mine', cell)), solar = put(state, 'solar', 20);
    run(state, 1);
    expect(mines.map((m) => m.on)).toEqual([true, true, true]);
    solar.hurt = true;
    expect(run(state, 1)).toContainEqual({ type: 'powerCut', rock: 0 });
    expect(mines.map((m) => m.on)).toEqual([true, true, false]);
  });
  it('lets one refinery double two mines, and no mine twice', () => {
    const state = bare('1', { 0: 'ember', 1: 'ember', 2: 'ember' });
    for (const cell of [0, 1, 2]) put(state, 'mine', cell);
    put(state, 'refinery', 7);
    expect(digging(state, anvilOf(state))).toBe(5);
    put(state, 'refinery', 6);
    expect(doubledMines(anvilOf(state)).size).toBe(2);
  });
  it('stops digging when the store is full, and loses nothing', () => {
    const state = bare('1', { 0: 'ember' });
    put(state, 'mine', 0);
    const events = run(state, DAY * 7);
    expect(events.filter((e) => e.type === 'dug')).toHaveLength(7);
    anvilOf(state).stores.ember = storeSize(anvilOf(state));
    run(state, DAY * 3);
    expect(stored(anvilOf(state))).toBe(storeSize(anvilOf(state)));
  });
  it('sends people away only after the reserve is gone, on the next hauler', () => {
    const state = bare();
    anvilOf(state).people = 20;
    const events = run(state, (HAULER.first - 1 + HAULER.stays) * DAY);
    expect(events).toContainEqual({ type: 'left', rock: 0, people: 12 });
    expect(anvilOf(state).people).toBe(8);
  });
});

describe('trade', () => {
  it('only loads while the hauler is here', () => {
    const state = bare();
    anvilOf(state).stores.ember = 5;
    expect(apply(state, { type: 'load', rock: 0, ore: 'ember', crates: 5 })).toEqual([]);
    run(state, (HAULER.first - 1) * DAY);
    expect(hauler(state).docked).toBe(true);
    expect(apply(state, { type: 'load', rock: 0, ore: 'ember', crates: 9 })).toHaveLength(5);
    expect(state.shipped).toBe(5);
  });
  it('pays a little less for every crate, and more again later', () => {
    const state = bare();
    anvilOf(state).stores.ember = 20;
    run(state, (HAULER.first - 1) * DAY);
    const before = priceOf(state, 'ember');
    apply(state, { type: 'load', rock: 0, ore: 'ember', crates: 20 });
    const after = priceOf(state, 'ember');
    expect(after).toBeLessThan(before * 0.76);
    run(state, 10 * DAY);
    expect(priceOf(state, 'ember')).toBeGreaterThan(after);
  });
  it('lends once, and takes it back in crates that still count', () => {
    const state = bare();
    expect(apply(state, { type: 'loan' })).toEqual([]);
    state.credits = 20; anvilOf(state).stores.ember = LOAN.crates + 1;
    expect(apply(state, { type: 'loan' })).toHaveLength(1);
    run(state, (HAULER.first - 1) * DAY);
    const credits = state.credits;
    apply(state, { type: 'load', rock: 0, ore: 'ember', crates: LOAN.crates });
    expect(state.credits).toBe(credits);
    expect(state.shipped).toBe(LOAN.crates);
    expect(apply(state, { type: 'load', rock: 0, ore: 'ember', crates: 1 })).toHaveLength(1);
    expect(state.credits).toBeGreaterThan(credits);
  });
});

describe('a raid', () => {
  const raided = (): GameState => {
    const state = bare('2');
    state.tick = (22 - 1) * DAY - 1;
    return state;
  };
  it('comes when it was announced', () => {
    const state = raided();
    expect(nextRaid(state)).toBe(1);
    expect(run(state, 1)).toContainEqual({ type: 'raid', rock: 0, who: 'kryll' });
    expect(anvilOf(state).ships.filter((s) => s.side === 'kryll')).toHaveLength(2);
  });
  it('only ever fires a turret that points at its target', () => {
    const state = raided();
    const turrets = ([['turret', 7], ['popgun', 10], ['popgun', 28]] as const).map(([kind, cell]) => put(state, kind, cell));
    for (const cell of [0, 5, 30, 34]) put(state, 'solar', cell);
    let fired = 0;
    for (let n = 0; n < DAY * 6; n += 1) {
      for (const event of step(state)) {
        if (event.type !== 'fired' || event.building === null) continue;
        fired += 1;
        const turret = turrets.find((t) => t.id === event.building), shot = anvilOf(state).shots.find((s) => s.from === event.at);
        if (turret === undefined || shot === undefined) throw new Error('a shot with no turret');
        const base = inPicture(ground(turret.cell), 26);
        const heading = Math.atan2((shot.to.y - base.y) / FLAT, shot.to.x - base.x);
        expect(Math.abs(turnBetween(turret.aim, heading))).toBeLessThan(0.27);
        expect(muzzle(turret, TURRETS[turret.kind as TurretKind])).toEqual(event.at);
      }
    }
    expect(fired).toBeGreaterThan(5);
    expect(ALTITUDE).toBeGreaterThan(0);
  });
  it('only ever fires a raider at what is in front of it', () => {
    const state = raided();
    for (const cell of [0, 5, 14, 30, 34]) put(state, 'solar', cell);
    let seen = 0;
    for (let n = 0; n < DAY * 6; n += 1) {
      const events = step(state);
      for (const shot of anvilOf(state).shots.filter((s) => s.side === 'kryll' && s.age === 1)) {
        const ship = anvilOf(state).ships.find((s) => s.side === 'kryll' && Math.abs(s.x - shot.from.x) < 34 && events.some((e) => e.type === 'fired'));
        if (ship === undefined) continue;
        const goal = ground(shot.target);
        expect(Math.abs(turnBetween(ship.heading, Math.atan2(goal.y - ship.y, goal.x - ship.x)))).toBeLessThan(0.5);
        seen += 1;
      }
    }
    expect(seen).toBeGreaterThan(1);
  });
  it('damages first and destroys second, unless a shield is in the way', () => {
    const plain = raided(); put(plain, 'solar', 0);
    run(plain, DAY * 7);
    expect(at(anvilOf(plain), 0)).toBeUndefined();
    const covered = raided(); put(covered, 'solar', 0); put(covered, 'solar', 21); put(covered, 'shield', 1);
    const events = run(covered, DAY * 3);
    expect(events.some((e) => e.type === 'shielded')).toBe(true);
  });
  it('ends, and sends everybody home', () => {
    const state = raided();
    for (const cell of [0, 5, 14, 30, 34]) put(state, 'solar', cell);
    expect(run(state, DAY * 10).map((e) => e.type)).toContain('raidOver');
    expect(anvilOf(state).ships).toHaveLength(0);
  });
});

describe('the whole game', () => {
  it('plays the same way twice, and through a save', () => {
    const start = (): GameState => { const s = newGame('2', 9); s.credits = 5000; apply(s, { type: 'build', rock: 0, kind: 'solar', cell: neighbours(COMMAND_CELL).find((c) => fits(s, anvilOf(s), 'solar', c)) ?? 0 }); return s; };
    const a = start(); let b = start();
    run(a, DAY * 30);
    run(b, DAY * 22 + 400);
    b = JSON.parse(JSON.stringify(b)) as GameState;
    run(b, DAY * 8 - 400);
    expect(b).toEqual(a);
  });
  it('is lost when the deadline passes', () => {
    const state = newGame('1', 3);
    run(state, DAY * 101);
    expect(state.result).toBe('lost');
    expect(dayOf(state)).toBe(101);
  });
  it('covers every neighbour once', () => { expect(neighbours(COMMAND_CELL)).toHaveLength(8); });
});
