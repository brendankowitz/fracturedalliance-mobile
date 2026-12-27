import { describe, expect, it } from 'vitest';
import { fallOf, foresee, greatShield, grounded, WARHEADS } from './barrage';
import { cellOf, COMMAND_CELL, ground } from './board';
import { BUILD_TICKS, DAY } from './content';
import { CONTRACTS, contractsOf, type ContractId } from './contracts';
import { stuck } from './fleet';
import { newWarship } from './hulls';
import { newGame } from './newGame';
import { planRaid } from './raid';
import { RIVALS } from './relations';
import { PLAIN } from './rules';
import { colonyAt, deadlineOf, newBuilding, underAttack, type Colony, type GameState } from './state';
import { apply, step } from './step';
import { AROUND_POSTS, COURTHOUSE, GUARD, HEARING, misdrawn, posts, storm } from './storm';
import type { GameEvent } from './systems';
import { NEW_TALE } from './tale';

const begin = (contract: ContractId, seed = 4): GameState => newGame(contract, seed, { ...PLAIN, tale: NEW_TALE });
const courtOf = (state: GameState): Colony => { const colony = colonyAt(state, state.storm.rock ?? NaN); if (colony === undefined) throw new Error('no court'); return colony; };
const kinds = (events: readonly GameEvent[]): string[] => events.map(({ type }) => type);
/** Meets the contract's own goal. */
function met(contract: '5a' | '5b', seed = 4): GameState {
  const state = begin(contract, seed);
  if (contract === '5a') state.fleet.sunk = ['Contempt of Court']; else state.barrage.best = 6;
  if (state.fleet.contempt !== null) Object.assign(state.fleet.contempt, { hp: 0, next: null });
  expect(kinds(step(state))).toContain('choice');
  return state;
}
function run(state: GameState, ticks: number, until: () => boolean = () => false): GameEvent[] {
  const events: GameEvent[] = [];
  for (let n = 0; n < ticks && !until(); n += 1) events.push(...step(state));
  return events;
}
function arm(state: GameState, many = 6): void {
  for (let n = 1; n < many; n += 1) { state.fleet.ships.push({ id: state.nextId, name: `Ship ${n}`, hull: 'fighter', parts: ['gun', 'gun'], whole: 1, at: 0, ready: 0, stays: false, flown: false }); state.nextId += 1; }
}
function silo(state: GameState): void {
  const [anvil] = state.rocks;
  for (const kind of ['solar', 'solar', 'silo', 'silo', 'silo'] as const) {
    const cell = Array.from({ length: 36 }, (_, n) => n).find((n) => !anvil.site.craters.includes(n) && !anvil.buildings.some((b) => b.cell === n)) ?? 0;
    anvil.buildings.push(newBuilding(state.nextId, kind, cell, BUILD_TICKS));
    state.nextId += 1;
  }
  anvil.people = 12;
  state.barrage.stock.blast = 12;
  step(state);
}

describe('the way into the court', () => {
  it('is only in the two contracts of the new story that end there', () => {
    for (const id of Object.keys(CONTRACTS) as ContractId[]) {
      expect(newGame(id, 4).storm.rock, id).toBeNull();
      expect(begin(id).storm.rock !== null, id).toBe(contractsOf(NEW_TALE)[id].storm !== undefined);
    }
  });
  it('leaves the gunship and the Annex on the first rock of Vex’s, with the court on another', () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const a = begin('5a', seed), b = begin('5b', seed);
      expect(a.fleet.contempt?.lair).toBe(1);
      expect(b.barrage.annex).toBe(1);
      expect([a.storm.rock, b.storm.rock]).toEqual([2, 2]);
      expect(a.belt.map[2]?.look).toBe('map-tribunal');
    }
  });
  it('is shut until the goal is met, and then nobody counts the days', () => {
    const state = begin('5a');
    expect(deadlineOf(state)).toBe(150);
    expect(stuck(state, 0, 2)).toMatch(/no quarrel/);
    for (const type of ['askCourt', 'stormCourt', 'readRecord'] as const) expect(apply(state, { type })).toEqual([]);
    const late = met('5a');
    expect(late.result).toBeNull();
    expect(deadlineOf(late)).toBe(Infinity);
    expect(stuck(late, 0, 2)).toMatch(/decide/);
    late.tick = 400 * DAY;
    late.fleet.ships = [];
    step(late);
    expect(late.result).toBeNull();
  });
  it('switches the Annex off', () => {
    const state = met('5b');
    state.barrage.next = state.tick + 1;
    expect(kinds(run(state, 3 * DAY))).not.toContain('launched');
  });
});

