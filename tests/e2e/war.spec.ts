import { expect, test, type Page } from '@playwright/test';
import { BUILD_TICKS, type Kind } from '../../src/game/content';
import { CONTRACTS, type ContractId } from '../../src/game/contracts';
import { launch } from '../../src/game/raid';
import { apply, step } from '../../src/game/step';
import { newBuilding, type GameState } from '../../src/game/state';
import { deal, newProfile } from '../../src/progress/profile';
import { CONTRACT_STORY } from '../../src/story/contracts';
import { touching } from './touching';

const KEY = 'fractured-alliance.profile.2';

/** Opens a contract on its first morning, with every call already answered. */
async function carryOn(page: Page, contract: ContractId, change: (run: GameState) => void): Promise<string[]> {
  test.skip(!CONTRACTS[contract].ready, 'Nobody can play it yet');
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
  const touch = await touching(page), at = (p: number): [{ id: number; x: number; y: number }] => [{ id: 1, x: from.x + (to.x - from.x) * p, y: from.y + (to.y - from.y) * p }];
  await touch('touchStart', at(0));
  for (let n = 1; n <= 8; n += 1) await touch('touchMove', at(n / 8));
  await touch('touchEnd', []);
}
const middle = async (page: Page, selector: string): Promise<{ x: number; y: number }> => {
  const box = await page.locator(selector).first().boundingBox();
  if (box === null) throw new Error(`${selector} is not on the screen`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

test('the dock: drag a rack onto a new fighter, and build it with a second tap', async ({ page }) => {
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

test('a battle: both sides and what can be ordered are there, clear of the buttons below', async ({ page }) => {
  const errors = await carryOn(page, '5a', (run) => { launch(run, run.rocks[0], { who: 'kryll', ships: 2, volleys: 3 }, []); });
  await page.getByRole('button', { name: 'Fleet' }).tap();
  const below = await page.locator('.nav').first().boundingBox();
  for (const name of ['Withdraw', /^Fire racks/]) {
    const box = await page.getByRole('button', { name }).boundingBox();
    expect(box).not.toBeNull();
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(below?.y ?? 0);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
  expect(errors).toEqual([]);
});

/** Six missiles in a silo, and hardly any great shield left. */
function loaded(run: GameState): void {
  const [anvil] = run.rocks, free = (): number => Array.from({ length: 36 }, (_, cell) => cell).find((cell) => anvil.site.seams[cell] === null && !anvil.site.craters.includes(cell) && !anvil.buildings.some((b) => b.cell === cell)) ?? 0;
  for (const kind of ['solar', 'solar', 'silo'] satisfies Kind[]) { anvil.buildings.push(newBuilding(run.nextId, kind, free(), BUILD_TICKS)); run.nextId += 1; }
  step(run);
  run.credits = 2000;
  // Nothing gets through their great shield before they have fired, and less and less of it is left each time.
  run.barrage.sent = 9;
  apply(run, { type: 'loadSilo', add: ['blast', 'blast', 'blast', 'blast', 'decoy', 'decoy'] });
}
test('a barrage: draw the line, see what it does, launch it and read the count', async ({ page }) => {
  test.slow();
  const errors = await carryOn(page, '5b', loaded);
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

test('a barrage: a finger draws its line, also when it comes down on a button that is there for keys', async ({ page }) => {
  test.slow();
  const errors = await carryOn(page, '5b', loaded);
  await page.getByRole('button', { name: /^Missiles/ }).tap();
  const row = page.getByRole('button', { name: 'Row 2' });
  await row.focus();
  await expect(row).toBeFocused();
  await expect(page.getByTestId('launch')).toBeDisabled();
  const { x, y } = await middle(page, 'nav.rocks button:nth-child(2)');
  // Far enough to leave the button, which is no tap on it.
  await drag(page, { x, y }, { x: x + 90, y: y + 50 });
  await expect(page.getByTestId('launch')).toBeEnabled();
  expect(errors).toEqual([]);
});
