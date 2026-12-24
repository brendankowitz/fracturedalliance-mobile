/** The pictures in the README. A scripted player brings each colony to its moment, and the real game draws it. */
import { expect, test, type Page } from '@playwright/test';
import { DAY } from '../../src/game/content';
import type { ContractId } from '../../src/game/contracts';
import { deal, newProfile, type Profile } from '../../src/progress/profile';
import { BALANCED, GUARDED, play } from '../balance/player';

const KEY = 'fractured-alliance.profile.2';
const HEARD = ['hello', 'hauler', 'grow', 'picture', 'notice', 'guard', 'first', 'second'];

/** A colony on a chosen day of a contract. */
function colony(contract: ContractId, day: number, heard = HEARD): Profile {
  const profile: Profile = { ...newProfile(contract === '1' ? 26 : 7), contract, flown: true, heard };
  const run = deal(profile);
  play(run, contract === '1' ? BALANCED : GUARDED, 0.5, true, Math.round((day - 1) * DAY));
  run.rocks[0].alert = false;
  return { ...profile, run };
}
async function open(page: Page, profile?: Profile): Promise<void> {
  if (profile !== undefined) await page.addInitScript(([key, save]) => { localStorage.setItem(key, save); }, [KEY, JSON.stringify(profile)] as const);
  await page.goto('/');
  await expect(page.getByTestId('start')).toBeVisible({ timeout: 30_000 });
}
/** Carries on from a save, which always opens paused. */
async function carryOn(page: Page, profile: Profile, go = true): Promise<void> {
  await open(page, profile);
  await page.getByTestId('start').tap();
  if (go) await page.getByRole('button', { name: 'Go', exact: true }).tap();
}
const snap = async (page: Page, name: string): Promise<void> => {
  await page.screenshot({ path: `docs/screenshots/${name}.jpg`, type: 'jpeg', quality: 86 });
};
const raiders = (page: Page): ReturnType<Page['locator']> => page.getByTestId('note').filter({ hasText: /raiders|Red alert/ });

test('title', async ({ page }) => { await open(page); await page.waitForTimeout(2500); await snap(page, 'title'); });

test('flight', async ({ page }) => {
  await open(page);
  await page.getByTestId('start').tap();
  await page.getByTestId('sign').tap();
  await page.waitForTimeout(4300);
  await snap(page, 'flight');
});

test('call', async ({ page }) => {
  await open(page, { ...newProfile(7), contract: '2', flown: true });
  await page.getByTestId('start').tap();
  await expect(page.getByRole('dialog', { name: /Vex/ })).toBeVisible();
  await page.waitForTimeout(600);
  await snap(page, 'call');
});

test('build', async ({ page }) => {
  const profile = colony('1', 30);
  if (profile.run !== null) profile.run.credits = Math.max(profile.run.credits, 640);
  await carryOn(page, profile, false);
  await page.getByRole('button', { name: /^Habitat/ }).tap();
  await page.waitForTimeout(700);
  await snap(page, 'build');
});

test('trade', async ({ page }) => {
  const profile = colony('1', 57);
  if (profile.run !== null) Object.assign(profile.run.rocks[0].stores, { greyline: 9, ember: 14, verdite: 6, nightglass: 3 });
  await carryOn(page, profile);
  await page.getByRole('button', { name: 'Trade' }).tap();
  const load = page.getByRole('button', { name: 'Load Ember' });
  await expect(load).toBeEnabled({ timeout: 30_000 });
  await load.dispatchEvent('pointerdown');
  await page.waitForTimeout(700);
  await snap(page, 'trade');
});

test('raid', async ({ page }) => {
  await carryOn(page, colony('2', 67.9));
  await expect(raiders(page)).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(6500);
  await snap(page, 'raid');
});

test('alert', async ({ page }) => {
  await carryOn(page, colony('2', 67.9));
  await expect(raiders(page)).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Alert' }).tap();
  await page.waitForTimeout(8500);
  await snap(page, 'alert');
});

test('plate', async ({ page }) => {
  const profile = colony('2', 57);
  if (profile.run !== null) { profile.run.shipped = 238; profile.run.rocks[0].stores.ember = 5; }
  await carryOn(page, profile);
  await page.getByRole('button', { name: 'Trade' }).tap();
  await page.getByTestId('load-all').tap({ timeout: 30_000 });
  await expect(page.getByTestId('onward')).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(500);
  await snap(page, 'plate');
});
