import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NEW_TALE, type Tale } from '@game/tale';
import { newProfile, type Settings } from '@progress/profile';
import { SoundEngine } from '../audio/SoundEngine';
import { speech } from '../audio/speech';
import { Game } from '../Game';
import { SettingsScreen } from './Settings';

/** What a game hears of the window, so that the one of the last test is deaf in the next. */
const ears: Parameters<typeof window.addEventListener>[] = [];
beforeEach(() => { const add = window.addEventListener.bind(window); vi.spyOn(window, 'addEventListener').mockImplementation((...ear: Parameters<typeof window.addEventListener>) => { ears.push(ear); add(...ear); }); vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined })); });
afterEach(() => { for (const ear of ears.splice(0)) window.removeEventListener(...ear); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
function open(tale: Tale | null, settings: Partial<Settings> = {}) {
  const fresh = newProfile(3);
  let text: string | null = JSON.stringify({ ...fresh, captain: 'union', tale, settings: { ...fresh.settings, ...settings } });
  const game = new Game({ read: () => text, write: (next: string) => { text = next; } }), shown = (): React.ReactElement => <SettingsScreen game={game} />, { rerender } = render(shown());
  const flip = (name: string): void => { fireEvent.click(screen.getByRole('switch', { name: new RegExp(name) })); rerender(shown()); };
  const isOn = (name: string): boolean => screen.getByRole('switch', { name: new RegExp(name) }).getAttribute('aria-checked') === 'true';
  return { game, flip, isOn, saved: (): Settings => (JSON.parse(text ?? '') as { settings: Settings }).settings };
}

it('turns the music off by itself, and with the sound until it has been set', () => {
  const { flip, isOn, saved } = open(null);
  expect([isOn('Sound'), isOn('Music')]).toEqual([true, true]);
  flip('Sound');
  expect([isOn('Sound'), isOn('Music'), isOn('Voices')]).toEqual([false, false, false]);
  flip('Music');
  expect(saved()).toMatchObject({ sound: false, music: true, voices: null });
});
it('turns the voices off and leaves the sound on, and keeps that', () => {
  const { flip, isOn, saved } = open(NEW_TALE);
  expect([isOn('Sound'), isOn('Voices'), speech.on]).toEqual([true, true, true]);
  flip('Voices');
  expect([isOn('Sound'), isOn('Voices'), speech.on]).toEqual([true, false, false]);
  expect(saved()).toMatchObject({ sound: true, voices: false });
});
it('says nothing to whoever had turned the sound off, until they ask for it. Then the noises stay off', () => {
  const { game, flip, isOn } = open(NEW_TALE, { sound: false }), unlock = vi.spyOn(SoundEngine.prototype, 'unlock'), play = vi.spyOn(SoundEngine.prototype, 'play');
  expect([isOn('Voices'), speech.on]).toEqual([false, false]);
  window.dispatchEvent(new Event('pointerup'));
  expect(unlock).not.toHaveBeenCalled();
  flip('Voices');
  expect([isOn('Sound'), isOn('Voices'), speech.on]).toEqual([false, true, true]);
  expect(unlock).toHaveBeenCalled();
  game.cue('tap');
  expect(play).not.toHaveBeenCalled();
});
it.each<[Partial<Settings>, number]>([[{ sound: true }, 1], [{ sound: false, voices: true, music: false }, 0], [{ sound: false, voices: false, music: true }, 0]])('fetches the noises with the first touch, but only for whoever wants them: %o', (settings, times) => {
  open(NEW_TALE, settings);
  vi.stubGlobal('AudioContext', class { state = 'running'; currentTime = 0; destination = {}; createGain = (): unknown => ({ gain: {}, connect: () => undefined }); createDynamicsCompressor = (): unknown => ({ threshold: {}, knee: {}, ratio: {}, attack: {}, release: {}, connect: () => undefined }); });
  const fetched = vi.fn<(url: string) => Promise<Response>>(() => new Promise(() => undefined));
  vi.stubGlobal('fetch', fetched);
  window.dispatchEvent(new Event('pointerup'));
  expect(fetched.mock.calls.filter(([url]) => url.includes('effects'))).toHaveLength(times);
});
it('tells whoever has an iPhone about silent mode, which nobody else has to know of', () => {
  open(null);
  expect(screen.queryByText(/silent mode/)).toBeNull();
  cleanup();
  vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', maxTouchPoints: 5 });
  open(null);
  expect(screen.getByRole('switch', { name: /Sound/ }).textContent).toContain('silent mode');
});
