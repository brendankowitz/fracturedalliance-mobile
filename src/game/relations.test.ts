import { describe, expect, it } from 'vitest';
import { PEOPLE } from '../story/people';
import { DAY } from './content';
import { breaksTruce } from './fleet';
import { lookOf, WAR } from './hulls';
import { newGame } from './newGame';
import { launch, planRaid, strike, warning } from './raid';
import { NEW_TALE } from './tale';
import { agentDays, AGENTS, atPeace, canAnger, canGift, canSend, canSign, canVisit, DEMAND, dealWith, GIFT, giftFor, homeOf, ifMet, isRaiding, provoke, raidsBy, relations, ring, RIVALS, shipsIfMet, speak, TRUCE, truceLeft } from './relations';
import { PLAIN, STANDARD } from './rules';
import { newBuilding, type GameState, type Rival } from './state';
import { isTurret } from './turrets';
import { apply, step } from './step';
import type { GameEvent } from './systems';
import { hauler } from './trade';

/** Keeps us standing through every raid, so that a contract can be watched for as long as it takes. */
const mend = (state: GameState): void => { for (const b of state.rocks[0].buildings) b.hurt = false; };
const days = (state: GameState, n: number): GameEvent[] => {
  const events: GameEvent[] = [];
  for (let tick = 0; tick < n * DAY; tick += 1) { events.push(...step(state)); mend(state); }
  return events;
};
/** Contract 5a makes no demands, so that nothing but the rule in question moves. */
function calm(trust = 3, contract: '4' | '5a' = '5a'): GameState {
  const state = newGame(contract, 8);
  for (const who of RIVALS) state.relations.trust[who] = trust;
  return state;
}
const about = (state: GameState, who: Rival): string[] => state.relations.calls.filter((call) => call.who === who).map((call) => call.about);

it('says everything once before anything twice in the new story, and as ever in the old one', () => {
  const lines = (tale: typeof NEW_TALE | null): readonly number[] => {
    const state = newGame('6', 8, { ...PLAIN, tale });
    return Array.from({ length: 6 }, () => { ring(state, 'hollum', 'attack', []); speak(state, 'grund', 'greeting'); expect(relations.slice?.whole(state.relations)).toBe(true); return state.relations.calls.at(-1)?.line ?? -1; });
  };
  const told = lines(NEW_TALE), [first = 0, ...later] = lines(null);
  expect(new Set(told.map((line) => line % 6)).size).toBe(6);
  expect(later).toEqual([2, 4, 6, 8, 10].map((n) => first + n));
});

