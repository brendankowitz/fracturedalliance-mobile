import { expect, test, type Page } from '@playwright/test';
import { DAY } from '../../src/game/content';
import type { ContractId } from '../../src/game/contracts';
import { deal, newProfile } from '../../src/progress/profile';
import { TRUCE } from '../../src/game/relations';
import type { GameState } from '../../src/game/state';
import { step } from '../../src/game/step';
import { CONTRACT_STORY } from '../../src/story/contracts';
import { PEOPLE } from '../../src/story/people';
import { TRUTHS } from '../../src/story/truths';
import { touching } from './touching';

const KEY = 'fractured-alliance.profile.2';

/** Every call that opens by itself, so that none of them gets in the way, but for the one that a test is about. */
const heardAll = (id: '3b' | '4', but = ''): string[] => [...CONTRACT_STORY[id].opening, ...CONTRACT_STORY[id].mid, ...TRUTHS.flatMap((truth) => [...truth.tell.calls, ...truth.falseTrail.calls])].map((call) => call.id).filter((call) => call !== but);
/** Opens Comms on a chosen day of a contract. A saved game always opens paused. */
async function comms(page: Page, contract: ContractId, day: number, heard: readonly string[], change: (state: GameState) => void): Promise<void> {
  const profile = { ...newProfile(3), contract, flown: true, heard }, run = deal(profile);
  // Nobody answers Vex on the way there, so somebody has to keep the rock standing.
  while (run.tick < (day - 1) * DAY + 1 && run.result === null) { step(run); for (const b of run.rocks[0].buildings) b.hurt = false; }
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
      expect(Number((await page.getByTestId('credits').innerText()).replace(/,/g, ''))).toBeGreaterThan(before + 200);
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
      // Vex says at once what a second payment brings.
      await expect(page.getByRole('dialog', { name: /Vex/ })).toContainText('pay the next one too');
      await expectReach(page);
      await page.getByRole('button', { name: 'I see' }).tap();
      await expect(page.getByTestId('rival-kryll').getByRole('img', { name: 'Trust 2 of 5' })).toBeVisible();

      await page.getByRole('button', { name: 'Open Magistrate Vex' }).tap({ position: { x: 20, y: 20 } });
      await expectReach(page);
      await page.getByRole('button', { name: /Send a gift/ }).tap();
      await expect(page.getByRole('img', { name: 'Trust 2 of 5' })).toBeVisible();
      await page.getByRole('button', { name: /Send 10 greyline/ }).tap();
      await expect(page.getByRole('img', { name: 'Trust 3 of 5' })).toBeVisible();
    });

    test('a held Load lets go when a call opens under the finger', async ({ page }) => {
      // A mouse is seen to leave when something covers the button. A still finger is not.
      // Vex's own offer opens by itself, a moment after the old truce runs out.
      await comms(page, '4', 45, heardAll('4', '4-sign'), (state) => {
        // Just before the end of a day, which is when a truce runs out.
        while (state.tick % DAY !== DAY - 25) step(state);
        state.rocks[0].stores.ember = 60;
        state.raid.coming = [];
        state.belt.journeys = [];
        state.rocks[0].ships = [];
        state.relations.demands.due = null;
        state.relations.calls = [];
        state.relations.breaking.kryll = null;
        state.relations.trust.kryll = 3;
        state.relations.truce.kryll = state.tick - TRUCE.days * DAY;
      });
      await page.getByRole('button', { name: 'Trade', exact: true }).tap();
      const box = await page.getByRole('button', { name: 'Load Ember' }).boundingBox(), left = page.getByTestId('stock-ember');
      if (box === null) throw new Error('Nothing to load');
      await page.getByRole('button', { name: 'Go', exact: true }).tap();
      const touch = await touching(page);
      await touch('touchStart', [{ id: 1, x: box.x + box.width / 2, y: box.y + box.height / 2 }]);
      await page.getByRole('dialog').waitFor();
      const before = Number(await left.innerText());
      expect(before).toBeLessThan(60);
      await page.waitForTimeout(1200);
      expect(Number(await left.innerText())).toBe(before);
      await touch('touchEnd', []);
    });

    test('the second demand after a payment says on its button that paying brings a raid', async ({ page }) => {
      await comms(page, '4', 22, heardAll('4'), (state) => { state.credits = 900; state.relations.demands.row = 1; state.raid.coming = []; });
      await page.getByRole('button', { name: 'Answer' }).first().tap();
      await expect(page.getByRole('button', { name: /and brings a raid of 4/ })).toBeVisible();
      await expectReach(page);
      await expect(page.getByTestId('credits')).toHaveText('900');
    });

    for (const [name, says] of [['The long haul', /orders/], ['Unclaimed', /nightglass/]] as const) test(`the choice after contract 2: ${name}, and fly there`, async ({ page }) => {
      await page.addInitScript(([key, save]) => { localStorage.setItem(key, save); }, [KEY, JSON.stringify({ ...newProfile(3), contract: '2', path: ['1', '2'] })] as const);
      await page.goto('/');
      await page.getByTestId('start').tap();
      await expect(page.getByRole('heading', { name: 'Choose the next contract' })).toBeVisible();
      const pick = page.getByRole('button', { name });
      await expect(pick).toContainText(says);
      await pick.tap();
      await expect(page.getByTestId('flight')).toBeVisible();
      await page.getByTestId('skip').tap();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectReach(page);
    });

    test('contract 4 after 3b: a second rock and a freighter are there when head office says so', async ({ page }) => {
      const heard = heardAll('4', '4-freight'), profile = { ...newProfile(3), contract: '4' as const, path: ['1', '2', '3b'] as const, flown: true, heard }, run = deal(profile);
      while (run.belt.routes.length === 0 && run.result === null) { step(run); for (const b of run.rocks[0].buildings) b.hurt = false; }
      run.relations.calls = [];
      await page.addInitScript(([key, save]) => { localStorage.setItem(key, save); }, [KEY, JSON.stringify({ ...profile, run })] as const);
      await page.goto('/');
      await page.getByTestId('start').tap();
      const call = page.getByRole('dialog');
      await expect(call).toContainText(/freighter/i);
      await expectReach(page);
      await call.getByRole('button').last().tap();
      await page.getByRole('button', { name: 'Scan', exact: true }).tap();
      await expect(page.getByTestId('board')).toBeVisible();
    });

    test('the Elder with an order: nothing they say is cut', async ({ page }) => {
      const longest = (lines: readonly (readonly string[])[]): number => lines.reduce((best, line, n) => (line.join(' ').length > (lines[best]?.join(' ').length ?? 0) ? n : best), 0);
      await comms(page, '4', 60, heardAll('4'), (state) => {
        state.relations.calls = [];
        const line = longest(PEOPLE.grund.says.orderOffer);
        state.relations.said.grund = { about: 'orderOffer', line };
      });
      await page.getByRole('button', { name: /Open.*Elder/ }).tap({ position: { x: 20, y: 20 } });
      const about = page.locator('.talk .about');
      await expect(page.locator('.talk .order')).toBeVisible();
      expect(await about.evaluate((box) => box.scrollHeight - box.clientHeight)).toBeLessThanOrEqual(0);
      await expectReach(page);
    });

    test('Trade with a loan to be had: every button is on the screen, and an empty Load says why', async ({ page }) => {
      await comms(page, '3b', 23, heardAll('3b'), (state) => { state.relations.calls = []; state.rocks[0].stores.greyline = 0; state.credits = 40; });
      await expect(page.getByRole('button', { name: /^Load Greyline for/ }).first()).toContainText('No greyline in store');
      await page.getByRole('button', { name: 'Trade', exact: true }).tap();
      await page.getByRole('button', { name: /Borrow/ }).waitFor();
      const cut = await page.locator('.go:visible, .key:visible').evaluateAll((buttons) => buttons.filter((button) => { const box = button.getBoundingClientRect(); return box.bottom > innerHeight || box.top < 0 || box.height < 43.5; }).map((button) => `${button.ariaLabel ?? button.textContent} ${JSON.stringify(button.getBoundingClientRect())}`));
      expect(cut).toEqual([]);
    });
  });
}
