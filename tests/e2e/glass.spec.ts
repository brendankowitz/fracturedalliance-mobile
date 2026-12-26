import { expect, test, type Page } from '@playwright/test';

const CALLERS = ['vex', 'odo', 'hiding', 'elder', 'wren', 'marlow', 'advisor', 'crew', 'news', 'sos', 'recording', 'somebody', 'demand', 'find'];
/** Those that wait for somebody to answer. */
const RINGS = ['sos', 'somebody'];
async function call(page: Page, who: string): Promise<void> {
  await page.goto(`/?glass=${who}`);
  if (RINGS.includes(who)) await page.getByRole('button', { name: 'Answer' }).tap();
  await expect(page.locator('.glassy.open')).toBeVisible({ timeout: 20_000 });
}

for (const size of [{ width: 390, height: 844 }, { width: 360, height: 640 }]) {
  test(`at ${size.width} by ${size.height} everybody fits on the glass, and every reply under it`, async ({ page }) => {
    test.slow();
    await page.setViewportSize(size);
    for (const who of CALLERS) {
      await call(page, who);
      expect(await page.locator('.glassy').evaluate((over) => {
        const boxes = [...over.querySelectorAll('.pane, .brass, .speech, .go')].map((piece) => piece.getBoundingClientRect()), names = [...over.querySelectorAll('.plaque h2, .status')].map((name) => name.scrollWidth - name.clientWidth);
        return [over.scrollHeight - over.clientHeight, boxes.every(({ top, left, right, bottom }) => top >= 0 && left >= 0 && right <= innerWidth && bottom <= innerHeight), [...over.querySelectorAll('.go')].every((button) => button.getBoundingClientRect().height >= 44), Math.max(0, ...names)];
      }), who).toEqual([0, true, true, 0]);
    }
  });
}
test('an ordinary call needs no tap but the reply', async ({ page }) => {
  await call(page, 'odo');
  await page.getByRole('button', { name: 'You are very kind' }).tap();
  await expect(page.locator('.glassy')).toHaveCount(0);
});
test('an ignored call rings again', async ({ page }) => {
  await page.goto('/?glass=sos');
  await page.getByRole('button', { name: 'Ignore' }).tap();
  await expect(page.locator('.glassy')).toHaveCount(0);
  await expect(page.locator('.glassy.ringing')).toBeVisible({ timeout: 20_000 });
});
test('nothing on the glass moves for whoever asked for less movement', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const who of ['sos', 'marlow', 'recording']) {
    await call(page, who);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => document.getAnimations().filter((one) => one.playState === 'running').length), who).toBe(0);
  }
});
test('looking at a call touches nothing that is saved', async ({ page }) => {
  await call(page, 'wren');
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});
