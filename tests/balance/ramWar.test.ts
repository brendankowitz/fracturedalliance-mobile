/** What becomes of fleets, barrages and the gunship when Anvil flies, or flies into somebody. No contract has all of them yet, but a rule must hold before one does. */
import { describe, expect, it } from 'vitest';
import { loadedNow, siloRoom } from '@game/barrage';
import { beltRock, inPieces } from '@game/belt';
import { distance, ground, type Point } from '@game/board';
import { BUILD_TICKS, DAY, HAULER } from '@game/content';
import { CONTRACTS } from '@game/contracts';
import { bringContempt } from '@game/contempt';
import { hasBerth, stuck } from '@game/fleet';
import { sendOff } from '@game/journeys';
import { canDodge, flightPlan, missesUs } from '@game/move';
import { launch, nextRaid, planRaid } from '@game/raid';
import { beginRun, runLacks } from '@game/ram';
import { newBuilding, underAttack, type Colony, type GameState } from '@game/state';
import { apply, step } from '@game/step';
import type { GameEvent } from '@game/systems';
import { hauler } from '@game/trade';
import { newProfile, parseProfile } from '@progress/profile';
import { advice, raidWatch } from '../../src/app/advice';
import { contract5b } from '../../src/app/story/contract-5b';
import { STEADY, armed, fly, ready } from './rammer';

function run(state: GameState, days: number, stop: (event: GameEvent) => boolean = () => false): GameEvent[] {
  const all: GameEvent[] = [];
  for (let n = 0; n < days * DAY; n += 1) { const events = step(state); all.push(...events); if (events.some(stop)) break; }
  return all;
}
/** A contract with a dock, but without the gunship, so that a crash does not decide it. */
function peaceful(): ReturnType<typeof armed> { const all = armed('5a'); all.state.fleet.contempt = null; return all; }
/** The place furthest from here that Anvil can fly to. */
function farAway(state: GameState): Point {
  const here = beltRock(state, 0) ?? { x: 0, y: 0 }, places = Array.from({ length: 81 }, (_, n) => ({ x: 10 + 10 * (n % 9), y: 10 + 10 * Math.floor(n / 9) }));
  return places.filter((to) => flightPlan(state, to, null).trouble === null).sort((a, b) => distance(here, b) - distance(here, a))[0] ?? here;
}
/** Three ships that can fly now, all on Anvil. */
function withFleet(state: GameState): number[] {
  for (let n = 0; n < 2 && hasBerth(state); n += 1) apply(state, { type: 'effect', rock: 0, effect: { ship: 'fighter' } });
  return state.fleet.ships.map(({ id }) => id);
}
function arm(state: GameState, anvil: Colony, many = 1): void {
  const free = anvil.buildings.filter(({ kind }) => kind === 'solar').slice(0, many);
  for (const { cell } of free) { anvil.buildings = anvil.buildings.filter((b) => b.cell !== cell); anvil.buildings.push({ ...newBuilding(state.nextId, 'silo', cell, BUILD_TICKS), on: true }); state.nextId += 1; }
}
const fire = (state: GameState, target: Colony): void => { state.barrage.stock.blast = 4; state.barrage.sent = 9; apply(state, { type: 'barrage', rock: target.rock, from: ground(0), to: ground(35), use: ['blast'] }); };

