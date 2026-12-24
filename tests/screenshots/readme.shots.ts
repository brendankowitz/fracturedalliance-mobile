/** The pictures in the README. A scripted player brings each colony to its moment, and the real game draws it. */
import { expect, test, type Page } from '@playwright/test';
import { DAY } from '../../src/game/content';
import type { ContractId } from '../../src/game/contracts';
import { deal, newProfile, type Profile } from '../../src/progress/profile';
import { BALANCED, GUARDED, play } from '../balance/player';
import { SENSIBLE, settle } from '../balance/settler';

const KEY = 'fractured-alliance.profile.2';
/** A day on which the scripted player has two rocks and a freighter. */
const MAP_DAY = 45;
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

/** The third contract, once a freighter goes to and fro between two rocks. */
function belt(day: number): Profile {
  const profile: Profile = { ...newProfile(7), contract: '3a', path: ['1', '2'], flown: true, heard: ['3a-hello', '3a-scout', '3a-wave', '3a-found', '3a-settled', '3a-offer', '3a-late'] };
  const run = deal(profile);
  settle(run, SENSIBLE, Math.round((day - 1) * DAY));
  run.rocks.forEach((rock) => { rock.alert = false; });
  run.finds.open = null;
  return { ...profile, run };
}

test('map', async ({ page }) => {
  await carryOn(page, belt(MAP_DAY), false);
  await page.getByRole('button', { name: 'Scan' }).tap();
  await page.waitForTimeout(900);
  await snap(page, 'map');
});

test('second', async ({ page }) => {
  await carryOn(page, belt(MAP_DAY), false);
  await page.getByRole('button', { name: 'Rock', exact: true }).tap();
  await page.locator('.spacer button').first().tap();
  await page.waitForTimeout(900);
  await snap(page, 'second');
});

test('find', async ({ page }) => {
  const profile = belt(MAP_DAY), rock = profile.run?.rocks[1]?.rock ?? 0;
  if (profile.run !== null) profile.run.finds.open = { id: 'garden', rock };
  await carryOn(page, profile, false);
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.waitForTimeout(700);
  await snap(page, 'find');
});
