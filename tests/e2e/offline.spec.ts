/** The game with its service worker, served from a folder as GitHub Pages does, by a server that can go away or bring out a new release. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test as base, type Page } from '@playwright/test';

const HOME = '/fracturedalliance-mobile/', TYPES: Readonly<Record<string, string>> = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
const sha = (text: string): string => `sha256-${createHash('sha256').update(text).digest('base64')}`;

interface Site { readonly url: string; readonly asked: string[]; down: boolean; release: number }
/** The built game. Its second release differs in its page, as every release does. */
function fileOf(site: Site, name: string): Buffer | string {
  const file = readFileSync(`dist/${name}`);
  if (site.release === 1 || (name !== 'index.html' && name !== 'sw.js')) return file;
  const page = readFileSync('dist/index.html', 'utf8'), next = page.replace('<body>', '<body data-release="2">');
  if (name === 'index.html') return next;
  return file.toString().replace(sha(page), sha(next)).replace(/version:"?|"version":"/, (found) => `${found}2`);
}
const test = base.extend<{ site: Site }>({
  site: async ({ browserName }, give) => {
    test.skip(browserName !== 'chromium', 'Only Chromium lets a test see its service workers');
    const site: Site = { url: '', asked: [], down: false, release: 1 };
    const server = createServer((request, response) => {
      const { pathname } = new URL(request.url ?? '/', 'http://site'), name = pathname.slice(HOME.length) || 'index.html';
      if (site.down) { request.socket.destroy(); return; }
      site.asked.push(name);
      try {
        const body = fileOf(site, name);
        response.writeHead(200, { 'content-type': TYPES[name.split('.').at(-1) ?? ''] ?? 'application/octet-stream', 'cache-control': 'max-age=600' }).end(body);
      } catch { response.writeHead(404).end(); }
    });
    await new Promise<void>((ready) => { server.listen(0, '127.0.0.1', ready); });
    await give(Object.assign(site, { url: `http://localhost:${(server.address() as AddressInfo).port}${HOME}` }));
    server.closeAllConnections();
    server.close();
  },
});
test.use({ serviceWorkers: 'allow' });
test.setTimeout(150_000);

const title = async (page: Page): Promise<void> => { await expect(page.getByTestId('start')).toBeVisible({ timeout: 60_000 }); };
/** Until this page is served by a worker that has everything. */
const kept = async (page: Page): Promise<void> => { await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated', null, { timeout: 60_000 }); };
const release = (page: Page): Promise<string | null> => page.locator('body').getAttribute('data-release');

test('after one visit the whole game starts and plays without a net', async ({ page, site, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(site.url);
  await title(page);
  await kept(page);
  await page.close();
  site.down = true;
  const again = await context.newPage();
  again.on('pageerror', (error) => errors.push(error.message));
  await again.goto(site.url);
  await title(again);
  await again.getByTestId('start').tap();
  await again.getByTestId('sign').tap();
  await again.getByTestId('skip').tap();
  await expect(again.getByRole('dialog')).toBeVisible();
  // A picture that nothing had shown before.
  expect(await again.evaluate(async () => (await fetch('icon-512.png')).status)).toBe(200);
  expect(errors).toEqual([]);
});

test('a visit cut short leaves the game as it was, and the next one fetches the rest', async ({ page, site, context }) => {
  await page.goto(site.url);
  await title(page);
  await expect.poll(async () => page.evaluate(async () => { const [name] = await caches.keys(); return name === undefined ? 0 : (await (await caches.open(name)).keys()).length; })).toBeGreaterThan(5);
  site.down = true;
  await expect(page.getByTestId('start')).toBeVisible();
  await page.close();
  site.down = false;
  const again = await context.newPage();
  await again.goto(site.url);
  await title(again);
  await kept(again);
});

test('a new version waits until the player taps, and keeps the save', async ({ page, site }) => {
  await page.goto(site.url);
  await title(page);
  await kept(page);
  await page.getByTestId('start').tap();
  await page.getByTestId('sign').tap();
  await page.getByTestId('skip').tap();
  const save = await page.evaluate(() => (JSON.parse(localStorage.getItem('fractured-alliance.profile.2') ?? '{}') as { seed: number }).seed);

  site.release = 2;
  site.asked.length = 0;
  await page.reload();
  await title(page);
  // The page and its files are still the first ones, while the second ones arrive.
  expect(await release(page)).toBeNull();
  const fresh = page.getByTestId('fresh');
  await expect(fresh).toBeVisible({ timeout: 60_000 });
  // Only what is new was fetched.
  expect(site.asked.filter((name) => name.startsWith('assets/'))).toEqual([]);
  await page.getByTestId('start').tap();
  await expect(page.getByTestId('fresh')).toHaveCount(0);
  await page.reload();
  await title(page);
  expect(await release(page)).toBeNull();

  await fresh.tap();
  await expect(page.locator('body')).toHaveAttribute('data-release', '2', { timeout: 60_000 });
  await title(page);
  await expect(page.getByTestId('fresh')).toHaveCount(0);
  await expect(page.getByTestId('start')).toHaveText('Carry on');
  expect(await page.evaluate(() => (JSON.parse(localStorage.getItem('fractured-alliance.profile.2') ?? '{}') as { seed: number }).seed)).toBe(save);
  await page.reload();
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).length)).toBe(1);
});

test('a new version takes over by itself once the game has been closed', async ({ page, site, context }) => {
  await page.goto(site.url);
  await title(page);
  await kept(page);
  site.release = 2;
  await page.reload();
  await expect(page.getByTestId('fresh')).toBeVisible({ timeout: 60_000 });
  await page.close();
  site.down = true;
  const again = await context.newPage();
  await expect(async () => { await again.goto(site.url); expect(await release(again)).toBe('2'); }).toPass();
  await title(again);
});

test('the link that starts afresh drops what was kept, and not the save', async ({ page, site }) => {
  await page.goto(site.url);
  await title(page);
  await kept(page);
  await page.evaluate(() => { localStorage.setItem('mark', 'kept'); });
  site.release = 2;
  await page.goto(`${site.url}?fresh`);
  await page.waitForURL(site.url);
  await title(page);
  expect(await release(page)).toBe('2');
  expect(await page.evaluate(() => localStorage.getItem('mark'))).toBe('kept');
});
