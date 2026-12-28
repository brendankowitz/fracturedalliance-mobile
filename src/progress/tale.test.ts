/** The new story in the save: how a charter of it begins, what it carries, and that the old one is never touched by it. */
import { afterEach, describe, expect, it } from 'vitest';
import { newApproach } from '@game/approach';
import { contractsOf, nextContracts, type ContractId } from '@game/contracts';
import { newGame } from '@game/newGame';
import { contractOf } from '@game/state';
import { step } from '@game/step';
import { FURNACE_PAYS, NEW_TALE, type Tale } from '@game/tale';
import { onward, storeFor, taleFrom } from './address';
import { FETCHED, afterWin, blueprintsFor, canSkipAhead, choicesOf, choose, deal, decide, hearNews, isNewer, isParting, joined, lasting, letIn, mustName, newCharter, newProfile, parseOther, parseProfile, settle, taleStore, undecided, type Profile } from './profile';

const at = (words: string): Profile => taleFrom(new URLSearchParams(words), 5);
const saved = (profile: object): Profile | null => parseProfile(JSON.stringify(profile));
const ASKED: Tale = { kept: [1, 2, 3, 4], burned: [], vex: 'asked', elder: null };

describe('which story a charter is of', () => {
  it('is the new one from the next charter on, and an old one under way stays what it is', () => {
    const old: Profile = { ...newProfile(5), captain: 'union' };
    expect(newCharter(old, 6, 'union').tale).toEqual(NEW_TALE);
    expect([letIn(old), letIn({ ...newProfile(5), attempts: 1 }), letIn({ ...newProfile(5), contract: '2', path: ['1'] })].map(({ tale }) => tale)).toEqual([null, null, null]);
    expect(letIn(newProfile(5)).tale).toEqual(NEW_TALE);
    expect(newGame('2', 5).tale).toBeNull();
  });
  it('is the old one only where a save says so, or was made before there were two', () => {
    const old: Profile = { ...newProfile(5), captain: 'union', contract: '4', path: ['1', '2', '3a'], attempts: 3, plates: [1, 2, 3] }, run = deal(old);
    expect(saved(old)?.tale).toBeNull();
    for (const tale of [undefined, 7, 'kept', [], false]) {
      expect(saved({ ...old, tale }), String(tale)).toMatchObject({ tale: NEW_TALE, contract: '4', path: old.path, plates: old.plates });
      expect(saved({ ...old, version: 3, tale })?.tale, String(tale)).toBeNull();
      // Nobody loses a contract over it.
      expect(saved({ ...old, tale, run }), String(tale)).toMatchObject({ tale: null, run: { contract: '4', tale: null } });
    }
  });
  it('is that of the contract under way, whatever the save says beside it', () => {
    const old: Profile = { ...newProfile(5), captain: 'union', contract: '4', path: ['1', '2', '3a'], attempts: 3, plates: [1, 2, 3] }, begun = deal(old), mine = at('tale=4&burned=2'), run = deal(mine);
    for (const tale of [{}, NEW_TALE, { kept: 'x' }]) expect(saved({ ...old, tale, run: begun }), JSON.stringify(tale)).toMatchObject({ tale: null, path: old.path, run: { contract: '4', tale: null } });
    for (const tale of [null, undefined, 7]) expect(saved({ ...mine, tale, run }), String(tale)).toMatchObject({ tale: mine.tale, path: mine.path, run: { contract: '4', tale: mine.tale } });
    // One that does not say it itself decides nothing.
    expect(saved({ ...mine, run: { ...run, tale: undefined } })).toMatchObject({ tale: mine.tale, run: null });
    expect(saved({ ...mine, run: { ...run, tale: 7 } })).toMatchObject({ tale: mine.tale, run: null });
    // A round of the open belt is of no charter.
    expect(saved({ ...mine, run: { ...begun, mode: 'quick' } })).toMatchObject({ tale: mine.tale, run: null });
  });
  it('is the new one again after the new one, with nothing settled and nothing of how the old one ended', () => {
    const next = newCharter({ ...at('tale=6&vex=stormed&burned=2'), ending: 'sell' }, 9, 'union');
    expect(next).toMatchObject({ tale: NEW_TALE, contract: '1', path: [], joined: null, before: null, blueprints: [], picks: 0 });
  });
  it('picks the contracts, and goes with the run from one to the next', () => {
    const profile = at('tale=4&burned=2'), run = deal(profile);
    expect(run.tale).toEqual({ kept: [1, 3], burned: [2], vex: null, elder: null });
    expect(contractOf(run)).toBe(contractsOf(NEW_TALE)['4']);
    run.tale = { ...NEW_TALE, vex: 'stormed' };
    expect(settle(profile, { ...run, result: 'won' })).toMatchObject({ contract: '4', path: ['1', '2', '3a', '4'], tale: { vex: 'stormed' } });
    // Whatever was settled in a contract that is lost is still to be settled.
    expect(settle(profile, { ...run, result: 'lost' }).tale).toEqual(profile.tale);
  });
  it('ends where its charts end, and the old one goes on', () => {
    expect([nextContracts('6', null), nextContracts('6', NEW_TALE)]).toEqual([['7'], ['7']]);
    expect(choicesOf(at('tale=2'))).toEqual([]);
    expect(choicesOf(afterWin(at('tale=2'), '2', 90))).toEqual(['3a', '3b']);
  });
  it('gives nothing to the old plates, and has its own best days', () => {
    const before: Profile = { ...at('tale=1'), plates: [1, 2], best: { 1: 70 } }, won = afterWin(before, '1', 90);
    expect(won).toMatchObject({ plates: [1, 2], best: { 1: 70 }, taleBest: { 1: 90 }, contract: '2' });
    expect(afterWin({ ...newProfile(5), taleBest: { 1: 90 } }, '1', 80)).toMatchObject({ plates: [1], best: { 1: 80 }, taleBest: { 1: 90 } });
  });
  it('names nobody, and has no truth in its runs', () => { expect(mustName({ ...at('tale=6'), contract: '7' })).toBe(false); });
});

