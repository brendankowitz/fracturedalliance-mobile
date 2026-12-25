import { expect, test, type Page } from '@playwright/test';
import { planRaid } from '../../src/game/raid';
import type { GameState } from '../../src/game/state';
import { newProfile } from '../../src/progress/profile';
import { boxFor, onMap } from '../../src/render/mapLayout';
import { STEADY, armed, fly, ready } from '../balance/rammer';
import { touching } from './touching';

const KEY = 'fractured-alliance.profile.2';
/** Opens a game as it stands on a small phone. A reload shows what the game itself saved. */
async function open(page: Page, run: GameState): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 360, height: 640 });
  const profile = { ...newProfile(3), flown: true, contract: run.contract, heard: ['3a-hello', '3a-scout', '3a-wave', '3a-found', '3a-settled', '3a-offer', '3a-late', '4-hello', '4-truce', '4-orders', '4-freight', '4-alarm', '4-sign', '5a-hello', '5a-dock'], run };
  await page.addInitScript(([key, save]) => { if (localStorage.getItem(key) === null) localStorage.setItem(key, save); }, [KEY, JSON.stringify(profile)] as const);
  await page.goto('/');
  await page.getByRole('button', { name: 'Carry on' }).tap({ timeout: 30_000 });
  return errors;
}
/** The game as it is now, which is what it saves when it is left. That also pauses it. */
const saved = (page: Page): Promise<GameState> => page.evaluate((key) => { dispatchEvent(new Event('pagehide')); return (JSON.parse(localStorage.getItem(key) ?? '{}') as { run: GameState }).run; }, KEY);
/** Lets the game itself run for some of its ticks, however fast this machine is. */
async function goBy(page: Page, ticks: number): Promise<void> {
  const now = async (): Promise<number> => Number(await page.getByTestId('play').getAttribute('data-tick')), from = await now();
  await expect.poll(now, { timeout: 30_000 }).toBeGreaterThan(from + ticks);
}
const between = (a: { x: number; y: number }, b: { x: number; y: number }, part: number): { x: number; y: number } => ({ x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part });
/** Nothing in the card is cut off, and every button is big enough for a thumb. */
async function whole(page: Page): Promise<void> {
  const card = await page.getByTestId('card').evaluate((view) => ({
    over: [...view.querySelectorAll('.words, button')].map((part) => part.scrollHeight - part.clientHeight), small: Math.min(...[...view.querySelectorAll('button')].map((button) => button.getBoundingClientRect().height)), low: view.getBoundingClientRect().bottom - innerHeight,
  }));
  expect(Math.max(...card.over)).toBeLessThanOrEqual(1);
  expect(card.small).toBeGreaterThanOrEqual(44);
  expect(card.low).toBeLessThan(0);
}

