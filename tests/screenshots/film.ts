/** Films the game for the trailer: each scene of `readme.shots.ts` that is listed here carries on after its picture, one frame at a time. */
import { mkdirSync } from 'node:fs';
import type { Page } from '@playwright/test';

/** Where the frames go. Nothing is filmed without it. */
export const FILM = process.env['FILM'];
export const FPS = 30;

type Finger = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number, y?: number) => Promise<void>;
interface Scene { readonly seconds: number; readonly at?: Readonly<Record<number, (page: Page, finger: Finger) => Promise<void>>> }
const spot = (x: number, y: number) => (page: Page): Promise<void> => page.touchscreen.tap(x, y);
const press = (name: string | RegExp) => (page: Page): Promise<void> => page.getByRole('button', { name }).first().dispatchEvent('click', undefined, { timeout: 5000 });

/** What the thumb does, by frame. */
const SCENES: Readonly<Record<string, Scene>> = {
  build: { seconds: 6, at: { 16: spot(195, 332), 34: press(/^Build for/), 52: press(/^Solar/), 68: spot(131, 451), 86: press(/^Build for/), 104: press(/^Habitat/), 118: spot(291, 431), 136: press(/^Build for/), 150: press('Go') } },
  plate: { seconds: 3 },
  battle: { seconds: 5 },
  aiming: { seconds: 2.5, at: { 6: (_, finger) => finger('touchStart', 145, 228), ...Object.fromEntries(Array.from({ length: 24 }, (_, n) => [8 + n * 2, (_page: Page, finger: Finger) => finger('touchMove', 145 + (n + 1) * 7.3, 228 + (n + 1) * 4)])), 58: (_, finger) => finger('touchEnd') } },
  barrage: { seconds: 4 },
  ram: { seconds: 6 },
};

/** Called before the page opens, so that its clock can be stopped later. */
export async function readyToFilm(page: Page): Promise<void> { if (FILM !== undefined) await page.clock.install(); }

export async function film(page: Page, name: string): Promise<void> {
  const scene = SCENES[name];
  if (FILM === undefined || scene === undefined) return;
  mkdirSync(`${FILM}/${name}`, { recursive: true });
  const touch = await page.context().newCDPSession(page);
  const finger: Finger = async (type, x, y) => { await touch.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined || y === undefined ? [] : [{ x, y }] }); };
  await page.clock.pauseAt(await page.evaluate(() => Date.now()) + 1500);
  for (let n = 0; n < scene.seconds * FPS; n += 1) {
    await scene.at?.[n]?.(page, finger);
    await page.clock.runFor(Math.round((n + 1) * 1000 / FPS) - Math.round(n * 1000 / FPS));
    await page.screenshot({ path: `${FILM}/${name}/${String(n).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 });
  }
  await page.clock.resume();
}
