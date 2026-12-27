import { describe, expect, it, vi } from 'vitest';
import { CRATERS, goodCorners } from '@game/board';
import { addCrater, fits } from '@game/colony';
import { DAY, HAULER } from '@game/content';
import * as contracts from '@game/contracts';
import { newShip } from '@game/hulls';
import { newGame } from '@game/newGame';
import { newBuilding, type GameState } from '@game/state';
import { apply, step } from '@game/step';
import { SYSTEMS } from '@game/systems';
import { NEW_TALE } from '@game/tale';
import { readRun } from './check';
import { afterLoss, afterWin, choicesOf, choose, deal, isNewer, lasting, newCharter, newProfile, openProfile, parseProfile, settle, type Profile, type ProfileStore } from './profile';

/** The second contract in the middle of its first raid, with rounds in the air. */
function raided(): GameState {
  const run = newGame('2', 4), [anvil] = run.rocks;
  run.credits = 5000;
  for (const cell of [1, 2, 3, 6, 7, 8, 9]) if (fits(run, anvil, 'solar', cell)) anvil.buildings.push(newBuilding((run.nextId += 1) - 1, 'solar', cell, DAY));
  run.tick = 21 * DAY - 1;
  while (anvil.shots.length === 0) step(run);
  return run;
}

describe('a profile', () => {
  it('comes back from a save with its contract half played', () => {
    const run = deal(newProfile(5));
    for (let n = 0; n < 500; n += 1) step(run);
    const saved = { ...newProfile(5), run };
    expect(parseProfile(JSON.stringify(saved))).toEqual(saved);
  });
  it('is refused when damaged, and keeps the rest when only the contract is', () => {
    expect(parseProfile('{"version":1')).toBeNull();
    expect(parseProfile('{"version":9,"seed":1}')).toBeNull();
    expect(parseProfile(null)).toBeNull();
    expect(parseProfile(JSON.stringify({ ...newProfile(5), licences: 2, run: { version: 2 } }))).toMatchObject({ licences: 2, run: null });
  });
  it('knows of the voices only what somebody has set', () => {
    const old = { sound: true, leftHanded: false, calm: null }, read = (settings: object): unknown => parseProfile(JSON.stringify({ ...newProfile(5), settings }))?.settings.voices;
    expect([read({ ...old, sound: false }), read({ ...old, voices: true }), read({ ...old, voices: false }), read({ ...old, voices: 1 })]).toEqual([null, true, false, null]);
  });
  it('keeps what is good when single fields are damaged', () => {
    const good = { ...newProfile(5), contract: '2', plates: [1], best: { 1: 80 }, licences: 2, flown: true };
    const read = (damage: object): unknown => parseProfile(JSON.stringify({ ...good, ...damage }));
    for (const damage of [{ contract: 7 }, { contract: null }, { heard: null }, { heard: [4, null] }, { attempts: -1 }, { charter: 'x' }, { settings: { sound: 1 } }, { seed: null }, { run: [] }]) {
      expect(read(damage)).toMatchObject({ contract: '2', plates: [1], best: { 1: 80 }, licences: 2, flown: true, settings: { sound: true }, heard: [], attempts: 0, charter: 1, run: null });
    }
    expect(read({ plates: [1, 1, 9, null], best: { 1: 80, 2: 'x', 9: 4 }, licences: 99 })).toMatchObject({ plates: [1], best: { 1: 80 }, licences: 3 });
    expect(read({ plates: 'x', best: [], licences: null })).toMatchObject({ plates: [], best: {}, licences: 3 });
  });
  it('takes any contract the game can really save', () => {
    const run = newGame('2', 4), [anvil] = run.rocks;
    ['mine', 'vault', 'turret', 'shield'].forEach((kind, n) => {
      const cell = anvil.site.seams.findIndex((seam, c) => (kind === 'mine' ? seam === 'ember' : seam === null) && !anvil.site.craters.includes(c) && !anvil.buildings.some((b) => b.cell === c));
      anvil.buildings.push(newBuilding(run.nextId + n, kind as 'mine', cell, n * 60));
    });
    run.nextId += 4;
    run.credits = 50;
    apply(run, { type: 'loan' });
    const saved: Profile = { ...newProfile(5), contract: '2', run };
    const over = (): boolean => run.result !== null;
    let raided = false;
    while (!over() && run.tick < 110 * DAY) {
      step(run);
      raided ||= anvil.shots.length > 0;
      if (!over() && (run.tick % 97 === 0 || anvil.shots.length > 0)) expect(parseProfile(JSON.stringify(saved))?.run).toEqual(run);
    }
    expect(raided).toBe(true);
  });
  it('drops a contract with anything wrong in it, and nothing else', () => {
    const run = newGame('2', 4), [anvil] = run.rocks, [command] = anvil.buildings;
    const rock = (damage: object): object => ({ rocks: [{ ...anvil, ...damage }] });
    const filled = ['rules', ...SYSTEMS.flatMap(({ slice }) => slice?.name ?? [])];
    const bad: object[] = [
      ...Object.keys(run).filter((key) => !['result', 'captain', 'condition', 'tale'].includes(key) && !filled.includes(key)).map((key) => ({ [key]: null })),
      ...Object.keys(anvil).filter((key) => key !== 'focus').map((key) => rock({ [key]: null })),
      { rocks: undefined }, { seed: undefined }, { contract: undefined }, rock({ rock: undefined }), rock({ owner: undefined }), rock({ buildings: undefined }),
      { contract: '7' }, { contract: '1' }, { contract: 2 }, { tale: {} }, { tale: 'x' }, { tale: NEW_TALE }, { result: 'draw' }, { raid: { sent: 4 } }, { raid: { sent: 0, coming: [{}] } }, { rules: { seats: 'x' } }, { relations: { trust: { kryll: 9 } } },
      { rocks: [] }, { rocks: [anvil, anvil] }, rock({ owner: 'kryll' }), rock({ buildings: [null] }), rock({ buildings: [] }), rock({ buildings: [{ ...command, kind: 'castle' }] }),
      rock({ buildings: [{ ...command, cell: 36 }] }), rock({ buildings: [command, command] }), rock({ ships: [{}] }), rock({ shots: [null] }), rock({ stores: 'x' }), rock({ people: -1 }),
      rock({ site: { ...anvil.site, seams: [] } }), { nextId: 1 }, { prices: { ...run.prices, ember: { level: 1, history: [] } } }, { tick: 0.5 }, { credits: 'lots' },
    ];
    for (const damage of bad) {
      const saved = { ...newProfile(5), contract: '2', plates: [1], run: { ...run, ...damage } };
      expect(parseProfile(JSON.stringify(saved)), JSON.stringify(damage)).toMatchObject({ contract: '2', plates: [1], run: null });
    }
  });
  it('fills in any one field that a run was saved without, at every level', () => {
    const run = raided(), [anvil] = run.rocks, profile = { ...newProfile(5), contract: '2' as const, run };
    expect([anvil.ships.length, anvil.shots.length].every((n) => n > 0)).toBe(true);
    anvil.missiles.push({ id: run.nextId, side: 'kryll', warhead: 'blast', target: 3, x: 0, y: 0, heading: 1, high: 300, hp: 3, salvo: 0, start: { x: 0, y: 0 }, bend: 0, age: 0, life: 1e6 });
    run.nextId += 1;
    // Without these there is no telling which thing it was, or where.
    const itself = ['id', 'kind', 'cell', 'side', 'target', 'x', 'y', 'from', 'to', 'rock', 'owner', 'buildings', 'site'];
    const levels: [string, (copy: GameState) => object | undefined][] = [
      ['run', (s) => s], ['rules', (s) => s.rules], ['belt', (s) => s.belt], ['relations.trust', (s) => s.relations.trust], ['relations.demands', (s) => s.relations.demands], ['fleet.flagship', (s) => s.fleet.flagship], ['loan', (s) => s.loan], ['prices.ember', (s) => s.prices.ember],
      ['colony', (s) => s.rocks[0]], ['tanks', (s) => s.rocks[0].tanks], ['building', (s) => s.rocks[0].buildings[1]], ['ship', (s) => s.rocks[0].ships[0]], ['shot', (s) => s.rocks[0].shots[0]], ['missile', (s) => s.rocks[0].missiles[0]],
    ];
    for (const [name, find] of levels) for (const key of Object.keys(find(run) ?? {}).filter((k) => !itself.includes(k) && !(name === 'run' && ['contract', 'seed', 'rocks', 'nextId', 'raid'].includes(k)))) {
      const copy = structuredClone(profile), thing = find(copy.run);
      Reflect.deleteProperty(thing ?? {}, key);
      const read = parseProfile(JSON.stringify(copy))?.run ?? null;
      if (read === null) throw new Error(`The run was dropped without ${name}.${key}`);
      expect(find(read), `${name}.${key}`).toHaveProperty(key);
      for (let n = 0; n < 60; n += 1) step(read);
    }
  });
  it('deals the same gentle rock first, and new ones after that', () => {
    expect(deal(newProfile(1)).seed).toBe(deal(newProfile(2)).seed);
    expect(deal(afterLoss(newProfile(1))).seed).not.toBe(deal(newProfile(1)).seed);
  });
  it('deals a new rock every time, whether the last one was won or lost', () => {
    const seeds: number[] = [];
    let profile = newProfile(1);
    for (const won of [true, true, false, true, true, false, true]) {
      seeds.push(deal(profile).seed);
      profile = won ? afterWin(profile, profile.contract, 80) : afterLoss(profile);
    }
    expect(new Set(seeds).size).toBe(seeds.length);
  });
  it('costs a licence to lose, and keeps plates in a new charter', () => {
    const won = afterWin(newProfile(1), '1', 80);
    expect(won).toMatchObject({ contract: '2', plates: [1], best: { 1: 80 } });
    expect(afterWin(won, '1', 90).best[1]).toBe(80);
    expect(afterLoss(won).licences).toBe(2);
    expect(newCharter(afterLoss(won), 7)).toMatchObject({ licences: 3, contract: '1', plates: [1], charter: 2 });
  });
});