describe('a truce', () => {
  it('is offered once at trust 3, and can be signed then and not before', () => {
    const state = calm(2);
    apply(state, { type: 'truce', who: 'hollum' });
    expect(atPeace(state, 'hollum')).toBe(false);
    state.relations.trust.hollum = 3;
    days(state, 3);
    expect(about(state, 'hollum')).toEqual(['truceOffer']);
    expect(apply(state, { type: 'truce', who: 'hollum' })).toContainEqual({ type: 'truceSigned', who: 'hollum' });
    expect(about(state, 'hollum')).toEqual([]);
    expect(truceLeft(state, 'hollum')).toBe(TRUCE.days * DAY);
  });
  it('earns the same when it is signed in the middle of a day', () => {
    const state = calm();
    for (let n = 0; n < 77; n += 1) step(state);
    apply(state, { type: 'truce', who: 'grund' });
    days(state, 19);
    expect(state.relations.trust.grund).toBe(3);
    days(state, 2);
    expect(state.relations.trust.grund).toBe(4);
    expect(days(state, 21).filter((event) => event.type === 'truceOver')).toHaveLength(1);
    expect(state.relations.trust.grund).toBe(5);
  });
  it('earns 1 trust for every 20 days kept, and runs out after 40', () => {
    const state = calm();
    apply(state, { type: 'truce', who: 'grund' });
    days(state, 19);
    expect(state.relations.trust.grund).toBe(3);
    days(state, 2);
    expect(state.relations.trust.grund).toBe(4);
    expect(days(state, 20)).toContainEqual({ type: 'truceOver', who: 'grund' });
    expect(state.relations.trust.grund).toBe(5);
  });
  it('cannot be signed while a raid of theirs is announced or on its way, and never calls one off', () => {
    const state = calm(5, '4');
    days(state, 9);
    apply(state, { type: 'answer', met: false });
    let landed = 0;
    for (let n = 0; n < 12 * DAY && landed === 0; n += 1) {
      expect(isRaiding(state, 'kryll')).toBe(true);
      apply(state, { type: 'truce', who: 'kryll' });
      expect(atPeace(state, 'kryll')).toBe(false);
      if (step(state).some((event) => event.type === 'raid')) landed = state.tick;
    }
    expect(landed).toBeGreaterThan(0);
    apply(state, { type: 'truce', who: 'kryll' });
    expect(atPeace(state, 'kryll')).toBe(false);
    days(state, 8);
    expect(isRaiding(state, 'kryll')).toBe(false);
    apply(state, { type: 'truce', who: 'kryll' });
    expect(atPeace(state, 'kryll')).toBe(true);
  });
  it('is no longer offered once trust falls below 3, and is offered again when it is back', () => {
    const state = calm();
    days(state, 2);
    expect(about(state, 'hollum')).toEqual(['truceOffer']);
    state.relations.trust.hollum = 2;
    step(state);
    expect(about(state, 'hollum')).toEqual([]);
    state.relations.trust.hollum = 3;
    days(state, 2);
    expect(about(state, 'hollum')).toEqual(['truceOffer']);
  });
  it.each(['kryll', 'hollum'] as const)('is only broken by %s with a slightly wrong call at least 6 days before the raid', (who) => {
    const state = calm();
    apply(state, { type: 'truce', who });
    // Past the first day that either comes, and past the trust that 20 days of truce bring.
    days(state, 27);
    state.relations.trust[who] = 0;
    let warned = 0, landed = 0;
    for (let n = 0; n < 20 * DAY && landed === 0; n += 1) {
      const events = step(state);
      mend(state);
      if (warned === 0 && about(state, who).includes('breakingWarning')) { warned = state.tick; expect(atPeace(state, who)).toBe(true); }
      // The gunship comes and goes as it likes.
      if (events.some((event) => event.type === 'raid') && !state.rocks[0].ships.some(({ hull }) => hull === 'contempt')) landed = state.tick;
    }
    expect(warned).toBeGreaterThan(0);
    expect(landed - warned).toBeGreaterThanOrEqual(6 * DAY);
    expect(atPeace(state, who)).toBe(false);
  });
  it('is never broken by the Grund, whatever they think of us', () => {
    const state = calm();
    apply(state, { type: 'truce', who: 'grund' });
    state.relations.trust.grund = 0;
    days(state, 39);
    expect(atPeace(state, 'grund')).toBe(true);
    expect(state.relations.raids.grund.sent).toBe(0);
  });
});

it('nobody sends help in a contract without Comms, however well they think of us', () => {
  const help = (contract: '3a' | '4'): boolean => {
    const state = newGame(contract, 8);
    for (const who of RIVALS) state.relations.trust[who] = 5;
    planRaid(state, { who: 'kryll', rock: 0, ships: 2, due: state.tick + 2 * DAY }, []);
    return days(state, 8).some((event) => event.type === 'help');
  };
  expect([help('3a'), help('4')]).toEqual([false, true]);
});

