/** The three short scenes of the story, on a phone: each where it belongs in the game, and by itself at its own address. */
import { expect, test, type Page } from '@playwright/test';
import { DAY } from '../../src/game/content';
import { contractOf } from '../../src/game/state';
import { taleFrom } from '../../src/progress/address';
import { deal, type Profile } from '../../src/progress/profile';
import { TALE_STORY } from '../../src/story/tale/contracts';
import { again, broken, expectWhole, KEY, start } from './between';

const scene = (page: Page) => page.getByTestId('scene');
const kept = (page: Page): Promise<Profile> => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}') as Profile, KEY);

for (const id of ['opening', 'halls', 'odo'] as const) {
  test(`${id} by its address: once through, a way past it from the start, and no trace in the save`, async ({ page }) => {
    test.slow();
    const errors = broken(page), missing: string[] = [];
    page.on('response', (response) => { if (response.status() >= 400) missing.push(response.url()); });
    await page.goto(`/?scene=${id}`);
    await expect(scene(page)).toHaveAttribute('data-scene', id, { timeout: 30_000 });
    await expect(page.getByTestId('skip')).toBeVisible();
    await expectWhole(page);
    // It is over by itself.
    await expect(page.getByTestId('start')).toBeVisible({ timeout: 60_000 });
    await expect(scene(page)).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.length)).toBe(0);
    expect([errors, missing]).toEqual([[], []]);
  });
}

test('the first charter begins with the opening, and goes on into the flight', async ({ page }) => {
  test.slow();
  const errors = broken(page);
  await page.goto('/');
  await page.getByTestId('start').tap();
  await page.getByTestId('sign').tap();
  await expect(scene(page)).toHaveAttribute('data-scene', 'opening', { timeout: 20_000 });
  await expect(scene(page)).toContainText('The last crew of Anvil is going home.', { timeout: 20_000 });
  await expect(page.getByTestId('flight')).toBeVisible({ timeout: 60_000 });
  await page.getByTestId('skip').tap();
  await expect(page.getByRole('dialog', { name: /Marlow/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test('whoever leaves in the middle of the opening comes back to the flight', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('start').tap();
  await page.getByTestId('sign').tap();
  await expect(scene(page)).toBeVisible({ timeout: 20_000 });
  await again(page);
  await expect(page.getByTestId('flight')).toBeVisible();
  await expect(scene(page)).toHaveCount(0);
});

test('the halls light up in the middle of the first contract, and then Odo calls about them, once', async ({ page }) => {
  const profile: Profile = { ...taleFrom(new URLSearchParams('tale=1'), 3), flown: true, captain: 'union' }, run = deal(profile), { opening, mid } = TALE_STORY['1'];
  run.tick = Math.round(30.8 * DAY);
  run.raid.sent = contractOf(run).raids.length;
  const heard = [...['marlow', 'vex', 'odo', 'elder', 'wren'].map((who) => `captain-${who}`), ...[...opening, ...mid].map(({ id }) => id).filter((id) => id !== '1-light')];
  const errors = broken(page);
  await start(page, { ...profile, run, heard });
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  await expect(scene(page)).toHaveAttribute('data-scene', 'halls', { timeout: 30_000 });
  await page.getByTestId('skip').tap();
  await expect(page.getByRole('dialog', { name: /Odo/ })).toContainText('The new light is the Elder');
  expect((await kept(page)).heard).toContain('captain-scene-halls');
  await again(page);
  await expect(page.getByRole('dialog', { name: /Odo/ })).toContainText('The new light is the Elder');
  await expect(scene(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a double tap on the Skip of the flight to contract 3 leaves Odo\'s scene up', async ({ page }) => {
  await start(page, { ...taleFrom(new URLSearchParams('tale=3b'), 3), captain: 'union', run: null, flown: false, picks: 0 });
  const skip = page.getByTestId('skip');
  await expect(page.getByTestId('flight')).toBeVisible();
  // Until it hears taps itself.
  await skip.tap({ trial: true });
  const box = await skip.boundingBox();
  if (box === null) throw new Error('No way past the flight');
  // Both in the page, so that nothing but the player's finger lies between them.
  const second = await page.evaluate(async ({ x, y }) => {
    const tap = (): string => { const hit = document.elementFromPoint(x, y); if (hit instanceof HTMLElement) hit.click(); return hit?.closest('[data-testid]')?.getAttribute('data-testid') ?? ''; };
    const first = tap();
    await new Promise((done) => { setTimeout(done, 150); });
    return [first, document.querySelector('[data-testid="scene"]') !== null, tap()];
  }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  expect(second).toEqual(['skip', true, 'scene']);
  await expect(scene(page)).toHaveAttribute('data-scene', 'odo');
  // And soon after that it can be skipped like any other.
  await skip.tap();
  await expect(scene(page)).toHaveCount(0);
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('with less movement they are still told, and can still be skipped', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?scene=halls');
  await expect(scene(page)).toBeVisible({ timeout: 30_000 });
  await page.getByTestId('skip').tap();
  await expect(page.getByTestId('start')).toBeVisible();
});
