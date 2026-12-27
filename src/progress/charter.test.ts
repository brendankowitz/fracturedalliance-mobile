/** What makes one charter differ from the next: the captain, the blueprints, the sky, and what is kept for ever. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { beltOfDay, CODES } from '@game/code';
import * as contracts from '@game/contracts';
import { newGame } from '@game/newGame';
import { setupOf } from '@game/quick';
import { canSign } from '@game/relations';
import type { GameState } from '@game/state';
import { NEW_TALE } from '@game/tale';
import { CAPTAIN_IDS } from '@game/rules';
import { apply, step } from '@game/step';
import { afterLoss, afterWin, blueprintsFor, canSkipAhead, captainsFor, conditionOf, deal, isUntouched, newCharter, newProfile, parseProfile, pick, settle, type Profile } from './profile';

/** A finished round of the belt of one day. */
const seed = beltOfDay(20_700), belt = (filled: number): GameState => { const run = newGame('2', seed, setupOf(seed), 'quick'); run.quick.filled = filled; run.finds.unlocks.push('find:moss'); run.result = 'lost'; return run; };

afterEach(() => { vi.restoreAllMocks(); });
/** As it will be once every contract can be played. */
const everythingReady = (): void => { for (const id of Object.keys(contracts.CONTRACTS) as contracts.ContractId[]) vi.spyOn(contracts.CONTRACTS[id], 'ready', 'get').mockReturnValue(true); };
const seeds = Array.from({ length: 300 }, (_, n) => (n * 1361) % CODES);

describe('a new charter', () => {
  it('offers three captains, the same ones for the same belt code', () => {
    for (const seed of seeds) { expect(new Set(captainsFor(seed)).size).toBe(3); expect(captainsFor(seed)).toEqual(captainsFor(seed)); }
    expect(new Set(seeds.flatMap(captainsFor))).toEqual(new Set(CAPTAIN_IDS));
  });
  it('is the same for a friend with the same code: truth, rocks and sky', () => {
    const mine = afterWin(newCharter(newCharter(newProfile(8), 9), 4242, 'debtor'), '1', 80), theirs = afterWin(newCharter(newCharter(newCharter(newProfile(1), 2), 3), 4242, 'union'), '1', 70);
    expect(theirs.truth).toBe(mine.truth);
    expect(deal(theirs).rocks[0].site).toEqual(deal(mine).rocks[0].site);
    expect(conditionOf(theirs)).toBe(conditionOf(mine));
  });
  it('counts the first one only once, and plays by its captain\'s rules', () => {
    const first = newCharter(newProfile(3), 3, 'debtor');
    expect(first.charter).toBe(1);
    expect(isUntouched(first)).toBe(false);
    expect(deal(first).rules.unpaidEvery).toBe(10);
    expect(newCharter(first, 4, 'union').charter).toBe(2);
  });
  it('may start at contract 3 with two blueprints, once contract 4 was ever reached, in either story', () => {
    const far: Profile = { ...newProfile(3), contract: '5a' };
    expect(newCharter(far, 7, 'union', true)).toMatchObject({ contract: '2', path: ['1', '2'], picks: 2, licences: 3, plans: ['turret'], tale: { ...NEW_TALE, kept: [1, 2] } });
    expect(newCharter(far, 7, 'union')).toMatchObject({ contract: '1', picks: 0, tale: NEW_TALE });
    expect(newCharter({ ...far, contract: '2' }, 7, 'union', true)).toMatchObject({ contract: '1', picks: 0 });
    // Also charters later, by what the third contract has left behind.
    const again: Profile = { ...newProfile(3), contract: '3b' };
    for (const past of [{ plates: [1, 2, 3] }, { best: { '3a': 90 } }, { taleBest: { '3b': 90 } }]) expect(canSkipAhead({ ...again, ...past }), JSON.stringify(past)).toBe(true);
    for (const past of [{}, { plates: [1, 2] }, { best: { 1: 80, 2: 90 } }]) expect(canSkipAhead({ ...again, ...past }), JSON.stringify(past)).toBe(false);
  });
});