describe('no trust at all', () => {
  it('brings Vex and Odo again and again, and never sooner than announced', () => {
    const state = calm(0);
    expect(days(state, 25).some((event) => event.type === 'raid')).toBe(false);
    expect(days(state, 56).filter((event) => event.type === 'raid').length).toBeGreaterThanOrEqual(3);
    expect(state.relations.raids.kryll.sent).toBeGreaterThanOrEqual(2);
    expect(state.relations.raids.hollum.sent).toBeGreaterThanOrEqual(2);
    expect(state.relations.raids.grund.sent).toBe(0);
  });
  it('never brings two raids by the same rival within 8 days, whatever they are about', () => {
    const state = newGame('4', 8);
    state.relations.trust.kryll = 0;
    const due = new Set<number>();
    for (let n = 0; n < 110 * DAY && state.result === null; n += 1) { step(state); mend(state); for (const raid of state.raid.coming) if (raid.who === 'kryll') due.add(raid.due); }
    const all = [...due].sort((a, b) => a - b);
    expect(all.length).toBeGreaterThan(5);
    all.slice(1).forEach((tick, n) => { expect(tick - (all[n] ?? 0)).toBeGreaterThanOrEqual(8 * DAY); });
  });
  it('waits for 8 days after any raid of theirs, also one that something else has sent to another rock', () => {
    const state = calm(1), rock = state.belt.map.find(({ owner }) => owner === null)?.id ?? 0;
    state.relations.trust.kryll = 0;
    state.tick = 35 * DAY;
    state.raid.coming = [{ who: 'kryll', rock, ships: 2, volleys: 1, due: state.tick + 5 * DAY }];
    days(state, 1);
    const [one = 0, other = 0] = raidsBy(state, 'kryll').sort((a, b) => a - b);
    expect(other - one).toBeGreaterThanOrEqual(8 * DAY);
  });
  it('waits for 8 days after a raid that something else sent has landed', () => {
    const state = calm(1);
    state.tick = 35 * DAY;
    planRaid(state, { who: 'hollum', rock: 0, ships: 2, due: state.tick + 5 * DAY }, []);
    let landed = 0;
    for (let n = 0; n < 9 * DAY && landed === 0; n += 1) if (step(state).some((event) => event.type === 'raid')) landed = state.tick;
    expect(landed).toBeGreaterThan(0);
    state.relations.trust.hollum = 0;
    days(state, 6);
    for (const due of raidsBy(state, 'hollum')) expect(due - landed).toBeGreaterThanOrEqual(8 * DAY);
    expect(raidsBy(state, 'hollum')).not.toEqual([]);
  });
  it('notes a raid only for whoever has arrived, and not for others who are still over the rock', () => {
    const state = newGame('4', 8), due = state.tick + 6 * DAY;
    planRaid(state, { who: 'hollum', rock: 0, ships: 1, volleys: 40, due }, []);
    planRaid(state, { who: 'kryll', rock: 0, ships: 1, due: due + DAY + 20 }, []);
    const came: number[] = [];
    for (let n = 0; n < 9 * DAY && came.length < 2; n += 1) if (step(state).some((event) => event.type === 'raid')) came.push(state.tick);
    expect(state.rocks[0].ships.some(({ side }) => side === 'hollum')).toBe(true);
    expect([state.relations.raids.hollum.last, state.relations.raids.kryll.last]).toEqual(came);
  });
  it.each([['the day after', [1], [8]], ['four days after', [4], [8]], ['twice after', [4, 12], [8, 16]], ['long after', [12], [12]]] as const)('a raid from a find comes when the find says, and one of their own that was due %s waits', (_, own, waits) => {
    const state = calm(3);
    state.tick = 35 * DAY;
    const find = state.tick + Math.ceil(STANDARD.raidWarningDays * DAY);
    state.raid.coming = own.map((after) => ({ who: 'kryll' as const, rock: 0, ships: 3, volleys: 1, due: find + after * DAY }));
    state.relations.raids.kryll = { sent: own.length, last: find + (own.at(-1) ?? 0) * DAY };
    apply(state, { type: 'effect', rock: 0, effect: { raid: { who: 'kryll', ships: 2 } } });
    const dues = raidsBy(state, 'kryll').sort((a, b) => a - b), last = find + (waits.at(-1) ?? 0) * DAY;
    expect(dues).toEqual([find, ...waits.map((after) => find + after * DAY)]);
    expect(state.relations.raids.kryll.last).toBe(last);
    // The landing of the first does not hide the later one either.
    state.relations.trust.kryll = 0;
    days(state, Math.ceil(STANDARD.raidWarningDays) + 1);
    expect(state.tick).toBeGreaterThan(find);
    expect(state.relations.raids.kryll.last).toBeGreaterThanOrEqual(last);
  });
  /** A war on day 20: what is planned, by days ahead, and then the find that brings Odo's hired ships. */
  function found(coming: readonly (readonly [Rival, number])[], hunt: number): { readonly state: GameState; readonly find: number } {
    const state = calm(3);
    state.tick = 20 * DAY;
    const { tick, fleet: { contempt } } = state, find = tick + Math.ceil(STANDARD.raidWarningDays * DAY);
    if (contempt === null) throw new Error('5a has a gunship');
    contempt.next = tick + hunt * DAY;
    state.raid.coming = coming.map(([who, ahead]) => ({ who, rock: 0, ships: 1, volleys: 1, due: tick + ahead * DAY }));
    apply(state, { type: 'effect', rock: 0, effect: { raid: { who: 'hollum', ships: 2 } } });
    return { state, find };
  }
  const apart = (dues: readonly number[]): number => Math.min(...dues.slice().sort((a, b) => a - b).map((due, n, all) => due - (all[n - 1] ?? -Infinity)));
  it('puts nobody off to a day on which somebody else comes', () => {
    const { state, find } = found([['hollum', 6], ['kryll', STANDARD.raidWarningDays + 8]], 40);
    expect(raidsBy(state, 'hollum')).toContain(find);
    expect(raidsBy(state, 'hollum')).toHaveLength(2);
    expect(apart([...raidsBy(state, 'hollum'), ...raidsBy(state, 'kryll')])).toBeGreaterThanOrEqual(DAY);
  });
  it('lets another rival and the gunship make way for a find, too', () => {
    for (const [vex, hunt] of [[STANDARD.raidWarningDays + 0.1, 40], [20, STANDARD.raidWarningDays], [20, STANDARD.raidWarningDays + 0.9], [STANDARD.raidWarningDays + 8, STANDARD.raidWarningDays + 8.5]] as const) {
      const { state, find } = found([['hollum', 6], ['kryll', vex], ['kryll', vex + 8]], hunt), next = state.fleet.contempt?.next ?? null;
      expect(next).not.toBeNull();
      expect(raidsBy(state, 'hollum')).toContain(find);
      expect(apart([...raidsBy(state, 'hollum'), ...raidsBy(state, 'kryll'), next ?? 0])).toBeGreaterThanOrEqual(DAY - 1);
      expect(apart(raidsBy(state, 'kryll'))).toBeGreaterThanOrEqual(8 * DAY - 1);
    }
  });
  it('also puts off a raid that breaks a truce', () => {
    const state = calm(3), now = state.tick;
    state.relations.truce.kryll = now + 60 * DAY;
    state.relations.breaking.kryll = { due: now + 8 * DAY, ships: 3 };
    state.relations.raids.kryll = { sent: 1, last: now + 8 * DAY };
    apply(state, { type: 'effect', rock: 0, effect: { raid: { who: 'kryll', ships: 2 } } });
    const due = Math.max(...raidsBy(state, 'kryll'));
    expect(state.relations.breaking.kryll.due).toBe(due + 8 * DAY);
    expect(state.relations.raids.kryll.last).toBe(due + 8 * DAY);
  });
  it('brings nobody where there is no way to talk to them', () => {
    const state = newGame('2', 3);
    state.relations.trust.kryll = 0;
    days(state, 40);
    expect(state.relations.raids.kryll.sent).toBe(0);
  });
});

