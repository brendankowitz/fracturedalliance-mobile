import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { deal, newProfile, type Profile } from '@progress/profile';
import { Game } from './Game';

/** What happens to a game when the phone has other things to do. */
const stage = vi.hoisted((): { haste: string; frame: (seconds: number) => void; did: string[] } => ({ haste: '', frame: () => undefined, did: [] }));
vi.mock('@render/Stage', () => ({ Stage: { create: () => Promise.resolve({
  scene: { draw: vi.fn(), events: vi.fn(), destroy: vi.fn() }, flight: null, finale: null, shown: 'board', show: vi.fn(), leave: vi.fn(), onGraphics: vi.fn(), warm: vi.fn(),
  hold: (sheets: readonly string[]) => { stage.did.push(`hold ${sheets.length}`); }, clear: vi.fn(), bring: vi.fn(), showGuest: vi.fn(), showFlight: () => { stage.did.push('flight'); },
  onFrame: (frame: (seconds: number) => void) => { stage.frame = frame; }, hurry: (haste: string) => { stage.haste = haste; },
}) } }));
const sideways = Object.assign(new EventTarget(), { matches: false }), devices = new EventTarget();
let saved: Profile | null = null;
const look = (state: 'visible' | 'hidden'): void => { vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state); document.dispatchEvent(new Event('visibilitychange')); };

beforeEach(() => { vi.stubGlobal('matchMedia', () => sideways); Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: devices }); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); Reflect.deleteProperty(navigator, 'mediaDevices'); });

async function playing(): Promise<Game> {
  const profile: Profile = { ...newProfile(3), flown: true, heard: ['hello', 'hauler'] }, text = JSON.stringify({ ...profile, run: deal(profile) });
  const game = new Game({ read: () => text, write: (now) => { saved = JSON.parse(now) as Profile; } });
  game.attach(document.createElement('div'));
  await vi.waitFor(() => { expect(game.screen).toBe('title'); }, 10_000);
  game.play();
  game.session?.setSpeed(1);
  for (let n = 0; n < 20; n += 1) stage.frame(0.05);
  return game;
}

it('draws nothing in a pocket, pauses and saves, and is paused still when it is taken out', async () => {
  const game = await playing();
  expect(stage.haste).toBe('full');
  look('hidden');
  expect(stage.haste).toBe('none');
  expect(game.session?.speed).toBe(0);
  expect(saved?.run?.tick).toBe(game.session?.state.tick);
  look('visible');
  expect(stage.haste).toBe('half');
  expect(game.session?.speed).toBe(0);
});
it('draws half as often while it is paused, but not under a finger', async () => {
  const game = await playing();
  game.session?.setSpeed(0);
  stage.frame(0.02);
  expect(stage.haste).toBe('half');
  game.press(1, { x: 100, y: 100 });
  stage.frame(0.02);
  expect(stage.haste).toBe('full');
});
it('draws nothing under the cover of a phone on its side', async () => {
  await playing();
  Object.assign(sideways, { matches: true });
  sideways.dispatchEvent(new Event('change'));
  expect(stage.haste).toBe('none');
  Object.assign(sideways, { matches: false });
  sideways.dispatchEvent(new Event('change'));
  expect(stage.haste).toBe('half');
});
it('pauses and saves when the headphones are pulled out', async () => {
  const game = await playing();
  devices.dispatchEvent(new Event('devicechange'));
  expect(game.session?.speed).toBe(0);
  expect(saved?.run?.tick).toBe(game.session?.state.tick);
});
it('draws nothing more once the interface has broken, whatever the phone does', async () => {
  const game = await playing();
  game.broke();
  expect(stage.haste).toBe('none');
  look('visible');
  expect(stage.haste).toBe('none');
  expect(game.session?.speed).toBe(0);
});
it('lets go of the pictures of the show before it flies', async () => {
  const text = JSON.stringify(newProfile(3)), game = new Game({ read: () => text, write: () => undefined });
  game.attach(document.createElement('div'));
  await vi.waitFor(() => { expect(game.screen).toBe('title'); }, 10_000);
  stage.did = [];
  game.play();
  expect(game.screen).toBe('captain');
  game.startCharter('union', false);
  // The words of the story come first.
  await vi.waitFor(() => { expect(game.screen).toBe('opening'); }, 10_000);
  game.skip();
  expect(stage.did).toEqual(['hold 0', 'hold 0', 'flight']);
});
