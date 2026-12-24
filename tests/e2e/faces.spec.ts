import { expect, test, type Page } from '@playwright/test';
import { newProfile } from '../../src/progress/profile';

const KEY = 'fractured-alliance.profile.2';

/** The captain screen on a phone whose clock lies over the top 59 px. */
async function captains(page: Page, size: { readonly width: number; readonly height: number }, calm = false): Promise<void> {
  const fresh = newProfile(3), profile = { ...fresh, contract: '2', path: ['1'], captain: 'union', settings: { ...fresh.settings, calm } };
  await page.setViewportSize(size);
  // Only Chromium can be told where the clock is.
  if (page.context().browser()?.browserType().name() === 'chromium') await (await page.context().newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, bottom: 34 } });
  await page.addInitScript(([key, save]) => { localStorage.setItem(key, save); }, [KEY, JSON.stringify(profile)] as const);
  await page.goto('/');
  await page.getByRole('button', { name: 'Charter' }).tap();
  await expect(page.locator('.bust')).toBeVisible();
}

for (const size of [{ width: 390, height: 844 }, { width: 393, height: 852 }, { width: 360, height: 640 }]) {
  test(`at ${size.width} by ${size.height} all of a captain's head is under the clock and over the panel`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Only Chromium lets a test set the safe area');
    await captains(page, size);
    for (const button of await page.locator('.faces button').all()) {
      await button.tap();
      await expect(button).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(() => page.locator('.bust').evaluate((bust) => {
        const boxes = [...bust.querySelectorAll('[data-piece="head"], [data-piece="hat"]')].map((piece) => piece.getBoundingClientRect()), body = bust.querySelector('[data-piece="body"]')?.getBoundingClientRect(), panel = document.querySelector('.deck > .bottom')?.getBoundingClientRect();
        return [boxes.length > 0 && boxes.every(({ top, left, right }) => top >= 59 && left >= 0 && right <= innerWidth), Math.abs((body?.bottom ?? 0) - (panel?.top ?? 99)) < 2];
      })).toEqual([true, true]);
    }
  });
}

test('captains are alive, and only the picked one shows a trait', async ({ page }) => {
  const moving = (): Promise<number> => page.locator('.deck').evaluate((deck) => deck.getAnimations({ subtree: true }).filter((move) => (move.effect as KeyframeEffect).target?.closest('.figure') !== null).length);
  await captains(page, { width: 390, height: 844 });
  await expect.poll(moving).toBeGreaterThanOrEqual(12);
  // Soon after somebody is picked, they show what is special about them, and only they do.
  await page.locator('.faces button').nth(1).tap();
  await expect.poll(() => page.evaluate(() => document.querySelector('.bust [data-piece="bob"]')?.getAnimations().length)).toBe(1);
  expect(await page.locator('.faces button:not(.on) [data-piece="bob"]').evaluateAll((heads) => heads.map((head) => head.getAnimations().length))).toEqual([0, 0]);
});
test('captains are still for whoever asked for less movement', async ({ page }) => {
  await captains(page, { width: 390, height: 844 }, true);
  // Longer than anybody goes without a blink.
  await page.waitForTimeout(7000);
  expect(await page.locator('.deck').evaluate((deck) => deck.getAnimations({ subtree: true }).filter((move) => (move.effect as KeyframeEffect).target?.closest('.figure') !== null).length)).toBe(0);
});
