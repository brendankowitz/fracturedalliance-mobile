import { expect, test, type Page } from '@playwright/test';
import { expectWhole } from './between';
import { touching } from './touching';

/** Opens the trial of two rocks that become one place, on a small phone. */
async function open(page: Page, trial: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(`/?join=${trial}`);
  return errors;
}
const advice = (page: Page, text: string): Promise<void> => expect(page.locator('.note')).toHaveText(text, { timeout: 30_000 });

test('both rocks are seen together, and an empty one is told what brings it back', async ({ page }) => {
  const errors = await open(page, 'pushed-after');
  await expect(page.getByTestId('to-0')).toContainText('Anvil', { timeout: 30_000 });
  await expectWhole(page);
  const [, their] = await page.locator('.together button').all();
  if (their === undefined) throw new Error('Only one rock is shown');
  await expect(their).toContainText('Nobody lives here');
  await their.tap();
  await advice(page, 'Nobody lives here. Send people over.');
  await page.getByTestId('movers').tap();
  await expect(page.getByTestId('movers')).toContainText('On their way');
  await advice(page, 'Our people are on their way over.');
  await expect(page.locator('.needs')).toContainText('4/4Workers', { timeout: 30_000 });
  // From here on they can be seen from further back again.
  await page.getByTestId('all').tap();
  await expect(page.locator('.together')).not.toContainText('Nobody lives here');
  await expect(page.getByTestId('all')).toBeHidden();
  expect(errors).toEqual([]);
});

test('a thumb held down pushes, a thumb let go rests it, and no button outlives its use', async ({ page }) => {
  test.slow();
  const errors = await open(page, 'pushed'), worked = (): Promise<number> => page.locator('.gauge i').first().evaluate((bar) => parseFloat((bar as HTMLElement).style.width));
  await expect(page.getByTestId('hold')).toBeVisible({ timeout: 30_000 });
  await expectWhole(page);
  const push = page.getByTestId('push');
  await expect(push).toBeVisible({ timeout: 90_000 });
  await expect(page.getByTestId('hold')).toBeHidden();
  await expect(page.locator('.wheel')).toBeHidden();
  await expectWhole(page);
  expect(await worked()).toBe(0);
  const box = await push.boundingBox();
  if (box === null) throw new Error('There is nothing to push with');
  const touch = await touching(page), thumb = { id: 1, x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await touch('touchStart', [thumb]);
  await expect.poll(worked, { timeout: 30_000 }).toBeGreaterThan(10);
  await touch('touchEnd', []);
  await expect(push).toHaveText('Hold to push');
  // It rolls to a stop, stays there, and does not slide back. A push would move it by ten in that time.
  await page.waitForTimeout(1500);
  const rests = await worked();
  await page.waitForTimeout(800);
  expect(await worked()).toBeCloseTo(rests, 0);
  await touch('touchStart', [thumb]);
  await expect(page.getByTestId('joined')).toBeVisible({ timeout: 90_000 });
  await touch('touchEnd', []);
  await expect(push).toBeHidden();
  await expectWhole(page);
  expect(errors).toEqual([]);
});
