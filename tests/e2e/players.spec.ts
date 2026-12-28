/** Players from before the new story, on a phone: with saves the released games wrote, and with a net that lets them down. */
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { Profile } from '../../src/progress/profile';
import { expectWhole, KEY, start } from './between';

const SAVES = JSON.parse(readFileSync('tests/saves/version-3.json', 'utf8')) as Record<string, Profile>, WORDS = /assets\/tale-[^/]+\.js/;
const save = (name: string): Profile => { const found = SAVES[name]; if (found === undefined) throw new Error(`No save ${name}`); return found; };
const kept = (page: Page): Promise<Profile> => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}') as Profile, KEY);
/** Everything asked of the net that is part of the new story. */
function asked(page: Page): readonly string[] { const all: string[] = []; page.on('request', (request) => { if (WORDS.test(request.url())) all.push(request.url()); }); return all; }
/** Puts a save on the phone, but only once. */
const keep = (page: Page, name: string): Promise<unknown> => page.addInitScript(([key, text]) => { if (localStorage.getItem(key) === null) localStorage.setItem(key, text); }, [KEY, JSON.stringify(save(name))] as const);
test('the title fetches nothing of the new story, and the first charter does', async ({ page }) => {
  const words = asked(page);
  await page.goto('/');
  await expect(page.getByTestId('start')).toBeVisible({ timeout: 30_000 });
  await page.getByTestId('start').tap();
  await expect(page.getByTestId('sign')).toBeVisible();
  expect(words).toEqual([]);
  await page.getByTestId('sign').tap();
  await expect(page.getByTestId('flight')).toBeVisible();
  expect(words).toHaveLength(1);
});

test('a charter under way goes on as it was, and is only ended when the new one can begin', async ({ page }) => {
  const words = asked(page), before = save('mid-4');
  await page.route(WORDS, (route) => route.abort());
  await start(page, before);
  // The captain's first call, in the old words.
  await expect(page.getByRole('dialog', { name: 'Call from Marlow' })).toBeVisible();
  expect(words).toEqual([]);
  await page.goto('/');
  await page.getByRole('button', { name: 'Charter' }).tap();
  await expect(page.getByText('ends the old one for good')).toBeVisible();
  await expectWhole(page);
  await page.getByTestId('sign').tap();
  await page.getByRole('button', { name: /^End the charter you are in/ }).tap();
  await expect(page.getByText('The story did not come')).toBeVisible();
  await expectWhole(page);
  const untouched = { version: 4, tale: null, charter: 1, contract: '4', plates: before.plates, run: { contract: '4' } };
  expect(await kept(page)).toMatchObject(untouched);
  // Without a net the page stays, however often it is asked.
  await page.evaluate(() => { document.body.dataset['same'] = 'page'; });
  await page.route('/', (route) => route.abort());
  for (let n = 0; n < 2; n += 1) {
    await page.getByTestId('words-again').tap();
    await expect(page.getByText('The story did not come')).toBeVisible();
    await expect(page.getByTestId('words-again')).toBeEnabled();
  }
  await expect(page.locator('body[data-same]')).toBeVisible();
  expect(await kept(page)).toMatchObject(untouched);
  await page.unroute('/');
  await page.unroute(WORDS);
  // One press is enough. Some browsers never ask again for a file that failed, so there the page starts afresh, and the captains are up again.
  await page.getByTestId('words-again').tap();
  const flight = page.getByTestId('flight'), sign = page.getByTestId('sign');
  await expect(flight.or(sign)).toBeVisible({ timeout: 30_000 });
  if (await sign.isVisible()) {
    expect(await kept(page)).toMatchObject(untouched);
    await sign.tap();
    await page.getByRole('button', { name: /^End the charter you are in/ }).tap();
  }
  await expect(flight).toBeVisible();
  expect(await kept(page)).toMatchObject({ charter: 2, contract: '1', plates: before.plates, tale: { kept: [] } });
});

test('a slow net has a word for whoever waits, and a way back', async ({ page }) => {
  let come = (): void => undefined;
  const slow = new Promise<void>((done) => { come = done; });
  await page.route(WORDS, async (route) => { await slow; await route.continue(); });
  await keep(page, 'ended-tell');
  await page.goto('/');
  await page.getByRole('button', { name: 'Charter' }).tap();
  await page.getByTestId('sign').tap();
  await expect(page.getByText('Fetching the story')).toBeVisible();
  await page.getByRole('button', { name: 'Title' }).tap();
  await expect(page.getByTestId('start')).toHaveText('See it again');
  come();
  await page.getByRole('button', { name: 'Charter' }).tap();
  await page.getByRole('button', { name: /^Start at contract 3/ }).tap();
  // Two blueprints come first.
  await expect.poll(async () => (await kept(page)).charter).toBe(2);
  expect(await kept(page)).toMatchObject({ contract: '2', path: ['1', '2'], tale: { kept: [1, 2] }, endings: save('ended-tell').endings });
});

test('what the old story found out is in the archive as old talk', async ({ page }) => {
  await keep(page, 'ended-tell');
  await page.goto('/');
  await page.getByRole('button', { name: 'Charter' }).tap();
  await page.getByTestId('sign').tap();
  await expect(page.getByTestId('flight')).toBeVisible();
  await page.goto('/');
  await page.getByRole('button', { name: 'Archive' }).tap();
  await page.getByRole('button', { name: 'Old talk' }).tap();
  await expect(page.getByText('What people used to say.')).toBeVisible();
});
