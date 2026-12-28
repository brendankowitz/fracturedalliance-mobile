import { beforeAll, describe, expect, it, vi } from 'vitest';
import { DAY, HAULER } from '@game/content';
import { beltOfDay, dateOf } from '@game/code';
import { courtRock } from '@game/court';
import { lieBeside } from '@game/move';
import { beginJoin } from '@game/joining';
import { homeOf } from '@game/relations';
import type { GameState } from '@game/state';
import { apply, step } from '@game/step';
import { blueprintsFor, browserStore, deal, newProfile, parseProfile, pick, settle, type Profile, type ProfileStore } from '@progress/profile';
import { ready } from '../../tests/balance/courthouse';
import { furnish } from '../../tests/balance/rammer';
import { SoundEngine } from './audio/SoundEngine';
import { Game } from './Game';
import { openRescue, tryRescue } from './story/tale/rescue';
import { loadTale } from './story/told';

beforeAll(loadTale);

/** jsdom has no media queries. This one says whether the phone is on its side. */
const phone = Object.assign(new EventTarget(), { matches: false });
vi.stubGlobal('matchMedia', () => phone);
function turn(sideways: boolean): void { phone.matches = sideways; phone.dispatchEvent(new Event('change')); }

interface Kept extends ProfileStore { text: string | null; readonly saved: Profile }
function keep(profile: Profile): Kept {
  return {
    text: JSON.stringify(profile),
    read() { return this.text; },
    write(text) { this.text = text; },
    get saved() { return JSON.parse(this.text ?? 'null') as Profile; },
  };
}
/** A first contract with the hauler in, four crates short of its goal, and five crates in the store. */
function nearlyWon(): Profile {
  const profile: Profile = { ...newProfile(3), flown: true, heard: ['hello', 'hauler', 'grow', 'picture'] }, run = deal(profile);
  while (run.tick < (HAULER.first - 1) * DAY + 30) step(run);
  run.rocks[0].stores.ember = 5;
  run.shipped = 236;
  return { ...profile, run };
}
function playing(profile: Profile): { game: Game; store: Kept } {
  const store = keep(profile), game = new Game(store);
  game.play();
  return { game, store };
}

it('knows of every finger that is down, also when a session begins under one', () => {
  const finger = (type: string, pointerId: number): void => { window.dispatchEvent(Object.assign(new Event(type), { pointerId })); };
  const { game } = playing(nearlyWon()), touched = (): boolean | undefined => game.session?.touched;
  finger('pointerdown', 2);
  finger('pointerdown', 3);
  finger('pointerup', 3);
  expect(touched()).toBe(true);
  game.title();
  game.play();
  expect(touched()).toBe(true);
  finger('pointercancel', 2);
  expect(touched()).toBe(false);
  // Whoever leaves with a finger down lifts it without a word to us.
  finger('pointerdown', 4);
  window.dispatchEvent(new Event('pagehide'));
  expect(touched()).toBe(false);
  // Nor is one down for ever whose lifting was lost: the first finger of the next touch says that there is no other.
  finger('pointerdown', 5);
  window.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerId: 6, isPrimary: true }));
  finger('pointerup', 6);
  expect(touched()).toBe(false);
});

it('makes no noise when only the voices are on', () => {
  const play = vi.spyOn(SoundEngine.prototype, 'play'), load = (sound: boolean): number => {
    const before = nearlyWon(), { game } = playing({ ...before, settings: { ...before.settings, sound, voices: true } });
    play.mockClear();
    game.session?.send({ type: 'load', rock: 0, ore: 'ember', crates: 1 });
    return play.mock.calls.length;
  };
  expect([load(true) > 0, load(false)]).toEqual([true, 0]);
  play.mockRestore();
});

it('opens the flight of `?rescue` also when the title was up before it had come', async () => {
  const game = new Game(keep(newProfile(3)));
  game.title();
  tryRescue(game);
  await vi.waitFor(() => { expect(game.screen).toBe('guest'); });
  expect(game.rescue).not.toBeNull();
});