test('a line from Anvil into empty space moves the rock, after it has said what that costs', async ({ page }) => {
  const state = ready(3, { strength: 4, engines: 2 });
  state.rocks[0].stores.ember = 40;
  const errors = await open(page, state);
  await page.getByRole('button', { name: 'Scan' }).tap();
  await expect(page.locator('.needs')).toBeHidden();
  await page.waitForTimeout(600);
  const [board, top, bottom] = await Promise.all([page.getByTestId('board').boundingBox(), page.locator('.top').boundingBox(), page.locator('.footprint').boundingBox()]), [anvil] = state.belt.map;
  if (board === null || top === null || bottom === null || anvil === undefined) throw new Error('The map is not on the screen');
  const box = boxFor(board.width, board.height, top.height, bottom.height), at = onMap(box, anvil);
  // The emptiest place there is.
  const gap = Array.from({ length: 80 }, (_, n) => ({ x: 14 + (n % 8) * 10, y: 20 + Math.floor(n / 8) * 11 })).map((p) => ({ p, room: Math.min(...state.belt.map.map((rock) => Math.hypot(rock.x - p.x, rock.y - p.y))) })).sort((a, b) => b.room - a.room)[0]?.p ?? { x: 50, y: 70 }, to = onMap(box, gap);
  const touch = await touching(page);
  await touch('touchStart', [{ id: 1, ...at }]);
  for (let n = 1; n <= 8; n += 1) await touch('touchMove', [{ id: 1, ...between(at, to, n / 8) }]);
  await touch('touchEnd', []);
  await expect(page.getByTestId('card')).toContainText('Move the rock here');
  await expect(page.getByTestId('card')).toContainText('ember, we have');
  await whole(page);
  await page.getByTestId('fly').tap();
  await expect(page.getByTestId('fly')).toContainText('Really burn');
  expect((await saved(page)).burn.flight).toBeNull();
  await page.waitForTimeout(400);
  await page.getByTestId('fly').tap();
  await expect(page.getByTestId('card')).toBeHidden();
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  await goBy(page, 40);
  expect((await saved(page)).belt.map[0]).not.toMatchObject({ x: anvil.x, y: anvil.y });
  await page.reload();
  await page.getByRole('button', { name: 'Carry on' }).tap({ timeout: 30_000 });
  expect((await saved(page)).burn.flight).not.toBeNull();
  expect(errors).toEqual([]);
});

test('the card of a rival has room for the trust, for why we cannot ram and for a raid', async ({ page }) => {
  const state = ready(3, { strength: 4, engines: 2, who: 'kryll' }), [anvil] = state.belt.map;
  Object.assign(state, { contract: '4' });
  Object.assign(anvil ?? {}, { x: 50, y: 134 });
  state.relations.known = ['kryll'];
  planRaid(state, { who: 'kryll', rock: 0, ships: 2 }, []);
  const errors = await open(page, state);
  await page.getByRole('button', { name: 'Scan' }).tap();
  await page.getByRole('navigation', { name: 'Rocks' }).getByRole('button').nth(1).focus();
  await page.keyboard.press('Enter');
  for (const words of ['Vex lives here. Trust 1 of 5.', 'Too far away to ram', 'Their raid lands in']) await expect(page.getByTestId('card')).toContainText(words);
  await whole(page);
  await expect(page.getByTestId('ram')).toBeDisabled();
  expect(errors).toEqual([]);
});

/** A contract with everything in it: a fleet, engines and a truce that an attack would break. */
function everything(): GameState {
  const { state } = armed('5a');
  if (state.fleet.contempt !== null) state.fleet.contempt.next = null;
  state.relations.known = ['kryll'];
  state.relations.truce.kryll = 0;
  return state;
}
test('the card of a rival has room for every button there can be, also when one of them asks to be sure', async ({ page }) => {
  const state = everything();
  Object.assign(state.belt.map[0] ?? {}, { x: 50, y: 134 });
  const errors = await open(page, state);
  await page.getByRole('button', { name: 'Scan' }).tap();
  await page.getByRole('navigation', { name: 'Rocks' }).getByRole('button').nth(1).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('card').getByRole('button')).toHaveCount(5);
  await expect(page.getByTestId('card')).toContainText('Too far away to ram');
  await whole(page);
  await page.getByTestId('attack').tap();
  await expect(page.getByTestId('attack')).toHaveClass(/hot/);
  await whole(page);
  expect(errors).toEqual([]);
});

test('says what ramming costs in a card that also offers an attack', async ({ page }) => {
  const errors = await open(page, everything());
  await page.getByRole('button', { name: 'Scan' }).tap();
  await page.getByRole('navigation', { name: 'Rocks' }).getByRole('button').nth(1).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('attack')).toBeEnabled();
  await whole(page);
  await page.getByTestId('ram').tap();
  await expect(page.getByTestId('card')).toContainText('Truce over');
  await whole(page);
  expect(errors).toEqual([]);
});

