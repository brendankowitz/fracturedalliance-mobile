import { describe, expect, it } from 'vitest';
import { DAY } from '@game/content';
import { goalOf, type Progress } from '@game/goal';
import { newGame } from '@game/newGame';
import { nextRaid, planRaid } from '@game/raid';
import { canVeer, ramCosts, secondsLeft, type Run, type Threat } from '@game/ram';
import type { GameState, Rival } from '@game/state';
import { ring } from '@game/relations';
import { PLAIN, type Setup } from '@game/rules';
import { apply, step } from '@game/step';
import type { GameEvent } from '@game/systems';
import { buyer, hauler, priceOf } from '@game/trade';
import { newProfile, parseProfile } from '@progress/profile';
import { CARELESS, NOBODY, STEADY, fly, ready, type Pilot } from './rammer';

const SEEDS = Array.from({ length: 12 }, (_, n) => n + 1);
const all = (strength: number, engines: number, pilot: Pilot): ReturnType<typeof fly>[] => SEEDS.map((seed) => fly(ready(seed, { strength, engines }), pilot));
const mean = (of: readonly number[]): number => of.reduce((sum, n) => sum + n, 0) / of.length;

describe('a ramming run', () => {
  it('is won by a steady pilot with two engines, who keeps most of Anvil', () => {
    const runs = all(4, 2, STEADY), share = mean(runs.map(({ left, before }) => (100 * left) / before));
    expect(runs.filter(({ fell }) => fell).length).toBeGreaterThanOrEqual(9);
    expect(share).toBeGreaterThan(54);
    expect(share).toBeLessThan(76);
  });
  it('is a gamble with one engine', () => {
    const won = all(4, 1, STEADY).filter(({ fell }) => fell).length;
    expect(won).toBeGreaterThan(0);
    expect(won).toBeLessThan(8);
  });
  it('costs a careless pilot most of Anvil, and works only against the weak', () => {
    expect(mean(all(4, 2, CARELESS).map(({ left, before }) => (100 * left) / before))).toBeLessThan(40);
    expect(all(4, 2, CARELESS).filter(({ fell }) => fell).length).toBeLessThan(4);
    expect(all(1, 3, CARELESS).some(({ fell }) => fell)).toBe(true);
  });
  it('works now and then for a careless pilot with three engines, so that a beginner sees it once', () => {
    const won = Array.from({ length: 24 }, (_, n) => fly(ready(n + 1, { strength: 4, engines: 3 }), CARELESS)).filter(({ fell }) => fell).length;
    expect(won).toBeGreaterThanOrEqual(3);
    expect(won).toBeLessThanOrEqual(8);
  });
  it('says why it failed, and leaves a rock broken only when it did not', () => {
    const why = (engines: number, pilot: Pilot): unknown => fly(ready(3, { strength: 5, engines }), pilot).kept?.why;
    expect(why(1, NOBODY)).toBe('slow');
    expect(why(2, CARELESS)).toBe('burned');
    // Overburns to the end, and forgets to come back to the middle.
    expect(SEEDS.map((seed) => fly(ready(seed, { strength: 4, engines: 2 }), (state, run) => (secondsLeft(run) < 5 ? { across: 1, overburn: true } : STEADY(state, run))).kept?.why)).toContain('side');
    for (const { kept, state } of all(4, 1, STEADY)) { expect(kept?.why === null).toBe(kept?.breaks); expect(state.belt.map.some(({ broken }) => broken)).toBe(kept?.breaks); }
  });
  it('changes its mind only after half a second', () => {
    const state = ready(5, { strength: 4, engines: 2 });
    let says = 'holds', since = 0;
    apply(state, { type: 'ram', rock: 1 });
    // Swings from side to side as fast as it can, which makes what is likely change all the time.
    for (let run = state.burn.run; run?.phase === 'flying'; run = state.burn.run) {
      if (run.age % 5 === 0) apply(state, { type: 'steer', across: run.age % 10 === 0 ? 1 : -1 });
      if (secondsLeft(run) < 12 && !run.overburn) apply(state, { type: 'overburn', on: true });
      step(state);
      since += 1;
      if (run.says === says) continue;
      expect(since).toBeGreaterThanOrEqual(15);
      ({ says } = run);
      since = 0;
    }
  });
  it('lasts from 35 to 60 seconds, whatever the engines', () => {
    for (const engines of [1, 2, 3]) for (const pilot of [STEADY, CARELESS, NOBODY]) for (const { seconds } of all(4, engines, pilot)) { expect(seconds).toBeGreaterThan(33); expect(seconds).toBeLessThan(62); }
  });
  it('comes back from a save as it was', () => {
    const one = fly(ready(5, { strength: 4, engines: 2 }), STEADY, 700).state, two = JSON.parse(JSON.stringify(one)) as GameState;
    for (let n = 0; n < 300; n += 1) { step(one); step(two); }
    expect(two).toEqual(one);
  });
  it('stops everything else on the belt', () => {
    const state = ready(5, { strength: 4, engines: 2 }), before = { tick: state.tick, credits: state.credits };
    fly(state, STEADY);
    expect({ tick: state.tick, credits: state.credits }).toEqual(before);
    expect(state.burn.run).toBeNull();
  });
  /** A run on which nothing of ours shoots but catchers, with these on their way and the furthest first in the list. */
  function caught(kinds: readonly Threat['kind'][], far: number): { state: GameState; run: Run; events: GameEvent[] } {
    const state = ready(5, { strength: 4, engines: 2 }), [anvil, theirs] = state.rocks;
    apply(state, { type: 'ram', rock: theirs?.rock ?? -1 });
    anvil.buildings = anvil.buildings.map((b) => (b.kind === 'turret' ? { ...b, kind: 'catcher', on: true } : b));
    const { run } = state.burn, events: GameEvent[] = [];
    if (run === null) throw new Error('The run did not begin');
    run.far = far;
    for (let n = 0; n < 45; n += 1) {
      // Only what is set here is on its way.
      run.threats = n === 0 ? kinds.map((kind, k) => ({ id: 900 + k, kind, x: 0, z: 300 - 90 * k, up: 60, drift: 0, to: 0, hp: kind === 'missile' ? 1 : 9, age: 1, cool: 900 })) : run.threats.filter(({ id }) => id >= 900 && id < 910);
      events.push(...step(state));
    }
    return { state, run, events };
  }
  it('lets catchers shoot at missiles only, and takes away the one that was hit', () => {
    const { run, events } = caught(['missile', 'ship'], 1500);
    expect(events.flatMap((e) => (e.type === 'ramDown' ? [e.what] : []))).toEqual(['missile']);
    expect(run.threats.filter(({ id }) => id >= 900 && id < 910).map(({ kind, hp }) => [kind, hp])).toEqual([['ship', 9]]);
  });
  it('leaves catchers at rest without a missile, however near their guns are', () => {
    const { state, events } = caught(['ship'], 900), catchers = state.rocks[0].buildings.filter(({ kind }) => kind === 'catcher');
    expect(catchers.length).toBeGreaterThan(0);
    for (const { aim } of catchers) expect(aim).toBeCloseTo(1.5 * Math.PI, 5);
    expect(events.filter((e) => e.type === 'ramShot' && e.building !== null && catchers.some(({ id }) => id === e.building))).toEqual([]);
  });
  it('can be left until the last seconds, and not after', () => {
    const early = fly(ready(5, { strength: 4, engines: 2 }), STEADY, 600).state;
    apply(early, { type: 'veer' });
    expect(early.burn.run?.phase).toBe('veered');
    const late = ready(5, { strength: 4, engines: 2 });
    fly(late, STEADY, 1);
    while (late.burn.run !== null && canVeer(late.burn.run)) step(late);
    apply(late, { type: 'veer' });
    expect(late.burn.run?.phase).toBe('flying');
  });
  it('takes our command centre only when it said so while there was time to turn away', () => {
    for (const strength of [4, 5]) for (const seed of SEEDS) {
      const state = ready(seed, { strength, engines: 1 });
      fly(state, NOBODY, 1);
      let said = false;
      for (let run = state.burn.run; run?.phase === 'flying'; run = state.burn.run) { if (canVeer(run)) said = run.says === 'deadly'; step(state); }
      if (!state.rocks[0].buildings.some(({ kind }) => kind === 'command')) expect(said).toBe(true);
    }
  });
});

