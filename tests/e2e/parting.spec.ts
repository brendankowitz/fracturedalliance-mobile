import { expect, test, type Page } from '@playwright/test';
import { DAY } from '../../src/game/content';
import { taleFrom } from '../../src/progress/address';
import { deal, type Profile } from '../../src/progress/profile';
import { expectWhole } from './between';

const KEY = 'fractured-alliance.tale';
const saved = (page: Page): Promise<Profile> => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null') as Profile, KEY);

/** The call has come up and listens. Until then its answers are still being put in their place. */
async function opened(page: Page): Promise<void> {
  await expect(page.locator('.glassy.open .says:not([inert])')).toBeVisible({ timeout: 20_000 });
  await page.locator('.glassy.open').evaluate((over) => Promise.all(over.getAnimations({ subtree: true }).filter((each) => each.effect?.getComputedTiming().endTime !== Infinity).map((each) => each.finished.catch(() => null))));
}

/** Contract 2 of the new story, with every crate shipped: it is won as soon as the clock runs. */
async function winning(page: Page): Promise<void> {
  const profile: Profile = { ...taleFrom(new URLSearchParams('tale=2'), 5), flown: true, captain: 'union' }, run = deal(profile);
  run.tick = 80 * DAY;
  run.raid.sent = 3;
  run.shipped = 240;
  const heard = ['captain-marlow', 'captain-vex', 'captain-odo', 'captain-elder', 'notice', 'guard', 'plans', 'first', 'second', '2-served-1', '2-served-2', '2-served-3', '2-supper', '2-gunship', '2-help'];
  await page.addInitScript(([key, save]) => { if (localStorage.getItem(key) === null) localStorage.setItem(key, save); }, [KEY, JSON.stringify({ ...profile, heard, run })] as const);
  await page.goto('/?tale');
  await page.getByTestId('start').tap();
  await page.getByRole('button', { name: 'Go' }).tap();
  await page.getByTestId('onward').tap({ timeout: 20_000 });
}

test('a recording is burned only when asked twice, and the last visit plays to its end', async ({ page }) => {
  await winning(page);
  await expectWhole(page);
  await page.getByTestId('burn').tap();
  await expect(page.getByTestId('burn')).toContainText('Really burn it for 250 credits?');
  await expectWhole(page);
  expect((await saved(page)).tale?.burned).toEqual([]);
  // A second tap counts only once there was time to read what it says.
  await page.waitForTimeout(1000);
  await page.getByTestId('burn').tap();
  await expect.poll(async () => (await saved(page)).tale?.burned).toEqual([2]);
  await expectWhole(page);
  await page.getByTestId('answer').tap();
  await expect(page.getByTestId('parting')).toBeVisible();
  await expectWhole(page);
  for (const who of ['Wren', 'Magistrate Vex', 'Marlow']) {
    await expect(page.getByRole('dialog', { name: `Call from ${who}` })).toBeVisible({ timeout: 30_000 });
    await opened(page);
    await expectWhole(page);
    await page.getByTestId('answer').tap();
  }
  await expect(page.getByText('Keep one blueprint')).toBeVisible();
});

test('whoever closes the game in the middle of it hears the news on coming back', async ({ page }) => {
  await winning(page);
  await page.getByTestId('keep').tap();
  await page.getByTestId('answer').tap();
  await expect(page.getByTestId('parting')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('start')).toHaveText('Answer');
  await page.getByTestId('start').tap();
  await expect(page.getByRole('dialog', { name: 'Call from Wren' })).toBeVisible();
  expect((await saved(page)).tale?.kept).toEqual([1, 2]);
});

test('answering the call for help leads out to the wreck, and back to the contract as it was', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // Somebody who has flown it in an earlier charter, and may skip it.
  const profile: Profile = { ...taleFrom(new URLSearchParams('tale=3a'), 5), flown: true, captain: 'union', unlocks: ['captain-fetched'] }, run = deal(profile);
  run.tick = 1 * DAY;
  const heard = ['captain-marlow', 'captain-vex', 'captain-odo', 'captain-elder', '3-closed', '3a-hello', '3a-scout'];
  await page.addInitScript(([key, save]) => { if (localStorage.getItem(key) === null) localStorage.setItem(key, save); }, [KEY, JSON.stringify({ ...profile, heard, run })] as const);
  await page.goto('/?tale');
  await page.getByTestId('start').tap();
  await page.getByRole('button', { name: 'Answer' }).tap({ timeout: 20_000 });
  await expect(page.getByRole('dialog', { name: 'Call from SOS' })).toContainText('Nobody else listens to it');
  // The replies are there once the pane has come up.
  await expect(page.getByRole('button', { name: 'I am on my way' })).toBeVisible();
  await opened(page);
  await expectWhole(page);
  await page.getByRole('button', { name: 'I am on my way' }).tap();
  await expect(page.getByRole('dialog', { name: 'Call from SOS' })).toContainText('There is no kettle');
  await expect(page.getByTestId('rescue')).toHaveCount(0);
  await page.getByRole('button', { name: 'All right' }).tap();
  await expect(page.getByTestId('rescue')).toBeVisible({ timeout: 30_000 });
  // Closed in the middle of it, it is still to be done.
  await page.reload();
  await page.getByTestId('start').tap();
  await expect(page.getByTestId('rescue')).toBeVisible({ timeout: 30_000 });
  await page.getByTestId('skip').tap();
  await expect(page.getByText('In your store room')).toBeVisible({ timeout: 20_000 });
  await page.reload();
  await page.getByTestId('start').tap();
  await expect(page.getByText('In your store room')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('rescue')).toHaveCount(0);
  expect(errors).toEqual([]);
});
