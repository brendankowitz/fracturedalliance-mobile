import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Install } from './install';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', PIXEL = 'Mozilla/5.0 (Linux; Android 15; Pixel 9)', DESK = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
function on(userAgent: string, { installed = false, fingers = 0 } = {}): void {
  vi.stubGlobal('navigator', { userAgent, maxTouchPoints: fingers });
  vi.stubGlobal('matchMedia', () => ({ matches: installed }));
}
beforeEach(() => { on(DESK); });
afterEach(() => { vi.unstubAllGlobals(); });
const way = (): string | null => new Install().way();

it('says how by the phone it is on, and nothing on a computer', () => {
  expect(way()).toBeNull();
  on(IPHONE); expect(way()).toBe('iphone');
  on(DESK, { fingers: 5 }); expect(way()).toBe('iphone');
  on(PIXEL); expect(way()).toBe('android');
});
it('says nothing once it is there, or in a wrapped app', () => {
  on(PIXEL, { installed: true }); expect(way()).toBeNull();
  on(PIXEL);
  vi.stubGlobal('Capacitor', {});
  expect(way()).toBeNull();
});
it('asks outright where the browser lets it, once', () => {
  on(PIXEL);
  const install = new Install(), prompt = vi.fn(() => Promise.resolve()), offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt });
  window.dispatchEvent(offer);
  expect(offer.defaultPrevented).toBe(true);
  expect(install.way()).toBe('ask');
  install.ask();
  install.ask();
  expect(prompt).toHaveBeenCalledOnce();
  expect(install.way()).toBe('android');
  window.dispatchEvent(new Event('appinstalled'));
  expect(install.way()).toBeNull();
});
