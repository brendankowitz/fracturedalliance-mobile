import { beforeAll, expect, it, vi } from 'vitest';
import { beginJoin } from '@game/joining';
import { homeOf } from '@game/relations';
import { apply, step } from '@game/step';
import { taleFrom } from '@progress/address';
import { deal } from '@progress/profile';
import { Game } from './Game';
import { loadTale } from './story/told';

beforeAll(loadTale);
vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: false }));
const shown: { frame: (seconds: number) => void } = { frame: () => undefined };
vi.mock('@render/Stage', () => ({
  Stage: { create: () => Promise.resolve({ scene: { events: () => undefined, draw: () => undefined }, flight: null, finale: null, shown: 'board', show: () => undefined, hold: () => undefined, warm: () => undefined, hurry: () => undefined, onFrame: (frame: (seconds: number) => void) => { shown.frame = frame; }, onGraphics: () => undefined }) },
}));

/** The last seconds of the way together, up to the moment when the Elder's rock is ours. */
async function together(): Promise<Game> {
  const profile = { ...taleFrom(new URLSearchParams('tale=6'), 4), flown: true }, run = deal(profile), elder = homeOf(run, 'grund')?.rock ?? -1;
  beginJoin(run, elder, 'grund', 'asked', []);
  while (run.joining.run?.phase !== 'leaving') { apply(run, { type: 'landed' }); step(run); }
  const text = JSON.stringify({ ...profile, run }), game = new Game({ read: () => text, write: () => undefined });
  game.attach(document.createElement('div'));
  await vi.waitFor(() => { expect(game.screen).toBe('title'); }, 10_000);
  game.play();
  game.session?.setSpeed(1);
  for (let n = 0; n < 200 && game.session?.state.result === null; n += 1) shown.frame(1 / 30);
  expect(game.session?.state.result).toBe('won');
  return game;
}
function wait(seconds: number): void { for (let n = 0; n < seconds * 20; n += 1) shown.frame(1 / 20); }

it('leaves time to look around the new place before the sheet comes', async () => {
  const game = await together();
  wait(7);
  expect(game.screen).toBe('play');
  wait(1.5);
  expect(game.screen).toBe('plate');
});
it('brings the sheet a moment after something is touched, so that the same finger presses nothing on it', async () => {
  const game = await together();
  wait(3);
  window.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerId: 1 }));
  expect(game.screen).toBe('play');
  wait(0.1);
  expect(game.screen).toBe('play');
  wait(0.4);
  expect(game.screen).toBe('plate');
});
it('leads on at once after the last button of the story, however often it is pressed', async () => {
  const profile = { ...taleFrom(new URLSearchParams('tale=7'), 4), flown: true }, run = deal(profile);
  Object.assign(run.harbour, { phase: 'line', end: 'choice', settled: true });
  const text = JSON.stringify({ ...profile, run }), game = new Game({ read: () => text, write: () => undefined });
  game.attach(document.createElement('div'));
  await vi.waitFor(() => { expect(game.screen).toBe('title'); }, 10_000);
  game.play();
  expect(game.session?.send({ type: 'closeStory' })).toBe(true);
  expect(game.session?.state.harbour.phase).toBe('over');
  wait(0.1);
  expect(game.session?.send({ type: 'closeStory' })).toBe(false);
  expect(game.screen).toBe('play');
  wait(0.25);
  expect([game.screen, game.profile.ended]).toEqual(['ended', 'choice']);
});
