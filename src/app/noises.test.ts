import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { newProfile } from '@progress/profile';
import type { Cue } from './audio/cues';
import { SoundEngine } from './audio/SoundEngine';
import { Game } from './Game';

/** A canvas that only keeps count, with every picture there, and a flight that says what it is told to. */
const stage = vi.hoisted((): { frame: (seconds: number) => void; flight: { update: () => unknown } | null } => ({ frame: () => undefined, flight: null }));
vi.mock('@render/Stage', () => ({ Stage: { create: () => Promise.resolve({
  scene: { draw: vi.fn(), events: vi.fn(), destroy: vi.fn() }, get flight() { return stage.flight; }, finale: null, guest: null, shown: 'board', leave: vi.fn(), warm: vi.fn(), hurry: vi.fn(), hold: () => true, bring: vi.fn(), show: vi.fn(), clear: vi.fn(),
  onGraphics: vi.fn(), onFrame: (frame: (seconds: number) => void) => { stage.frame = frame; },
}) } }));
const heard: Cue[] = [];
beforeEach(() => { heard.length = 0; stage.flight = null; vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: false })); vi.spyOn(SoundEngine.prototype, 'play').mockImplementation((cues) => { heard.push(...cues); }); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function title(sound = true): Promise<Game> {
  const fresh = newProfile(3), game = new Game({ read: () => JSON.stringify({ ...fresh, settings: { ...fresh.settings, sound } }), write: () => undefined });
  game.attach(document.createElement('div'));
  await vi.waitFor(() => { expect(game.screen).toBe('title'); }, 10_000);
  return game;
}
const wait = (seconds: number): void => { for (let n = 0; n < seconds * 20; n += 1) stage.frame(0.05); };

it('lets the battle behind the title be heard, but nothing that would be a warning, and not behind another screen', async () => {
  const game = await title();
  wait(90);
  const names = new Set(heard.map(({ name }) => name));
  expect(names).toContain('gun');
  expect(names).toContain('zap');
  expect(names).toContain('boom');
  for (const warning of ['siren', 'call', 'horn', 'dock', 'sell', 'built'] as const) expect(names).not.toContain(warning);
  // It is further away than one that is fought.
  expect(Math.max(...heard.filter(({ name }) => name === 'gun').map(({ strength = 1 }) => strength))).toBeLessThan(1);
  game.settings();
  heard.length = 0;
  wait(60);
  expect(heard).toEqual([]);
});
it('keeps the title quiet for whoever has turned the sound off', async () => {
  await title(false);
  wait(60);
  expect(heard).toEqual([]);
});
it('lets the engines be heard in a flight, and louder the harder they burn', async () => {
  await title();
  heard.length = 0;
  const said = { age: 1, lit: 0, passed: false, missed: false, met: false, done: false }, burns = [0.25, null, 1];
  stage.flight = { update: () => ({ ...said, roar: burns.shift() ?? null }) };
  wait(0.3);
  expect(heard.map(({ name }) => name)).toEqual(['roar', 'roar']);
  expect(heard[1]?.strength).toBeGreaterThan(heard[0]?.strength ?? 9);
});