it('drops a run whose first rock is not Anvil, or whose rules would stop the haulers', () => {
  const bad = (change: (run: GameState) => object): unknown => {
    const run = newGame('1', 4);
    return parseProfile(JSON.stringify({ ...newProfile(5), licences: 2, run: { ...run, ...change(run) } }));
  };
  expect(bad(() => ({}))).not.toMatchObject({ run: null });
  for (const change of [
    (run: GameState) => ({ rocks: [{ ...run.rocks[0], rock: 3 }] }),
    (run: GameState) => ({ rules: { ...run.rules, haulerEvery: 0 } }),
    (run: GameState) => ({ rules: { ...run.rules, seats: 0.5 } }),
  ]) expect(bad(change)).toMatchObject({ licences: 2, run: null });
});

it('keeps the best days of contracts that only a later version can play', () => {
  expect(parseProfile(JSON.stringify({ ...newProfile(5), best: { 1: 80, '5a': 120, nonsense: 3 } }))?.best).toEqual({ 1: 80, '5a': 120 });
});

it('gives the plans for the twin turret to whoever could already build one before there were plans', () => {
  /** A save as it was then. */
  const old = (profile: Profile): Profile | null => parseProfile(JSON.stringify(profile, (key, value: unknown) => (key === 'plans' ? undefined : value)));
  const run = raided(), [anvil] = run.rocks;
  anvil.buildings.push(newBuilding((run.nextId += 1) - 1, 'turret', 20, DAY));
  const kept = old({ ...newProfile(4), contract: '2', path: ['1'], run });
  expect(kept?.run?.plans.owned).toEqual(['turret']);
  expect(kept?.run?.rocks[0].buildings).toEqual(anvil.buildings);
  // It is dealt again from the profile, and that one has them too.
  expect(kept?.plans).toEqual(['turret']);
  // Between two contracts, and in the first, where nobody had a turret yet.
  expect(old({ ...newProfile(4), contract: '3a', path: ['1', '2'] })?.plans).toEqual(['turret']);
  expect(old({ ...newProfile(4), contract: '2', path: ['1'] })?.plans).toEqual([]);
  expect(old(newProfile(4))?.plans).toEqual([]);
  // Somebody who has played the second contract and lost it, with nothing begun since. The first was won at the first try.
  expect(old({ ...newProfile(4), contract: '2', path: ['1'], attempts: 3 })?.plans).toEqual(['turret']);
  expect(old({ ...newProfile(4), contract: '2', path: ['1'], attempts: 1 })?.plans).toEqual([]);
  expect(old({ ...newProfile(4), contract: '1', attempts: 3 })?.plans).toEqual([]);
});
it('settles a deal once when an older game had done so already, as a raid drove the hauler off', () => {
  const run = newGame('5a', 4), visit = (HAULER.first - 1) * DAY, events: string[] = [];
  if (run.fleet.contempt !== null) run.fleet.contempt.next = null;
  run.relations.deals = [{ who: 'kryll', sent: 0, kept: 1, missed: 0, fresh: false }];
  Object.assign(run, { tick: visit + 300 });
  run.fleet.away = { from: visit + 200, back: visit + 562 };
  const read = readRun(JSON.parse(JSON.stringify(run, (key, value: unknown) => (key === 'tied' ? undefined : value))));
  if (read === null) throw new Error('The save was refused');
  while (read.tick < visit + HAULER.stays * DAY + 10) { read.rocks[0].stores.greyline = 0; events.push(...step(read).map(({ type }) => type)); }
  expect(events).toContain('visitOver');
  expect(events).not.toContain('dealMissed');
  expect(read.relations.deals).toMatchObject([{ kept: 1, missed: 0, fresh: false }]);
});
it('remembers through a win, a loss and a restart that the full tab was explained', () => {
  expect(lasting(['guard', 'tab-full', 'captain-vex'])).toEqual(['tab-full', 'captain-vex']);
});
it('keeps plans that are still on their way, in a save and after a contract that was lost', () => {
  const run = raided();
  run.plans.coming = [{ kind: 'turret', after: 1 }];
  const kept = parseProfile(JSON.stringify({ ...newProfile(4), contract: '2', path: ['1'], run }));
  expect(kept?.run?.plans).toMatchObject({ owned: [], coming: [{ kind: 'turret', after: 1 }] });
  run.result = 'lost';
  expect(settle({ ...newProfile(4), contract: '2', path: ['1'], run }, run).plans).toEqual(['turret']);
});
describe('where a profile is kept', () => {
  const store = (now: string | null, old: string | null): ProfileStore => ({ read: () => now, readOld: () => old, write: () => undefined });
  const version1 = JSON.stringify({ version: 1, seed: 77, charter: 1, licences: 2, contract: 2, attempts: 1, plates: [1], best: {}, sound: true, flown: true, heard: [], run: null });
  const mine = JSON.stringify({ ...newProfile(5), licences: 1 });

  it('is read from the new place first', () => { expect(openProfile(store(mine, version1), 9)).toMatchObject({ writable: true, profile: { seed: 5, licences: 1 } }); });
  it('is read from the old place when the new one is empty or unreadable', () => {
    for (const now of [null, '', '{"version":3', '[]', '{"version":"x"}']) expect(openProfile(store(now, version1), 9)).toMatchObject({ writable: true, profile: { version: 4, seed: 77, licences: 2, plates: [1] } });
  });
  it('is not to be written over when a later game wrote it', () => { expect(openProfile(store('{"version":5,"seed":1}', version1), 9)).toMatchObject({ writable: false, profile: { seed: 9 } }); });
  it('is not to be written over when it is on a contract that cannot be played here yet', () => {
    const on = (contract: string): string => JSON.stringify({ ...newProfile(5), contract, run: { any: 'thing' } });
    const { 7: last } = contracts.CONTRACTS;
    Object.assign(last, { ready: false });
    try {
      for (const version of [2, 3, 4]) expect(openProfile(store(on('7').replace('"version":4', `"version":${version}`), null), 9).writable).toBe(false);
    } finally { Object.assign(last, { ready: true }); }
    // One that is ready, and one that nobody has heard of.
    for (const id of ['2', 'nonsense']) expect(openProfile(store(on(id), null), 9).writable).toBe(true);
  });
  it('starts afresh when there is nothing', () => { expect(openProfile(store(null, null), 9)).toEqual({ writable: true, profile: newProfile(9) }); });
});