describe('the end of a contract', () => {
  it('is saved as won the moment the last crate is loaded, and survives leaving before the plate', () => {
    const { game, store } = playing(nearlyWon());
    game.session?.send({ type: 'load', rock: 0, ore: 'ember', crates: 5 });
    expect(game.screen).toBe('play');
    expect(store.saved).toMatchObject({ run: null, contract: '2', plates: [1], best: { 1: 8 } });
    game.title();
    expect(store.saved).toMatchObject({ run: null, contract: '2', plates: [1], licences: 3 });
  });
  it('is saved as lost at once, and costs one licence only', () => {
    const profile = nearlyWon();
    if (profile.run !== null) profile.run.tick = 100 * DAY - 1;
    const { game, store } = playing(profile);
    game.session?.setSpeed(2);
    game.session?.advance(0.1);
    expect(store.saved).toMatchObject({ run: null, contract: '1', licences: 2 });
    game.giveUp();
    window.dispatchEvent(new Event('pagehide'));
    expect(store.saved.licences).toBe(2);
  });
  it('frees a save that was stuck in a finished contract', () => {
    const profile = nearlyWon();
    if (profile.run !== null) profile.run.result = 'won';
    expect(parseProfile(JSON.stringify(profile))).toMatchObject({ run: null, contract: '2', plates: [1], best: { 1: 8 } });
    if (profile.run !== null) profile.run.result = 'lost';
    expect(parseProfile(JSON.stringify(profile))).toMatchObject({ run: null, contract: '1', plates: [], licences: 2 });
  });
});

describe('restarting', () => {
  it('goes back to the first day of the same rock, and costs no licence', () => {
    const before = nearlyWon(), { game, store } = playing(before);
    if (game.session !== null) game.session.heard = [...before.heard, 'captain-vex'];
    game.session?.setMenu(true);
    game.restart();
    expect(game.screen).toBe('play');
    expect(game.session?.menu).toBe(false);
    expect(game.session?.state).toEqual(deal(before));
    // It is kept at once. What was said when they first met is not said again.
    expect(store.saved).toEqual({ ...JSON.parse(JSON.stringify(before)) as Profile, run: store.saved.run, heard: ['captain-vex'] });
    expect(store.saved.run?.tick).toBe(0);
  });
  it('lets everybody call again, because some calls ask for an answer that counts', () => {
    const { game } = playing(nearlyWon());
    game.restart();
    const first = game.session?.call?.id;
    expect(first).toBeDefined();
    game.session?.answer();
    game.restart();
    expect(game.session?.call?.id).toBe(first);
  });
  it('stays on the rock it was, also when an earlier version had dealt another', () => {
    const before = nearlyWon(), { game } = playing({ ...before, run: { ...deal(before, { seed: 77, condition: null }), tick: 900 } });
    game.restart();
    expect(game.session?.state).toEqual(deal(before, { seed: 77, condition: null }));
  });
  it('can be done on the last licence, and again and again', () => {
    const { game, store } = playing({ ...nearlyWon(), licences: 1 });
    for (let n = 0; n < 3; n += 1) game.restart();
    expect(store.saved).toMatchObject({ licences: 1, attempts: 0, contract: '1' });
  });
  it.each(['door', 'ram', 'tell', 'sell'] as const)('goes back to the first day of Tribunal from the middle of it, and no ending is kept: %s', (phase) => {
    const before: Profile = { ...newProfile(3), captain: 'smuggler', contract: '7', path: ['1', '2', '3a', '4', '5a', '6'], plates: [1, 2, 3, 4, 5, 6], flown: true, named: 'nobody' }, run = ready(3);
    lieBeside(run, courtRock(run)?.id ?? -1);
    Object.assign(run.court, { phase: 'door', since: run.tick });
    if (phase !== 'door') apply(run, { type: 'finish', how: phase });
    const { game, store } = playing({ ...before, run, heard: ['7-hello', '7-vex', '7-read', 'clerk-tell-1'] });
    expect(game.session?.state.court.phase).toBe(phase);
    game.restart();
    expect(game.session?.state).toEqual(deal(before, run));
    expect(game.session?.state.court.phase).toBe('way');
    expect([game.session?.view, game.session?.hasRead, game.session?.call?.id]).toEqual(['rock', false, 'captain-marlow']);
    expect(store.saved).toMatchObject({ contract: '7', named: 'nobody', ending: null, endings: [], truthsSeen: [], licences: 3, heard: ['clerk-tell-1'] });
  });
  it.each(['choice', 'silo', 'run'] as const)('asks again who we stand with after a restart of Crossfire, whatever was going on: %s', (now) => {
    const before: Profile = { ...newProfile(3), captain: 'smuggler', contract: '6', path: ['1', '2', '3a', '4', '5a'], plates: [1, 2, 3, 4, 5], flown: true, trust: { kryll: 1, hollum: 2, grund: 2 } }, run = deal(before);
    apply(run, { type: 'side', ally: 'hollum' });
    if (now === 'silo') for (let n = 0; n < 6 * DAY && !run.sides.crated; n += 1) step(run);
    if (now === 'run') {
      const elder = homeOf(run, 'grund')?.rock ?? -1;
      furnish(run, 2);
      lieBeside(run, elder);
      run.rocks[0].stores.ember = 45;
      apply(run, { type: 'ram', rock: elder });
    }
    expect([run.sides.ally, run.sides.crated, run.burn.run !== null]).toEqual(['hollum', now === 'silo', now === 'run']);
    const { game, store } = playing({ ...before, run, heard: ['captain-marlow', 'captain-vex', 'captain-odo', 'captain-elder', '6-elder', '6-odo', '6-choose'] });
    game.restart();
    expect(game.session?.state).toEqual(deal(before, run));
    const rung: (string | undefined)[] = [];
    for (let n = 0; n < 3; n += 1) { rung.push(game.session?.call?.id); if (n < 2) game.session?.answer(); }
    expect([rung, game.session?.view, game.session?.state.sides.ally]).toEqual([['6-elder', '6-odo', '6-choose'], 'rock', deal(before).sides.ally]);
    expect(store.saved).toMatchObject({ contract: '6', licences: 3, trust: { hollum: 2, grund: 2 } });
  });
  it.each([[null], [[{ who: 'hollum', how: 'asked' }]]] as const)('undoes a rock that has become one with ours since, and keeps one that was with us before: %j', (joined) => {
    const before: Profile = { ...newProfile(3), captain: 'smuggler', contract: '6', path: ['1', '2', '3a', '4', '5a'], plates: [1, 2, 3, 4, 5], flown: true, joined, tale: joined === null ? null : { kept: [], burned: [], vex: 'asked', elder: null } }, run = deal(before), first = run.joining.pieces.length, elder = homeOf(run, 'grund')?.rock ?? -1;
    if (joined === null) {
      beginJoin(run, elder, 'grund', 'asked', []);
      for (let n = 0; n < 200 * 30 && run.joining.run !== null; n += 1) { apply(run, { type: 'landed' }); step(run); }
    } else run.joining.pieces.forEach((piece) => { piece.carts = [{ ore: 'ember', crates: 2, left: 0 }]; });
    expect([first, run.joining.pieces.length]).toEqual([joined === null ? 0 : 1, 1]);
    const { game, store } = playing({ ...before, run });
    game.restart();
    expect(game.session?.state).toEqual(deal(before, run));
    expect(store.saved.run?.joining).toEqual(deal(before, run).joining);
    expect(game.session?.looks.board).not.toHaveProperty('all', true);
  });
  it('does nothing once the contract is over', () => {
    const { game, store } = playing(nearlyWon());
    game.session?.send({ type: 'load', rock: 0, ore: 'ember', crates: 5 });
    game.restart();
    expect(store.saved).toMatchObject({ run: null, contract: '2', plates: [1] });
  });
  it('deals the same open belt, and forgets the score', () => {
    const { game, store } = playing(nearlyWon());
    game.offerBelt(game.today);
    game.startBelt();
    const state = game.session?.state;
    if (state === undefined) throw new Error('no belt');
    const first = structuredClone(state);
    for (let n = 0; n < 40; n += 1) step(state);
    state.quick.filled = 6;
    game.restart();
    expect(game.session?.state).toEqual(first);
    expect(store.saved.quickBest).toEqual({});
    // The contract that waits behind it is untouched.
    expect(store.saved.run?.shipped).toBe(236);
  });
});

