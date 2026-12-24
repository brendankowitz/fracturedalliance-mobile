import { expect, test, type Page } from '@playwright/test';
import { BUILD_TICKS, type Kind } from '../../src/game/content';
import type { ContractId } from '../../src/game/contracts';
import { apply, step } from '../../src/game/step';
import { newBuilding, type GameState } from '../../src/game/state';
import { deal, newProfile } from '../../src/progress/profile';
import { CONTRACT_STORY } from '../../src/story/contracts';

const KEY = 'fractured-alliance.profile.2';

/** Opens a contract on its first morning, with every call already answered. */
async function carryOn(page: Page, contract: ContractId, change: (run: GameState) => void): Promise<string[]> {
  const errors: string[] = [], { opening, mid } = CONTRACT_STORY[contract];
  page.on('pageerror', (error) => errors.push(error.message));
  const profile = { ...newProfile(3), contract, flown: true, heard: [...opening, ...mid].map(({ id }) => id) }, run = deal(profile);
  change(run);
  await page.addInitScript(([key, save]) => { localStorage.setItem(key, save); }, [KEY, JSON.stringify({ ...profile, run })] as const);
  await page.goto('/');
  await page.getByTestId('start').tap({ timeout: 30_000 });
  return errors;
}

/** Drags one finger across the page. */
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  const touch = await page.context().newCDPSession(page), at = (p: number): { x: number; y: number } => ({ x: from.x + (to.x - from.x) * p, y: from.y + (to.y - from.y) * p });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
  for (let n = 1; n <= 8; n += 1) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(n / 8)] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const middle = async (page: Page, selector: string): Promise<{ x: number; y: number }> => {
  const box = await page.locator(selector).first().boundingBox();
  if (box === null) throw new Error(`${selector} is not on the screen`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

test('the dock: drag a rack onto a new fighter, and build it with a second tap', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium can be given a finger that moves');
  const errors = await carryOn(page, '5a', (run) => { run.credits = 2000; });
  await page.getByRole('button', { name: 'Fleet' }).tap();
  await page.getByRole('button', { name: 'New ship' }).tap();
  await drag(page, await middle(page, '.part:nth-child(2)'), await middle(page, '.hull'));
  await expect(page.getByRole('button', { name: 'Take off Rack' })).toBeVisible();
  await page.getByTestId('build').tap();
  await expect(page.getByTestId('credits')).toHaveText('2,000');
  await expect(page.getByTestId('build')).toContainText('Sure?');
  await page.waitForTimeout(700);
  await page.getByTestId('build').tap();
  await expect(page.getByTestId('credits')).not.toHaveText('2,000');
  await expect(page.locator('.berths .berth')).toHaveCount(3);
  expect(errors).toEqual([]);
});

test('a barrage: draw the line, see what it does, launch it and read the count', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium can be given a finger that moves');
  test.setTimeout(120_000);
  const errors = await carryOn(page, '5b', (run) => {
    const [anvil] = run.rocks, free = (): number => Array.from({ length: 36 }, (_, cell) => cell).find((cell) => anvil.site.seams[cell] === null && !anvil.site.craters.includes(cell) && !anvil.buildings.some((b) => b.cell === cell)) ?? 0;
    for (const kind of ['solar', 'solar', 'silo'] satisfies Kind[]) { anvil.buildings.push(newBuilding(run.nextId, kind, free(), BUILD_TICKS)); run.nextId += 1; }
    step(run);
    run.credits = 2000;
    apply(run, { type: 'loadSilo', add: ['blast', 'blast', 'blast', 'blast', 'decoy', 'decoy'] });
  });
  await page.getByRole('button', { name: /^Missiles/ }).tap();
  await expect(page.getByTestId('launch')).toBeDisabled();
  const { x, y } = await middle(page, '.spacer');
  await drag(page, { x: x - 70, y: y - 10 }, { x: x + 70, y: y + 50 });
  await expect(page.getByTestId('launch')).toContainText(/Flattens up to \d/);
  await page.getByTestId('launch').tap();
  await page.waitForTimeout(700);
  await page.getByTestId('launch').tap();
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  await expect(page.getByText('Away they go')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Load again' })).toBeVisible({ timeout: 90_000 });
  await expect(page.locator('.flight-note')).toContainText(/flattened|Not a dent/);
  expect(errors).toEqual([]);
});
