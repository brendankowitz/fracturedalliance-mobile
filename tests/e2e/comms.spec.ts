import { expect, test, type Page } from '@playwright/test';
import { DAY } from '../../src/game/content';
import type { ContractId } from '../../src/game/contracts';
import { deal, newProfile } from '../../src/progress/profile';
import type { GameState } from '../../src/game/state';
import { step } from '../../src/game/step';

const KEY = 'fractured-alliance.profile.2';

/** Opens Comms on a chosen day of a contract. A saved game always opens paused. */
async function comms(page: Page, contract: ContractId, day: number, heard: readonly string[], change: (state: GameState) => void): Promise<void> {
  const profile = { ...newProfile(3), contract, flown: true, heard }, run = deal(profile);
  while (run.tick < (day - 1) * DAY + 1) step(run);
  change(run);
  await page.addInitScript(([key, save]) => { if (localStorage.getItem(key) === null) localStorage.setItem(key, save); }, [KEY, JSON.stringify({ ...profile, run })] as const);
  await page.goto('/');
  await page.getByTestId('start').tap();
  await page.getByRole('button', { name: 'Comms', exact: true }).tap();
}
/** Everything that can be tapped is big enough for a thumb, and none of it is cut off or under something else. */
async function expectReach(page: Page): Promise<void> {
  const calling = await page.getByRole('dialog').count() > 0;
  const bad = await page.locator(calling ? '.sheet button' : '.rivals button').evaluateAll((buttons) => buttons.flatMap((button) => {
    if (button.classList.contains('whole-card')) return [];
    const box = button.getBoundingClientRect(), on = (y: number): boolean => { const hit = document.elementFromPoint(box.x + box.width / 2, y); return hit !== null && button.contains(hit); };
    return box.height >= 43.5 && box.width >= 43.5 && on(box.top + 3) && on(box.bottom - 3) ? [] : [`${button.textContent} ${Math.round(box.width)}x${Math.round(box.height)}`];
  }));
  expect(bad).toEqual([]);
}

for (const size of [{ width: 390, height: 844 }, { width: 360, height: 640 }]) {
  test.describe(`at ${size.width} by ${size.height}`, () => {
    test.use({ viewport: size });

    test('an order: answer the call, hold to load it, and be paid', async ({ page }) => {
      await comms(page, '3b', 6, ['3b-hello', '3b-how', '3b-one'], (state) => { state.rocks[0].stores.greyline = 40; });
      await expectReach(page);
      await page.getByRole('button', { name: 'Answer' }).tap();
      await expect(page.getByRole('dialog', { name: /Vex/ })).toContainText('greyline');
      await expectReach(page);
      await page.getByRole('button', { name: /Show me the crates/ }).tap();
      const before = Number((await page.getByTestId('credits').innerText()).replace(/,/g, ''));
      await expectReach(page);
      const load = page.getByRole('button', { name: 'Load Greyline for Vex' }), box = await load.boundingBox();
      if (box === null) throw new Error('No order to load');
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await expect(load).toBeHidden({ timeout: 15_000 });
      await page.mouse.up();
      await expect(page.getByText('Filled 1 of 3 orders')).toBeVisible();
      expect(Number((await page.getByTestId('credits').innerText()).replace(/,/g, ''))).toBeGreaterThan(before + 300);
    });

    test('a demand: put it off, then pay, and nothing is spent at the first tap on a gift', async ({ page }) => {
      await comms(page, '4', 10, ['4-hello', '4-truce', '4-orders'], (state) => { state.credits = 500; state.rocks[0].stores.greyline = 12; });
      await page.getByRole('button', { name: 'Answer' }).tap();
      await expectReach(page);
      await page.getByRole('button', { name: 'Let me think about it' }).tap();
      await expect(page.getByTestId('credits')).toHaveText('500');
      await page.getByRole('button', { name: 'Answer' }).tap();
      const pay = page.getByRole('button', { name: /Costs 40 credits/ });
      await pay.tap();
      if (await pay.isVisible()) await pay.tap();
      await expect(page.getByTestId('credits')).toHaveText('460');
      await expect(page.getByTestId('rival-kryll').getByRole('img', { name: 'Trust 2 of 5' })).toBeVisible();

      await page.getByRole('button', { name: 'Open Magistrate Vex' }).tap({ position: { x: 20, y: 20 } });
      await expectReach(page);
      await page.getByRole('button', { name: /Send a gift/ }).tap();
      await expect(page.getByRole('img', { name: 'Trust 2 of 5' })).toBeVisible();
      await page.getByRole('button', { name: /Send 10 greyline/ }).tap();
      await expect(page.getByRole('img', { name: 'Trust 3 of 5' })).toBeVisible();
    });
  });
}
