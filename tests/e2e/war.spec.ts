import { expect, test, type Page } from '@playwright/test';
import { BUILD_TICKS, DAY, HAULER, type Kind } from '../../src/game/content';
import type { ContractId } from '../../src/game/contracts';
import { launch } from '../../src/game/raid';
import { apply, step } from '../../src/game/step';
import { newBuilding, type GameState } from '../../src/game/state';
import { deal, newProfile, type Profile } from '../../src/progress/profile';
import { CONTRACT_STORY } from '../../src/story/contracts';
import { again, expectReach, expectWhole, KEY, start } from './between';
import { touching } from './touching';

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

test('a rival\'s rock looks the same after the phone took the graphics away for a moment', async ({ page }) => {
  test.slow();
  // The page may only be asked for its pixels if they are kept, and a lost context has to be asked for.
  await page.addInitScript(() => {
    const get = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext')?.value as (this: HTMLCanvasElement, kind: string, how?: object) => unknown;
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value(this: HTMLCanvasElement, kind: string, how?: object) { return get.call(this, kind, kind === 'webgl2' ? { ...how, preserveDrawingBuffer: true } : how); } });
  });
  const errors = await carryOn(page, '5b', loaded);
  await page.getByRole('button', { name: /^Missiles/ }).tap();
  await page.waitForTimeout(1500);
  /** Which share of the canvas is black in every colour. */
  const black = (): Promise<number> => page.evaluate(() => {
    const from = document.querySelector('canvas'), to = document.createElement('canvas');
    to.width = 195; to.height = 422;
    const pen = to.getContext('2d');
    if (from === null || pen === null) return 1;
    pen.drawImage(from, 0, 0, to.width, to.height);
    const { data } = pen.getImageData(0, 0, to.width, to.height);
    let count = 0;
    for (let n = 0; n < data.length; n += 4) if (Math.max(data[n] ?? 0, data[n + 1] ?? 0, data[n + 2] ?? 0) < 4) count += 1;
    return count / (to.width * to.height);
  });
  const before = await black();
  expect(before).toBeLessThan(0.9);
  await page.evaluate(async () => {
    const lose = document.querySelector('canvas')?.getContext('webgl2')?.getExtension('WEBGL_lose_context');
    lose?.loseContext();
    await new Promise((ready) => { setTimeout(ready, 400); });
    lose?.restoreContext();
  });
  await page.getByRole('button', { name: 'Carry on' }).tap();
  await page.waitForTimeout(700);
  expect(Math.abs(await black() - before)).toBeLessThan(0.004);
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

