import { expect, test, type Page } from '@playwright/test';
import { ground, FLAT } from '../../src/game/board';
import { BUILDINGS, DAY, HAULER } from '../../src/game/content';
import { newGame } from '../../src/game/newGame';
import { setupOf } from '../../src/game/quick';
import { deal, newProfile, type Profile } from '../../src/progress/profile';
import { step } from '../../src/game/step';
import { TRUTHS } from '../../src/story/truths';
import { touching } from './touching';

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
  await page.getByTestId('sign').tap();
  await expect(page.getByTestId('flight')).toBeVisible();
  await page.getByTestId('skip').tap();
  // First about the captain, then about the work.
  await expect(page.getByRole('dialog')).not.toContainText('240 crates');
  await page.getByTestId('answer').tap();
  await expect(page.getByRole('dialog')).toContainText('240 crates');
  await page.getByTestId('answer').tap();
  await expect(page.getByTestId('note')).toContainText('Mine');

  await page.getByRole('button', { name: /^Mine/ }).tap();
  await expect(page.getByTestId('note')).toHaveText('Tap a lit spot.');
  const seam = deal(newProfile(1)).rocks[0].site.seams.findIndex((s) => s !== null && s !== 'ice');
  await tapCell(page, seam);
  // How much there is at first depends on the captain, who is dealt at random.
  const credits = page.getByTestId('credits'), before = Number((await credits.textContent())?.replace(',', '')), left = (before - BUILDINGS.mine.cost).toLocaleString('en');
  await page.getByTestId('build').tap();
  await expect(credits).toHaveText(left);

  await page.reload();
  await page.getByRole('button', { name: 'Carry on' }).tap();
  await expect(credits).toHaveText(left);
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

test('sliding the finger off Load stops the loading', async ({ page }) => {
  await open(page, later((HAULER.first - 1) * DAY + 30, (p) => { if (p.run !== null) p.run.rocks[0].stores.ember = 90; }));
  await page.getByTestId('start').tap();
  await page.getByRole('button', { name: 'Trade' }).tap();
  const box = await page.getByRole('button', { name: 'Load Ember' }).boundingBox(), stock = page.getByTestId('stock-ember');
  if (box === null) throw new Error('There is no Load button');
  const touch = await touching(page), y = box.y + box.height / 2;
  await touch('touchStart', [{ id: 1, x: box.x + box.width / 2, y }]);
  await expect(stock).not.toHaveText(/^(90|89)$/);
  await touch('touchMove', [{ id: 1, x: box.x - 90, y }]);
  let left = '';
  await expect.poll(async () => { const before = left; left = await stock.textContent() ?? ''; return left === before; }, { intervals: [500] }).toBe(true);
  expect(Number(left)).toBeGreaterThan(0);
  await touch('touchEnd', []);
});

test('winning brings up the plate, and then the next contract', async ({ page }) => {
  await open(page, later((HAULER.first - 1) * DAY + 30, (p) => { if (p.run !== null) { p.run.rocks[0].stores.ember = 5; p.run.shipped = 236; } }));
  await page.getByTestId('start').tap();
  await page.getByRole('button', { name: 'Trade' }).tap();
  await page.getByTestId('load-all').tap();
  await expect(page.getByText('Plate one')).toBeVisible();
  await page.getByTestId('onward').tap();
  await page.locator('.option').first().tap();
  await page.getByTestId('keep').tap();
  // Anvil is flown to each new place, and steered with a finger.
  await expect(page.getByTestId('flight')).toContainText('Company');
  const hint = page.getByText('Drag to steer'), touch = await touching(page), size = page.viewportSize() ?? { width: 390, height: 664 };
  await expect(hint).toBeVisible();
  await touch('touchStart', [{ id: 1, x: size.width / 2, y: size.height / 2 }]);
  await touch('touchMove', [{ id: 1, x: size.width * 0.7, y: size.height / 2 }]);
  await expect(hint).toHaveCount(0);
  await touch('touchEnd', []);
  await page.getByTestId('skip').tap();
  await expect(page.getByRole('dialog', { name: /Vex/ })).toBeVisible();
});