describe('ramming with a fleet', () => {
  it('waits while our ships are over their rock, and not while they are on their way', () => {
    const { state, target } = peaceful();
    withFleet(state);
    apply(state, { type: 'sendFleet', from: 0, to: target.rock });
    expect(runLacks(state, target.rock)).toBeNull();
    run(state, 9, ({ type }) => type === 'raid');
    expect(target.ships.some(({ side }) => side === 'us')).toBe(true);
    expect(runLacks(state, target.rock)).toBe('Not while our own ships are over them');
    apply(state, { type: 'withdraw', rock: target.rock });
    while (target.ships.some(({ side }) => side === 'us')) step(state);
    expect(runLacks(state, target.rock)).toBeNull();
  });
  it('turns home the fleet that was on its way to a rock we break, and loses no ship', () => {
    const { state, target } = peaceful(), ships = withFleet(state);
    apply(state, { type: 'sendFleet', from: 0, to: target.rock });
    expect(fly(state, STEADY).kept?.breaks).toBe(true);
    expect(inPieces(state, target.rock)).toBe(true);
    const events = run(state, 20, ({ type }) => type === 'fleetHome').map(({ type }) => type);
    expect(events).toContain('fleetTurned');
    expect(events).not.toContain('raid');
    expect(state.fleet.ships.map(({ id }) => id)).toEqual(ships);
    expect(state.fleet.ships.every(({ at }) => at === 0)).toBe(true);
    expect(stuck(state, 0, target.rock)).toBe('Nobody lives there');
  });
  it('leaves the ships that are at home unharmed, however much of Anvil goes', () => {
    const { state, anvil } = peaceful(), ships = structuredClone((withFleet(state), state.fleet.ships)), before = anvil.buildings.length;
    fly(state, STEADY);
    expect(anvil.buildings.length).toBeLessThan(before);
    expect(state.fleet.ships).toEqual(ships);
  });
  it('waits for a raid over us, a gunship and falling missiles, and so does any other flight', () => {
    const { state, anvil, target } = armed('5a'), elsewhere = (): string | null => flightPlan(state, { x: 50, y: 50 }, null).trouble;
    bringContempt(state, anvil);
    expect(underAttack(anvil)).toBe(true);
    expect([runLacks(state, target.rock), elsewhere()]).toEqual(['Not with the gunship overhead', 'Not with the gunship overhead']);
    anvil.ships = [];
    launch(state, anvil, { who: 'grund', ships: 1, volleys: 1 }, []);
    expect([runLacks(state, target.rock), elsewhere()]).toEqual(['Not with raiders overhead', 'Not with raiders overhead']);
    anvil.ships = [];
    sendOff(state, { kind: 'missiles', side: 'kryll', from: target.rock, to: 0, due: state.tick + 1, load: { shots: [{ warhead: 'blast', cell: 0 }] } }, []);
    step(state);
    expect(anvil.missiles).toHaveLength(1);
    expect([runLacks(state, target.rock), elsewhere()]).toEqual(['Not with missiles coming down', 'Not with missiles coming down']);
  });
});

describe('a barrage in the air', () => {
  it('of ours comes down on the pieces, and is counted and closed', () => {
    const { state, anvil, target } = armed('5b');
    arm(state, anvil);
    fire(state, target);
    expect(state.barrage.salvos).toHaveLength(1);
    expect(fly(state, STEADY).kept?.breaks).toBe(true);
    const over = run(state, 5, ({ type }) => type === 'salvoOver');
    expect(over.filter(({ type }) => type === 'landed')).toHaveLength(4);
    expect(state.barrage).toMatchObject({ salvos: [], last: { left: 0, down: 0 } });
  });
  it('of ours keeps us from running into it', () => {
    const { state, anvil, target } = armed('5b');
    arm(state, anvil);
    fire(state, target);
    run(state, 5, ({ type }) => type === 'falling');
    expect(runLacks(state, target.rock)).toBe('Not while our own missiles come down there');
  });
  it('of theirs falls where we were when we have flown far enough, and pays no danger money', () => {
    for (const goes of [false, true]) {
      const { state } = armed('5b');
      state.barrage.next = state.tick + 1;
      run(state, 2, ({ type }) => type === 'launched');
      const [salvo] = state.barrage.salvos, far = farAway(state), plan = flightPlan(state, far, null);
      expect(plan).toMatchObject({ trouble: null, attack: { what: 'missiles', finds: false } });
      if (goes) apply(state, { type: 'fly', ...far, beside: null });
      if (goes) step(state);
      expect(missesUs(state, salvo?.id ?? -1)).toBe(goes);
      const events = run(state, 6), missed = events.filter(({ type }) => type === 'missedUs');
      expect(missed).toEqual(goes ? [expect.objectContaining({ what: 'missiles' })] : []);
      expect(events.some(({ type }) => type === 'salvoOver')).toBe(!goes);
      expect(state.barrage.salvos).toEqual([]);
    }
  });
  it('is not to be had from silos that went in the crash, nor from an Annex in pieces', () => {
    const { state, anvil, target } = armed('5b');
    arm(state, anvil, 2);
    Object.assign(state.barrage.stock, { blast: 6, decoy: 6 });
    // What stands on the bow goes first, and these do.
    anvil.buildings.sort((a, b) => Number(a.kind === 'silo') - Number(b.kind === 'silo'));
    fly(state, STEADY);
    anvil.buildings = anvil.buildings.filter((b, n, all) => b.kind !== 'silo' || all.findIndex(({ kind }) => kind === 'silo') === n);
    step(state);
    expect(loadedNow(state)).toBeLessThanOrEqual(siloRoom(state));
    const events = run(state, 60).filter((event) => event.type === 'launched');
    expect(events).toEqual([]);
    expect(target.buildings.some(({ kind }) => kind === 'command')).toBe(false);
    expect(state.barrage.annex).toBeNull();
  });
});

