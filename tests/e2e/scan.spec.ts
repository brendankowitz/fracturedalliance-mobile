import { expect, test, type Page } from '@playwright/test';
import { DAY, HAULER } from '../../src/game/content';
import { newGame } from '../../src/game/newGame';
import type { GameState } from '../../src/game/state';
import { FINDS } from '../../src/story/finds';
import { apply, step } from '../../src/game/step';
import { newProfile } from '../../src/progress/profile';
import { boxFor, boxOver, onMap } from '../../src/render/mapLayout';

const HEARD = ['3a-hello', '3a-scout', '3a-wave', '3a-found', '3a-settled', '3a-offer', '3a-late'];

/** Opens the third contract as it stands, paused, on the map. */
async function openMap(page: Page, run: GameState): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript((save) => { localStorage.setItem('fractured-alliance.profile.2', save); }, JSON.stringify({ ...newProfile(3), flown: true, contract: '3a', heard: HEARD, run }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Carry on' }).tap({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Scan' }).tap();
  // The map is fitted once the panels have changed.
  await expect(page.locator('.needs')).toBeHidden();
  await page.waitForTimeout(400);
  return errors;
}
/** Where a rock is on the screen, by the map's own reckoning, also while a card is open on some rocks. */
async function spot(page: Page, state: GameState, id: number, held: readonly number[] = []): Promise<{ x: number; y: number }> {
  const [board, top, bottom] = await Promise.all([page.getByTestId('board').boundingBox(), page.locator('.top').boundingBox(), page.locator('.footprint').boundingBox()]), rock = state.belt.map.find((other) => other.id === id);
  if (board === null || top === null || bottom === null || rock === undefined) throw new Error('The map is not on the screen');
  return onMap(boxOver(boxFor(board.width, board.height, top.height, bottom.height), state.belt.map.filter((other) => held.includes(other.id))), rock);
}
/** The nearest rock with nightglass. */
function violet({ belt: { map } }: GameState): number {
  return map.filter(({ rich, owner }) => owner === null && rich.includes('nightglass')).sort((a, b) => b.y - a.y)[0]?.id ?? 0;
}

test('pulls a line into the dark to send Late Fee, and taps a rock to settle it', async ({ page }) => {
  const state = newGame('3a', 6), to = violet(state), dark = state.belt.map.find(({ id, seen }) => !seen && id !== to)?.id ?? 0;
  state.belt.map.forEach((rock) => { if (rock.id === to) rock.seen = true; });
  state.rocks[0].people = 9;
  const errors = await openMap(page, state);
  // Paused, and still told what to do.
  await expect(page.getByTestId('note')).toContainText('Pull a line from Anvil');
  const [home, there, rock] = await Promise.all([spot(page, state, 0), spot(page, state, dark), spot(page, state, to)]);

  await page.mouse.move(home.x, home.y);
  await page.mouse.down();
  await page.mouse.move(there.x, there.y, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByTestId('note')).toContainText('Late Fee into the dark');

  await page.touchscreen.tap(rock.x, rock.y);
  await expect(page.getByTestId('card')).toContainText('nightglass');
  const before = await page.getByTestId('credits').textContent();
  await page.getByTestId('send').tap();
  await expect(page.getByTestId('credits')).toHaveText(before ?? '');
  await expect(page.getByTestId('send')).toContainText('Really');
  await page.waitForTimeout(400);
  await page.getByTestId('send').tap();
  await expect(page.getByTestId('credits')).not.toHaveText(before ?? '');
  await expect(page.getByTestId('card')).toBeHidden();
  expect(errors).toEqual([]);
});

