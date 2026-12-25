import { expect, test, type Page } from '@playwright/test';
import { DAY } from '../../src/game/content';
import { courtRock } from '../../src/game/court';
import { lieBeside } from '../../src/game/move';
import type { GameState } from '../../src/game/state';
import { apply } from '../../src/game/step';
import { newProfile, type Profile } from '../../src/progress/profile';
import { ENDINGS, type EndingId } from '../../src/story/endings';
import { ready } from '../balance/courthouse';
import { again, expectWhole, KEY, start } from './between';

const MET = ['captain-marlow', 'captain-vex', 'captain-odo', 'captain-elder', '7-hello', '7-vex', '7-crew', '7-helion', '7-late', '7-steps'];
async function open(page: Page, run: GameState | null, more: Partial<Profile> = {}): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await start(page, { ...newProfile(3), truth: 'clerk', captain: 'smuggler', contract: '7', path: ['1', '2', '3a', '4', '5b', '6'], plates: [1, 2, 3, 4, 5, 6], flown: true, named: 'nobody', heard: MET, run, ...more });
  return errors;
}
const door = (): GameState => { const state = ready(3); lieBeside(state, courtRock(state)?.id ?? -1); Object.assign(state.court, { phase: 'door', since: state.tick }); return state; };
/** An ending that was chosen a while ago, and is nearly over. */
function nearly(how: EndingId): GameState {
  const state = door();
  apply(state, { type: 'finish', how });
  if (how === 'ram' && state.burn.run !== null) state.burn.run.far = 60;
  if (how === 'tell') state.court.since = state.tick - 20 * DAY + 60;
  if (how === 'sell') lieBeside(state, state.court.buyer ?? -1);
  state.raid.coming = [];
  return state;
}
/** A second page opens while the first one draws, which is slow without a graphics chip. */
const OPENING = { timeout: 60_000 };
/** Taps through everything that is said, for as long as anything is. */
async function hearOut(page: Page): Promise<void> {
  const next = page.getByTestId('next'), end = page.getByTestId('the-end');
  await next.waitFor({ timeout: 60_000 });
  while (!await end.isVisible()) { await expectWhole(page); await next.tap(); }
}

for (const size of [{ width: 390, height: 844 }, { width: 360, height: 640 }]) test.describe(`Tribunal at ${size.width} by ${size.height}`, () => {
  test.use({ viewport: size });

  test('somebody is named with the plates on the table, and only with a second tap', async ({ page }) => {
    const errors = await open(page, null, { named: null, heard: [...MET, 'clerk-tell-1'] }), say = page.getByTestId('accuse');
    await page.getByTestId('next').tap();
    await page.getByTestId('next').tap();
    await expectWhole(page);
    await page.getByRole('button', { name: 'Odd things' }).tap();
    await expect(page.getByText('Now read page two.')).toBeVisible();
    await page.getByTestId('to-names').tap();
    await expect(say).toBeDisabled();
    await page.getByTestId('name-clerk').tap();
    await say.tap();
    await expect(say).toContainText('Really');
    await again(page);
    // Nothing was said yet, so the table is still laid.
    await expect(page.getByTestId('opening')).toBeVisible();
    await page.getByTestId('next').tap();
    await page.getByTestId('next').tap();
    await page.getByTestId('to-names').tap();
    await page.getByTestId('name-clerk').tap();
    await say.tap();
    await page.waitForTimeout(500);
    await say.tap();
    await expect(page.getByRole('heading', { name: 'You are right' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('the choice at the door can wait, and can be taken back until it is confirmed', async ({ page }) => {
    const errors = await open(page, door()), next = page.getByTestId('next'), ways = page.getByTestId('way-tell');
    while (!await ways.isVisible()) await next.tap();
    await expect(page.getByTestId('decide')).toBeDisabled();
    await page.getByTestId('not-yet').tap();
    await expect(ways).toHaveCount(0);
    await page.getByRole('button', { name: /Down to the record/ }).tap();
    await ways.tap();
    await expectWhole(page);
    await page.getByTestId('decide').tap();
    await page.getByRole('button', { name: 'No, wait' }).tap();
    await expect(ways).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('with no engine left the rock can still be flown into it', async ({ page }) => {
    const state = door();
    state.rocks[0].buildings = state.rocks[0].buildings.filter(({ kind }) => kind !== 'engine');
    const errors = await open(page, state), next = page.getByTestId('next'), way = page.getByTestId('way-ram');
    while (!await way.isVisible()) await next.tap();
    await expect(way).toContainText('No engine runs');
    await way.tap();
    await expectWhole(page);
    await page.getByTestId('decide').tap();
    await expect(page.getByRole('button', { name: 'No, wait' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  for (const how of ['ram', 'tell', 'sell'] as const) test(`${how}: goes on to the last words, and from there to a new charter`, async ({ page }) => {
    test.slow();
    const errors = await open(page, nearly(how)), go = page.getByRole('button', { name: /^(Go|Carry on)$/ });
    await go.first().tap();
    await hearOut(page);
    await expect(page.getByTestId('the-end')).toContainText(ENDINGS[how].last);
    await expectWhole(page);
    await again(page);
    // Whoever leaves before the light is out finds it all again.
    await hearOut(page);
    if (how === 'ram') await page.getByRole('textbox').fill('Teapot');
    await page.getByTestId('new-charter').tap();
    await expect(page.getByTestId('the-end')).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId('start')).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test('another tab hears at once how it ended, and a round of the open belt there takes nothing back', async ({ page, context }) => {
  test.slow();
  const errors = await open(page, nearly('tell')), other = await context.newPage();
  await other.goto('/');
  await expect(other.getByTestId('start')).toHaveText('Carry on', OPENING);
  await page.bringToFront();
  await page.getByRole('button', { name: /^(Go|Carry on)$/ }).first().tap();
  await hearOut(page);
  await other.bringToFront();
  await expect(other.getByTestId('start')).toHaveText('See it again');
  await other.getByRole('button', { name: 'Open belt' }).tap();
  await other.getByTestId('belt-start').tap();
  await expect(other.getByTestId('hauler')).toBeVisible();
  await page.bringToFront();
  await again(page);
  await hearOut(page);
  expect(errors).toEqual([]);
});

test('a tab that only shows its title loses nothing that is played in another one', async ({ page, context }) => {
  test.slow();
  const errors = await open(page, null), other = await context.newPage(), day = async (): Promise<number | undefined> => (JSON.parse(await page.evaluate((key) => localStorage.getItem(key) ?? '{}', KEY)) as Profile).run?.tick;
  await expect(page.getByTestId('day')).toBeVisible();
  await other.goto('/');
  await expect(other.getByTestId('start')).toHaveText('Carry on', OPENING);
  await page.bringToFront();
  await page.getByRole('button', { name: /^Fast$/ }).tap();
  await expect.poll(day, { timeout: 60_000 }).toBeGreaterThanOrEqual(DAY);
  await page.getByRole('button', { name: 'Menu' }).tap();
  const kept = await day();
  await other.bringToFront();
  await other.reload();
  await expect(other.getByTestId('start')).toHaveText('Carry on', OPENING);
  expect(await day()).toBeGreaterThanOrEqual(kept ?? Infinity);
  expect(errors).toEqual([]);
});
