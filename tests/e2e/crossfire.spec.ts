import { expect, test, type Page } from '@playwright/test';
import { DAY } from '../../src/game/content';
import type { GameState } from '../../src/game/state';
import { apply } from '../../src/game/step';
import { deal, newProfile, type Profile } from '../../src/progress/profile';
import { CONTRACT_STORY } from '../../src/story/contracts';
import { TRUTHS } from '../../src/story/truths';
import { again, expectReach, expectWhole, start } from './between';

const MET = ['captain-marlow', 'captain-vex', 'captain-odo', 'captain-elder'], { opening, mid } = CONTRACT_STORY['6'];
/** Contract 6 after contract 5a, so that it is a silo that they lend. */
async function open(page: Page, heard: readonly string[], change: (run: GameState) => void = () => undefined, more: Partial<Profile> = {}): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const profile: Profile = { ...newProfile(3), captain: 'smuggler', contract: '6', path: ['1', '2', '3a', '4', '5a'], plates: [1, 2, 3, 4, 5], flown: true, heard: [...MET, ...heard], ...more }, run = deal(profile);
  change(run);
  await start(page, { ...profile, run });
  return errors;
}

for (const size of [{ width: 390, height: 844 }, { width: 360, height: 640 }]) test.describe(`Crossfire at ${size.width} by ${size.height}`, () => {
  test.use({ viewport: size });

  test('both call, a side is taken with two taps, and the silo they lend is put up for nothing', async ({ page }) => {
    test.slow();
    const errors = await open(page, []), answers = page.getByTestId('answer'), marlow = page.getByRole('dialog', { name: /Marlow/ });
    await expect(page.getByRole('dialog', { name: /The Elder/ })).toBeVisible();
    await expectReach(page);
    await answers.tap();
    await expect(page.getByRole('dialog', { name: /Uncle Odo/ })).toBeVisible();
    await answers.tap();
    await expect(marlow).toContainText('Both lines are flashing');
    await expectReach(page);
    // One tap only says what it comes to, on each of the three.
    for (const [n, words] of [[1, 'Trust with the Elder goes from 2 to 1'], [2, 'Costs no trust now'], [0, 'Odo goes from 2 to 1']] as const) {
      await answers.nth(n).tap();
      await expect(answers.nth(n)).toContainText('Really?');
      await expect(answers.nth(n)).toContainText(words);
      await expectReach(page);
    }
    await again(page);
    // Nothing was decided, so it is asked again.
    await expect(marlow).toContainText('Both lines are flashing');
    await answers.first().tap();
    await page.waitForTimeout(500);
    await answers.first().tap();
    await expect(marlow).toHaveCount(0);
    await page.getByRole('button', { name: 'Go', exact: true }).tap();
    await expect(page.getByRole('dialog', { name: /The Elder/ })).toContainText('Here is a silo', { timeout: 60_000 });
    await answers.tap();
    const silo = page.locator('.tray .card').first();
    await expect(silo).toContainText('Silo');
    await expect(silo).toContainText('Free');
    expect(errors).toEqual([]);
  });

  test('says so when it cannot be won any more, and restarts for free after two taps', async ({ page }) => {
    const errors = await open(page, [...opening, ...mid, ...TRUTHS.flatMap(({ tell, falseTrail }) => [...tell.calls, ...falseTrail.calls])].map(({ id }) => id), (run) => {
      apply(run, { type: 'side', ally: 'grund' });
      run.tick = 148.6 * DAY;
      run.fleet.ships = [];
      run.sides.due = null;
    });
    const sheet = page.getByRole('dialog', { name: 'This cannot be won any more' }), over = page.getByTestId('start-again');
    await expect(sheet).toBeVisible();
    await expectWhole(page);
    await expect(sheet).toContainText('no licence lost');
    await over.tap();
    await expect(over).toContainText('Go back to day 1?');
    await page.waitForTimeout(500);
    await over.tap();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByText('Contract lost')).toHaveCount(0);
    await page.getByTestId('answer').first().waitFor();
    expect(errors).toEqual([]);
  });

  test('the card of whoever we stand with offers no attack, and has room for all it says', async ({ page }) => {
    let name = '';
    const errors = await open(page, [...opening, ...mid].map(({ id }) => id), (run) => {
      apply(run, { type: 'side', ally: 'grund' });
      name = run.belt.map.find(({ owner }) => owner === 'grund')?.name ?? '';
    }), card = page.getByTestId('card');
    await page.getByRole('button', { name: 'Scan', exact: true }).tap();
    await page.getByRole('navigation', { name: 'Rocks' }).getByRole('button', { name, exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(card).toContainText('We stand with them');
    await expect(page.getByTestId('attack')).toHaveCount(0);
    const room = await card.locator('.words').evaluate((words) => {
      const box = words.getBoundingClientRect(), all = [...words.children].map((child) => child.getBoundingClientRect());
      return Math.min(...all.map(({ top, bottom }) => Math.min(top - box.top, box.bottom - bottom)));
    });
    expect(room).toBeGreaterThanOrEqual(0);
    expect(errors).toEqual([]);
  });
});