test('rams a rock after two taps, steers and overburns with one thumb, and comes back to it after a reload', async ({ page }) => {
  const state = ready(3, { strength: 4, engines: 2 });
  // Then the card has the most to say.
  Object.assign(state.relations, { trust: { grund: 5, hollum: 5, kryll: 5 }, truce: { grund: 0, hollum: null, kryll: null } });
  const errors = await open(page, state), touch = await touching(page);
  await page.getByRole('button', { name: 'Scan' }).tap();
  await page.getByRole('navigation', { name: 'Rocks' }).getByRole('button').nth(1).focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('ram').tap();
  await expect(page.getByTestId('card')).toContainText('We keep');
  await whole(page);
  await page.waitForTimeout(400);
  await page.getByTestId('ram').tap();
  // It was paused, and the run waits too.
  await page.getByTestId('go-on').tap();
  const button = await page.getByTestId('overburn').boundingBox();
  if (button === null) throw new Error('Nothing to hold');
  const thumb = { id: 1, x: button.x + button.width / 2, y: button.y + button.height / 2 };
  await touch('touchStart', [thumb]);
  await touch('touchMove', [{ ...thumb, x: thumb.x + 60 }]);
  await expect(page.getByTestId('overburn')).toHaveClass(/pressed/);
  // It stays under the thumb, but for the little that it is pressed in.
  const now = await page.getByTestId('overburn').boundingBox();
  expect([Math.abs((now?.x ?? 0) - button.x), Math.abs((now?.y ?? 0) - button.y), Math.abs((now?.width ?? 0) - button.width)].map((off) => off < 3)).toEqual([true, true, true]);
  const left = async (): Promise<number> => Number.parseInt((await page.locator('.ram-top').textContent())?.split('Impact ')[1] ?? '', 10), from = await left();
  await expect.poll(left, { timeout: 30_000 }).toBeLessThan(from - 3);
  // Another finger on the picture meanwhile changes nothing.
  const aside = { id: 2, x: 180, y: 250 };
  await touch('touchStart', [{ ...thumb, x: thumb.x + 60 }, aside]);
  for (const x of [140, 90, 40]) await touch('touchMove', [{ ...thumb, x: thumb.x + 60 }, { ...aside, x }]);
  await expect(page.getByTestId('overburn')).toHaveClass(/pressed/);
  await touch('touchEnd', []);
  await expect(page.getByTestId('overburn')).not.toHaveClass(/pressed/);
  // The menu stops the run, and lets it go on.
  await page.getByRole('button', { name: 'Menu' }).tap();
  const stopped = await left();
  await page.waitForTimeout(1500);
  expect(await left()).toBe(stopped);
  await page.getByRole('button', { name: 'Back to the rock' }).tap();
  await expect.poll(left, { timeout: 30_000 }).toBeLessThan(stopped);
  expect((await saved(page)).burn.run?.x ?? 0).toBeGreaterThan(20);
  await page.reload();
  await page.getByRole('button', { name: 'Carry on' }).first().tap({ timeout: 30_000 });
  await expect(page.locator('.ram')).toContainText('Brace for');
  expect((await saved(page)).burn.run?.phase).toBe('flying');
  expect(errors).toEqual([]);
});

test('leaves their rock broken after a crash that anybody can hurry on', async ({ page }) => {
  const begin = (): GameState => ready(3, { strength: 4, engines: 2 }), ticks = fly(begin(), STEADY).seconds * 30;
  const errors = await open(page, fly(begin(), STEADY, Math.round(ticks - 15)).state);
  await page.getByTestId('go-on').tap();
  await expect.poll(async () => { await page.touchscreen.tap(180, 200); return page.getByTestId('after').count(); }, { timeout: 40_000 }).toBe(1);
  await expect(page.getByTestId('after')).toContainText('is broken');
  await page.getByTestId('home').tap();
  await expect(page.locator('.ram')).toBeHidden();
  const { belt, burn } = await saved(page);
  expect(burn.run).toBeNull();
  expect(belt.map.filter(({ broken }) => broken)).toHaveLength(1);
  expect(errors).toEqual([]);
});
