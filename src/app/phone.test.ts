import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { newShip } from '@game/hulls';
import { deal, newProfile, type Profile } from '@progress/profile';
import { Music } from './audio/music';
import { SoundEngine } from './audio/SoundEngine';
import { Game } from './Game';
import { offline } from './offline';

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
  if (!vi.isMockFunction(offline.watch)) vi.spyOn(offline, 'watch');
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
it('tells the music of every frame: where we are, whether there is an enemy over our rock, and whether we are at the harbour', async () => {
  const step = vi.spyOn(Music.prototype, 'step').mockImplementation(() => undefined), game = await playing(), state = game.session?.state;
  if (state === undefined) throw new Error('It plays');
  const told = (): unknown[] | undefined => { stage.frame(0.05); return step.mock.lastCall; };
  game.session?.setSpeed(0);
  expect(told()).toEqual([0.05, 'play', false, false]);
  const [ours] = state.rocks;
  ours.ships.push(newShip(state, 'hollum', 'raider', { x: 0, y: -400, heading: Math.PI / 2 }));
  expect(told()).toEqual([0.05, 'play', true, false]);
  // Then it is our ships that are over a rock of theirs.
  Object.assign(ours, { owner: 'grund' });
  expect(told()).toEqual([0.05, 'play', false, false]);
  Object.assign(ours, { owner: 'us' });
  state.harbour.phase = 'gate';
  expect(told()?.[3]).toBe(true);
});
it('passes on what is turned on and off before it wakes the sound, and closes it when nothing is left to hear', async () => {
  const did: string[] = [], game = await playing();
  vi.spyOn(Music.prototype, 'on', 'set').mockImplementation((on) => { did.push(`music ${String(on)}`); });
  vi.spyOn(SoundEngine.prototype, 'unlock').mockImplementation(() => { did.push('unlock'); });
  vi.spyOn(SoundEngine.prototype, 'close').mockImplementation(() => { did.push('close'); });
  const set = (change: Parameters<Game['set']>[0]): string[] => { did.length = 0; game.set(change); return did; };
  expect(set({ music: false })).toEqual(['music false', 'unlock']);
  expect(set({ music: true, sound: false, voices: false })).toEqual(['close', 'music true', 'unlock']);
  expect(set({ music: false })).toEqual(['music false', 'close']);
});
it('fetches no sound with the tap that starts a new release, and wants no more music once that takes over', async () => {
  const unlock = vi.spyOn(SoundEngine.prototype, 'unlock').mockImplementation(() => undefined), on = vi.spyOn(Music.prototype, 'on', 'set');
  await playing();
  const fresh = document.createElement('button'), label = document.createElement('small');
  fresh.className = 'go fresh';
  fresh.append(label);
  document.body.append(fresh);
  label.dispatchEvent(new Event('pointerup', { bubbles: true }));
  expect(unlock).not.toHaveBeenCalled();
  // The card of a building that is new here is no such thing.
  fresh.className = 'card fresh';
  label.dispatchEvent(new Event('pointerup', { bubbles: true }));
  expect(unlock).toHaveBeenCalled();
  unlock.mockClear();
  fresh.remove();
  on.mockClear();
  // The browser has no worker here, so it only starts afresh.
  Object.assign(offline, { leaving: true });
  for (const told of (vi.mocked(offline.watch).mock.calls)) told[0]();
  expect(on).toHaveBeenLastCalledWith(false);
  document.body.dispatchEvent(new Event('pointerup', { bubbles: true }));
  expect(unlock).not.toHaveBeenCalled();
  Object.assign(offline, { leaving: false });
  document.body.dispatchEvent(new Event('pointerup', { bubbles: true }));
  expect(unlock).toHaveBeenCalled();
});
