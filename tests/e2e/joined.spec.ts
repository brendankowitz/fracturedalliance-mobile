import { expect, test, type Page } from '@playwright/test';
import { broken, expectWhole } from './between';
import { touching } from './touching';

/** Opens the trial of two rocks that become one place, on a small phone. */
async function open(page: Page, trial: string): Promise<readonly string[]> {
  const errors = broken(page);
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(`/?join=${trial}`);
  // A game that is opened stands still until somebody says so.
  if (!trial.endsWith('-after')) await page.getByTestId('go-on').tap({ timeout: 30_000 });
  return errors;
}
const advice = (page: Page, text: string): Promise<void> => expect(page.locator('.note')).toHaveText(text, { timeout: 30_000 });

test('both rocks are seen together, and an empty one is told what brings it back', async ({ page }) => {
  const errors = await open(page, 'pushed-after');
  // It opens on our own rock, and stands still.
  await page.getByTestId('all').tap({ timeout: 30_000 });
  await expect(page.getByTestId('to-0')).toContainText('Anvil');
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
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
  // It rolls to a stop, which takes longer where the game runs slowly, and does not slide back. A push would move it by three each time we look.
  const lifted = await worked();
  let rests = lifted;
  await expect(async () => {
    const before = rests;
    await page.waitForTimeout(800);
    rests = await worked();
    expect(Math.abs(rests - before)).toBeLessThan(0.1);
  }).toPass({ timeout: 20_000 });
  expect(rests).toBeGreaterThanOrEqual(lifted);
  expect(rests - lifted).toBeLessThan(5);
  await touch('touchStart', [thumb]);
  await expect(page.getByTestId('joined')).toBeVisible({ timeout: 90_000 });
  await touch('touchEnd', []);
  await expect(push).toBeHidden();
  await expectWhole(page);
  expect(errors).toEqual([]);
});

test('the Elder’s card says what it takes, and cannot be asked for more than it can give', async ({ page }) => {
  const errors = broken(page);
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/?tale=6&by=3b,5b&vex=asked');
  await page.getByRole('button', { name: 'Start' }).tap({ timeout: 30_000 });
  const scan = page.getByRole('button', { name: 'Scan', exact: true }), sheet = page.getByRole('dialog');
  // Everybody has something to say first.
  await expect(sheet).toBeVisible({ timeout: 30_000 });
  await expect(async () => {
    if (await sheet.isVisible()) await sheet.getByRole('button').last().tap({ timeout: 2000 });
    await expect(sheet).toBeHidden({ timeout: 700 });
  }).toPass({ timeout: 40_000 });
  await scan.tap();
  const says = await page.locator('.note').textContent(), [, name] = /^The Elder lives on (.+)\. Tap it to see what it takes\.$/.exec(says ?? '') ?? [];
  if (name === undefined) throw new Error(`The map says: ${says ?? 'nothing'}`);
  await page.getByRole('button', { name, exact: true }).dispatchEvent('click');
  const card = page.getByTestId('card');
  await expect(card).toContainText('To ask: trust is');
  await expect(card).toContainText('To push: needs 2 engines running, and 0 are.');
  for (const how of ['asked', 'pushed']) await expect(page.getByTestId(how)).toBeDisabled();
  await expectWhole(page);
  expect(errors).toEqual([]);
});