describe('the sky over a contract', () => {
  it('is quiet over the first of all, and over about half of the rest', () => {
    const later = seeds.map((seed) => conditionOf({ ...newCharter(newProfile(seed), seed, 'union'), contract: '3b' }));
    for (const seed of seeds.slice(0, 20)) expect(conditionOf(newCharter(newProfile(seed), seed, 'union'))).toBeNull();
    const quiet = later.filter((sky) => sky === null).length / later.length;
    expect(quiet).toBeGreaterThan(0.4);
    expect(quiet).toBeLessThan(0.6);
    expect(new Set(later).size).toBe(5);
    // Mines need a map to lie on.
    const mapped = seeds.map((seed) => conditionOf({ ...newCharter(newProfile(seed), seed, 'union'), contract: '3a' }));
    expect([later.includes('minefield'), mapped.includes('minefield')]).toEqual([false, true]);
  });
  it('stays the same when the contract is tried again', () => { const profile = { ...newCharter(newProfile(77), 77, 'union'), contract: '2' as const }; expect(conditionOf(afterLoss(profile))).toBe(conditionOf(profile)); });
});

it('holds no festival in the first two contracts, nor while Vex sends demands', () => {
  const skies = (contract: contracts.ContractId): (string | null)[] => seeds.map((seed) => conditionOf({ ...newCharter(newProfile(seed), seed, 'union'), charter: 2, contract }));
  for (const contract of ['1', '2', '4'] as const) expect(skies(contract)).not.toContain('festival');
  expect(new Set(skies('4')).size).toBe(5);
});
it('leaves the sky quiet over a charter from before there were captains', () => {
  for (const seed of seeds.slice(0, 40)) expect(conditionOf({ ...newProfile(seed), contract: '2' })).toBeNull();
});

describe('blueprints', () => {
  const won = afterWin(newCharter(newProfile(6), 6, 'union'), '1', 80);
  it('are three to choose one of after each contract won for the first time', () => {
    expect(blueprintsFor(won)).toHaveLength(3);
    const [id] = blueprintsFor(won);
    if (id === undefined) throw new Error('None');
    const picked = pick(won, id, null);
    expect(picked).toMatchObject({ blueprints: [id], picks: 0 });
    expect(blueprintsFor(picked)).toEqual([]);
    expect(blueprintsFor(afterWin({ ...picked, contract: '1' }, '1', 70))).toEqual([]);
    expect(blueprintsFor(afterWin(picked, '2', 70))).not.toContain(id);
  });
  it('are not taken when they were not offered', () => { expect(pick(won, 'glass', null)).toBe(won); });
  it('wait until there is something for them to change', () => {
    const offered = (): Set<string> => new Set(seeds.flatMap((seed) => blueprintsFor({ ...won, seed })));
    // Ships, missiles and engines are there, so what changes them is dealt. Before there was a contract with engines, that was not.
    for (const id of ['6', '7'] as const) vi.spyOn(contracts.CONTRACTS[id], 'ready', 'get').mockReturnValue(false);
    expect(offered()).not.toContain('cold');
    vi.restoreAllMocks();
    expect(offered()).toContain('cold');
    for (const id of ['glass', 'split']) expect(offered()).toContain(id);
    everythingReady();
    expect(offered().size).toBe(13);
  });
  it('remember the friend', () => {
    everythingReady();
    const seed = seeds.find((s) => blueprintsFor({ ...won, seed: s }).includes('friends')) ?? 0, picked = pick({ ...won, seed }, 'friends', 'grund');
    expect(deal({ ...picked, contract: '4' }).relations.trust.grund).toBe(3);
  });
});

