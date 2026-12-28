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
  test(`at ${size.width} by ${size.height} all of a captain's head is under the clock and over the panel, and in the small picture`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Only Chromium lets a test set the safe area');
    await captains(page, size);
    for (const button of await page.locator('.faces button').all()) {
      await button.tap();
      await expect(button).toHaveAttribute('aria-pressed', 'true');
      // The small one is whole as well, from the top of the hat to the chin, also while they breathe in and lean closer, which is as large as a head gets.
      await expect.poll(() => button.evaluate((tile) => {
        const { top, bottom } = tile.getBoundingClientRect(), bob = tile.querySelector<HTMLElement>('[data-piece="bob"]'), neck = tile.querySelector<HTMLElement>('[data-piece="neck"]');
        const whole = (): boolean => { const boxes = [...tile.querySelectorAll('[data-piece="head"], [data-piece="hat"]')].map((piece) => piece.getBoundingClientRect()); return boxes.length > 0 && boxes.every((box) => box.top >= top && box.bottom <= bottom); };
        if (bob === null || neck === null || !whole()) return false;
        const were = [bob.style.transform, neck.style.transform];
        bob.style.transform = 'scale(1.05)'; neck.style.transform = 'translateY(-0.6%)';
        const still = whole();
        [bob.style.transform, neck.style.transform] = [were[0] ?? '', were[1] ?? ''];
        return still;
      })).toBe(true);
      await expect.poll(() => page.locator('.bust').evaluate((bust) => {
        const boxes = [...bust.querySelectorAll('[data-piece="head"], [data-piece="hat"]')].map((piece) => piece.getBoundingClientRect()), body = bust.querySelector('[data-piece="body"]')?.getBoundingClientRect(), panel = document.querySelector('.deck > .bottom')?.getBoundingClientRect();
        return [boxes.length > 0 && boxes.every(({ top, left, right }) => top >= 59 && left >= 0 && right <= innerWidth), Math.abs((body?.bottom ?? 0) - (panel?.top ?? 99)) < 2];
      })).toEqual([true, true]);
    }
  });
}

/** Counts how often the pieces that this names change, until others are watched. */
const watch = (page: Page, pieces: string): Promise<void> => page.evaluate((names) => {
  document.body.dataset['changes'] = '0';
  const mine = String(Math.random()), seen = new MutationObserver((all) => { if (document.body.dataset['watch'] === mine) document.body.dataset['changes'] = String(Number(document.body.dataset['changes']) + all.length); });
  document.body.dataset['watch'] = mine;
  for (const piece of document.querySelectorAll(names)) seen.observe(piece, { attributes: true, attributeFilter: ['style'] });
}, pieces);
const changes = (page: Page): Promise<number> => page.evaluate(() => Number(document.body.dataset['changes']));

test('captains are alive, and only the picked one shows a habit', async ({ page }) => {
  await captains(page, { width: 390, height: 844 });
  await watch(page, '.faces button:not(.on) [data-piece="nod"]');
  await expect.poll(() => changes(page)).toBeGreaterThan(0);
  await page.locator('.faces button').nth(1).tap();
  await watch(page, '.bust [data-piece="bob"]');
  await expect.poll(() => changes(page), { timeout: 20_000 }).toBeGreaterThan(0);
  await watch(page, '.faces button:not(.on) [data-piece="bob"]');
  await page.waitForTimeout(3000);
  expect(await changes(page)).toBe(0);
});
test('captains are still for whoever asked for less movement', async ({ page }) => {
  await captains(page, { width: 390, height: 844 }, true);
  await watch(page, '.figure [data-piece]');
  // Longer than anybody goes without moving.
  await page.waitForTimeout(5000);
  expect(await changes(page)).toBe(0);
});
test('a captain whose picture never comes still has a name', async ({ page }) => {
  await page.route('**/figure-*', (route) => route.abort());
  await captains(page, { width: 360, height: 640 });
  for (const button of await page.locator('.faces button').all()) await expect(button).toHaveText((await button.getAttribute('aria-label')) ?? 'nobody');
});