describe('asking', () => {
  it('costs the fee, keeps the truce, and is over after ten days of the game', () => {
    const state = met('5a');
    state.credits = 200;
    state.relations.truce.kryll = state.tick;
    const asked = state.tick;
    expect(kinds(apply(state, { type: 'askCourt' }))).toEqual(['courtAsked']);
    expect(state.credits).toBe(200 - HEARING.cost);
    expect(state.relations.truce.kryll).not.toBeNull();
    expect(stuck(state, 0, 2)).toMatch(/asked/);
    run(state, 20 * DAY, () => state.storm.phase === 'open');
    expect(state.tick - asked).toBe(HEARING.days * DAY);
    expect(state.tale?.vex).toBeNull();
    const before = state.credits;
    expect(kinds(apply(state, { type: 'readRecord' }))).toEqual(['recordRead', 'won']);
    expect(state.tale?.vex).toBe('asked');
    expect(state.credits).toBe(before);
  });
  it('is refused without the fee, and does not take away the other way', () => {
    const state = met('5a');
    state.credits = HEARING.cost - 1;
    expect(apply(state, { type: 'askCourt' })).toEqual([]);
    expect(state.storm.phase).toBe('choice');
    expect(kinds(apply(state, { type: 'stormCourt' }))).toContain('courtStormed');
  });
});

it('sends nobody of the court for us between our asking and the hearing, whatever they had planned, and others still come', () => {
  const state = met('5a');
  state.relations.trust.kryll = 0;
  state.relations.raids.kryll = { sent: 1, last: 0 };
  state.credits = 500;
  planRaid(state, { who: 'kryll', rock: 0, ships: 3, volleys: 1, due: state.tick + 6 * DAY }, []);
  planRaid(state, { who: 'hollum', rock: 0, ships: 1, volleys: 1, due: state.tick + 7 * DAY }, []);
  expect(kinds(apply(state, { type: 'askCourt' }))).toContain('courtAsked');
  const events = run(state, (HEARING.days - 1) * DAY);
  expect(events.flatMap((event) => (event.type === 'raid' ? [event.who] : []))).toEqual(['hollum']);
  expect(state.relations.calls.filter(({ who, about }) => who === 'kryll' && about === 'attack')).toEqual([]);
});

describe('storming', () => {
  it('ends the truce and Vex’s trust before anything flies, and keeps everybody else at home', () => {
    const state = met('5a');
    state.relations.truce.kryll = state.tick;
    state.relations.trust = { kryll: 4, hollum: 0, grund: 0 };
    state.relations.blame = { who: 'kryll', on: 'grund', until: null };
    planRaid(state, { who: 'grund', rock: 0, ships: 3, due: state.tick + 5 * DAY }, []);
    planRaid(state, { who: 'hollum', rock: 0, ships: 3, due: state.tick + 9 * DAY }, []);
    apply(state, { type: 'stormCourt' });
    expect(state.relations.truce.kryll).toBeNull();
    expect(state.relations.trust.kryll).toBe(0);
    expect(state.tale?.vex).toBeNull();
    const events = run(state, 60 * DAY);
    expect(kinds(events)).not.toContain('raid');
    expect(RIVALS.flatMap((who) => state.relations.breaking[who] ?? [])).toEqual([]);
  });
  it('ends every call of Vex’s, whatever it was about, and nobody rings from there any more, not even about an agent of ours', () => {
    for (const seed of [5, 9, 11, 14]) {
      const state = met('5a', seed), { relations } = state;
      state.credits = 5000;
      relations.calls = (['agentCaught', 'truceOffer', 'orderOffer', 'attack'] as const).map((about, id) => ({ id, who: 'kryll', about, line: 0 }));
      relations.calls.push({ id: 9, who: 'hollum', about: 'agentCaught', line: 0 });
      apply(state, { type: 'agent', who: 'kryll', task: 'frame' });
      apply(state, { type: 'stormCourt' });
      expect(state.relations.calls.filter(({ who }) => who === 'kryll')).toEqual([]);
      expect(state.relations.calls.some(({ id }) => id === 9)).toBe(true);
      const events = run(state, 40 * DAY), back = events.flatMap((event) => (event.type === 'agentDone' ? [event.caught] : []));
      expect(back).toEqual([false]);
      expect(events.some((event) => event.type === 'calling' && event.who === 'kryll')).toBe(false);
    }
  });
  it('waits until nobody is over our own rock', () => {
    const state = met('5a');
    state.rocks[0].ships.push(newWarship(state, 'grund', 'raider', { x: 0, y: -300, heading: 0 }, { volleys: 2 }));
    expect(apply(state, { type: 'stormCourt' })).toEqual([]);
    expect(state.storm.phase).toBe('choice');
  });
  it('sends up the guard in two halves, never all of it at once, and touches no building', () => {
    const state = met('5a');
    arm(state);
    apply(state, { type: 'stormCourt' });
    apply(state, { type: 'sendFleet', from: 0, to: 2 });
    const court = courtOf(state), stood = court.buildings.length;
    let most = 0;
    for (let n = 0; n < 60 * DAY && state.storm.phase === 'guard'; n += 1) { step(state); most = Math.max(most, court.ships.filter(({ side }) => side !== 'us').length); }
    expect(state.storm.phase).toBe('open');
    expect(most).toBeGreaterThanOrEqual(GUARD.half);
    expect(most).toBeLessThanOrEqual(GUARD.half + 1);
    expect(court.buildings).toHaveLength(stood);
    expect(court.buildings.every(({ hurt }) => !hurt)).toBe(true);
    // Ours are not left hanging about.
    run(state, 20 * DAY);
    expect(underAttack(court)).toBe(false);
    const before = state.credits;
    expect(kinds(apply(state, { type: 'readRecord' }))).toEqual(['recordRead', 'won']);
    expect(state.tale?.vex).toBe('stormed');
    expect(state.credits).toBe(before);
  });
  it('never costs the contract: whoever loses a fleet, or calls it back, goes again against what is left', () => {
    const state = met('5a');
    apply(state, { type: 'stormCourt' });
    const [own] = state.fleet.ships;
    if (own !== undefined) own.whole = 0.1;
    apply(state, { type: 'sendFleet', from: 0, to: 2 });
    run(state, 60 * DAY, () => state.fleet.ships.every(({ id }) => id !== own?.id));
    expect(state.result).toBeNull();
    expect(state.storm.phase).toBe('guard');
    expect(state.storm.guards).toBeGreaterThan(0);
    run(state, 12 * DAY);
    expect(stuck(state, 0, 2)).toBeNull();
    arm(state);
    apply(state, { type: 'sendFleet', from: 0, to: 2 });
    run(state, 60 * DAY, () => state.fleet.ships.some(({ at }) => at === 2) && courtOf(state).ships.length > 4);
    apply(state, { type: 'withdraw', rock: 2 });
    run(state, 20 * DAY, () => courtOf(state).ships.length === 0);
    const { guards } = state.storm;
    expect(guards).toBeGreaterThan(0);
    // One battle was lost and one left.
    expect(guards).toBeLessThanOrEqual(GUARD.ships - 2 * GUARD.tire);
    run(state, 20 * DAY);
    expect(state.storm.guards).toBe(guards);
    expect(stuck(state, 0, 2)).toBeNull();
  });
});