describe('a recording that was won', () => {
  const won = afterWin(at('tale=1'), '1', 90);
  it('waits to be kept or burned, once, and until then nothing else goes on', () => {
    expect([undecided(at('tale=1')), undecided(won), undecided({ ...won, tale: null })]).toEqual([null, 1, null]);
    for (const what of ['kept', 'burned'] as const) {
      const after = decide(won, what);
      expect(after.tale).toEqual({ ...NEW_TALE, [what]: [1] });
      expect(undecided(after)).toBeNull();
      expect(decide(after, 'kept')).toBe(after);
      expect(saved(after)).toEqual(after);
      // Winning it once more turns up nothing new.
      expect(undecided(afterWin({ ...after, contract: '1' }, '1', 80))).toBeNull();
    }
    expect(undecided(afterWin(at('tale=5a'), '5a', 90))).toBeNull();
  });
  it('has fetched Odo by the fourth contract, and not before', () => {
    expect(['tale=3a', 'tale=4', 'tale=6'].map((search) => at(search).heard.includes(FETCHED))).toEqual([false, true, true]);
  });
  it('is paid for when the next contract begins, and only then, however often that is begun', () => {
    const credits = (profile: Profile): number => deal(profile).credits, kept = decide(won, 'kept'), burned = decide(won, 'burned');
    expect(credits(burned) - credits(kept)).toBe(FURNACE_PAYS);
    const lost = settle(burned, { ...deal(burned), result: 'lost' });
    expect(credits(lost) - credits({ ...lost, tale: kept.tale })).toBe(FURNACE_PAYS);
    expect(credits(at('tale=4&burned=1,2')) - credits(at('tale=4'))).toBe(0);
    expect(credits(at('tale=4&burned=3')) - credits(at('tale=4'))).toBe(FURNACE_PAYS);
  });
});

describe('money that is left at the end', () => {
  const won = (search: string, credits: number): Profile => settle(at(search), { ...deal(at(search)), result: 'won', credits });
  it('comes along by a fifth, and never more than 400', () => {
    for (const [left, brings] of [[-60, 0], [0, 0], [4, 0], [1563, 312], [2000, 400], [9000, 400]] as const) {
      const next = won('tale=4', left);
      expect(next.tale?.brings).toBe(brings);
      expect(saved(next)).toEqual(next);
      const to = choose(next, '5a');
      expect(deal(to).credits - deal({ ...to, tale: ASKED }).credits).toBe(brings);
    }
  });
  it('is there again when the contract has to be begun again, and is not added to', () => {
    const next = choose(won('tale=4', 1563), '5a'), lost = settle(next, { ...deal(next), result: 'lost', credits: 5000 });
    expect(lost.tale?.brings).toBe(312);
    expect(deal(lost).credits).toBe(deal(next).credits);
    expect(newCharter(next, 9, 'union').tale).toEqual(NEW_TALE);
  });
  it('stays where it is in the old story', () => {
    const old = newProfile(5), next = settle(old, { ...deal(old), result: 'won', credits: 5000 });
    expect(next.tale).toBeNull();
    expect(deal(next).credits).toBe(deal(afterWin(old, '1', 50)).credits);
  });
});

