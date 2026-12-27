import { expect, test, type Page } from '@playwright/test';
import { DAY } from '../../src/game/content';
import { taleFrom } from '../../src/progress/address';
import type { Scenario } from '../../src/game/rules';
import type { GameState } from '../../src/game/state';
import { hauler, staysFor } from '../../src/game/trade';
import { playScenario } from '../balance/scenarios';
import { expectWhole } from './between';

const SIZES = [{ width: 390, height: 844 }, { width: 360, height: 640 }] as const;
/** Opens the lobby of the belts, with one half played as it was when it first `fits`. */
async function lobby(page: Page, scenario: Scenario, fits: (state: GameState) => boolean): Promise<void> {
  const found: GameState[] = [];
  for (let seed = 1000; found.length === 0 && seed < 1020; seed += 1) playScenario(scenario, seed, true, (state) => { if (found.length === 0 && fits(state)) found.push(structuredClone(state)); }, 200);
  const profile = { ...taleFrom(new URLSearchParams('tale=3a'), 5), unlocks: ['end-choice', 'end-force'], quickBest: { patches: 3037, owned: 14 }, quickRun: found[0] ?? null };
  expect(found).toHaveLength(1);
  await page.addInitScript((save) => { if (localStorage.getItem('fractured-alliance.tale') === null) localStorage.setItem('fractured-alliance.tale', save); }, JSON.stringify(profile));
  await page.goto('/?tale');
  await page.getByRole('button', { name: 'Open belt' }).tap();
}
/** Nothing that is written in these is cut off. */
async function expectWords(page: Page, where: string): Promise<void> {
  expect(await page.locator(where).evaluateAll((all) => all.flatMap((each) => (each.scrollWidth <= each.clientWidth + 1 && each.scrollHeight <= each.clientHeight + 1 ? [] : [each.textContent])))).toEqual([]);
}

for (const size of SIZES) test.describe(`at ${size.width} by ${size.height}`, () => {
  test.use({ viewport: size });
  test('each belt after the story has its own card, and the orders can be read without a tap', async ({ page }) => {
    await lobby(page, 'patches', (state) => state.patches.visit === 8 && hauler(state).docked && state.raid.coming.length === 0);
    for (const name of ['In patches', 'All yours', 'Any belt']) { await page.getByRole('button', { name, exact: true }).tap(); await expectWhole(page); }
    await page.getByRole('button', { name: 'In patches' }).tap();
    await page.getByTestId('belt-on').tap();
    await expect(page.locator('.tag')).toHaveCount(2);
    await expectWords(page, '.tag');
    await page.getByRole('button', { name: 'Trade' }).tap();
    await expectWhole(page);
  });
  test('a warning leaves room for all of Trade', async ({ page }) => {
    await lobby(page, 'patches', (state) => state.patches.visit > 5 && state.patches.orders.some(({ who, aboard, crates }) => who !== null && state.patches.short[who] === 1 && aboard < crates) && hauler(state).docked && staysFor(state) <= 1.6 * DAY);
    await page.getByTestId('belt-on').tap();
    await page.getByRole('button', { name: 'Trade' }).tap();
    await expect(page.getByText(/, or (they stay at home|it is over)\./)).toBeVisible();
    await expectWhole(page);
    const nav = await page.getByRole('button', { name: 'Alert' }).boundingBox();
    expect((nav?.y ?? Infinity) + (nav?.height ?? 0)).toBeLessThanOrEqual(size.height);
  });
  test('what it costs to keep them is in sight, and paid on the second tap', async ({ page }) => {
    await lobby(page, 'owned', (state) => state.owned.seen >= 5 && hauler(state).docked && state.owned.answer === null && state.owned.light !== null && state.credits > 2000);
    await page.getByTestId('belt-on').tap();
    await page.getByRole('button', { name: 'Trade' }).tap();
    await expectWhole(page);
    const credits = await page.getByTestId('credits').textContent();
    await page.getByTestId('keep').tap();
    await expect(page.getByTestId('keep')).toContainText('?');
    await expect(page.getByTestId('credits')).toHaveText(credits ?? '');
    await page.waitForTimeout(1000);
    await page.getByTestId('keep').tap();
    await expect(page.getByTestId('credits')).not.toHaveText(credits ?? '');
    await expectWhole(page);
  });
});

for (const [end, asked, chairs] of [['choice', 'dock-open', 'last-four'], ['force', 'dock-over', 'last-one']] as const) test(`after ${end} the last word comes before the screen that stays, which has the same chairs`, async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(`/?join=${asked}`);
  await page.getByTestId('says').waitFor({ timeout: 60_000 });
  const seen = new Set<string>();
  while (!(await page.getByTestId('last').isVisible())) {
    await expect(page.getByTestId('ended')).toHaveCount(0);
    if (await page.getByTestId(chairs).isVisible()) seen.add(chairs);
    await page.getByTestId('answer').first().tap();
  }
  expect([...seen]).toEqual([chairs]);
  await page.waitForTimeout(3000);
  await expect(page.getByTestId('ended')).toHaveCount(0);
  await page.getByTestId('close-story').tap();
  await expect(page.getByTestId('ended')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId(`scene-${end}`)).toBeVisible();
  await expectWhole(page);
});