test('a contract that goes badly can be restarted, without losing a licence', async ({ page }) => {
  await open(page, { ...later(10 * DAY), licences: 1 });
  await page.getByTestId('start').tap();
  await expect(page.getByTestId('day')).toHaveText('11');
  await page.getByRole('button', { name: 'Menu' }).tap();
  await page.getByRole('button', { name: 'Restart this contract' }).tap();
  // Sooner than this it would be a double tap, which only asks.
  await page.waitForTimeout(350);
  await page.getByRole('button', { name: 'Go back to day 1?' }).tap();
  await expect(page.getByRole('dialog', { name: 'Menu' })).toHaveCount(0);
  await expect(page.getByTestId('day')).toHaveText('1');
  await expect(page.getByRole('dialog', { name: /Marlow/ })).toBeVisible();
  await page.getByRole('dialog', { name: /Marlow/ }).getByRole('button').first().tap();
  await page.getByRole('button', { name: 'Menu' }).tap();
  await expect(page.getByRole('img', { name: '1 of 3 licences left' })).toBeVisible();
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
  // The captains are dealt afresh, and two of them start with more or less than the others.
  const who = await page.getByTestId('sign').innerText(), credits = who.includes('debtor') ? '1,600' : who.includes('cartographer') ? '800' : '1,000';
  await page.getByTestId('sign').tap();
  await page.getByTestId('skip').tap();
  await expect(page.getByTestId('credits')).toHaveText(credits);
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

test('the credits box opens a sheet that stops the clock and fits a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await open(page, later(5 * DAY, (p) => { if (p.run !== null) Object.assign(p.run, { condition: 'festival', rules: { ...p.run.rules, fussy: true } }); }));
  await page.getByTestId('start').tap();
  await page.getByRole('button', { name: 'Go' }).tap();
  const purse = page.getByRole('button', { name: /^Credits/ }), sheet = page.getByRole('dialog', { name: 'Credits' }), play = page.getByTestId('play');
  expect((await purse.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await purse.tap();
  await expect(sheet).toContainText('4 people, ½ each');
  const tick = await play.getAttribute('data-tick') ?? '', back = sheet.getByRole('button', { name: 'Back to the rock' }), box = await back.boundingBox();
  expect((box?.y ?? 0) + (box?.height ?? 999)).toBeLessThanOrEqual(640);
  await page.waitForTimeout(400);
  await expect(play).toHaveAttribute('data-tick', tick);
  await back.tap();
  await expect(sheet).toHaveCount(0);
  await expect(play).not.toHaveAttribute('data-tick', tick);
});

/** A colony with all that the credits sheet has a line for, and more of it than a small phone has room for. */
function busy(): Profile {
  const run = newGame('3a', 5), due = 60 * DAY;
  Object.assign(run, { tick: 25 * DAY, credits: 0, tab: 60, crewUnpaid: true, loan: { taken: true, owed: 9 }, condition: 'festival', rules: { ...run.rules, fussy: true } });
  Object.assign(run.rocks[0].stores, { greyline: 6, ember: 2 });
  run.relations.deals = (['kryll', 'hollum'] as const).map((who) => ({ who, sent: 0, kept: 0, missed: 0, fresh: false }));
  run.orders.open = (['kryll', 'hollum'] as const).map((who, id) => ({ id, who, ore: 'greyline', crates: 9, sent: 0, unpaid: 0, pay: 120, due, passed: false }));
  return { ...newProfile(5), flown: true, contract: '3a', path: ['1', '2'], plates: [1, 2], heard: [...HEARD, '3a-hello', '3a-scout', '3a-wave', '3a-found', '3a-late', 'tab-full', ...TRUTHS.flatMap(({ tell, falseTrail }) => [...tell.calls, ...falseTrail.calls].map(({ id }) => id))], run };
}
test('the longest sheet opens at its top, can be read to its end, and keeps the keyboard until Escape', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const errors = await open(page, busy());
  await page.getByTestId('start').tap();
  const purse = page.getByRole('button', { name: /^Credits/ }), sheet = page.getByRole('dialog', { name: 'Credits' }), title = sheet.getByRole('heading', { name: /credits$/ }), back = sheet.getByRole('button', { name: 'Back to the rock' });
  await expect(purse).toContainText('Unpaid');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await purse.focus();
  await page.keyboard.press('Enter');
  await expect(sheet).toContainText('order');
  expect(await sheet.evaluate((it) => it.scrollHeight > it.clientHeight)).toBe(true);
  expect((await title.boundingBox())?.y).toBeGreaterThanOrEqual(0);
  for (let n = 0; n < 6; n += 1) { await page.keyboard.press('Tab'); expect(await page.evaluate(() => document.activeElement?.closest('.top, .bottom') ?? null)).toBeNull(); }
  // The way out is there from the start.
  const box = await back.boundingBox();
  expect((box?.y ?? 0) + (box?.height ?? 999)).toBeLessThanOrEqual(640);
  await sheet.evaluate((it) => { it.scrollTop = it.scrollHeight; });
  await expect(sheet.getByRole('heading', { name: 'Festival' })).toBeInViewport();
  await back.focus();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(purse).toBeFocused();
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

/** What is too small to tap, or lies off the screen. The row of buildings is meant to be slid. */
async function faults(page: Page): Promise<string[]> {
  return page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.fa button:not(.tray *), .fa input')].flatMap((it) => {
    const box = it.getBoundingClientRect(), name = `${it.textContent} ${Math.round(box.width)} x ${Math.round(box.height)}`;
    if (box.height < 44 || box.width < 44) return [`${name} is too small`];
    return box.top < 0 || box.left < 0 || box.right > innerWidth || box.bottom > innerHeight ? [`${name} is off the screen`] : [];
  }));
}
/** The open belt is open, and a blueprint has been chosen. */
const veteran = (): Profile => ({ ...newProfile(3), flown: true, heard: HEARD, contract: '2', path: ['1'], plates: [1, 2], unlocks: ['find:garden'] });

test('everything around a contract fits a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const errors = await open(page, veteran());
  expect(await faults(page)).toEqual([]);
  for (const [door, back] of [['Charter', 'Back'], ['Archive', 'Back'], ['Open belt', 'Back'], ['Settings', 'Done']] as const) {
    await page.getByRole('button', { name: door }).tap();
    await expect(page.getByRole('button', { name: back, exact: true })).toBeVisible();
    expect(await faults(page), door).toEqual([]);
    if (door === 'Archive') for (const shelf of ['Endings', 'Finds']) { await page.getByRole('button', { name: shelf }).tap(); expect(await faults(page), shelf).toEqual([]); }
    await page.getByRole('button', { name: back, exact: true }).tap();
  }
  expect(errors).toEqual([]);
});