describe('the gunship', () => {
  it('does not mend once its berth is in pieces, and can still be beaten', () => {
    for (const homeless of [false, true]) {
      const { state, target } = armed('5a'), { contempt } = state.fleet, spot = beltRock(state, target.rock);
      if (contempt === null || spot === undefined) throw new Error('No gunship');
      contempt.next = state.tick + 60 * DAY;
      contempt.hp -= 20;
      spot.broken = homeless;
      const before = contempt.hp;
      run(state, 10);
      expect(contempt.hp > before).toBe(!homeless);
      contempt.next = state.tick + 4 * DAY;
      expect(run(state, 9, ({ type }) => type === 'raid').some(({ type }) => type === 'raid')).toBe(true);
    }
  });
  it('goes down with its berth when it is asleep there', () => {
    const { state, target } = armed('5a');
    expect(state.fleet.contempt?.lair).toBe(target.rock);
    fly(state, STEADY);
    expect(state.fleet.sunk).toEqual(['Contempt of Court']);
    expect(state.fleet.contempt?.hp).toBe(0);
    expect(run(state, 40).some((event) => event.type === 'raid')).toBe(false);
  });
  it('goes on hunting when it was out', () => {
    const { state, target } = armed('5a'), { contempt } = state.fleet;
    if (contempt !== null) contempt.next = state.tick + 2 * DAY;
    step(state);
    expect(contempt?.next).toBeNull();
    fly(state, STEADY);
    expect(inPieces(state, target.rock)).toBe(true);
    expect(state.fleet.sunk).toEqual([]);
    expect(run(state, 9, ({ type }) => type === 'raid').some(({ type }) => type === 'raid')).toBe(true);
  });
  it('finds nobody when we have flown away, and comes again for a later hauler', () => {
    const { state } = armed('5a'), { contempt } = state.fleet;
    if (contempt !== null) contempt.next = state.tick + 4 * DAY;
    run(state, 3, ({ type }) => type === 'setOff');
    apply(state, { type: 'fly', ...farAway(state), beside: null });
    expect(run(state, 9, ({ type }) => type === 'missedUs').at(-1)).toMatchObject({ what: 'gunship' });
    expect(contempt?.next).toBeGreaterThan(state.tick + 10 * DAY);
  });
});

it('sends the hauler away from a battle, and from a rock under way, and counts what a flight misses of either', () => {
  const { state, anvil } = peaceful();
  state.tick = (HAULER.first - 1) * DAY + 30;
  state.burn.skipped = null;
  expect(hauler(state).docked).toBe(true);
  launch(state, anvil, { who: 'grund', ships: 1, volleys: 1 }, []);
  step(state);
  step(state);
  expect(hauler(state).docked).toBe(false);
  anvil.ships = [];
  step(state);
  const back = hauler(state).ticks, there = farAway(state);
  expect(back).toBeLessThan(DAY);
  const plan = flightPlan(state, there, null);
  expect(plan.trouble).toBeNull();
  expect(plan.missed).toBeGreaterThanOrEqual(1);
  apply(state, { type: 'fly', ...there, beside: null });
  expect(hauler(state).ticks).toBeGreaterThan(plan.flown);
  let came = 0;
  for (let n = 0; n < plan.flown; n += 1) came += step(state).filter(({ type }) => type === 'docked').length;
  expect(came).toBe(0);
});

it('leaves a sound game behind when an ending rams somebody in the middle of everything', () => {
  const { state, anvil, target } = peaceful();
  withFleet(state);
  arm(state, anvil);
  apply(state, { type: 'sendFleet', from: 0, to: target.rock });
  run(state, 9, ({ type }) => type === 'raid');
  fire(state, target);
  planRaid(state, { who: 'grund', rock: 0, ships: 2 }, []);
  launch(state, anvil, { who: 'grund', ships: 2, volleys: 2 }, []);
  step(state);
  beginRun(state, target.rock, []);
  expect(state.burn.run).not.toBeNull();
  fly(state, STEADY);
  expect(beltRock(state, target.rock)?.broken).toBe(true);
  for (let day = 0; day < 20; day += 1) {
    run(state, 1);
    const saved = parseProfile(JSON.stringify({ ...newProfile(3), contract: '5a', path: ['3a', '4'], flown: true, run: state }));
    expect(saved?.run, `day ${day}`).toEqual(JSON.parse(JSON.stringify(state)));
  }
  expect(state.fleet.ships.every(({ at }) => at === 0)).toBe(true);
  expect(state.result).toBeNull();
  expect([...anvil.ships, ...target.ships, ...state.barrage.salvos]).toEqual([]);
});

