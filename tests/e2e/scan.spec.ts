import { expect, test, type Page } from '@playwright/test';
import { DAY } from '../../src/game/content';
import { newGame } from '../../src/game/newGame';
import type { GameState } from '../../src/game/state';
import { FINDS } from '../../src/story/finds';
import { apply, step } from '../../src/game/step';
import { newProfile } from '../../src/progress/profile';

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
/** Where a rock is on the screen, as BeltMap works it out. */
async function spot(page: Page, state: GameState, id: number): Promise<{ x: number; y: number }> {
  const [board, top, bottom] = await Promise.all([page.getByTestId('board').boundingBox(), page.locator('.top').boundingBox(), page.locator('.footprint').boundingBox()]), rock = state.belt.map.find((other) => other.id === id);
  if (board === null || top === null || bottom === null || rock === undefined) throw new Error('The map is not on the screen');
  return { x: board.x + 38 + (rock.x / 100) * (board.width - 76), y: top.height + 40 + (rock.y / 140) * Math.max(120, board.height - top.height - bottom.height - 86) };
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