describe('the guard', () => {
  it('counts nobody twice, and never below nobody', () => {
    const state = met('5a'), court = courtOf(state);
    apply(state, { type: 'stormCourt' });
    court.ships = [1, 2, 3].map(() => newWarship(state, 'kryll', 'raider', { x: 0, y: -300, heading: 0 }));
    const up = court.ships.map(({ id }) => id), down = (ship: number): GameEvent => ({ type: 'shipDown', rock: 2, ship, at: { x: 0, y: 0 } });
    Object.assign(state.storm, { guards: 1, up });
    const events = up.map(down);
    storm.step(state, events);
    expect(state.storm.guards).toBe(0);
    expect(kinds(events)).toContain('courtOpen');
  });
  it('does not count whoever has given up, even when they are caught on their way home', () => {
    const state = met('5a'), court = courtOf(state);
    apply(state, { type: 'stormCourt' });
    court.ships = [1, 2, 3].map(() => newWarship(state, 'kryll', 'raider', { x: 0, y: -300, heading: 0 }));
    const up = court.ships.map(({ id }) => id), down = (ship: number): GameEvent => ({ type: 'shipDown', rock: 2, ship, at: { x: 0, y: 0 } });
    Object.assign(state.storm, { guards: 5, up });
    storm.step(state, [{ type: 'raidOver', rock: 2 }]);
    expect(state.storm.guards).toBe(5 - GUARD.tire);
    storm.step(state, up.slice(0, GUARD.tire).map(down));
    expect(state.storm.guards).toBe(5 - GUARD.tire);
    storm.step(state, up.slice(GUARD.tire).map(down));
    expect(state.storm.guards).toBe(5 - GUARD.tire - 1);
  });
  it('can be met by a second fleet while it is still going home from the first', () => {
    for (let seed = 1; seed <= 6; seed += 1) for (let late = 141; late <= 148; late += 1) {
      const state = met('5a', seed), isWell = (): boolean => { const { guards, up } = state.storm; return guards >= 0 && up.length <= guards && new Set(up).size === up.length; };
      apply(state, { type: 'stormCourt' });
      state.storm.guards = 1 + (seed + late) % GUARD.ships;
      arm(state, 7);
      const [first, ...others] = state.fleet.ships;
      if (first === undefined) throw new Error('no fleet');
      // The first goes alone, and is no match for them. The others are out of the way until it is time.
      for (const ship of others) ship.ready = state.tick + 10_000 * DAY;
      first.whole = 0.2;
      apply(state, { type: 'sendFleet', from: 0, to: 2 });
      for (let n = 0; n < late; n += 1) { step(state); expect(isWell()).toBe(true); }
      for (const ship of others) ship.ready = 0;
      apply(state, { type: 'sendFleet', from: 0, to: 2 });
      for (let n = 0; n < 40 * DAY && state.storm.phase === 'guard'; n += 1) { step(state); if (!isWell()) throw new Error(`seed ${seed}, ${late} ticks: ${JSON.stringify(state.storm)}`); }
      expect(state.storm.guards === 0).toBe(state.storm.phase === 'open');
    }
  }, 90_000);
});