describe('after contract 2', () => {
  it('Odo leaves before anything else is chosen, once', () => {
    const won = afterWin(at('tale=2'), '2', 90);
    expect([isParting(at('tale=2')), isParting(won), isParting({ ...won, tale: null })]).toEqual([false, true, false]);
    const after = [1, 2, 3].reduce((profile) => { expect(isParting(profile)).toBe(true); return hearNews(profile, 3); }, won);
    expect(isParting(after)).toBe(false);
    expect(saved(after)).toEqual(after);
    expect(hearNews(after, 3)).toBe(after);
    expect(isParting(choose(after, '3a'))).toBe(false);
  });
});

describe('playing again', () => {
  it('can begin past what teaches the game, once contract 4 was reached in the new story', () => {
    expect([canSkipAhead(at('tale=3a')), canSkipAhead(at('tale=4')), canSkipAhead(at('tale=6'))]).toEqual([false, true, true]);
    const next = newCharter(at('tale=4&burned=1,2'), 9, 'union', true);
    expect(next).toMatchObject({ tale: { ...NEW_TALE, kept: [1, 2] }, path: ['1', '2'], plans: ['turret'], picks: 2, captain: 'union' });
    // What happened to Odo is still to be heard, and then there is a choice of two, as for everybody else.
    expect([undecided(next), isParting(next), blueprintsFor(next).length, choicesOf(next)]).toEqual([null, true, 3, ['3a', '3b']]);
    expect(saved(next)).toEqual(next);
    expect(deal(choose(next, '3b'))).toMatchObject({ contract: '3b', result: null });
    expect(newCharter(at('tale=2'), 9, 'union', true)).toMatchObject({ contract: '1', path: [] });
  });
});

describe('a save of the new story', () => {
  it('comes back as it was, with a contract half played', () => {
    const profile: Profile = { ...at('tale=6&vex=asked&burned=3'), joined: [{ who: 'grund', how: 'pushed' }] }, run = deal(profile);
    for (let n = 0; n < 700; n += 1) step(run);
    expect(saved({ ...profile, run })).toEqual({ ...profile, run });
  });
  it('keeps the Elder’s rock beside us for as long as the story says that it came, and never has one in the old story', () => {
    const profile = at('tale=6'), tale = { ...ASKED, elder: 'pushed' }, usual = [{ who: 'grund', how: 'pushed' }];
    for (const joined of [null, 'x', [], [{ who: 'us', how: 'asked' }], { who: 'grund', how: 'pushed' }, [...usual, ...usual]]) expect(saved({ ...profile, tale, joined })?.joined, JSON.stringify(joined)).toEqual(usual);
    expect(saved({ ...newProfile(5), joined: usual })?.joined).toBeNull();
  });
  it('refuses a run whose rocks cannot lie as it says', () => {
    const profile: Profile = { ...at('tale=6'), joined: null }, run = deal(profile), elder = run.rocks.find(({ owner }) => owner === 'grund')?.rock ?? -1;
    const piece = (rock: number, x = 246): object => ({ rock, who: 'grund', how: 'asked', at: { x, y: -154 }, carts: [] }), read = (pieces: readonly object[], coming: unknown = null, ours = false): unknown =>
      saved({ ...profile, run: { ...run, rocks: run.rocks.map((colony) => (ours && colony.rock === elder ? { ...colony, owner: 'us' } : colony)), joining: { ...run.joining, run: coming, pieces } } })?.run ?? null;
    const coming = { ...newApproach('asked'), rock: elder, who: 'grund', lost: { ours: [], theirs: [] } };
    expect([read([]), read([piece(elder)], null, true), read([], coming)]).not.toContain(null);
    for (const bad of [read([piece(elder)]), read([piece(0)]), read([piece(99)]), read([piece(elder), piece(elder, -246)], null, true), read([], { ...coming, rock: 0 }), read([], { ...coming, rock: 99 }), read([], coming, true)]) expect(bad).toBeNull();
  });
  it('stays in the new story however damaged, and keeps every choice that can still be read', () => {
    const profile = at('tale=6'), run = deal(profile), read = (tale: unknown): unknown => saved({ ...profile, run, tale })?.tale;
    expect(read({ kept: [1, 'x', 9], burned: [1, 2, 2], vex: 'asked', elder: 4 })).toEqual({ kept: [1], burned: [2], vex: 'asked', elder: null });
    expect(read({})).toEqual(NEW_TALE);
    expect(read(undefined)).toEqual(ASKED);
    expect(saved({ ...profile, joined: [{ who: 'us', how: 'asked' }] })?.joined).toBeNull();
    // A run whose choices cannot be read is no run.
    expect(saved({ ...profile, run: { ...run, tale: { kept: [7] } } })).toMatchObject({ tale: ASKED, run: null });
  });
  it('is left alone on a contract that this game has not got yet', () => {
    const last = { ...at('tale=6'), contract: '7' }, seven = contractsOf(NEW_TALE)['7'];
    expect(isNewer(JSON.stringify(last))).toBe(false);
    try { Object.assign(seven, { ready: false }); expect(isNewer(JSON.stringify(last))).toBe(true); } finally { Object.assign(seven, { ready: true }); }
    expect(isNewer(JSON.stringify({ ...last, tale: null }))).toBe(false);
  });
});

