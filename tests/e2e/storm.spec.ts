import { expect, test, type Page } from '@playwright/test';
import { newGame } from '../../src/game/newGame';
import { PLAIN } from '../../src/game/rules';
import { BUILD_TICKS } from '../../src/game/content';
import { newBuilding, type GameState } from '../../src/game/state';
import { apply, step } from '../../src/game/step';
import { NEW_TALE, type Tale } from '../../src/game/tale';
import { ABOARD, newProfile } from '../../src/progress/profile';
import { TALE_STORY } from '../../src/story/tale/contracts';
import { touching } from './touching';
import { again, expectReach, expectWhole, KEY, start } from './between';

/** Nothing is left to be asked about the recordings that came before. */
const TALE: Tale = { ...NEW_TALE, kept: [1, 2, 3, 4] };
/** The contract's own goal is met, and nothing has been decided. */
function met(contract: '5a' | '5b'): GameState {
  const state = newGame(contract, 7, { ...PLAIN, tale: TALE });
  if (contract === '5a') state.fleet.sunk = ['Contempt of Court']; else state.barrage.best = 6;
  if (state.fleet.contempt !== null) Object.assign(state.fleet.contempt, { hp: 0, next: null });
  step(state);
  state.credits = 900;
  return state;
}
/** What rings about the orders themselves. */
const ORDERS = ['5a-orders', '5-choose', '5-storm-vex', '5-stormed'];
async function open(page: Page, run: GameState, orders = ORDERS): Promise<string[]> {
  const errors: string[] = [], { contract } = run, { opening, mid } = TALE_STORY[contract];
  page.on('pageerror', (error) => errors.push(error.message));
  // Whatever may ring in this contract has been answered.
  run.relations.calls = [];
  await start(page, { ...newProfile(7), tale: TALE, contract, path: ['1', '2', '3a', '4'], captain: 'smuggler', flown: true, heard: ['captain-marlow', 'captain-vex', 'captain-odo', 'captain-elder', ...ABOARD, ...[...opening, ...mid].map(({ id }) => id).filter((id) => !ORDERS.includes(id)), ...orders], run });
  return errors;
}
/** What the save says: how the court was opened, and how far the contract is. */
const saved = (page: Page): Promise<{ vex: string | null; phase: string | null }> => page.evaluate((key) => {
  const { tale, run } = JSON.parse(localStorage.getItem(key) ?? '{}') as { tale: { vex: string | null }; run: { storm: { phase: string } } | null };
  return { vex: tale.vex, phase: run?.storm.phase ?? null };
}, KEY);

for (const size of [{ width: 390, height: 844 }, { width: 360, height: 640 }]) test.describe(`the way into the court at ${size.width} by ${size.height}`, () => {
  test.use({ viewport: size });

  test('storming asks twice, says what it closes, and can be put off', async ({ page }) => {
    const errors = await open(page, met('5a'), ORDERS.filter((id) => id !== '5-choose')), answers = page.getByTestId('answer');
    // Odo asks first. To go for the door leads to the sheet that says what it closes.
    await expect(answers).toHaveCount(3);
    await expectWhole(page);
    await answers.nth(1).tap();
    await expect(page.getByTestId('storm-yes')).toBeVisible();
    await page.getByTestId('storm-no').tap();
    await page.getByTestId('not-yet').tap();
    await page.getByTestId('decide').tap();
    await expect(page.getByTestId('ask-court')).toBeEnabled();
    await expectWhole(page);
    await expectReach(page);
    await page.getByTestId('not-yet').tap();
    await page.getByTestId('decide').tap();
    await page.getByTestId('storm-court').tap();
    await expect(page.getByTestId('storm-yes')).toBeVisible();
    await expect(page.locator('.plate')).toContainText('one ending is closed');
    await expectWhole(page);
    await page.getByTestId('storm-no').tap();
    await expect(page.getByTestId('ask-court')).toBeVisible();
    await page.getByTestId('storm-court').tap();
    await page.getByTestId('storm-yes').tap();
    await expect(page.getByText('Guards beaten: 0 of 8')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('the record is read to the end, and only that decides anything', async ({ page }) => {
    test.slow();
    const run = met('5a');
    apply(run, { type: 'stormCourt' });
    run.storm.guards = 0;
    step(run);
    const errors = await open(page, run), hall = page.getByTestId('hall');
    await page.getByTestId('enter').tap();
    await expect(hall).toBeVisible();
    await expectWhole(page);
    // Whoever puts the game away in there stands at the open door again.
    await again(page);
    expect(await saved(page)).toEqual({ vex: null, phase: 'open' });
    await page.getByTestId('enter').tap();
    await expect(hall).toBeVisible();
    const page_ = page.getByTestId('record');
    let read = 0;
    for (let n = 0; n < 60 && await hall.isVisible(); n += 1) {
      await expectWhole(page);
      if (await page_.isVisible()) read += 1;
      await page.waitForTimeout(400);
      await hall.locator('.sheet button').first().tap();
    }
    expect(read).toBe(1);
    await expect(page.getByRole('button', { name: 'Next contract' })).toBeVisible({ timeout: 30_000 });
    expect(await saved(page)).toEqual({ vex: 'stormed', phase: null });
    expect(errors).toEqual([]);
  });

  test('one press is enough to get in once the net is back', async ({ page }) => {
    const run = met('5a'), files = /assets\/(hall|Courthouse)-[^/]+\.js/;
    apply(run, { type: 'stormCourt' });
    run.storm.guards = 0;
    step(run);
    await page.route(files, (route) => route.abort());
    const errors = await open(page, run);
    await page.getByTestId('enter').tap();
    await expect(page.getByText('The story did not come')).toBeVisible();
    await expectWhole(page);
    expect(await saved(page)).toEqual({ vex: null, phase: 'open' });
    await page.unroute(files);
    await page.getByTestId('words-again').tap();
    // Also where the page has to start afresh for it.
    await expect(page.getByTestId('hall')).toBeVisible({ timeout: 30_000 });
    expect(errors).toEqual([]);
  });

  test('a line across a rock may end on the button that lies there', async ({ page }) => {
    // While it is not decided yet there are two rocks to aim at, and so a button for the other one.
    const run = met('5b'), [anvil] = run.rocks;
    run.barrage.sent = 9;
    for (const [n, kind] of (['solar', 'silo', 'silo'] as const).entries()) { anvil.buildings.push(newBuilding(run.nextId, kind, [30, 31, 32][n] ?? 0, BUILD_TICKS)); run.nextId += 1; }
    run.barrage.stock.blast = 4;
    const errors = await open(page, run);
    await page.getByRole('button', { name: /^Missiles/ }).tap();
    const button = await page.locator('.other').boundingBox(), touch = await touching(page);
    if (button === null) throw new Error('there is no button');
    const to = { x: button.x + button.width / 2, y: button.y + button.height / 2 }, from = { x: to.x + 100, y: to.y - 40 };
    await touch('touchStart', [{ id: 1, ...from }]);
    for (let n = 1; n <= 6; n += 1) await touch('touchMove', [{ id: 1, x: from.x + ((to.x - from.x) * n) / 6, y: from.y + ((to.y - from.y) * n) / 6 }]);
    await touch('touchEnd', []);
    await expect(page.getByTestId('launch')).not.toContainText('Draw a line first');
    expect(errors).toEqual([]);
  });
});