it('keeps what we were lent and have no room for yet, and reads a war from before anything could wait', () => {
  const state = newGame('6', 3);
  state.sides.waits = { ships: ['fighter', 'bastion'], missiles: ['scatter', 'blast'] };
  expect(readRun(JSON.parse(JSON.stringify(state)))).toEqual(state);
  const before: Partial<GameState['sides']> = { ...state.sides };
  delete before.waits;
  expect(readRun(JSON.parse(JSON.stringify({ ...state, sides: before })))?.sides).toEqual({ ...before, waits: { ships: [], missiles: [] } });
  expect(readRun(JSON.parse(JSON.stringify({ ...state, sides: { ...before, waits: { ships: ['teapot'], missiles: [] } } })))).toBeNull();
});
describe('a save of version 2 or 3', () => {
  // What the first game with version 2 could play, and what it kept.
  const PATHS = { 1: [], 2: ['1'], '3a': ['1', '2'], '3b': ['1', '2'], 4: ['1', '2', '3a'], '5a': ['1', '2', '3a', '4'], '5b': ['1', '2', '3b', '4'] } as const;
  const UNKNOWN = { 2: ['cleared', 'rock', 'before', 'named', 'ending', 'refused', 'tale', 'joined', 'taleBest'], 3: ['tale', 'joined', 'taleBest'] } as const;
  const played = Object.entries(PATHS).map(([id, path]): Profile => {
    const profile: Profile = { ...newProfile(5), contract: id as contracts.ContractId, path, attempts: path.length, captain: 'union', flown: true, heard: ['hello'], plates: path.map((_, n) => n + 1), plans: path.length > 1 ? ['turret'] : [], best: { 1: 80 } }, run = deal(profile);
    for (let n = 0; n < 3 * DAY; n += 1) step(run);
    return { ...profile, run };
  });
  it.each(([2, 3] as const).flatMap((version) => played.map((profile) => [version, profile.contract, profile] as const)))('of version %s on contract %s is read whole, goes on in the old story, and is version 4 from then on', (version, _, profile) => {
    const run = JSON.parse(JSON.stringify(profile.run)) as Record<string, unknown>;
    delete run['tale'];
    const old = JSON.stringify(Object.fromEntries(Object.entries({ ...profile, run, version }).filter(([key]) => !(UNKNOWN[version] as readonly string[]).includes(key))));
    const opened = openProfile({ read: () => old, write: () => undefined }, 9);
    expect(opened).toEqual({ writable: true, profile });
    expect(JSON.parse(JSON.stringify(opened.profile))).toMatchObject({ version: 4, tale: null, joined: null, run: { version: 2, tale: null, tick: 3 * DAY } });
  });
  it('would have been written over by an older window, which leaves version 4 alone', () => {
    /** The rules of the games that are out there with version 2 and 3. Do not bring them up to date: those windows cannot be either. */
    const leaves = (text: string): boolean => {
      const { version, contract } = JSON.parse(text) as { version: unknown; contract: unknown };
      return Number(version) > 3 || (version === 2 && (contract === '6' || contract === '7'));
    };
    for (const profile of played) {
      for (const version of [2, 3]) expect(leaves(JSON.stringify({ ...profile, version }))).toBe(false);
      expect(leaves(JSON.stringify(profile))).toBe(true);
      expect(isNewer(JSON.stringify(profile))).toBe(false);
    }
  });
});