test('looks after a second rock, and sets up a freighter to it', async ({ page }) => {
  const state = newGame('3a', 6), to = violet(state);
  state.belt.map.forEach((rock) => { if (rock.id === to) rock.seen = true; });
  state.rocks[0].people = 9; state.credits = 3000;
  apply(state, { type: 'settle', rock: 0, to });
  for (let n = 0; n < 12 * DAY; n += 1) step(state);
  const errors = await openMap(page, state), rock = await spot(page, state, to), name = state.belt.map.find(({ id }) => id === to)?.name ?? '';

  await page.touchscreen.tap(rock.x, rock.y);
  await page.getByTestId('freight').tap();
  await page.getByTestId('send-ore').tap();
  await page.waitForTimeout(400);
  await page.getByTestId('send-ore').tap();
  await expect(page.getByTestId('freight')).toHaveText('Freighters');

  await page.getByRole('button', { name: 'Go there' }).tap();
  await expect(page.getByRole('heading', { name })).toBeVisible();
  await page.getByRole('button', { name: 'Go to Anvil' }).tap();
  await expect(page.getByRole('heading', { name: 'Anvil' })).toBeVisible();

  // A pull sideways turns to the other rock, and a short one does not.
  const swipe = async (far: number): Promise<void> => { await page.mouse.move(260, 300); await page.mouse.down(); await page.mouse.move(260 - far, 304, { steps: 5 }); await page.mouse.up(); };
  await swipe(40);
  await expect(page.getByRole('heading', { name: 'Anvil' })).toBeVisible();
  await swipe(150);
  await expect(page.getByRole('heading', { name })).toBeVisible();
  // One that begins on the button to the other rock counts as well.
  const button = await page.getByRole('button', { name: 'Go to Anvil' }).boundingBox();
  if (button === null) throw new Error('No button');
  await page.mouse.move(button.x + button.width - 8, button.y + 20);
  await page.mouse.down();
  await page.mouse.move(button.x - 90, button.y + 24, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByRole('heading', { name: 'Anvil' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('shows the longest finds whole on a small phone', async ({ browser }) => {
  const long = (find: (typeof FINDS)[number]): number => find.lines.join(' ').length + find.choices.reduce((sum, { likely }) => sum + 60 + likely.length, 0);
  for (const { id, title } of [...FINDS].sort((a, b) => long(b) - long(a)).slice(0, 4)) {
    const context = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true }), page = await context.newPage(), run = newGame('3a', 6);
    run.finds.open = { id, rock: 3 };
    await page.addInitScript((save) => { localStorage.setItem('fractured-alliance.profile.2', save); }, JSON.stringify({ ...newProfile(3), flown: true, contract: '3a', heard: HEARD, run }));
    await page.goto('/');
    await page.getByRole('button', { name: 'Carry on' }).tap({ timeout: 30_000 });
    const card = page.getByRole('dialog', { name: title });
    await expect(card).toBeVisible();
    await card.locator('.found img').evaluate((picture: HTMLImageElement) => picture.decode());
    expect(await card.evaluate((sheet) => sheet.scrollHeight - sheet.clientHeight), id).toBeLessThanOrEqual(0);
    await context.close();
  }
});

interface Finger { readonly id: number; readonly x: number; readonly y: number }
type Touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', fingers: readonly Finger[]) => Promise<void>;
/**
 * Fingers on the screen. Without any, `touchEnd` lifts them all. Chromium can be given real ones. Other engines hear
 * the pointer events that a finger makes, sent as a browser does: to whatever the finger came down on.
 */
async function touching(page: Page): Promise<Touch> {
  if (page.context().browser()?.browserType().name() === 'chromium' && process.env['MADE_FINGERS'] === undefined) {
    const wire = await page.context().newCDPSession(page);
    return async (type, fingers) => { await wire.send('Input.dispatchTouchEvent', { type, touchPoints: [...fingers] }); };
  }
  const down = new Map<number, Finger>();
  return async (type, fingers) => {
    const about = type === 'touchEnd' && fingers.length === 0 ? [...down.values()] : type === 'touchStart' ? fingers.filter(({ id }) => !down.has(id)) : fingers;
    for (const finger of about) { if (type === 'touchEnd') down.delete(finger.id); else down.set(finger.id, finger); }
    await page.evaluate(([name, points]) => {
      const held = ((window as unknown as { held?: Map<number, Element> }).held ??= new Map<number, Element>());
      for (const { id, x, y } of points) {
        if (name === 'pointerdown') held.set(id, document.elementFromPoint(x, y) ?? document.body);
        held.get(id)?.dispatchEvent(new PointerEvent(name, { pointerId: 100 + id, pointerType: 'touch', isPrimary: id === 1, clientX: x, clientY: y, bubbles: true, cancelable: true, composed: true }));
        if (name === 'pointerup') held.delete(id);
      }
    }, [({ touchStart: 'pointerdown', touchMove: 'pointermove', touchEnd: 'pointerup' } as const)[type], about] as const);
  };
}
const between = (a: { x: number; y: number }, b: { x: number; y: number }, part: number): { x: number; y: number } => ({ x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part });

for (const [pace, wait] of [['quick', 0], ['slow', 70]] as const) test(`a ${pace} pull with a finger sends something from the rock in hand too`, async ({ page }) => {
  const state = newGame('3a', 6), dark = [...state.belt.map].filter(({ seen }) => !seen).sort((a, b) => b.y - a.y)[0]?.id ?? 0;
  await openMap(page, state);
  const touch = await touching(page), anvil = await spot(page, state, 0);
  await page.touchscreen.tap(anvil.x, anvil.y);
  await expect(page.getByTestId('card')).toContainText('Anvil');
  // The map makes room for the card.
  await page.waitForTimeout(900);
  const [from, to] = await Promise.all([spot(page, state, 0, [0]), spot(page, state, dark, [0])]);
  await touch('touchStart', [{ id: 1, ...from }]);
  for (let n = 1; n <= 8; n += 1) { await touch('touchMove', [{ id: 1, ...between(from, to, n / 8) }]); await page.waitForTimeout(wait); }
  await touch('touchEnd', []);
  await expect(page.getByTestId('note')).toContainText('Late Fee into the dark', { timeout: 2000 });
});

for (const [seed, x] of [[6, 250], [11, 140]] as const) test(`what a line at the top edge says is what is sent, though the map comes down under a still finger (seed ${seed})`, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const state = newGame('3a', seed);
  state.belt.seeker = null;
  await openMap(page, state);
  const touch = await touching(page), anvil = await spot(page, state, 0), top = await page.locator('.top').boundingBox();
  await page.touchscreen.tap(anvil.x, anvil.y);
  await expect(page.getByTestId('card')).toContainText('Anvil');
  await page.waitForTimeout(900);
  const from = await spot(page, state, 0, [0]), to = { x, y: (top?.height ?? 0) + 26 };
  await touch('touchStart', [{ id: 1, ...from }]);
  for (let n = 1; n <= 8; n += 1) await touch('touchMove', [{ id: 1, ...between(from, to, n / 8) }]);
  await page.waitForTimeout(500);
  // Read as the finger is lifted: on a slow machine the map may still be moving.
  await page.evaluate(() => { window.addEventListener('pointerup', () => { document.body.dataset['shown'] = document.querySelector<HTMLElement>('.play')?.dataset['target']; }, { capture: true, once: true }); });
  await touch('touchEnd', []);
  const shown = await page.evaluate(() => document.body.dataset['shown'] ?? null);
  const sent = await page.evaluate(() => {
    dispatchEvent(new Event('pagehide'));
    const { run } = JSON.parse(localStorage.getItem('fractured-alliance.profile.2') ?? '{}') as { run: GameState };
    return run.belt.journeys.map((trip) => String(trip.to));
  });
  expect(shown).not.toBeNull();
  expect(sent).toEqual([shown]);
});

for (const order of ['second', 'first'] as const) test(`a second finger does not leave the line behind, when the ${order} is lifted first`, async ({ page }) => {
  const state = newGame('3a', 6), dark = [...state.belt.map].filter(({ seen }) => !seen).sort((a, b) => b.y - a.y)[0]?.id ?? 0;
  await openMap(page, state);
  const touch = await touching(page), from = await spot(page, state, 0), to = await spot(page, state, dark), play = page.getByTestId('play');
  const first = (part: number): Finger => ({ id: 1, ...between(from, to, part) }), second = { id: 2, x: 60, y: 200 };
  await touch('touchStart', [first(0)]);
  await touch('touchMove', [first(0.5)]);
  await touch('touchStart', [first(0.5), second]);
  await touch('touchMove', [first(1), { ...second, x: 100 }]);
  await expect(play).toHaveAttribute('data-target', String(dark));
  // The points of a `touchEnd` are the ones that are lifted.
  if (order === 'second') {
    await touch('touchEnd', [{ ...second, x: 100 }]);
    await expect(play).toHaveAttribute('data-target', String(dark));
    await touch('touchEnd', [first(1)]);
  } else {
    await touch('touchEnd', [first(1)]);
    await expect(play).not.toHaveAttribute('data-target');
    await touch('touchMove', [{ ...second, x: 140 }]);
    await touch('touchEnd', [{ ...second, x: 140 }]);
  }
  await expect(page.getByTestId('note')).toContainText('Late Fee into the dark', { timeout: 2000 });
  await expect(play).not.toHaveAttribute('data-target');
});

test('the whole trade sheet fits a small phone under two rows of buttons, with Marlow lending', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const state = newGame('3a', 6);
  state.belt.seeker = null;
  while (state.tick < (HAULER.first - 1) * DAY + 30) step(state);
  state.credits = 80;
  await openMap(page, state);
  await page.getByRole('button', { name: 'Trade' }).tap();
  // The contracts to come have up to five views. They cannot be opened yet, so two more buttons stand in for theirs.
  await page.locator('.nav:not(.clock)').evaluate((nav: HTMLElement) => { for (const name of ['Fleet', 'Comms']) { const key = nav.lastElementChild?.cloneNode(true); if (key?.lastChild != null) { key.lastChild.textContent = name; nav.append(key); } } nav.style.gridTemplateColumns = 'repeat(5, 1fr)'; });
  for (const question of [/Borrow/, /Air tank/]) {
    await page.getByRole('button', { name: question }).tap();
    const [sheet, nav, note, top, trade] = await Promise.all(['.bottom', '.nav:not(.clock)', '.note', '.top', '.trade'].map((name) => page.locator(name).boundingBox()));
    expect((nav?.y ?? 0) + (nav?.height ?? 999)).toBeLessThanOrEqual(640);
    expect(sheet?.y ?? 0).toBeGreaterThanOrEqual((top?.y ?? 0) + (top?.height ?? 999) - 1);
    expect((trade?.y ?? 0)).toBeGreaterThanOrEqual((note?.y ?? 0) + (note?.height ?? 999));
    const small = await page.locator('.bottom button').evaluateAll((keys) => keys.filter((key) => key.checkVisibility() && key.getBoundingClientRect().height < 44).map((key) => key.textContent));
    expect(small).toEqual([]);
  }
});

for (const trouble of ['Raiders are after it', 'is full', 'Carrying'] as const) test(`the card of a freighter has room for everything on a small phone: ${trouble}`, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const state = newGame('3a', 6), to = violet(state), crates = { greyline: 3, ember: 3, verdite: 3, nightglass: 3 };
  // One of the longest names there are.
  state.belt.map = state.belt.map.map((rock) => (rock.id === to ? { ...rock, name: 'Old Tooth', seen: true } : rock));
  state.belt.mines = []; state.belt.seeker = null;
  state.rocks[0].people = 9; state.credits = 3000;
  apply(state, { type: 'settle', rock: 0, to });
  for (let n = 0; n < 12 * DAY; n += 1) step(state);
  apply(state, { type: 'freight', rock: to, to: 0, cargo: 'ore' });
  apply(state, { type: 'freight', rock: 0, to, cargo: 'water' });
  const [ore] = state.belt.routes;
  if (ore === undefined) throw new Error('No freighter');
  if (trouble === 'Raiders are after it') { state.belt.ambush = { route: ore.id, seen: state.tick, due: state.tick + 300, until: state.tick + 900 }; ore.held = true; }
  else if (trouble === 'is full') { ore.sold = true; ore.aboard = { rock: 0, crates }; }
  else { state.belt.journeys = [{ id: state.nextId, kind: 'freighter', side: 'us', from: to, to: 0, left: state.tick - 100, due: state.tick + 2000, load: { route: ore.id, crates, tank: null, struck: false } }]; state.nextId += 1; }
  await openMap(page, state);
  const rock = await spot(page, state, to);
  await page.touchscreen.tap(rock.x, rock.y);
  await page.getByTestId('freight').tap();
  const fits = async (): Promise<void> => {
    for (const part of await page.locator('.detail .words, .detail .go').all()) expect(await part.evaluate((box) => Math.max(box.scrollHeight - box.clientHeight, box.scrollWidth - box.clientWidth)), await part.textContent() ?? '').toBeLessThanOrEqual(0);
  };
  await expect(page.getByTestId('card')).toContainText(trouble);
  await fits();
  await expect(page.getByRole('button', { name: 'Add' })).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).tap();
  await expect(page.getByTestId('card')).toContainText('Water');
  await fits();
});

test('a rock can be picked with keys alone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const state = newGame('3a', 6);
  await openMap(page, state);
  const list = page.getByRole('navigation', { name: 'Rocks' }), dark = list.getByRole('button', { name: /^Dark rock/ }).first();
  await expect(list).toHaveCSS('opacity', '0');
  await dark.focus();
  await expect(list).toHaveCSS('opacity', '1');
  if (process.env['LOOK'] !== undefined) await page.screenshot({ path: process.env['LOOK'] });
  const above = await list.boundingBox(), top = await page.locator('.top').boundingBox();
  expect(above?.y ?? 0).toBeGreaterThan((top?.y ?? 0) + (top?.height ?? 999));
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('send')).toContainText('Send Late Fee');
});
