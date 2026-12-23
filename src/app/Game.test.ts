import { describe, expect, it, vi } from 'vitest';
import { DAY, HAULER } from '@game/content';
import { step } from '@game/step';
import { deal, newProfile, parseProfile, type Profile, type ProfileStore } from '@progress/profile';
import { Game } from './Game';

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
