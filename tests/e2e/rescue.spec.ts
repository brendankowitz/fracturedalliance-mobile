import { expect, test, type Page } from '@playwright/test';

/** Opens the flight by its address, on a phone of this size. */
async function open(page: Page, height: number, address = '/?rescue'): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: height > 700 ? 390 : 360, height });
  await page.goto(address);
  await expect(page.getByTestId('rescue')).toBeVisible({ timeout: 30_000 });
  return errors;
}

for (const height of [844, 640]) {
  test(`one thumb flies out to fetch him on a phone ${height} high`, async ({ page }) => {
    const errors = await open(page, height), over = page.getByTestId('rescue');
    await expect(over).toContainText('Put your thumb down');
    await expect(page.getByRole('button', { name: 'Skip' })).toHaveCount(0);
    const { width } = page.viewportSize() ?? { width: 360 };
    await page.mouse.move(width / 2, height * 0.8);
    await page.mouse.down();
    await page.mouse.move(width / 2, height * 0.8 - 50, { steps: 4 });
    // Under way: the advice goes, and he speaks of the ship with the lamp as soon as it comes.
    await expect(over).not.toContainText('Put your thumb down');
    await expect(over).toContainText('big ship', { timeout: 60_000 });
    await page.mouse.up();
    const cut = await over.evaluate((view) => [...view.querySelectorAll('.led, .led *')].filter((part) => { const box = part.getBoundingClientRect(); return box.width > 0 && !part.closest('.figure') && (box.left < 0 || box.right > innerWidth + 0.5 || box.top < 0); }).length);
    expect(cut).toBe(0);
    expect(errors).toEqual([]);
  });
}
test('whoever has seen it may skip it, and is back at the title', async ({ page }) => {
  const errors = await open(page, 640, '/?rescue=seen'), skip = page.getByRole('button', { name: 'Skip' }), box = await skip.boundingBox();
  expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(44);
  await skip.tap();
  await expect(page.getByTestId('rescue')).toHaveCount(0);
  await expect(page.getByTestId('start')).toBeVisible();
  expect(errors).toEqual([]);
});