it('flies Anvil to every new place, and leaves it there after a loss', () => {
  const there: Profile = { ...newProfile(1), flown: true }, won = afterWin(there, '1', 80);
  expect(won.flown).toBe(false);
  expect(afterLoss(there).flown).toBe(true);
  expect(newCharter(there, 7).flown).toBe(false);
  // There is no place after the last one.
  expect(afterWin({ ...there, contract: '7', path: ['1', '2', '3a', '4', '5a', '6'] }, '7', 80)).toMatchObject({ contract: '7', flown: true, plates: [7] });
  // Won when the charts still ended there: the next place is new. One that was already flown to is not.
  expect(parseProfile(JSON.stringify({ ...there, contract: '3a', path: ['1', '2', '3a'] }))).toMatchObject({ contract: '4', flown: false });
  const choosing = parseProfile(JSON.stringify({ ...there, contract: '2', path: ['1', '2'] }));
  expect(choosing === null ? null : choose(choosing, '3b')).toMatchObject({ contract: '3b', flown: false });
  const war = parseProfile(JSON.stringify({ ...there, contract: '4', path: ['1', '2', '3b', '4'] }));
  expect(war === null ? null : [choicesOf(war), choose(war, '5b')]).toMatchObject([['5a', '5b'], { contract: '5b', flown: false }]);
  expect(parseProfile(JSON.stringify({ ...there, contract: '2', path: ['1'] }))).toMatchObject({ contract: '2', flown: true });
});