it('clearing the save forgets everything, even on the way out', () => {
  const { game, store } = playing({ ...nearlyWon(), plates: [1], licences: 1 });
  game.clear();
  window.dispatchEvent(new Event('pagehide'));
  expect(store.saved).toMatchObject({ run: null, contract: '1', plates: [], licences: 3 });
});

it('turning the phone on its side pauses and saves, and turning it back leaves it paused', () => {
  const { game, store } = playing(nearlyWon()), { session } = game;
  session?.setSpeed(2);
  session?.advance(0.1);
  turn(true);
  expect(game.sideways).toBe(true);
  expect(session?.speed).toBe(0);
  expect(store.saved.run?.tick).toBe(session?.state.tick);
  turn(false);
  expect(game.sideways).toBe(false);
  expect(session?.speed).toBe(0);
});

it('never writes over a save from a later version, unless it is asked to clear it', () => {
  const store = keep(newProfile(3)), later = '{"version":5,"seed":1}';
  store.text = later;
  const game = new Game(store);
  game.title();
  game.play();
  window.dispatchEvent(new Event('pagehide'));
  expect(store.text).toBe(later);
  expect(game.kept).toBe(false);
  game.clear();
  expect(store.saved.version).toBe(4);
});

it('never writes over a later save that appears while it is open', () => {
  const { game, store } = playing(nearlyWon()), later = '{"version":5,"seed":1}';
  expect(game.kept).toBe(true);
  store.text = later;
  window.dispatchEvent(new Event('pagehide'));
  game.title();
  expect(store.text).toBe(later);
  expect(game.kept).toBe(false);
  game.clear();
  expect(store.saved.version).toBe(4);
});