/** A crash in a contract that breaking somebody wins, with the dust still up. Their command centre has gone only when they were weak. */
function crashed(strength: number): GameState {
  const state = ready(3, { strength, engines: 3 });
  Object.assign(state, { contract: '6' });
  state.relations.trust.hollum = 0;
  fly(state, STEADY, 5000);
  expect(state.burn.run?.phase).toBe('crash');
  return state;
}
const goHome = (state: GameState): string[] => [...apply(state, { type: 'hurry' }), ...apply(state, { type: 'home' })].map(({ type }) => type);
const loseCommand = (state: GameState): void => { state.rocks[0].buildings = state.rocks[0].buildings.filter(({ kind }) => kind !== 'command'); };
describe('a contract that a crash decides', () => {
  it('is won only when the crash has been watched to its end, even if both command centres went', () => {
    for (const both of [false, true]) {
      const state = crashed(1);
      if (both) loseCommand(state);
      expect(state.relations.broken).toEqual(['grund']);
      expect(state.result).toBeNull();
      expect(goHome(state)).toEqual(['ramOver', 'won']);
      expect(state.result).toBe('won');
    }
  });
  it('is lost when only our command centre went', () => {
    const state = crashed(5);
    state.relations.broken = [];
    loseCommand(state);
    expect(goHome(state)).toEqual(['ramOver', 'lost']);
  });
  it('is kept in a save made while our command centre is gone and the dust still up', () => {
    const state = crashed(5), profile = { ...newProfile(3), contract: '3a' as const, flown: true, run: state };
    Object.assign(state, { contract: '3a' });
    loseCommand(state);
    expect(parseProfile(JSON.stringify(profile))?.run?.burn.run?.phase).toBe('crash');
    // Without a crash under way nothing explains it.
    state.burn.run = null;
    expect(parseProfile(JSON.stringify(profile))?.run).toBeNull();
    // But one that is over counts, won or lost: both command centres can go in the crash that wins contract 6.
    state.result = 'won';
    expect(parseProfile(JSON.stringify(profile))?.path).toEqual(['3a']);
    state.result = 'lost';
    expect(parseProfile(JSON.stringify(profile))).toMatchObject({ path: [], licences: profile.licences - 1 });
  });
});

