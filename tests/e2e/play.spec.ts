import { expect, test, type Page } from '@playwright/test';
import { ground, FLAT } from '../../src/game/board';
import { DAY, HAULER } from '../../src/game/content';
import { deal, newProfile, type Profile } from '../../src/progress/profile';
import { step } from '../../src/game/step';

const KEY = 'fractured-alliance.profile.2';
const HEARD = ['hello', 'hauler', 'grow', 'picture', 'notice', 'guard', 'first', 'second'];

/** Starts from a save, but only the first time, so that a reload shows what the game itself saved. */
async function open(page: Page, profile?: Profile): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  if (profile !== undefined) {
    await page.addInitScript(([key, save]) => { if (localStorage.getItem(key) === null) localStorage.setItem(key, save); }, [KEY, JSON.stringify(profile)] as const);
  }
  await page.goto('/');
  await expect(page.getByTestId('start')).toBeVisible({ timeout: 30_000 });
  return errors;
}

/** The middle of the rock, as Board.resize works it out. */
async function tapCell(page: Page, cell: number): Promise<void> {
  const [board, top, all] = await Promise.all([page.getByTestId('board').boundingBox(), page.locator('.top').boundingBox(), page.locator('.footprint').boundingBox()]);
  if (board === null || top === null || all === null) throw new Error('The game is not on the screen');
  const free = board.height - top.height - all.height, scale = Math.min(board.width / 390, Math.max(0.6, free / 364)), p = ground(cell);
  await page.touchscreen.tap(board.x + board.width / 2 + p.x * scale, top.height + Math.max(free / 2, 246 * scale) + p.y * FLAT * scale);
}

/** The first contract, moved on to a chosen tick. */
function later(ticks: number, change: (profile: Profile) => void = () => undefined): Profile {
  const profile: Profile = { ...newProfile(3), flown: true, heard: HEARD };
  const run = deal(profile);
  while (run.tick < ticks) step(run);
  const saved = { ...profile, run };
  change(saved);
  return saved;
}

test('the opening: fly, answer the call, build a mine, and find it again after a reload', async ({ page }) => {
  const errors = await open(page);
  await page.getByTestId('start').tap();
  await expect(page.getByTestId('flight')).toBeVisible();
  await page.getByTestId('skip').tap();
  await page.getByTestId('answer').tap();
  await expect(page.getByTestId('note')).toContainText('Mine');

  await page.getByRole('button', { name: /^Mine/ }).tap();
  await expect(page.getByTestId('note')).toHaveText('Tap a lit spot.');
  const seam = deal(newProfile(1)).rocks[0].site.seams.findIndex((s) => s !== null && s !== 'ice');
  await tapCell(page, seam);
  await page.getByTestId('build').tap();
  await expect(page.getByTestId('credits')).toHaveText('740');

  await page.reload();
  await page.getByRole('button', { name: 'Carry on' }).tap();
  await expect(page.getByTestId('credits')).toHaveText('740');
  await expect(page.getByTestId('note')).toContainText('Paused');
  expect(errors).toEqual([]);
});

test('trade: holding Load ships crate after crate', async ({ page }) => {
  const errors = await open(page, later((HAULER.first - 1) * DAY + 30, (p) => { if (p.run !== null) p.run.rocks[0].stores.ember = 9; }));
  await page.getByTestId('start').tap();
  await page.getByRole('button', { name: 'Trade' }).tap();
  const load = page.getByRole('button', { name: 'Load Ember' });
  await load.dispatchEvent('pointerdown');
  await expect(page.getByTestId('stock-ember')).toHaveText('0');
  await load.dispatchEvent('pointerup').catch(() => undefined);
  await expect(page.getByTestId('shipped')).toHaveText('Shipped 9 of 240 crates');
  expect(errors).toEqual([]);
});

test('sliding the finger off Load stops the loading', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium can be given a finger that moves');
  await open(page, later((HAULER.first - 1) * DAY + 30, (p) => { if (p.run !== null) p.run.rocks[0].stores.ember = 90; }));
  await page.getByTestId('start').tap();
  await page.getByRole('button', { name: 'Trade' }).tap();
  const box = await page.getByRole('button', { name: 'Load Ember' }).boundingBox(), stock = page.getByTestId('stock-ember');
  if (box === null) throw new Error('There is no Load button');
  const finger = await page.context().newCDPSession(page), y = box.y + box.height / 2;
  await finger.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y }] });
  await expect(stock).not.toHaveText(/^(90|89)$/);
  await finger.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x - 90, y }] });
  await page.waitForTimeout(200);
  const left = await stock.textContent() ?? '';
  expect(Number(left)).toBeGreaterThan(0);
  await page.waitForTimeout(500);
  await expect(stock).toHaveText(left);
  await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
});

test('winning brings up the plate, and then the next contract', async ({ page }) => {
  await open(page, later((HAULER.first - 1) * DAY + 30, (p) => { if (p.run !== null) { p.run.rocks[0].stores.ember = 5; p.run.shipped = 236; } }));
  await page.getByTestId('start').tap();
  await page.getByRole('button', { name: 'Trade' }).tap();
  await page.getByTestId('load-all').tap();
  await expect(page.getByText('Plate one')).toBeVisible();
  await page.getByTestId('onward').tap();
  // Anvil is flown to each new place.
  await expect(page.getByTestId('flight')).toBeVisible();
  await page.getByTestId('skip').tap();
  await expect(page.getByRole('dialog', { name: /Vex/ })).toBeVisible();
});