it('leaves the save of the released game where it is', () => {
  localStorage.clear();
  const old = JSON.stringify({ version: 1, seed: 77, charter: 1, licences: 2, contract: 1, attempts: 0, plates: [], best: {}, sound: true, flown: true, heard: [], run: null });
  localStorage.setItem('fractured-alliance.profile', old);
  const game = new Game(browserStore);
  game.title();
  expect(game.profile.licences).toBe(2);
  expect(localStorage.getItem('fractured-alliance.profile')).toBe(old);
  expect(JSON.parse(localStorage.getItem('fractured-alliance.profile.2') ?? '{}')).toMatchObject({ version: 4, seed: 77 });
});

describe('a charter', () => {
  it('begins with a captain, and only then with the flight', () => {
    const { game } = playing(newProfile(3));
    expect(game.screen).toBe('captain');
    game.startCharter('botanist', false);
    expect(game.screen).toBe('flight');
    expect(game.profile).toMatchObject({ captain: 'botanist', contract: '1' });
    game.landed();
    expect(game.session?.state.captain).toBe('botanist');
  });
  it('goes on from a win by way of one blueprint and a flight', () => {
    const { game, store } = playing(nearlyWon());
    game.session?.send({ type: 'load', rock: 0, ore: 'ember', crates: 5 });
    game.play();
    expect(game.screen).toBe('blueprint');
    const [first] = blueprintsFor(game.profile);
    if (first === undefined) throw new Error('No blueprint was offered');
    game.pick(first, null);
    expect(game.screen).toBe('flight');
    expect(store.saved.blueprints).toEqual([first]);
    // Closed on the way, it is flown again. Once there it is not.
    expect(playing(store.saved).game.screen).toBe('flight');
    game.landed();
    expect(playing(store.saved).game.screen).toBe('play');
  });
  it('stays where it is after a loss', () => {
    const { game } = playing(nearlyWon());
    game.giveUp();
    game.play();
    expect(game.screen).toBe('play');
  });
  it('is not given up until another captain has signed', () => {
    const { game, store } = playing(nearlyWon()), { captain } = game.profile;
    game.title();
    game.offerCharter();
    game.title();
    expect(store.saved.captain).toBe(captain);
    expect(store.saved.run).not.toBeNull();
  });
});

describe('the open belt', () => {
  it('is kept half played beside the contract, and offered again', () => {
    const { game, store } = playing(nearlyWon());
    game.title();
    game.offerBelt(77);
    game.startBelt();
    game.title();
    expect(store.saved.quickRun?.seed).toBe(77);
    expect(store.saved.run?.shipped).toBe(236);
    game.offerBelt();
    expect(game.offer).toBe(77);
    game.carryOnBelt();
    expect(game.session?.state.mode).toBe('quick');
  });
  it('rings about a full tab once in a belt, also after a reload, and whoever heard it in a contract hears it here too', () => {
    const profile = nearlyWon(), { game, store } = playing({ ...profile, heard: [...profile.heard, 'tab-full'] });
    game.offerBelt(77);
    game.startBelt();
    const { session } = game;
    if (session === null) throw new Error('The belt did not start');
    Object.assign(session.state, { tab: 60, crewUnpaid: true });
    session.advance(0.1);
    expect(session.call?.id).toBe('tab-full');
    // Put away before it is answered, it is not lost.
    game.hold();
    const again = (): Game => { const next = new Game(keep(store.saved)); next.carryOnBelt(); next.session?.advance(0.1); return next; };
    expect(again().session?.call?.id).toBe('tab-full');
    session.answer();
    game.hold();
    const later = again();
    expect(later.session?.state.crewUnpaid).toBe(true);
    expect(later.session?.call).toBeNull();
    // A belt from before this was kept is whole all the same.
    const { quickRun } = store.saved;
    expect(parseProfile(JSON.stringify({ ...store.saved, quickRun: { ...quickRun, quick: { ...quickRun?.quick, tabHeard: undefined } } }))?.quickRun?.quick.tabHeard).toBe(false);
  });
  it('keeps the best for its shape and for today, and costs no licence', () => {
    const { game, store } = playing({ ...nearlyWon(), licences: 1 });
    game.offerBelt(beltOfDay(game.today));
    game.startBelt();
    const state = game.session?.state;
    if (state === undefined) throw new Error('The belt did not start');
    state.quick.filled = 6;
    game.giveUp();
    expect(game.screen).toBe('beltOver');
    expect(game.belt).toMatchObject({ best: 0, day: game.today });
    expect(store.saved).toMatchObject({ licences: 1, quickRun: null, quickBest: { [state.quick.shape]: 6 }, quickDay: { day: game.today, best: 6 } });
  });
  it('still belongs to the day it was begun on when it ends after midnight', () => {
    vi.useFakeTimers({ now: Date.UTC(2031, 6, 9, 23, 50), toFake: ['Date'] });
    const { game } = playing(nearlyWon()), day = game.today;
    game.offerBelt(beltOfDay(day));
    game.startBelt();
    vi.setSystemTime(Date.UTC(2031, 6, 10, 0, 5));
    game.giveUp();
    vi.useRealTimers();
    expect(game.belt?.day).toBe(day);
    expect(dateOf(game.belt?.day ?? 0)).toBe('July 9');
  });
});