it('says who is broken when that has met the goal, and how the trust stands before', () => {
  const state = newGame('6', 3), said = (...broken: Rival[]): Progress => { state.relations.broken = broken; return goalOf(state); };
  Object.assign(state.relations.trust, { hollum: 0, grund: 2 });
  expect(said()).toMatchObject({ done: 0, text: 'Trust with both: 0 of 4' });
  expect(said('kryll').done).toBe(0);
  expect(said('hollum')).toEqual({ done: 4, of: 4, text: 'Odo’s command is broken' });
  expect(said('grund').text).toBe('The Elder’s command is broken');
  expect(said('grund', 'hollum').text).toBe('Both commands are broken');
});

describe('what ramming somebody costs', () => {
  const trusted = (strength: number, truce: boolean): GameState => {
    const state = ready(3, { strength, engines: 3 });
    Object.assign(state.relations.trust, { grund: 4, hollum: 4, kryll: 2 });
    if (truce) state.relations.truce.grund = 0;
    return state;
  };
  const rockOf = (state: GameState): number => state.rocks[1]?.rock ?? 0;
  it('is all their trust, a grudge, and some of the trust of whoever liked us, just as the card says', () => {
    for (const strength of [1, 5]) for (const truce of [false, true]) {
      const state = trusted(strength, truce), said = ramCosts(state, rockOf(state)), before = { ...state.relations.trust };
      const { kept } = fly(state, strength === 1 ? STEADY : NOBODY);
      expect(kept?.breaks).toBe(strength === 1);
      expect(state.relations.trust).toEqual(truce ? { grund: 0, hollum: 2, kryll: 1 } : { grund: 0, hollum: 3, kryll: 2 });
      expect(state.relations.grudge).toEqual({ grund: 2, hollum: 0, kryll: 0 });
      for (const who of ['grund', 'hollum', 'kryll'] as const) expect(said.lost[who]).toBe(before[who] - state.relations.trust[who]);
      expect(said.truce).toBe(truce);
    }
  });
  it('is nothing when we veer off in time', () => {
    const state = trusted(4, false);
    fly(state, NOBODY, 60);
    apply(state, { type: 'veer' });
    while (state.burn.run !== null) step(state);
    expect(state.relations).toMatchObject({ trust: { grund: 4, hollum: 4, kryll: 2 }, grudge: { grund: 0 } });
  });
});

