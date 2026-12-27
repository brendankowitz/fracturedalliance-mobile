import { expect, test, type Page } from '@playwright/test';
import { taleFrom } from '../../src/progress/address';
import type { Scenario } from '../../src/game/rules';
import type { GameState } from '../../src/game/state';
import { hauler } from '../../src/game/trade';
import { playScenario } from '../balance/scenarios';
import { expectWhole } from './between';

const SIZES = [{ width: 390, height: 844 }, { width: 360, height: 640 }] as const;
/** Opens the lobby of the belts, with one half played as it was when it first `fits`. */
async function lobby(page: Page, scenario: Scenario, fits: (state: GameState) => boolean): Promise<void> {
  let run: GameState | null = null;
  playScenario(scenario, 1000, true, (state) => { if (run === null && fits(state)) run = structuredClone(state); }, 120);
  const profile = { ...taleFrom(new URLSearchParams('tale=3a'), 5), unlocks: ['end-choice', 'end-force'], quickBest: { patches: 3037, owned: 14 }, quickRun: run };
  expect(run).not.toBeNull();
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
  test('what it costs to keep them is in sight, and paid on the second tap', async ({ page }) => {
    await lobby(page, 'owned', (state) => state.owned.seen === 6 && hauler(state).docked && !state.owned.paid && state.credits > 2000);
    await page.getByTestId('belt-on').tap();
    await page.getByRole('button', { name: 'Trade' }).tap();
    await expectWhole(page);
    const credits = await page.getByTestId('credits').textContent();
    await page.getByTestId('keep').tap();
    await expect(page.getByTestId('keep')).toContainText('Really pay');
    await expect(page.getByTestId('credits')).toHaveText(credits ?? '');
    await page.waitForTimeout(1000);
    await page.getByTestId('keep').tap();
    await expect(page.getByTestId('credits')).not.toHaveText(credits ?? '');
    await expectWhole(page);
  });
});