describe('attacks that will find nobody', () => {
  it('are left out of the countdown and the advice, and those that find us are not', () => {
    const { state, anvil } = armed('5b');
    state.barrage.next = state.tick + 1;
    run(state, 2, ({ type }) => type === 'launched');
    expect(raidWatch(state)).toMatchObject({ near: true });
    expect(advice(state, anvil)).toMatch(/Missiles in .* will miss/);
    apply(state, { type: 'fly', ...farAway(state), beside: null });
    step(state);
    expect(raidWatch(state)?.near).toBe(false);
    expect(advice(state, anvil)).not.toMatch(/[Mm]issiles are coming/);
    const raided = ready(3, { strength: 1, engines: 3 });
    planRaid(raided, { who: 'grund', rock: 0, ships: 2 }, []);
    step(raided);
    expect(nextRaid(raided)).not.toBeNull();
    apply(raided, { type: 'fly', ...farAway(raided), beside: null });
    step(raided);
    expect(nextRaid(raided)).toBeNull();
  });
  it('do not hide a second attack that finds us', () => {
    const state = ready(3, { strength: 1, engines: 3 }), theirs = state.rocks.at(-1)?.rock ?? 1, there = farAway(state), days = flightPlan(state, there, null).days;
    state.rocks[0].stores.ember = 90;
    const sent = (due: number): void => { sendOff(state, { kind: 'raid', side: 'grund', from: theirs, to: 0, due: state.tick + due * DAY, load: { ships: 1, volleys: 1 } }, []); step(state); };
    sent(days + 1);
    const [first] = state.belt.journeys, [aim] = state.burn.aims;
    if (aim === undefined || first === undefined) throw new Error('No raid');
    // It flies to a place where nobody is, unless we go there.
    Object.assign(aim, there);
    expect([missesUs(state, first.id), canDodge(state)]).toEqual([true, null]);
    sent(days + 3);
    expect(canDodge(state)).toMatchObject({ what: 'raid', ticks: (days + 3) * DAY - 1 });
    expect(flightPlan(state, there, null).attack).toEqual({ what: 'raid', finds: true });
  });
});

it('takes only the commands of the run while one is flown', () => {
  const { state, target } = armed('5b');
  withFleet(state);
  apply(state, { type: 'ram', rock: target.rock });
  expect(state.burn.run).not.toBeNull();
  const before = JSON.stringify(state);
  for (const command of [
    { type: 'ram', rock: target.rock }, { type: 'fly', x: 50, y: 50, beside: null }, { type: 'halt' }, { type: 'sendFleet', from: 0, to: target.rock }, { type: 'effect', rock: 0, effect: { credits: 50 } },
    { type: 'build', rock: 0, kind: 'solar', cell: 1 }, { type: 'alert', rock: 0, on: true },
  ] as const) expect([command.type, apply(state, command)]).toEqual([command.type, []]);
  expect(JSON.stringify(state)).toBe(before);
  apply(state, { type: 'steer', across: 1 });
  expect(state.burn.run?.aim).toBeGreaterThan(0);
});

it('says that their missiles have hit something only when they have', () => {
  const first = contract5b.when['5b-first'], { state } = armed('5b'), told = (): boolean | undefined => first?.(state, { truth: 'clerk', path: [], before: null });
  state.barrage.next = state.tick + 1;
  run(state, 2, ({ type }) => type === 'launched');
  apply(state, { type: 'fly', ...farAway(state), beside: null });
  run(state, 9, ({ type }) => type === 'missedUs');
  expect([state.barrage.sent, state.barrage.salvos.length, told()]).toEqual([1, 0, false]);
  run(state, 60, ({ type }) => type === 'salvoOver');
  expect(told()).toBe(true);
});

it('gives no engines to a contract that is won by a barrage, for a rock in pieces cannot be fired at', () => {
  for (const { goal, buildings } of Object.values(CONTRACTS)) if (goal.kind === 'barrage') expect(buildings).not.toContain('engine');
});