describe('what one contract leaves for the next', () => {
  const won = (change: (run: GameState) => void, profile: Profile = newProfile(3)): Profile => {
    const run = deal(profile);
    change(run);
    run.result = 'won';
    return settle(profile, run);
  };
  it('is trust, grudges, the flagship, craters and unlocks', () => {
    const profile = won((run) => {
      run.relations.trust.kryll = 0;
      run.relations.grudge.kryll = 2;
      run.fleet.flagship = { hull: 'fighter', scars: 1, medals: 2 };
      run.finds.unlocks.push('archive');
      addCrater(run.rocks[0], 9);
    });
    expect(profile).toMatchObject({ contract: '2', trust: { kryll: 0, hollum: 2 }, grudge: { kryll: 2 }, flagship: { hull: 'fighter', scars: 1 }, craters: [9], unlocks: ['archive'] });
    const kept = parseProfile(JSON.stringify(profile));
    expect(kept).toEqual(profile);
    const next = deal(kept ?? profile), [{ site }] = next.rocks;
    expect(next).toMatchObject({ relations: { trust: { kryll: 0 }, grudge: { kryll: 2 } }, fleet: { flagship: { hull: 'fighter' } }, finds: { unlocks: ['archive'] } });
    expect(site.craters).toEqual([...CRATERS, 9]);
    expect(site.seams[9]).toBeNull();
    expect(newCharter(profile, 1)).toMatchObject({ trust: null, craters: [], flagship: { hull: 'scout' }, unlocks: ['archive'] });
  });
  it('is only what was unlocked and learned when the contract is lost', () => {
    const run = deal(newProfile(3));
    Object.assign(run, { result: 'lost' });
    run.relations.trust.kryll = 4;
    run.finds.unlocks.push('archive');
    run.finds.hints = 2;
    expect(settle(newProfile(3), run)).toMatchObject({ trust: null, unlocks: ['archive'], hints: 2, licences: 2 });
  });
  it('changes nothing about the second contract after an ordinary first one', () => {
    const profile = won(() => undefined), dealt = deal(profile);
    expect(dealt).toEqual(newGame('2', dealt.seed));
  });
  it('always leaves room for a refinery between two mines, however many craters there are', () => {
    const craters = Array.from({ length: 36 }, (_, cell) => cell);
    for (let seed = 0; seed < 40; seed += 1) {
      const [{ site }] = deal({ ...newProfile(seed), attempts: 1, craters }).rocks;
      expect(goodCorners(site.seams, site.craters).length).toBeGreaterThanOrEqual(3);
    }
  });
});