test('giving up costs a licence, and the last one ends the charter', async ({ page }) => {
  await open(page, { ...later(10), licences: 1 });
  await page.getByTestId('start').tap();
  await page.getByRole('button', { name: 'Menu' }).tap();
  await page.getByRole('button', { name: 'Give up' }).tap();
  // Sooner than this it would be a double tap, which only asks.
  await page.waitForTimeout(350);
  await page.getByRole('button', { name: 'Lose a licence' }).tap();
  await expect(page.getByText('Your charter is over')).toBeVisible();
  await page.getByTestId('again').tap();
  await page.getByTestId('skip').tap();
  await expect(page.getByTestId('credits')).toHaveText('1,000');
});

test('nothing is cut off or too small to tap', async ({ page }) => {
  await open(page, later((HAULER.first - 1) * DAY + 30));
  await page.getByTestId('start').tap();
  for (const view of ['Trade', 'Rock']) {
    await page.getByRole('button', { name: view, exact: true }).tap();
    const faults = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.play button')].flatMap((button) => {
      const box = button.getBoundingClientRect(), name = button.textContent;
      if (box.height < 44 || box.width < 44) return [`${name} is ${box.width} x ${box.height}`];
      return box.bottom > innerHeight || (button.closest('.tray') === null && box.right > innerWidth) ? [`${name} is off the screen`] : [];
    }));
    expect(faults).toEqual([]);
  }
});

test('a phone on its side gets a cover and a paused game, and a keyboard does not', async ({ page }) => {
  const errors = await open(page, later(10));
  await page.getByTestId('start').tap();
  // Not every desktop build of a phone's engine admits to being touched.
  test.skip(!await page.evaluate(() => matchMedia('(pointer: coarse)').matches), 'This browser reports a mouse');
  await page.getByRole('button', { name: 'Go' }).tap();
  const upright = page.viewportSize() ?? { width: 390, height: 664 }, cover = page.getByText('Turn your phone upright');
  await page.setViewportSize({ width: upright.width, height: 330 });
  await expect(page.getByTestId('board').locator('canvas')).toHaveCSS('height', '330px');
  await expect(cover).toHaveCount(0);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(cover).toBeVisible();
  const tick = await page.getByTestId('play').getAttribute('data-tick');
  await page.waitForTimeout(500);
  await expect(page.getByTestId('play')).toHaveAttribute('data-tick', tick ?? '');
  await page.setViewportSize(upright);
  await expect(cover).toHaveCount(0);
  await expect(page.getByTestId('note')).toContainText('Paused');
  expect(errors).toEqual([]);
});

test('a short, wide window on a computer is left alone', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: false, isMobile: false }), page = await context.newPage();
  await open(page);
  await expect(page.getByText('Turn your phone upright')).toHaveCount(0);
  await context.close();
});

test('losing the graphics pauses and saves, and the game goes on when they return', async ({ page }) => {
  const errors = await open(page, later(10)), play = page.getByTestId('play');
  await page.getByTestId('start').tap();
  await page.getByRole('button', { name: 'Go' }).tap();
  await expect(play).not.toHaveAttribute('data-tick', '10');
  await page.getByTestId('board').locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
    const lose = canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context');
    lose?.loseContext();
    addEventListener('restore-graphics', () => { lose?.restoreContext(); });
  });
  await expect(page.getByText('The picture went out')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reload the game' })).toBeEnabled();
  const tick = await play.getAttribute('data-tick') ?? '';
  expect(await page.evaluate((key) => (JSON.parse(localStorage.getItem(key) ?? '{}') as Profile).run?.tick, KEY)).toBe(Number(tick));
  await page.waitForTimeout(500);
  await expect(play).toHaveAttribute('data-tick', tick);

  await page.evaluate(() => { dispatchEvent(new Event('restore-graphics')); });
  await page.getByRole('button', { name: 'Carry on' }).tap();
  await expect(page.getByTestId('note')).toContainText('Paused');
  await page.getByRole('button', { name: 'Go' }).tap();
  await expect(play).not.toHaveAttribute('data-tick', tick);
  expect(errors).toEqual([]);
});

test('the whole trade sheet fits a small phone, even with a question open', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await open(page, later((HAULER.first - 1) * DAY + 30, (p) => { if (p.run !== null) p.run.credits = 80; }));
  await page.getByTestId('start').tap();
  await page.getByRole('button', { name: 'Trade' }).tap();
  await page.getByRole('button', { name: 'Air tank' }).tap();
  await expect(page.getByRole('button', { name: 'Pay 60 cr' })).toBeVisible();
  await expect(page.getByTestId('credits')).toHaveText('80');
  const nav = await page.locator('.nav').boundingBox();
  expect((nav?.y ?? 0) + (nav?.height ?? 999)).toBeLessThanOrEqual(640);
});