for (const size of [{ width: 390, height: 844 }, { width: 360, height: 640 }]) test.describe(`at ${size.width} by ${size.height}`, () => {
  test.use({ viewport: size });

  for (const [id, name, goal, button] of [['5a', 'Dry dock', /gunship/, 'Fleet'], ['5b', 'Answering fire', /Annex/, 'Comms']] as const) test(`from the end of contract 4 to ${name}: each step once, and each kept`, async ({ page }) => {
    test.slow();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const heard = [...CONTRACT_STORY['4'].opening, ...CONTRACT_STORY['4'].mid].map((call) => call.id);
    const profile: Profile = { ...newProfile(3), captain: 'smuggler', contract: '4', path: ['1', '2', '3a'], blueprints: ['salvage', 'veins', 'hold'], flown: true, heard: ['captain-marlow', 'captain-vex', 'captain-odo', 'captain-elder', ...heard] }, run = deal(profile);
    while (run.tick < (HAULER.first - 1) * DAY + 30) step(run);
    run.shipped = 316;
    run.rocks[0].stores.ember = 5;
    await start(page, { ...profile, run });
    await page.getByRole('button', { name: 'Trade', exact: true }).tap();
    await page.getByTestId('load-all').tap();
    await page.getByTestId('onward').tap();

    const blueprints = page.getByRole('region', { name: 'Choose a blueprint' }), choice = page.getByRole('region', { name: 'Choose the next contract' }), flight = page.getByTestId('flight'), marlow = page.getByRole('dialog', { name: /Marlow/ });
    await expect(blueprints).toBeVisible();
    await expectWhole(page);
    await again(page);
    await expect(blueprints).toBeVisible();
    await blueprints.locator('.option').first().tap();
    await page.getByTestId('keep').tap();

    await expect(choice).toBeVisible();
    await expectWhole(page);
    await again(page);
    await choice.getByRole('button', { name }).tap();
    await page.getByTestId('route').tap();

    await expect(flight).toContainText(name);
    await again(page);
    await expect(flight).toContainText(name);
    await page.getByTestId('skip').tap();
    await expect(marlow).toContainText(goal);
    await expectReach(page);
    await again(page);
    await expect(marlow).toContainText(goal);
    for (let n = 0; n < 2; n += 1) await page.getByTestId('answer').first().tap();
    await expect(marlow).toHaveCount(0);
    await page.getByRole('button', { name: button, exact: true }).tap();
    await expect(page.locator('.nav').last().locator('button')).toHaveCount(id === '5a' ? 5 : 4);
    expect(errors).toEqual([]);
  });

  test('Comms in a war: every word of it is there, and a truce says what it does and does not cover', async ({ page }) => {
    const errors = await carryOn(page, '5a', (run) => { run.credits = 900; run.relations.trust = { kryll: 3, hollum: 5, grund: 0 }; run.relations.offered = ['kryll', 'hollum', 'grund']; }), whole = async (where: string): Promise<void> => {
      expect(await page.locator(where).evaluateAll((all) => all.filter((on) => on.scrollHeight > on.clientHeight + 1 || on.scrollWidth > on.clientWidth + 1).map((on) => on.textContent))).toEqual([]);
    };
    await expect(page.locator('.nav').last().locator('button')).toHaveCount(5);
    await whole('.nav button');
    await page.getByRole('button', { name: 'Comms', exact: true }).tap();
    await expectReach(page);
    await whole('.rival .about, .rival .about p');
    await page.getByRole('button', { name: 'Open Magistrate Vex' }).tap({ position: { x: 60, y: 30 } });
    const sign = page.locator('.offers button').nth(1);
    await sign.tap();
    await page.waitForTimeout(700);
    await sign.tap();
    await expect(sign).toContainText('Truce signed');
    await page.getByRole('button', { name: /^Send an agent/ }).tap();
    await expectReach(page);
    await whole('.banner .about, .task');
    await page.getByRole('button', { name: 'Scan', exact: true }).tap();
    // The list for keys, which shows itself when it is reached.
    await page.locator('.rocks button', { hasText: /^(?!Dark|Anvil)/ }).first().evaluate((button: HTMLElement) => { button.click(); });
    await expect(page.getByTestId('card')).toContainText('keep the truce');
    await whole('.detail .words');
    expect(errors).toEqual([]);
  });

  test('winning contract 6 is where the charts end: the plate, a blueprint, and no flight again', async ({ page }) => {
    const id = '6', last: Profile = { ...newProfile(3), captain: 'smuggler', contract: id, path: ['1', '2', '3a', '4', '5b'], blueprints: ['salvage'], plates: [1, 2, 3, 4, 5], flown: true, heard: [...CONTRACT_STORY[id].opening, ...CONTRACT_STORY[id].mid].map((call) => call.id) }, end = deal(last);
    apply(end, { type: 'side', ally: 'grund' });
    end.relations.broken.push('hollum');
    await start(page, { ...last, run: end });
    await page.getByRole('button', { name: 'Go', exact: true }).tap();
    const onward = page.getByTestId('onward');
    await expect(onward).toHaveText('Keep the plate');
    await expect(page.getByText('Contract complete')).toBeVisible();
    // Whoever lost it has the last word.
    await expect(page.getByTestId('said')).toContainText('Uncle Odo');
    await expectWhole(page);
    await onward.tap();
    await expect(page.getByText('That is as far as the charts go')).toBeVisible();
    await expectWhole(page);
    // Whoever comes back can choose a blueprint and play it again, on a new rock that is there already.
    await page.reload();
    await expect(page.getByText(/^Contract 6: /)).toBeVisible();
    await page.getByTestId('start').tap();
    await page.getByRole('region', { name: 'Choose a blueprint' }).locator('.option').first().tap();
    await page.getByTestId('keep').tap();
    await expect(page.getByRole('dialog', { name: /The Elder/ })).toBeVisible();
    await expect(page.getByTestId('flight')).toHaveCount(0);
    const kept = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}') as Profile, KEY);
    expect([kept.contract, kept.path, kept.blueprints.length, kept.picks, kept.plates]).toEqual([id, ['1', '2', '3a', '4', '5b', id], 2, 0, [1, 2, 3, 4, 5, 6]]);
  });
});