it('waits for a choice where two contracts can follow, and not where one can', () => {
  // Whichever of them can be played in this version.
  const next = vi.spyOn(contracts, 'nextContracts').mockReturnValue(['3a']);
  expect(afterWin(newProfile(1), '2', 80).contract).toBe('3a');
  expect(choicesOf(afterWin(newProfile(1), '2', 80))).toEqual([]);
  next.mockReturnValue(['3a', '3b']);
  const profile = afterWin(newProfile(1), '2', 80);
  expect(choicesOf(profile)).toEqual(contracts.CONTRACTS['2'].next);
  expect(choose(profile, '3b').contract).toBe('3b');
  expect(choose(profile, '7').contract).toBe('2');
  vi.restoreAllMocks();
});

it('keeps a second rock, its freighter and what is on the map in a save', () => {
  const state = newGame('3a', 5), rock = state.belt.map.find(({ owner }) => owner === null);
  if (rock === undefined) throw new Error('No rock to settle');
  rock.seen = true; state.belt.mines = [{ x: 3.5, y: 90 }]; state.credits = 5000; state.rocks[0].people = 12;
  apply(state, { type: 'settle', rock: 0, to: rock.id });
  for (let n = 0; n < 15 * DAY; n += 1) step(state);
  apply(state, { type: 'freight', rock: rock.id, to: 0, cargo: 'ore' });
  apply(state, { type: 'scout', rock: 0, to: state.belt.map.find(({ seen }) => !seen)?.id ?? 0 });
  state.belt.ambush = { route: 1, seen: 2, due: 3, until: 4 };
  state.finds.coming = [{ id: 'ferry-window', rock: 2, due: 90_000 }];
  expect(state.rocks.filter(({ owner }) => owner === 'us')).toHaveLength(2);
  expect(readRun(JSON.parse(JSON.stringify(state)))).toEqual(state);
});

