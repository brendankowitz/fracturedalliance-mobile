/** Steps between one screen and the next that more than one test takes. */
import { expect, type Page } from '@playwright/test';
import type { Profile } from '../../src/progress/profile';

export const KEY = 'fractured-alliance.profile.2';

/** WebKit's word for a voice, or the noises, that was still on its way when the page or the scene was left. Nothing is wrong with it then. */
const LEFT_BEHIND = /\/assets\/[\w-]+\.(mp3|pack) due to access control checks\.$/;
/** Whatever breaks on the page from now on. Whether the voices come at all is seen to in voices.spec.ts. */
export function broken(page: Page): readonly string[] {
  const all: string[] = [];
  page.on('pageerror', ({ message }) => { if (!LEFT_BEHIND.test(message)) all.push(message); });
  return all;
}
/** Goes on from a save, but only the first time, so that a reload shows what the game itself saved. */
export async function start(page: Page, profile: Profile): Promise<void> {
  await page.addInitScript(([key, save]) => { if (localStorage.getItem(key) === null) localStorage.setItem(key, save); }, [KEY, JSON.stringify(profile)] as const);
  await page.goto('/');
  await page.getByTestId('start').tap();
}
/** Leaves, comes back, and goes on. */
export async function again(page: Page): Promise<void> {
  await page.reload();
  await page.getByTestId('start').tap();
}
/** Past the scene that the first charter begins with, and into the flight after it. */
export async function skipOpening(page: Page): Promise<void> {
  await expect(page.getByTestId('scene')).toHaveAttribute('data-scene', 'opening', { timeout: 20_000 });
  await page.getByTestId('skip').tap();
  await expect(page.getByTestId('flight')).toBeVisible();
}
/** Every button on a screen between contracts is there without scrolling, and big enough for a thumb. */
export async function expectWhole(page: Page): Promise<void> {
  const bad = await page.locator('.go:visible, .option:visible, .tabs button:visible').evaluateAll((buttons) => buttons.flatMap((button) => {
    const box = button.getBoundingClientRect();
    return box.top >= 0 && box.bottom <= innerHeight + 0.5 && box.left >= 0 && box.right <= innerWidth + 0.5 && box.height >= 43.5 ? [] : [`${button.textContent} ${Math.round(box.top)}-${Math.round(box.bottom)}`];
  }));
  expect(bad).toEqual([]);
}
/** Everything that can be tapped is big enough for a thumb, and none of it is cut off or under something else. */
export async function expectReach(page: Page): Promise<void> {
  const calling = await page.getByRole('dialog').count() > 0;
  const bad = await page.locator(calling ? '.sheet button' : '.rivals button').evaluateAll((buttons) => buttons.flatMap((button) => {
    if (button.classList.contains('whole-card')) return [];
    const box = button.getBoundingClientRect(), on = (y: number): boolean => { const hit = document.elementFromPoint(box.x + box.width / 2, y); return hit !== null && button.contains(hit); };
    return box.height >= 43.5 && box.width >= 43.5 && on(box.top + 3) && on(box.bottom - 3) ? [] : [`${button.textContent} ${Math.round(box.width)}x${Math.round(box.height)}`];
  }));
  expect(bad).toEqual([]);
}