describe('the Grund', () => {
  it('never strike first, and pay back twice what was done to them', () => {
    const state = newGame('6', 8), home = homeOf(state, 'grund');
    if (home === undefined) throw new Error('The Grund have no rock here');
    const events: GameEvent[] = [], cells = home.buildings.filter((b) => b.kind !== 'command').slice(0, 3).map((b) => b.cell);
    for (const cell of cells) strike(state, home, cell, { x: 0, y: 0 }, events, { pierce: true });
    const hits = events.filter((event) => event.type === 'hit').length;
    relations.step(state, events);
    days(state, 1);
    const [back] = state.raid.coming;
    expect(hits).toBeGreaterThan(0);
    expect(back).toMatchObject({ who: 'grund', rock: 0 });
    expect((back?.ships ?? 0) * (back?.volleys ?? 0)).toBeGreaterThanOrEqual(2 * hits);
    expect(about(state, 'grund')).toContain('attack');
  });
});

describe('demands', () => {
  it('bring as many ships as the story says', () => {
    expect(PEOPLE.kryll.demands.map(({ refuse }) => refuse.effects?.flatMap((effect) => ('raid' in effect ? [effect.raid.ships] : []))[0])).toEqual([...DEMAND.ships]);
  });
  it('come every 12 days, and no answer is a no', () => {
    const state = newGame('4', 8), made: number[] = [];
    let before = 0;
    for (let n = 0; n < 72 * DAY && state.result === null; n += 1) { step(state); mend(state); if (state.relations.demands.made > before) { before += 1; made.push(Math.floor(state.tick / DAY) + 1); } }
    expect(made).toEqual([10, 22, 34, 46, 58, 70]);
    expect(state.relations.demands.refused).toBe(5);
    expect(state.relations.trust.kryll).toBe(0);
  });
  it('bring trust when met, and a raid with fair warning when refused', () => {
    const met = newGame('4', 8), refused = newGame('4', 8);
    for (const state of [met, refused]) days(state, 9);
    apply(met, { type: 'answer', met: true });
    expect(met.relations.trust.kryll).toBe(2);
    expect(met.raid.coming).toEqual([]);
    apply(refused, { type: 'answer', met: false });
    expect(refused.relations.trust.kryll).toBe(0);
    expect(refused.raid.coming).toMatchObject([{ who: 'kryll', ships: 2, due: refused.tick + 6 * DAY }]);
    expect(6 * DAY).toBeGreaterThan(warning(refused));
    // A second answer to the same demand changes nothing.
    expect(apply(refused, { type: 'answer', met: true })).toEqual([]);
  });
  /** Waits for the next demand, and answers it. */
  const answer = (state: GameState, met: boolean): void => {
    while (state.relations.demands.due === null) { step(state); mend(state); }
    apply(state, { type: 'answer', met });
  };
  it('bring trust and a raid when a second one in a row is met, and then the count starts again', () => {
    const state = newGame('4', 8);
    answer(state, true);
    expect([ifMet(state), state.raid.coming]).toEqual(['raid', []]);
    while (state.relations.demands.due === null) step(state);
    const ships = shipsIfMet(state);
    apply(state, { type: 'answer', met: true });
    expect(state.relations.trust.kryll).toBe(3);
    expect(state.raid.coming).toMatchObject([{ who: 'kryll', ships, due: state.tick + 6 * DAY }]);
    expect(ships).toBe(DEMAND.ships[1] * 2);
    expect(ifMet(state)).toBe('warning');
  });
  it('are safe to meet again after a refusal, and while a truce holds', () => {
    const state = newGame('4', 8);
    answer(state, true);
    answer(state, false);
    expect(ifMet(state)).toBe('warning');
    const signed = newGame('4', 8);
    answer(signed, true);
    signed.relations.trust.kryll = 3;
    apply(signed, { type: 'truce', who: 'kryll' });
    expect(ifMet(signed)).toBe('nothing');
    answer(signed, true);
    expect([signed.raid.coming, signed.relations.demands.row]).toEqual([[], 0]);
  });
});

