import { expect, test, type Page } from '@playwright/test';
import { FLAT, ground } from '../../src/game/board';
import { fits } from '../../src/game/colony';
import { BUILD_TICKS, DAY, type Kind } from '../../src/game/content';
import type { ContractId } from '../../src/game/contracts';
import { at, newBuilding, type GameState } from '../../src/game/state';
import { deal, newProfile, type Profile } from '../../src/progress/profile';
import { CONTRACT_STORY } from '../../src/story/contracts';
import { again, KEY, start } from './between';

/** A small colony with a pop gun, and with money, in which nobody calls. */
function guarded(contract: ContractId): { readonly profile: Profile; readonly gun: number } {
  const { opening, mid } = CONTRACT_STORY[contract], profile: Profile = { ...newProfile(3), contract, path: ['1'], flown: true, heard: [...opening, ...mid].map(({ id }) => id) }, run = deal(profile), [anvil] = run.rocks;
  const put = (kind: Kind, from: number): number => {
    const cell = Array.from({ length: 36 }, (_, n) => (n + from) % 36).find((n) => fits(run, anvil, kind, n)) ?? 0;
    anvil.buildings.push(newBuilding(run.nextId, kind, cell, BUILD_TICKS));
    run.nextId += 1;
    return cell;
  };
  for (const from of [0, 30]) put('solar', from);
  const gun = put('popgun', 20);
  run.credits = 1500;
  run.tick = 3 * DAY;
  return { profile: { ...profile, run }, gun };
}
/** Taps a cell of the rock, as Board.resize lays it out. */
async function tapCell(page: Page, cell: number): Promise<void> {
  const [board, top, all] = await Promise.all([page.getByTestId('board').boundingBox(), page.locator('.top').boundingBox(), page.locator('.footprint').boundingBox()]);
  if (board === null || top === null || all === null) throw new Error('The game is not on the screen');
  const free = board.height - top.height - all.height, scale = Math.min(board.width / 390, Math.max(0.6, free / 364)), p = ground(cell);
  await page.touchscreen.tap(board.x + board.width / 2 + p.x * scale, top.height + Math.max(free / 2, 246 * scale) + p.y * FLAT * scale);
}
const saved = (page: Page): Promise<GameState> => page.evaluate((key) => { dispatchEvent(new Event('pagehide')); return (JSON.parse(localStorage.getItem(key) ?? '{}') as { run: GameState }).run; }, KEY);

test('plans are ordered once, come with the hauler, and make a twin turret of a pop gun', async ({ page }) => {
  const { profile, gun } = guarded('2');
  // The first hauler lands in a second and a half.
  if (profile.run !== null) profile.run.tick = 7 * DAY - 45;
  await start(page, profile);
  const twin = page.getByRole('button', { name: /^Twin turret/ });
  await expect(twin).toContainText('Order plans');
  // Without them a pop gun is only a pop gun.
  await tapCell(page, gun);
  await expect(page.getByRole('region', { name: 'Pop gun' })).toBeVisible();
  await expect(page.getByTestId('upgrade')).toHaveCount(0);
  await page.getByRole('button', { name: 'Close' }).tap();

  await twin.tap();
  await expect(page.getByTestId('plans')).toContainText('Lands in 1 day');
  await page.getByTestId('plans').tap();
  await expect(page.getByTestId('plans')).toBeDisabled();
  await page.getByRole('button', { name: 'Close' }).tap();
  await expect(twin).toContainText(/Plans in\s*1 day/);
  await tapCell(page, gun);
  await expect(page.getByTestId('upgrade')).toBeDisabled();
  await expect(page.getByTestId('upgrade')).toContainText('Plans in 1 day');
  await page.getByRole('button', { name: 'Close' }).tap();
  // An order is kept over a reload.
  await again(page);
  await expect(twin).toContainText('Plans in');
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  await expect(twin).toContainText('300 cr');
  await page.getByRole('button', { name: 'Pause' }).tap();
  // It lights up once.
  await expect(twin).not.toHaveClass(/fresh/);
  expect((await saved(page)).plans).toMatchObject({ owned: ['turret'], coming: [] });
  await tapCell(page, gun);
  const buttons = page.getByRole('region', { name: 'Pop gun' }).getByRole('button'), spill = (): Promise<string[]> => buttons.evaluateAll((all) => all.flatMap((button) => (button.scrollWidth > button.clientWidth || button.scrollHeight > button.clientHeight ? [button.textContent] : [])));
  await page.setViewportSize({ width: 360, height: 640 });
  expect(await spill()).toEqual([]);
  await page.getByTestId('upgrade').tap();
  await expect(page.getByTestId('upgrade')).toContainText('Pay');
  expect(await spill()).toEqual([]);
  // A second tap at once would be a slip of the finger.
  await expect(async () => { if (await page.getByTestId('upgrade').isVisible()) await page.getByTestId('upgrade').tap(); expect(at((await saved(page)).rocks[0], gun)?.kind).toBe('turret'); }).toPass();
  await again(page);
  await expect(twin).toContainText('300 cr');
  expect(at((await saved(page)).rocks[0], gun)?.kind).toBe('turret');
});

for (const [width, height] of [[390, 844], [360, 640]] as const) test(`every card of the longest strip can be reached and read at ${width}x${height}`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await start(page, guarded('5b').profile);
  const cards = page.locator('.tray .card');
  await expect(cards.filter({ hasText: 'Missile catcher' })).toContainText('Order plans');
  for (const card of await cards.all()) {
    await card.scrollIntoViewIfNeeded();
    const cut = await card.evaluate((element) => {
      const box = element.getBoundingClientRect(), inner = [...element.children].map((child) => child.getBoundingClientRect());
      return box.left < 0 || box.right > innerWidth || box.bottom > innerHeight || inner.some(({ left, right, bottom }) => left < box.left || right > box.right || bottom > box.bottom);
    });
    expect(cut, await card.innerText()).toBe(false);
  }
});

for (const [width, height] of [[390, 844], [360, 640]] as const) test(`both ways to get plans can be compared, and Odo’s is there at once, at ${width}x${height}`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await start(page, guarded('5b').profile);
  const card = page.getByRole('button', { name: /^Missile catcher/ });
  await card.tap();
  await expect(page.getByTestId('plans')).toHaveText(/^Order, 250Lands in \d days$/);
  await expect(page.getByTestId('copy')).toHaveText('Odo’s copy, 375Now');
  const cut = await page.locator('.detail .actions button').evaluateAll((all) => all.flatMap((button) => (button.scrollWidth > button.clientWidth || button.scrollHeight > button.clientHeight || button.getBoundingClientRect().right > innerWidth ? [button.textContent] : [])));
  expect(cut).toEqual([]);
  await page.getByTestId('copy').tap();
  await expect(card).toContainText('260 cr');
  // He has something to say about it as soon as time goes on.
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  await expect(page.getByText(/build around it/)).toBeVisible();
});