it('follows the phone on movement until the player says otherwise', () => {
  const { game } = playing(newProfile(3));
  phone.matches = true;
  expect(game.calm).toBe(true);
  game.set({ calm: false });
  expect(game.calm).toBe(false);
  phone.matches = false;
});

describe('an older tab with the same save', () => {
  const before = (): Profile => ({ ...newProfile(3), captain: 'smuggler', contract: '7', path: ['1', '2', '3a', '4', '5a', '6'], plates: [1, 2, 3, 4, 5, 6], attempts: 6, flown: true, named: 'nobody', run: ready(3), heard: ['7-hello', '7-vex'] });
  /** A round of the open belt, two days in. */
  function beltRun(): GameState {
    const { game } = playing(before());
    game.offerBelt(77);
    game.startBelt();
    const state = game.session?.state;
    if (state === undefined) throw new Error('The round did not start');
    while (state.tick < 2 * DAY) step(state);
    return state;
  }
  /** Two tabs opened on the same save, and how the story ends in the first one. */
  function twice(): { store: Kept; tab: Game; old: Game } {
    const store = keep(before()), tab = new Game(store), old = new Game(store);
    tab.play();
    const state = tab.session?.state;
    if (state === undefined) throw new Error('The contract did not start');
    Object.assign(state.court, { phase: 'tell', since: state.tick - 20 * DAY });
    state.raid.coming = [];
    if (tab.session !== null) tab.session.call = null;
    tab.session?.setSpeed(2);
    tab.session?.advance(0.1);
    expect(store.saved).toMatchObject({ ending: 'tell', plates: [1, 2, 3, 4, 5, 6, 7], run: null });
    return { store, tab, old };
  }
  it('does not take back the ending with a round of the open belt', () => {
    const { store, old } = twice(), { truth } = store.saved;
    old.offerBelt(77);
    old.startBelt();
    expect(old.session?.state.mode).toBe('quick');
    old.title();
    expect(store.saved).toMatchObject({ ending: 'tell', endings: [{ truth, ending: 'tell' }], truthsSeen: [truth], plates: [1, 2, 3, 4, 5, 6, 7], attempts: 7, run: null, best: { 7: 1 + Math.floor(ready(3).tick / DAY) } });
    expect(store.saved.quickRun?.seed).toBe(77);
  });
  it('leaves the contract it was still playing, once that is over elsewhere', () => {
    const store = keep(before()), old = new Game(store);
    old.play();
    store.text = JSON.stringify({ ...before(), run: null, attempts: 7, ending: 'ram', endings: [{ truth: 'clerk', ending: 'ram' }] });
    window.dispatchEvent(new Event('storage'));
    expect([old.screen, old.session]).toEqual(['title', null]);
    old.title();
    expect(store.saved).toMatchObject({ ending: 'ram', run: null, attempts: 7 });
  });
  it('does not win or lose a contract again that was over before', () => {
    const store = keep(before()), old = new Game(store);
    old.play();
    store.text = JSON.stringify({ ...before(), run: null, attempts: 7, licences: 2 });
    old.giveUp();
    expect(old.screen).toBe('title');
    expect(store.saved).toMatchObject({ licences: 2, attempts: 7 });
  });
  it('lets a new charter begin afresh, and keeps what is for ever', () => {
    const { store, tab, old } = twice();
    tab.offerCharter(5);
    tab.startCharter('union', false);
    old.set({ sound: false });
    old.title();
    expect(store.saved).toMatchObject({ charter: 2, seed: 5, contract: '1', ending: null, before: null, tale: { kept: [] }, captain: 'union', plates: [1, 2, 3, 4, 5, 6, 7], settings: { sound: false } });
    // And it can begin the one after that itself.
    old.offerCharter(6);
    old.startCharter('union', false);
    expect(store.saved).toMatchObject({ charter: 3, seed: 6, endings: [{ ending: 'tell' }] });
  });
  it('does not bring back what was cleared', () => {
    const { store, tab, old } = twice();
    old.offerBelt(77);
    old.startBelt();
    tab.clear();
    old.title();
    expect(store.saved).toMatchObject({ charter: 1, contract: '1', ending: null, endings: [], truthsSeen: [], plates: [], best: {}, quickRun: null });
    // Nor does clearing it from the older tab.
    old.clear();
    tab.title();
    expect(tab.profile.seed).toBe(old.profile.seed);
  });
  describe('that has nothing open', () => {
    const signed = (): Profile => ({ ...newProfile(3), captain: 'smuggler', flown: true });
    /** Contract 2 on day 20, with plans paid for and on their way. */
    function played(): Profile {
      const profile: Profile = { ...signed(), contract: '2', path: ['1'], attempts: 1 }, run = deal(profile);
      while (run.tick < 19 * DAY) step(run);
      run.credits = 900;
      apply(run, { type: 'buyPlans', kind: 'turret' });
      expect(run.plans.coming).toHaveLength(1);
      return { ...profile, run };
    }
    /** What it did not know when it was opened, and what was done elsewhere since. */
    const rows: readonly (readonly [string, Profile, (tab: Game) => void, () => Profile])[] = [
      ['a contract on day 20, with plans bought', { ...signed(), contract: '2', path: ['1'], attempts: 1 }, () => undefined, played],
      ['a restart', played(), (tab) => { tab.play(); tab.restart(); }, played],
      ['a captain', newProfile(3), (tab) => { tab.offerCharter(5); tab.startCharter('union', false); }, () => newProfile(3)],
      ['a blueprint', { ...signed(), contract: '2', path: ['1'], attempts: 1, picks: 1, flown: false }, (tab) => { tab.pick(blueprintsFor(tab.profile)[0] ?? 'cold', null); }, () => ({ ...signed(), contract: '2', path: ['1'], attempts: 1, picks: 1, flown: false })],
      ['an accusation', { ...before(), run: null, named: null }, (tab) => { tab.accuse('clerk'); }, () => ({ ...before(), run: null, named: null })],
      ['half a belt', signed(), (tab) => { tab.offerBelt(77); tab.startBelt(); tab.hold(); }, signed],
      ['the sound', signed(), (tab) => { tab.set({ sound: false }); }, signed],
    ];
    it.each(rows)('keeps %s from another one, whether it is put away, shows its title or is told of it', (_, was, does, start) => {
      for (const then of ['pagehide', 'title', 'storage'] as const) {
        const store = keep(was), old = new Game(store);
        old.title();
        store.text = JSON.stringify(start());
        does(new Game(store));
        const kept = store.saved;
        expect(kept).not.toEqual(JSON.parse(JSON.stringify(was)));
        if (then === 'title') old.title(); else window.dispatchEvent(new Event(then));
        if (then === 'storage') old.title();
        expect(store.saved).toEqual(kept);
        expect(JSON.parse(JSON.stringify(old.profile))).toEqual(kept);
      }
    });
    it('changes one setting, and nothing that was played elsewhere', () => {
      const store = keep({ ...signed(), contract: '2', path: ['1'], attempts: 1 }), old = new Game(store), run = played();
      store.text = JSON.stringify({ ...run, settings: { ...run.settings, leftHanded: true } });
      old.set({ sound: false });
      expect(store.saved).toEqual(JSON.parse(JSON.stringify({ ...run, settings: { ...run.settings, leftHanded: true, sound: false } })));
    });
  });
  it('does not ask again what was answered elsewhere, and leaves the answer alone', () => {
    const fresh = keep(newProfile(3)), first = playing(newProfile(3)).game;
    expect(first.screen).toBe('captain');
    const waiting = new Game(fresh), signing = new Game(fresh);
    waiting.play();
    signing.play();
    signing.startCharter('union', false);
    signing.landed();
    const { saved } = fresh;
    expect(saved.run).not.toBeNull();
    waiting.startCharter('botanist', false);
    expect([waiting.screen, fresh.saved]).toEqual(['title', saved]);

    const store = keep({ ...before(), run: null, named: null }), old = new Game(store), tab = new Game(store);
    old.play();
    expect(old.screen).toBe('name');
    tab.accuse('clerk');
    old.accuse('nobody');
    expect([old.screen, store.saved.named]).toEqual(['title', 'clerk']);
  });
  it('does not put a contract that is tried again over a later one, however often it was lost', () => {
    const begun: Profile = { ...newProfile(3), captain: 'union', flown: true }, store = keep(begun), old = new Game(store);
    // Here it was lost once and begun again, and elsewhere it was won once.
    old.play();
    const lost = settle({ ...begun, run: null }, { ...deal(begun), result: 'lost' }), one = settle(begun, { ...deal(begun), result: 'won' }), won = pick(one, blueprintsFor(one)[0] ?? 'cold', null);
    expect([lost.attempts, won.attempts]).toEqual([1, 1]);
    store.text = JSON.stringify(lost);
    old.title();
    old.play();
    store.text = JSON.stringify(won);
    old.hold();
    expect(won.blueprints).toHaveLength(1);
    expect(store.saved).toMatchObject({ contract: '2', path: ['1'], blueprints: won.blueprints, run: null });
    expect([old.screen, old.session]).toEqual(['title', null]);
  });
  it('goes back to the title when the contract it flies to has begun elsewhere, and that one goes on', () => {
    const store = keep({ ...newProfile(3), captain: 'union' }), old = new Game(store), tab = new Game(store);
    old.play();
    expect(old.screen).toBe('flight');
    tab.play();
    tab.landed();
    for (let n = 0; n < 2 * DAY; n += 1) step(tab.session?.state ?? ready(1));
    tab.hold();
    old.landed();
    expect(old.screen).toBe('title');
    expect(store.saved.run?.tick).toBe(2 * DAY);
  });
  it('breaks off the flight for Odo once, when another tab is further on, and does not call it done', async () => {
    const store = keep(before()), old = new Game(store), done = vi.fn();
    await openRescue(old, { seed: 3, seen: true, done });
    expect([old.screen, old.rescue === null, done.mock.calls]).toEqual(['guest', false, []]);
    store.text = JSON.stringify({ ...before(), run: null, attempts: 7 });
    old.hold();
    expect([old.screen, old.rescue, done.mock.calls]).toEqual(['title', null, [['brokenOff']]]);
    old.title();
    expect(done).toHaveBeenCalledTimes(1);
  });
  it('keeps the contract as it is before the flight for Odo, and does not open that over another screen', async () => {
    const store = keep(before()), old = new Game(store), done = vi.fn();
    old.play();
    for (let n = 0; n < 40; n += 1) step(old.session?.state ?? ready(1));
    const tick = old.session?.state.tick ?? 0;
    expect(store.saved.run?.tick).toBeLessThan(tick);
    await openRescue(old, { seed: 3, seen: false, done });
    expect([old.screen, store.saved.run?.tick]).toEqual(['guest', tick]);

    const other = new Game(keep(before()));
    const opening = openRescue(other, { seed: 3, seen: false, done });
    other.settings();
    await opening;
    expect([other.screen, other.rescue, done.mock.calls]).toEqual(['settings', null, [['brokenOff']]]);
  });
  it('shows the title, and no belt, when the contract was over elsewhere', () => {
    const store = keep(before()), old = new Game(store);
    old.play();
    store.text = JSON.stringify({ ...before(), run: null, attempts: 7 });
    old.offerBelt(77);
    expect([old.screen, old.session]).toEqual(['title', null]);
    old.offerBelt(77);
    expect([old.screen, old.offer]).toEqual(['belt', 77]);
  });
  it('goes on with its own contract, and with its own belt, while one is open here', () => {
    const store = keep(before()), old = new Game(store);
    old.play();
    store.text = JSON.stringify({ ...before(), run: null, settings: { ...before().settings, sound: false } });
    old.hold();
    expect(store.saved.run?.tick).toBe(before().run?.tick);
    expect(store.saved.settings.sound).toBe(false);
    old.offerBelt(77);
    old.startBelt();
    store.text = JSON.stringify({ ...store.saved, quickRun: null });
    old.hold();
    expect(store.saved.quickRun?.seed).toBe(77);
  });
  it('takes nothing damaged, and loses nothing to an older version of the game', () => {
    const mine: Profile = { ...before(), rock: 'Teapot', before: 'ram', cleared: 2, plans: ['turret'], heard: ['7-hello'] }, store = keep(mine), old = new Game(store);
    store.text = JSON.stringify({ ...mine, run: { ...mine.run, tick: 'soon' }, quickRun: { broken: true }, heard: [], settings: { ...mine.settings, sound: false } });
    old.title();
    expect(store.saved).toMatchObject({ run: { tick: mine.run?.tick }, heard: ['7-hello'], settings: { sound: false } });
    const unknown = ['rock', 'before', 'cleared', 'plans', 'copied', 'named', 'ending'];
    store.text = JSON.stringify({ ...mine, licences: 2, attempts: 7, run: null }, (key, value: unknown) => (unknown.includes(key) ? undefined : value));
    old.title();
    expect(store.saved).toMatchObject({ rock: 'Teapot', before: 'ram', cleared: 2, plans: ['turret'], named: 'nobody', licences: 2, attempts: 7, run: null });
  });
  it('does not put its own run into a damaged save that has one contract more behind it', () => {
    const later = before(), mine: Profile = { ...later, contract: '6', path: later.path.slice(0, -1), run: deal({ ...later, contract: '6', run: null }) }, store = keep(mine), old = new Game(store);
    // As many tries, because the last one there was won.
    store.text = JSON.stringify({ ...later, run: { ...later.run, tick: 'soon' }, heard: [] });
    old.title();
    expect(store.saved).toMatchObject({ contract: '7', path: later.path, attempts: mine.attempts, run: null, heard: [] });
  });
  it('takes a save of version 2 from an older window for what it is, and never goes back to its older run', () => {
    const now = before(), { run } = now;
    if (run === null) throw new Error('Nothing is played');
    const then = (change: Partial<Profile>): string => JSON.stringify({ ...now, ...change, version: 2 });
    for (const open of [false, true]) {
      const store = keep(now), game = new Game(store);
      if (open) game.play(); else game.title();
      // It has the same contract, but from a day before, and its own settings.
      store.text = then({ run: { ...run, tick: run.tick - DAY }, settings: { ...now.settings, sound: false } });
      game.title();
      expect(store.saved).toMatchObject({ version: 4, run: { tick: run.tick }, settings: { sound: false } });
      // And here it is the one that is further on.
      store.text = then({ run: { ...run, tick: run.tick + DAY } });
      game.title();
      expect(store.saved).toMatchObject({ version: 4, run: { tick: run.tick + DAY } });
      // Nor to one from before the contract had begun, or with everything cleared there.
      for (const none of [then({ run: null }), JSON.stringify({ ...newProfile(8), version: 2 })]) {
        store.text = none;
        game.title();
        expect(store.saved).toMatchObject({ version: 4, seed: 3, contract: '7', run: { tick: run.tick + DAY } });
      }
    }
  });
  it('keeps the longer of two rounds of the same belt when an older window saves one', () => {
    const quickRun = beltRun(), store = keep({ ...before(), quickRun }), game = new Game(store);
    store.text = JSON.stringify({ ...before(), version: 2, quickRun: { ...quickRun, tick: quickRun.tick - 30 } });
    game.title();
    expect(store.saved.quickRun?.tick).toBe(quickRun.tick);
  });
  it.each([['also when that one has nothing else', 0], ['also when that one has played on since', 9]] as const)('keeps a belt half played when everything was forgotten in an older window, %s', (_, attempts) => {
    const quickRun = beltRun(), store = keep({ ...before(), quickRun }), game = new Game(store);
    store.text = JSON.stringify({ ...newProfile(8), attempts, version: 2 });
    game.title();
    expect(store.saved.quickRun?.tick).toBe(quickRun.tick);
  });
  it.each([2, 3])('does not bring back a belt that was finished in another one, which writes version %s', (version) => {
    const quickRun = beltRun(), profile = { ...before(), quickRun }, store = keep(profile), game = new Game(store);
    store.text = JSON.stringify({ ...settle(profile, { ...quickRun, result: 'lost' }), version });
    game.title();
    expect(store.saved).toMatchObject({ quickRun: null, quickBest: { [quickRun.quick.shape]: quickRun.quick.filled } });
  });
  it('keeps the plans that the charter further on has paid for, and no others', () => {
    const store = keep({ ...before(), plans: ['turret'], copied: true }), old = new Game(store);
    // Elsewhere the contract was lost, with the catcher's plans on their way.
    store.text = JSON.stringify({ ...before(), run: null, attempts: 7, plans: ['turret', 'catcher'], copied: true });
    old.set({ sound: false });
    expect(store.saved).toMatchObject({ plans: ['turret', 'catcher'], copied: true });
    // And then a new charter began, in which nobody has paid for anything.
    store.text = JSON.stringify({ ...store.saved, charter: 2, attempts: 0, contract: '1', path: [], plans: [], copied: false });
    old.set({ sound: true });
    expect(store.saved).toMatchObject({ charter: 2, plans: [], copied: false });
  });
  it('takes in what another one saves in the very moment after its own save', () => {
    const store = keep(before()), old = new Game(store), other = JSON.stringify({ ...before(), run: null, attempts: 7, ending: 'ram' }), write = store.write.bind(store);
    old.title();
    store.write = (text) => { write(text); store.write = write; store.text = other; };
    old.set({ sound: false });
    old.set({ leftHanded: true });
    expect(store.saved).toMatchObject({ attempts: 7, ending: 'ram', run: null });
  });
  it('does not go back to what a full store still has', () => {
    const store = keep(before()), old = new Game(store);
    old.play();
    store.write = () => undefined;
    for (let n = 0; n < DAY; n += 1) step(old.session?.state ?? ready(1));
    old.title();
    old.title();
    expect(old.profile.run?.tick).toBe((before().run?.tick ?? 0) + DAY);
  });
  it('keeps the better record of the two', () => {
    const store = keep({ ...before(), quickBest: { ring: 4 }, best: { 1: 50 } }), old = new Game(store);
    store.text = JSON.stringify({ ...before(), quickBest: { ring: 9, cross: 2 }, best: { 1: 40, 2: 70 }, unlocks: ['moss'] });
    old.set({ sound: false });
    expect(store.saved).toMatchObject({ quickBest: { ring: 9, cross: 2 }, best: { 1: 40, 2: 70 }, unlocks: ['moss'] });
  });
});
