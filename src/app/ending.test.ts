import { expect, it, vi } from 'vitest';
import { deal, newProfile, type Profile } from '@progress/profile';
import type { GameState } from '@game/state';
import { DAY, HAULER } from '@game/content';
import { Game } from './Game';

/** A phone so slow that each frame takes seconds. Pixi then says that a tenth of a second went by, and Stage is the real one. */
const slow = vi.hoisted((): { frame: (seconds: number) => void; drawn: unknown } => ({ frame: () => undefined, drawn: null }));
vi.mock('pixi.js', () => ({
  loadTextures: {},
  Application: class {
    canvas = document.createElement('canvas');
    renderer = { on: (): void => undefined };
    ticker = { maxFPS: 0, start: (): void => undefined, stop: (): void => undefined, add: (listener: (ticker: { deltaMS: number; elapsedMS: number }) => void): void => {
      slow.frame = (seconds) => { listener({ deltaMS: Math.min(100, seconds * 1000), elapsedMS: seconds * 1000 }); };
    } };
    init = (): Promise<void> => Promise.resolve();
  },
}));
vi.mock('pixi.js/unsafe-eval', () => ({}));
vi.mock('@render/art', () => ({ loadArt: () => Promise.resolve({ turning: () => [], strip: () => [] }) }));
vi.mock('@render/Flight', () => ({}));
vi.mock('@render/Board', () => ({ Board: class { resize = vi.fn(); events = vi.fn(); destroy = vi.fn(); draw(state: unknown): void { slow.drawn = state; } } }));
vi.stubGlobal('matchMedia', () => new EventTarget());

async function started(profile: Profile): Promise<Game> {
  const game = new Game({ read: () => JSON.stringify(profile), write: () => undefined });
  game.attach(document.createElement('div'));
  await vi.waitFor(() => { expect(game.screen).toBe('title'); }, 10_000);
  return game;
}

it('brings up the plate, and puts notes away, by the clock and not by the frame', async () => {
  const profile: Profile = { ...newProfile(3), flown: true, heard: ['hello', 'hauler'] }, run = deal(profile);
  Object.assign(run, { tick: (HAULER.first - 1) * DAY + 30, shipped: 239 });
  run.rocks[0].stores.ember = 1;
  const game = await started({ ...profile, run });
  game.play();
  game.session?.say('Something happened.');
  game.session?.send({ type: 'load', rock: 0, ore: 'ember', crates: 1 });
  slow.frame(1);
  expect(game.screen).toBe('play');
  slow.frame(1);
  expect(game.screen).toBe('plate');
  slow.frame(1.5);
  expect(game.session?.note).toBe('');
});

it('never moves the simulation on by more than a tenth of a second a frame', async () => {
  const profile: Profile = { ...newProfile(3), flown: true, heard: ['hello'] }, game = await started({ ...profile, run: deal(profile) });
  game.play();
  game.session?.answer();
  game.session?.setSpeed(1);
  slow.frame(5);
  expect(game.session?.state.tick).toBe(3);
});

it('plays the colony behind the title at one pace, whatever the screen refreshes at', async () => {
  await started(newProfile(3));
  const ticks = (): number => (slow.drawn as GameState).tick;
  slow.frame(1 / 120);
  const from = ticks();
  for (let n = 0; n < 120; n += 1) slow.frame(1 / 120);
  expect(ticks() - from).toBeGreaterThan(27);
  expect(ticks() - from).toBeLessThan(33);
});

it('shows the last explosion of a belt that is played after a ram', async () => {
  const game = await started({ ...newProfile(3), ending: 'ram' });
  game.startBelt();
  const { session } = game;
  if (session === null) throw new Error('The belt did not start');
  const { state } = session;
  session.call = null;
  const [anvil] = state.rocks;
  anvil.buildings = anvil.buildings.filter(({ kind }) => kind !== 'command');
  session.setSpeed(1);
  slow.frame(0.1);
  expect(state.result).toBe('lost');
  slow.frame(1);
  expect(game.screen).toBe('play');
  slow.frame(1);
  expect(game.screen).toBe('beltOver');
});