test('a belt code gives a friend the same belt, and its end makes a picture', async ({ page }) => {
  const errors = await open(page, veteran());
  await page.getByRole('button', { name: 'Open belt' }).tap();
  await page.getByRole('button', { name: 'Type a code' }).tap();
  await page.locator('input').fill('kettle moss 42');
  await page.getByRole('button', { name: 'Use it' }).tap();
  await expect(page.getByRole('heading', { name: 'Kettle Moss 42' })).toBeVisible();
  await page.getByTestId('belt-start').tap();
  await expect(page.getByTestId('ask')).toContainText('Wants 8');
  await page.getByRole('button', { name: 'Menu' }).tap();
  await page.getByRole('button', { name: 'End this belt' }).tap();
  await page.waitForTimeout(350);
  await page.getByRole('button', { name: /End it here/ }).tap();
  await expect(page.locator('.postcard')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('share')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('a picture of the round that did not come out can be tried again', async ({ page }) => {
  let away = true;
  await page.route(/figure-/, (route) => (away ? route.abort() : route.continue()));
  await open(page, veteran());
  await page.getByRole('button', { name: 'Open belt' }).tap();
  await page.getByTestId('belt-start').tap();
  await page.getByRole('button', { name: 'Menu' }).tap();
  await page.getByRole('button', { name: 'End this belt' }).tap();
  await page.waitForTimeout(350);
  await page.getByRole('button', { name: /End it here/ }).tap();
  await expect(page.getByText('The picture would not come out.')).toBeVisible({ timeout: 20_000 });
  away = false;
  await page.getByTestId('picture-again').tap();
  await expect(page.locator('.postcard')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('share')).toBeEnabled();
});

test('a find that only takes money can be left alone by somebody who has none, and the round goes on', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const quickRun = newGame('2', 77, setupOf(77), 'quick');
  quickRun.credits = 0;
  quickRun.finds.open = { id: 'claim-landlord', rock: 0 };
  const errors = await open(page, { ...veteran(), quickRun });
  await page.getByRole('button', { name: 'Open belt' }).tap();
  await page.getByTestId('belt-on').tap();
  await expect(page.getByTestId('answer').first()).toBeDisabled();
  expect(await faults(page)).toEqual([]);
  await page.getByRole('button', { name: /Not today/ }).tap();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Go' }).tap();
  await expect(page.getByTestId('play')).not.toHaveAttribute('data-tick', '0');
  await page.getByRole('button', { name: 'Menu' }).tap();
  expect(await faults(page), 'This belt').toEqual([]);
  const tabs = page.locator('.tabs'), before = await tabs.boundingBox();
  await page.getByRole('button', { name: 'Settings' }).tap();
  expect(await faults(page), 'Settings').toEqual([]);
  expect(await tabs.boundingBox()).toEqual(before);
  expect(errors).toEqual([]);
});

test('left-handed buttons swap sides, and stay so', async ({ page }) => {
  await open(page, veteran());
  await page.getByRole('button', { name: 'Settings' }).tap();
  await page.getByRole('switch', { name: /Left-handed/ }).tap();
  await page.reload();
  const first = await page.getByRole('button', { name: 'Open belt' }).boundingBox(), last = await page.getByRole('button', { name: 'Settings' }).boundingBox();
  expect(first?.x ?? 0).toBeGreaterThan(last?.x ?? 0);
});