describe('gifts and deals', () => {
  it('takes one gift from each contract', () => {
    const state = calm(1), [{ stores }] = state.rocks;
    stores[GIFT.likes.kryll] = 25;
    for (let n = 0; n < 2; n += 1) apply(state, { type: 'present', who: 'kryll', ore: GIFT.likes.kryll });
    expect(stores[GIFT.likes.kryll]).toBe(15);
    expect(state.relations.trust.kryll).toBe(2);
    expect(state.shipped).toBe(0);
  });
  it('are kept from the store by themselves, and two misses end one', () => {
    const state = calm(3, '4'), [{ stores }] = state.rocks;
    state.relations.trust.kryll = 3;
    expect(apply(state, { type: 'deal', who: 'hollum' })).toEqual([]);
    apply(state, { type: 'truce', who: 'hollum' });
    expect(apply(state, { type: 'deal', who: 'hollum' })).toEqual([{ type: 'dealSigned', who: 'hollum' }]);
    stores.ember = 6;
    const events = days(state, 14);
    expect(events).toContainEqual({ type: 'dealKept', who: 'hollum' });
    expect(state.shippedOf.ember).toBe(4);
    stores.ember = 0;
    const later = days(state, 24);
    expect(later).toContainEqual({ type: 'dealMissed', who: 'hollum' });
    expect(later).toContainEqual({ type: 'dealEnded', who: 'hollum' });
    expect(dealWith(state, 'hollum')).toBeUndefined();
  });
  it('puts what was promised aboard before anything we load ourselves', () => {
    const state = calm(3, '4'), [{ stores }] = state.rocks;
    apply(state, { type: 'truce', who: 'hollum' });
    apply(state, { type: 'deal', who: 'hollum' });
    while (!hauler(state).docked) { step(state); mend(state); }
    stores.ember = 5;
    apply(state, { type: 'load', rock: 0, ore: 'ember', crates: 5 });
    expect([dealWith(state, 'hollum')?.sent, stores.ember, state.shippedOf.ember]).toEqual([4, 0, 5]);
  });
  it('pay nothing for a crate that Marlow has a claim on', () => {
    const state = calm(3, '4'), [{ stores }] = state.rocks;
    apply(state, { type: 'truce', who: 'hollum' });
    apply(state, { type: 'deal', who: 'hollum' });
    while (!hauler(state).docked) { step(state); mend(state); }
    state.loan = { taken: true, owed: 3 };
    stores.ember = 4;
    const paid = apply(state, { type: 'load', rock: 0, ore: 'ember', crates: 1 }).flatMap((event) => (event.type === 'sold' ? [event.credits > 0] : []));
    expect(paid).toEqual([false, false, false, true]);
    expect(state.loan.owed).toBe(0);
  });
  it('thanks for the wrong ore, but brings no trust, and the right one can still be sent', () => {
    const state = calm(1), [{ stores }] = state.rocks;
    stores.verdite = 10;
    expect(giftFor(state, 'kryll')).toBe('verdite');
    apply(state, { type: 'present', who: 'kryll', ore: 'verdite' });
    expect(stores.verdite).toBe(0);
    expect(state.relations.trust.kryll).toBe(1);
    expect(state.relations.said.kryll?.about).toBe('giftUnwanted');
    stores.greyline = 10;
    apply(state, { type: 'present', who: 'kryll', ore: giftFor(state, 'kryll') });
    expect(state.relations.trust.kryll).toBe(2);
  });
  it('gives the Elder only water that our own buildings make', () => {
    const keeps = (tank: boolean): boolean => {
      const state = calm(3, '4'), [anvil] = state.rocks;
      apply(state, { type: 'truce', who: 'grund' });
      apply(state, { type: 'deal', who: 'grund' });
      if (tank) anvil.tanks.water = 60 * DAY;
      else for (const cell of [1, 2]) anvil.buildings.push(newBuilding((state.nextId += 1) - 1, 'water', cell, 0));
      return days(state, 14).some((event) => event.type === 'dealKept');
    };
    expect(keeps(true)).toBe(false);
    expect(keeps(false)).toBe(true);
  });
});