it('promises a second rock and a freighter for contract 4 to whoever has had neither, and keeps the promise in a save', () => {
  const on = (path: readonly contracts.ContractId[]): Profile => ({ ...newProfile(5), contract: '4', path });
  expect(deal(on(['1', '2', '3a'])).belt.lends).toBeNull();
  const profile = on(['1', '2', '3b']), run = deal(profile);
  expect(run.belt.lends).toBe(61 * DAY);
  expect(parseProfile(JSON.stringify({ ...profile, run }))?.run?.belt.lends).toBe(61 * DAY);
  // Skipping ahead is no reason to go without.
  const ahead = newCharter({ ...newProfile(5), path: ['1', '2', '3a'], contract: '4' }, 6, 'racer', true);
  expect(ahead.contract).toBe('4');
  expect(deal(ahead).belt.lends).toBe(61 * DAY);
  Reflect.deleteProperty(run.belt, 'lends');
  expect(parseProfile(JSON.stringify({ ...profile, run }))?.run?.belt.lends).toBeNull();
});

it('starts contract 4 with little trust from Vex, however well the last one went, and with whatever the others think of us', () => {
  const profile: Profile = { ...newProfile(5), contract: '4', path: ['1', '2', '3b'], blueprints: ['friends'], friend: 'grund', trust: { kryll: 5, hollum: 5, grund: 1 } };
  expect(deal(profile).relations.trust).toEqual({ kryll: 2, hollum: 5, grund: 3 });
  expect(deal({ ...profile, captain: 'smuggler', trust: null, blueprints: [], friend: null }).relations.trust).toEqual({ kryll: 0, hollum: 2, grund: 2 });
  expect(deal({ ...profile, contract: '3b', path: ['1', '2'] }).relations.trust.kryll).toBe(5);
});
it('measures a ship from before there was a war against a whole one', () => {
  const state = newGame('2', 5), raider = newShip(state, 'kryll', 'raider', { x: 0, y: 0, heading: 0 }), old: Record<string, unknown> = { ...raider, hp: 4 };
  delete old['most'];
  const read = readRun(JSON.parse(JSON.stringify({ ...state, rocks: [{ ...state.rocks[0], ships: [old] }] })));
  expect(read?.rocks[0].ships[0]).toMatchObject({ hp: 4, most: 10 });
});