describe('two windows', () => {
  const old = (change: object): string => {
    return JSON.stringify({ ...newProfile(5), version: 3, ...change, tale: undefined, joined: undefined, taleBest: undefined });
  };
  const same = { seed: 5, charter: 1, captain: 'union' as const };
  it('do not turn the old story of an older one into the new one, nor the other way round', () => {
    const mine: Profile = { ...at('tale=1'), ...same };
    // Both began the same charter. Ours is the later game, and it goes on.
    expect(parseOther(old({ ...same, plates: [3] }), mine)).toMatchObject({ tale: NEW_TALE, plates: [3] });
    // That one got further in it before ours was written.
    expect(parseOther(old({ ...same, contract: '2', path: ['1'], attempts: 1 }), mine)).toMatchObject({ tale: null, contract: '2' });
    const further = parseOther(old({ ...same, contract: '2', path: ['1'], attempts: 1 }), { ...newProfile(5), ...same });
    expect(further).toMatchObject({ tale: null, contract: '2' });
  });
  it('keep the best days of both stories', () => {
    const mine: Profile = { ...at('tale=2'), taleBest: { 1: 80, 2: 100 } }, theirs: Profile = { ...at('tale=2'), taleBest: { 1: 70 }, best: { 4: 9 } };
    expect(joined(mine, theirs, null)).toMatchObject({ taleBest: { 1: 70, 2: 100 }, best: { 4: 9 } });
  });
});

describe('the address', () => {
  it.each(Object.keys(contractsOf(NEW_TALE)) as ContractId[])('begins at contract %s, and can be played from there', (contract) => {
    const profile = at(`tale=${contract}`), run = deal(profile);
    expect(saved(profile)).toEqual(profile);
    expect(run).toMatchObject({ contract, result: null });
    for (let n = 0; n < 400; n += 1) step(run);
    expect(saved({ ...profile, run })?.run).toEqual(run);
  });
  it('says what was chosen, as far as anybody can have chosen it', () => {
    expect(at('tale=6&vex=stormed&burned=1,3,9')).toMatchObject({ path: ['1', '2', '3a', '4', '5a'], tale: { kept: [2, 4], burned: [1, 3], vex: 'stormed', elder: null } });
    expect(at('tale=3a&vex=stormed&burned=4')).toMatchObject({ path: ['1', '2'], plans: ['turret'], tale: { kept: [1, 2], burned: [], vex: null } });
    for (const words of ['tale', 'tale=', 'tale=nonsense']) expect(at(words)).toEqual({ ...newProfile(5), tale: NEW_TALE });
  });
  it('leads by the other roads when it says so', () => {
    expect(at('tale=6&by=3b,5b').path).toEqual(['1', '2', '3b', '4', '5b']);
    expect(at('tale=6&by=5b').path).toEqual(['1', '2', '3a', '4', '5b']);
    expect(at('tale=4&by=nonsense').path).toEqual(['1', '2', '3a']);
  });
  describe('in a browser', () => {
    afterEach(() => { localStorage.clear(); });
    it('begins once, and goes on from there wherever it stands among the rest', () => {
      storeFor('?glass=wren&tale=4&vex=asked', 5);
      const begun = taleStore.read(), stays = onward('?glass=wren&tale=4&vex=asked');
      expect(parseProfile(begun)).toMatchObject({ contract: '4' });
      expect(stays).toBe('?glass=wren&tale=');
      storeFor(stays ?? '', 6);
      expect(taleStore.read()).toBe(begun);
      expect([onward('?tale'), onward('?fresh'), onward('')]).toEqual([null, null, null]);
    });
    it('writes over nothing that a later game has kept', () => {
      const later = '{"version":99,"seed":1}';
      taleStore.write(later);
      for (const search of ['?tale', '?tale=4']) { storeFor(search, 5); expect(taleStore.read()).toBe(later); }
    });
  });
  it('leaves the captain to be chosen when nothing else is asked for', () => { expect([at('tale').captain, lasting(at('tale').heard)]).toEqual([null, []]); });
});