describe('whoever has been broken', () => {
  /** Right after a crash with the Elder, who had asked for all sorts of things. */
  const after = (strength: number): { readonly state: GameState; readonly events: string[]; readonly credits: number } => {
    const state = ready(3, { strength, engines: 3 }), { relations } = state;
    Object.assign(state, { contract: '6' });
    Object.assign(relations.trust, { grund: 2, hollum: 2 });
    state.orders.open.push({ id: 0, who: 'grund', ore: 'verdite', crates: 20, sent: 6, unpaid: 1, pay: 400, due: state.tick + 9 * DAY, passed: false }, { id: 1, who: 'hollum', ore: 'ember', crates: 20, sent: 0, unpaid: 0, pay: 400, due: state.tick + 90 * DAY, passed: false });
    ring(state, 'grund', 'orderOffer', []);
    ring(state, 'hollum', 'orderOffer', []);
    relations.deals.push({ who: 'grund', sent: 0, kept: 1, missed: 1, fresh: false });
    relations.owed = 3;
    // Still in the dust, so that the way home can be watched.
    fly(state, strength === 1 ? STEADY : NOBODY, 5000);
    // The contract would be won here.
    Object.assign(state, { contract: '7' });
    const { credits } = state;
    return { state, credits, events: goHome(state) };
  };
  it('asks for nothing any more, and what was open closes with a word and without costing trust', () => {
    const { state, events, credits } = after(1), trust = { ...state.relations.trust };
    expect(events).toContain('letGo');
    expect(state.orders.open.map(({ who }) => who)).toEqual(['hollum']);
    expect(state.relations.calls.map(({ who }) => who)).toEqual(['hollum']);
    expect(state.relations.deals).toEqual([]);
    expect(state.relations.said.grund?.about).toBe('defeated');
    // Five crates had gone already, and those are paid for.
    expect(state.credits).toBeCloseTo(credits + 5 * priceOf(state, 'verdite'));
    const later: GameEvent[] = [];
    for (let n = 0; n < 30 * DAY; n += 1) later.push(...step(state));
    expect(later.filter((event) => 'who' in event && event.who === 'grund')).toEqual([]);
    expect(state.relations.trust).toEqual(trust);
  });
  it('is still owed everything when they held', () => {
    const { state, events } = after(5);
    expect(events).not.toContain('letGo');
    expect(state.orders.open).toHaveLength(2);
    expect(state.relations.calls).toHaveLength(2);
  });
  it('buys nothing, not even from a friend of Odo', () => {
    const state = newGame('4', 3, { ...PLAIN, captain: 'smuggler' });
    while (hauler(state).docked) step(state);
    expect(buyer(state, state.rocks[0])).toBe('odo');
    state.relations.broken.push('hollum');
    expect(buyer(state, state.rocks[0])).toBeNull();
  });
});
it('costs no trust, and no truce, when an agent has put the blame on somebody else', () => {
  const state = ready(3, { strength: 5, engines: 2 }), { relations } = state;
  Object.assign(relations.trust, { grund: 4, hollum: 4, kryll: 4 });
  relations.truce.grund = 0;
  relations.blame = { who: 'grund', on: 'kryll', until: null };
  expect(ramCosts(state, state.rocks[1]?.rock ?? 0)).toEqual({ lost: { grund: 0, hollum: 0, kryll: 0 }, truce: false, blamed: 'kryll' });
  fly(state, NOBODY);
  expect(relations).toMatchObject({ trust: { grund: 4, hollum: 4, kryll: 4 }, truce: { grund: 0 }, grudge: { grund: 0 } });
});

it('stops all ships from a broken rock, but not from another one that they have', () => {
  const quiet = (broken: boolean, second = false): Set<string> => {
    const state = newGame('3a', 4), mine = state.belt.map.find(({ owner }) => owner === 'kryll' || owner === 'hollum' || owner === 'grund'), who = mine?.owner, sent = new Set<string>();
    if (mine === undefined || who === undefined || who === null || who === 'us') throw new Error('Nobody there');
    mine.broken = broken;
    const free = state.belt.map.find(({ owner }) => owner === null);
    if (second && free !== undefined) free.owner = who;
    planRaid(state, { who, rock: 0, ships: 1, due: 12 * DAY }, []);
    if (nextRaid(state) !== null) sent.add('countdown');
    for (let n = 0; n < 40 * DAY; n += 1) for (const event of step(state)) if (event.type === 'setOff' && event.journey.side === who) sent.add(event.journey.kind);
    return sent;
  };
  expect([...quiet(false)]).toEqual(expect.arrayContaining(['countdown', 'scout', 'raid']));
  expect([...quiet(true)]).toEqual([]);
  expect([...quiet(true, true)]).toEqual(expect.arrayContaining(['countdown', 'scout', 'raid']));
});

describe('a run with a captain or a blueprint that is about engines', () => {
  const runs = (setup: Partial<Setup>, engines: number): ReturnType<typeof fly>[] => SEEDS.map((seed) => fly(ready(seed, { strength: 4, engines }, setup), STEADY));
  const fell = (of: ReturnType<typeof fly>[]): number => of.filter((run) => run.fell).length;
  it('is quicker and hits harder for the racer', () => {
    const usual = runs({}, 1), racer = runs({ captain: 'racer' }, 1);
    expect(mean(racer.map(({ seconds }) => seconds))).toBeLessThan(mean(usual.map(({ seconds }) => seconds)) * 0.9);
    expect(fell(racer)).toBeGreaterThan(fell(usual));
  });
  it('costs no ember with one cold engine, and one less with more', () => {
    for (const [engines, left] of [[1, 9], [2, 8]] as const) { const state = ready(3, { strength: 4, engines }, { blueprints: ['cold'] }); apply(state, { type: 'ram', rock: state.rocks[1]?.rock ?? 0 }); expect(state.rocks[0].stores.ember).toBe(left); }
  });
});