describe('the open belt', () => {
  it('keeps the best for its shape, and costs the charter nothing', () => {
    const before = { ...newProfile(5), licences: 2 }, after = settle(settle(before, belt(9)), belt(4));
    expect(after).toMatchObject({ licences: 2, attempts: 0, contract: '1', quickRun: null, quickBest: { [setupOf(seed).shape]: 9 }, unlocks: ['find:moss'] });
  });
  it('keeps the best of the day only for the belt of that day', () => {
    const today: Profile = { ...newProfile(5), quickDay: { day: 20_700, best: 0 } };
    expect(settle(today, belt(6)).quickDay).toEqual({ day: 20_700, best: 6 });
    expect(settle({ ...today, quickDay: { day: 20_701, best: 0 } }, belt(6)).quickDay).toEqual({ day: 20_701, best: 0 });
  });
  it('comes back half played from a save, beside a contract', () => {
    const quickRun = newGame('2', seed, setupOf(seed), 'quick');
    for (let n = 0; n < 5000; n += 1) step(quickRun);
    const saved: Profile = { ...newProfile(5), run: deal(newProfile(5)), quickRun };
    expect(parseProfile(JSON.stringify(saved))).toEqual(saved);
    // Neither may stand in for the other.
    expect(parseProfile(JSON.stringify({ ...saved, run: quickRun, quickRun: saved.run, contract: '2' }))).toMatchObject({ run: null, quickRun: null });
  });
});

it('forgets what was said in the last contract, but not who has been met', () => {
  const profile = { ...newProfile(5), heard: ['hello', 'captain-marlow'] };
  for (const after of [afterWin(profile, '1', 80), afterLoss(profile)]) expect(after.heard).toEqual(['captain-marlow']);
  expect(newCharter(profile, 9).heard).toEqual([]);
});

it('keeps what a quick round turned up while a contract was under way, won or lost', () => {
  for (const result of ['won', 'lost'] as const) {
    const start = { ...newProfile(3), unlocks: ['find:cat'] }, run = deal(start), round = belt(4);
    round.finds.unlocks = ['find:dog'];
    run.finds.unlocks.push('find:egg');
    run.result = result;
    expect([...settle(settle({ ...start, run }, round), run).unlocks].sort()).toEqual(['find:cat', 'find:dog', 'find:egg']);
  }
});

describe('contract 6 in a charter', () => {
  const near = (path: readonly contracts.ContractId[]): Profile => ({ ...newProfile(5), contract: '6', path, trust: { kryll: 5, hollum: 5, grund: 5 } });
  it('starts with trust 2 at most between the two at war, so that peace takes more than two signatures', () => {
    const start = near(['1', '2', '3b', '4', '5a']), state = deal(start);
    expect(state.relations.trust).toEqual({ kryll: 3, hollum: 2, grund: 2 });
    expect([canSign(state, 'hollum'), canSign(state, 'grund')]).toEqual([false, false]);
    // An old friend is one here too.
    expect(deal({ ...start, blueprints: ['friends'], friend: 'grund' }).relations.trust).toEqual({ kryll: 3, hollum: 2, grund: 3 });
  });
  it('leaves the trust alone in a war that is already going on', () => {
    const start = near(['1', '2', '3b', '4', '5a']), run = deal(start);
    Object.assign(run.relations.trust, { hollum: 3, grund: 3 });
    step(run);
    expect(parseProfile(JSON.stringify({ ...start, run }))?.run?.relations.trust).toMatchObject({ hollum: 3, grund: 3 });
  });
  it('lends whichever of ships and missiles was never used', () => {
    expect((['5a', '5b'] as const).map((five) => deal(near(['1', '2', '3b', '4', five])).sides.loan)).toEqual(['missiles', 'ships']);
  });
  it('is kept for Tribunal: whom we stood against, their trust, and the sixth plate', () => {
    const start = near(['1', '2', '3b', '4', '5b']), run = deal(start);
    apply(run, { type: 'side', ally: 'grund' });
    run.relations.trust.hollum = 0;
    run.result = 'won';
    const after = settle({ ...start, run }, run), saved = parseProfile(JSON.stringify(after));
    expect(saved).toMatchObject({ refused: 'hollum', trust: { hollum: 0, grund: 2 } });
    expect(saved?.plates).toContain(6);
    // A save from before there was a war has stood against nobody.
    expect(parseProfile(JSON.stringify({ ...after, refused: undefined }))?.refused).toBeNull();
  });
});