describe('a barrage at the court', () => {
  const ready = (): GameState => { const state = met('5b'); apply(state, { type: 'stormCourt' }); silo(state); return state; };
  it('is refused with the reason when its line goes over the courthouse, before anything is spent', () => {
    const state = ready();
    expect(grounded(state, 2)).toBeNull();
    // Both ends of the second are clear, and its middle is not.
    const from = ground(cellOf(5, 2)), to = ground(cellOf(2, 5)), over = { from: ground(cellOf(4, 0)), to: ground(cellOf(0, 4)) };
    expect(misdrawn(state, 2, from, to)).toBeNull();
    expect(misdrawn(state, 2, over.from, over.to)).toMatch(/record/);
    const before = JSON.parse(JSON.stringify(state)) as GameState;
    expect(apply(state, { type: 'barrage', rock: 2, ...over, use: WARHEADS })).toEqual([]);
    expect(state).toEqual(before);
    expect(kinds(apply(state, { type: 'barrage', rock: 2, from, to, use: WARHEADS }))).toContain('launched');
    // The same line is nobody's business over the Annex.
    expect(misdrawn(state, 1, over.from, over.to)).toBeNull();
  });
  it('never hurts the courthouse, whatever is in it and wherever it may be drawn', () => {
    const state = ready(), court = courtOf(state);
    court.buildings = court.buildings.filter(({ kind }) => kind !== 'shield');
    Object.assign(state.barrage.stock, { blast: 0, scatter: 8, burner: 4 });
    for (let a = 0; a < 36; a += 1) for (let b = a; b < 36; b += 1) {
      if (misdrawn(state, 2, ground(a), ground(b)) !== null) continue;
      const { flat, hurt } = foresee(state, 2, fallOf(state.barrage.stock, WARHEADS, ground(a), ground(b)), state);
      expect([...flat, ...hurt]).not.toContain(COMMAND_CELL);
    }
    expect(COURTHOUSE).toContain(COMMAND_CELL);
  }, 60_000);
  it('sends one post home after every barrage that flattened none, the guns first, and never one of theirs or for a good one', () => {
    const state = ready(), court = courtOf(state);
    apply(state, { type: 'barrage', rock: 2, from: ground(cellOf(5, 2)), to: ground(cellOf(2, 5)), use: WARHEADS });
    const salvo = state.barrage.salvos[0];
    if (salvo === undefined) throw new Error('nothing flies');
    const over = (flat: readonly number[], side: 'us' | 'kryll' = 'us'): string[] => {
      const events: GameEvent[] = [{ type: 'salvoOver', rock: 2, salvo: { ...salvo, flat: [...flat], side } }];
      storm.step(state, events);
      return kinds(events);
    };
    expect(over([], 'kryll')).toEqual(['salvoOver']);
    expect(over([cellOf(3, 3)])).toEqual(['salvoOver']);
    expect(posts(state)).toBe(AROUND_POSTS);
    expect(over([cellOf(5, 2)])).toContain('packedUp');
    expect(court.buildings.map(({ kind }) => kind)).not.toContain('catcher');
    for (let left = AROUND_POSTS - 1; left > 1; left -= 1) expect(over([])).toEqual(['salvoOver', 'packedUp']);
    expect(over([])).toEqual(['salvoOver', 'packedUp', 'courtOpen']);
  });
  it('opens the way once every post is down, and loses its shield with the shield posts', () => {
    const state = ready(), court = courtOf(state);
    const full = greatShield(state, 2);
    expect(full).toBeGreaterThan(0);
    court.buildings = court.buildings.filter(({ kind }) => kind !== 'shield');
    expect(greatShield(state, 2)).toBe(0);
    step(state);
    expect(state.storm.phase).toBe('guard');
    expect(posts(state)).toBeGreaterThan(0);
    court.buildings = court.buildings.filter(({ kind }) => kind !== 'turret' && kind !== 'catcher');
    expect(kinds(step(state))).toContain('courtOpen');
    expect(grounded(state, 2)).toMatch(/open/);
  });
});