describe('an agent', () => {
  const sent = (task: 'look' | 'meddle' | 'frame', wanted: boolean): { readonly state: GameState; readonly who: Rival } => {
    for (let seed = 0; seed < 60; seed += 1) {
      const state = newGame('5a', seed), home = state.rocks.find((colony) => colony.owner !== 'us');
      if (home === undefined || home.owner === 'us') continue;
      const who = home.owner;
      for (const each of RIVALS) state.relations.trust[each] = 4;
      home.buildings.push(newBuilding((state.nextId += 1) - 1, 'turret', 1, 999), newBuilding((state.nextId += 1) - 1, 'catcher', 2, 999));
      state.credits = 1000;
      apply(state, { type: 'agent', who, task });
      expect(state.credits).toBe(1000 - AGENTS[task].cost);
      expect(canSend(state, who, task)).toBe(false);
      const done = days(state, agentDays(state, who) + 1).find((event) => event.type === 'agentDone');
      if (done?.type === 'agentDone' && done.caught === wanted) return { state, who };
    }
    throw new Error('Never came to that');
  };
  it('who is caught costs 2 trust', () => {
    const { state, who } = sent('frame', true);
    expect(state.relations.trust[who]).toBe(2);
    expect(state.relations.blame).toBeNull();
    expect(about(state, who)).toContain('agentCaught');
  });
  it('puts every turret to sleep for 10 days', () => {
    const { state, who } = sent('meddle', false), turrets = homeOf(state, who)?.buildings.filter(isTurret) ?? [];
    expect(turrets.map(({ kind }) => kind)).toEqual(expect.arrayContaining(['turret', 'catcher']));
    for (const turret of turrets) expect(turret.restUntil - state.tick).toBeGreaterThan(7 * DAY);
  });
  it('has somebody else blamed for one attack, truce or no truce', () => {
    const { state, who } = sent('frame', false);
    state.relations.truce[who] = state.tick;
    provoke(state, who, []);
    expect(atPeace(state, who)).toBe(true);
    days(state, 6);
    provoke(state, who, []);
    expect(atPeace(state, who)).toBe(false);
  });
  it('is no use for more than a look before there is anything to attack with', () => {
    const state = newGame('4', 8);
    state.credits = 1000;
    expect(canSend(state, 'kryll', 'look')).toBe(true);
    expect(canSend(state, 'kryll', 'meddle')).toBe(false);
  });
});

it('sends two ships at trust 5, against anybody but their own', () => {
  const state = calm(2);
  state.relations.trust.hollum = 5;
  planRaid(state, { who: 'kryll', rock: 0, ships: 2 }, []);
  while (state.rocks[0].ships.length === 0) step(state);
  expect(state.relations.helper).toBe('hollum');
  expect(state.rocks[0].ships.filter((ship) => ship.side === 'us' && ship.hull === 'raider')).toHaveLength(2);
});

describe('a smuggler with friends', () => {
  it('sells to Odo between haulers, which counts for the contract and not for a standing deal', () => {
    const state = newGame('4', 3, { ...PLAIN, captain: 'smuggler' }), [{ stores }] = state.rocks;
    while (hauler(state).docked || state.tick < 14 * DAY) step(state);
    state.relations.trust.hollum = 3;
    apply(state, { type: 'truce', who: 'hollum' });
    apply(state, { type: 'deal', who: 'hollum' });
    stores.ember = 6;
    const { credits, shipped } = state;
    apply(state, { type: 'load', rock: 0, ore: 'ember', crates: 6 });
    expect([stores.ember, state.shipped]).toEqual([0, shipped + 6]);
    expect(state.credits).toBeGreaterThan(credits);
    expect(state.relations.deals[0]?.sent).toBe(0);
  });
});

describe('in a war', () => {
  const war = (contract: '5a' | '5b'): { readonly state: GameState; readonly theirs: number } => {
    const state = newGame(contract, 8);
    state.belt.mines = [];
    for (const who of RIVALS) state.relations.trust[who] = 3;
    return { state, theirs: homeOf(state, 'kryll')?.rock ?? 0 };
  };
  const hunt = (state: GameState): number => state.fleet.contempt?.next ?? Infinity;
  /** Runs until the fleet is over a rock of theirs, or has turned back. */
  const arrive = (state: GameState): GameEvent[] => { const events: GameEvent[] = []; while (!events.some((event) => event.type === 'fleetTurned' || (event.type === 'raid' && event.rock !== 0))) events.push(...step(state)); return events; };
  it('does not take the gunship for a raid of theirs, so a truce can be signed while it hunts, and it hunts on', () => {
    const { state } = war('5a');
    while (!state.rocks[0].ships.some(({ hull }) => hull === 'contempt')) { step(state); mend(state); }
    expect(isRaiding(state, 'kryll')).toBe(false);
    apply(state, { type: 'truce', who: 'kryll' });
    expect(atPeace(state, 'kryll')).toBe(true);
    step(state);
    expect(state.rocks[0].ships.some(({ hull }) => hull === 'contempt')).toBe(true);
    // It covers nobody else: whoever else has ships over the same rock is raiding us.
    expect(isRaiding(state, 'hollum')).toBe(false);
    launch(state, state.rocks[0], { who: 'hollum', ships: 1, volleys: 2 }, []);
    expect(isRaiding(state, 'hollum')).toBe(true);
    expect(canSign(state, 'hollum')).toBe(false);
    // Raiders of their own are a raid, wherever the gunship is.
    planRaid(state, { who: 'kryll', rock: 0, ships: 2 }, []);
    expect(isRaiding(state, 'kryll')).toBe(true);
  });
  it('fights the gunship at its lair without breaking a truce, and leaves everything else there alone', () => {
    const { state, theirs } = war('5a');
    apply(state, { type: 'truce', who: 'kryll' });
    apply(state, { type: 'sendFleet', from: 0, to: theirs });
    const events = arrive(state), over = state.rocks.find(({ rock }) => rock === theirs), before = over?.buildings.length;
    expect(events.map(({ type }) => type)).not.toContain('truceBroken');
    expect(over?.ships.map(({ hull }) => hull).sort()).toEqual(['contempt', 'scout']);
    days(state, 2);
    expect(over?.buildings.filter(({ hurt }) => !hurt)).toHaveLength(before ?? 0);
    expect(atPeace(state, 'kryll')).toBe(true);
    expect(state.relations.known).toEqual(['kryll']);
  });
  it('has their turrets hold their fire over the lair under a truce, unless somebody else is blamed for the attack', () => {
    for (const framed of [false, true]) {
      const { state, theirs } = war('5a');
      homeOf(state, 'kryll')?.buildings.push(newBuilding(900, 'turret', 14, 180));
      apply(state, { type: 'truce', who: 'kryll' });
      if (framed) state.relations.blame = { who: 'kryll', on: 'grund', until: null };
      apply(state, { type: 'sendFleet', from: 0, to: theirs });
      arrive(state);
      const fired = days(state, 1).filter((event) => event.type === 'fired' && event.rock === theirs && event.building !== null);
      expect(fired.length > 0).toBe(framed);
    }
  });
  it('leaves their catchers and turrets free to shoot missiles down under a truce, while our ships are spared', () => {
    for (const kind of ['catcher', 'turret'] as const) {
      const { state, theirs } = war('5a'), over = homeOf(state, 'kryll');
      if (over === undefined) throw new Error('No lair');
      over.buildings = [...over.buildings.filter((b) => !isTurret(b)), newBuilding(900, kind, 14, 180)];
      apply(state, { type: 'truce', who: 'kryll' });
      apply(state, { type: 'sendFleet', from: 0, to: theirs });
      arrive(state);
      const shots = (events: readonly GameEvent[]): number => events.filter((event) => event.type === 'fired' && event.rock === theirs && event.building === 900).length;
      expect(over.ships.some(({ side }) => side === 'us')).toBe(true);
      expect(shots(days(state, 1))).toBe(0);
      const start = { x: 0, y: -430 };
      over.missiles.push({ id: 901, side: 'us', warhead: 'decoy', target: 7, ...start, start, bend: 0, heading: Math.PI / 2, high: 330, hp: 10, salvo: 902, age: 0, life: 105 });
      expect(shots(days(state, 1))).toBeGreaterThan(0);
    }
  });
  it('does not silence their turrets by signing in the middle of an attack on them', () => {
    const { state, theirs } = war('5a'), over = homeOf(state, 'kryll');
    if (over === undefined) throw new Error('No lair');
    over.buildings.push(newBuilding(900, 'turret', 14, 180));
    apply(state, { type: 'sendFleet', from: 0, to: theirs });
    arrive(state);
    over.ships = over.ships.filter(({ side }) => side === 'us');
    apply(state, { type: 'truce', who: 'kryll' });
    expect(atPeace(state, 'kryll')).toBe(true);
    expect(days(state, 1).some((event) => event.type === 'fired' && event.rock === theirs && event.building !== null)).toBe(true);
  });
  it('breaks a truce as soon as the fleet is sent to them while the gunship is out', () => {
    const { state, theirs } = war('5a');
    apply(state, { type: 'truce', who: 'kryll' });
    while (hunt(state) < Infinity) step(state);
    expect(breaksTruce(state, theirs)).toBe(true);
    expect(apply(state, { type: 'sendFleet', from: 0, to: theirs })).toContainEqual({ type: 'truceBroken', who: 'kryll' });
    expect(state.relations.trust).toEqual({ kryll: 0, hollum: 2, grund: 2 });
  });
  it('brings the fleet home when the gunship has gone out meanwhile, and keeps the truce', () => {
    const { state, theirs } = war('5a');
    apply(state, { type: 'truce', who: 'kryll' });
    while (hunt(state) - state.tick > warning(state) + 10) step(state);
    apply(state, { type: 'sendFleet', from: 0, to: theirs });
    expect(arrive(state).map(({ type }) => type)).toContain('fleetTurned');
    expect(atPeace(state, 'kryll')).toBe(true);
    expect(state.belt.journeys).toContainEqual(expect.objectContaining({ kind: 'fleet', to: 0 }));
  });
  it('holds nothing that happens to the Annex against us, and sends an agent there only for its turrets', () => {
    const { state, theirs } = war('5b'), annex = state.rocks.find(({ rock }) => rock === theirs);
    state.credits = 9000;
    if (annex === undefined) throw new Error('No Annex');
    const events: GameEvent[] = [], command = annex.buildings.find(({ kind }) => kind === 'command')?.cell ?? 0;
    for (const n of [1, 2]) strike(state, annex, command, { x: n, y: 0 }, events, { pierce: true });
    relations.step(state, events);
    expect(events.map(({ type }) => type)).toContain('fallen');
    expect(state.relations).toMatchObject({ trust: { kryll: 3 }, grudge: { kryll: 0 }, broken: [] });
    expect((['look', 'meddle', 'frame'] as const).filter((task) => canSend(state, 'kryll', task))).toEqual(['meddle']);
    expect(canVisit(state, 'kryll')).toBe(true);
    expect(canVisit(war('5a').state, 'kryll')).toBe(false);
  });
  it('sends help that can stand up to a warship, in the colours of whoever sent it', () => {
    const { state } = war('5a');
    state.relations.trust.grund = 5;
    planRaid(state, { who: 'kryll', rock: 0, ships: 2 }, []);
    while (state.relations.helper === null) { step(state); mend(state); }
    const help = state.rocks[0].ships.filter(({ side, hull }) => side === 'us' && hull === 'raider');
    expect(help.map((ship) => [ship.most, lookOf(ship, state.relations.helper)])).toEqual([[WAR.raider.hp, 'grund'], [WAR.raider.hp, 'grund']]);
    expect(state.fleet.ships).toHaveLength(1);
  });
});

describe('once the court has been opened', () => {
  const after = (vex: 'asked' | 'stormed' | null, contract: '6' | '7' = '6'): GameState => {
    const state = newGame(contract, 8, { ...PLAIN, tale: { kept: [], burned: [], vex, elder: contract === '7' ? 'asked' : null } });
    state.relations.trust.kryll = 0;
    return state;
  };
  const comes = (state: GameState): boolean => days(state, 60).some((event) => event.type === 'raid' && event.who === 'kryll');
  it('Vex never comes for us again, whatever they think of us', () => {
    expect(comes(after(null))).toBe(true);
    for (const vex of ['asked', 'stormed'] as const) for (const contract of ['6', '7'] as const) {
      const state = after(vex, contract);
      expect(canAnger(state, 'kryll')).toBe(false);
      expect(comes(state)).toBe(false);
      expect(about(state, 'kryll')).not.toContain('attack');
    }
  });
  it('a friend still signs and takes gifts, and an empty court does neither', () => {
    const [friend, empty] = [after('asked'), after('stormed')];
    for (const state of [friend, empty]) { state.relations.trust.kryll = 3; state.rocks[0].stores.greyline = GIFT.crates; }
    expect([friend, empty].map((state) => [canSign(state, 'kryll'), canGift(state, 'kryll', 'greyline')])).toEqual([[true, true], [false, false]]);
  });
});
