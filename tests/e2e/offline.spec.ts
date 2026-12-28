/** The game with its service worker, served from a folder as GitHub Pages does, by a server that can go away or bring out a new release. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test as base, type Page } from '@playwright/test';
import { skipOpening } from './between';

const HOME = '/fracturedalliance-mobile/', TYPES: Readonly<Record<string, string>> = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
const sha = (text: string): string => `sha256-${createHash('sha256').update(text).digest('base64')}`;

/** What is served: the game as built, or with something added to its page. */
const RELEASES = {
  first: '',
  second: '<body data-release="second">',
  /** Breaks while the interface is drawn. */
  breaking: '<body data-release="breaking"><script>Number.parseInt = null</script>',
  worse: '<body data-release="worse"><script>Number.parseInt = null</script>',
  /** Never gets its picture up. */
  blind: '<body data-release="blind"><script>HTMLCanvasElement.prototype.getContext = () => null</script>',
  /** Breaks before there is an interface. */
  dead: '<body data-release="dead"><script>matchMedia = null</script>',
} as const;
type Release = keyof typeof RELEASES;
interface Site { readonly url: string; readonly asked: string[]; down: boolean; release: Release }
function fileOf(site: Site, name: string): Buffer | string {
  const file = readFileSync(`dist/${name}`);
  if (site.release === 'first' || (name !== 'index.html' && name !== 'sw.js')) return file;
  const page = readFileSync('dist/index.html', 'utf8'), version = /name="release" content="(\w+)"/.exec(page)?.[1] ?? '';
  const next = page.replace('<body>', RELEASES[site.release]).replace(version, version + site.release);
  return name === 'index.html' ? next : file.toString().replace(sha(page), sha(next)).replace(version, version + site.release);
}
const test = base.extend<{ site: Site }>({
  site: async ({ browserName }, give) => {
    test.skip(browserName !== 'chromium', 'Only Chromium lets a test see its service workers');
    const site: Site = { url: '', asked: [], down: false, release: 'first' };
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
/** One tap brings the new release, also when the old worker does not let go, as it often does under these tests. */
const takeOver = async (page: Page, to: Release): Promise<void> => {
  await page.getByTestId('fresh').tap({ timeout: 60_000 });
  await expect(page.locator('body')).toHaveAttribute('data-release', to, { timeout: 60_000 });
};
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
  await skipOpening(again);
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
  await skipOpening(page);
  await page.getByTestId('skip').tap();
  const save = await page.evaluate(() => (JSON.parse(localStorage.getItem('fractured-alliance.profile.2') ?? '{}') as { seed: number }).seed);

  site.release = 'second';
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

  await takeOver(page, 'second');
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
  site.release = 'second';
  await page.reload();
  await expect(page.getByTestId('fresh')).toBeVisible({ timeout: 60_000 });
  await page.close();
  site.down = true;
  // Chromium takes a moment to see that the page is gone. A page that is open on the old release keeps it, so each try has a page of its own.
  await expect(async () => {
    const again = await context.newPage();
    try {
      await again.goto(site.url);
      expect(await release(again)).toBe('second');
      await title(again);
    } finally { await again.close(); }
  }).toPass();
});

for (const [broken, says] of [['breaking', 'Something broke'], ['blind', 'The game could not start'], ['dead', 'Could not load.']] as const) {
  test(`"Try again" gets away from a release that is ${broken}, and keeps the save`, async ({ page, site }) => {
    await page.goto(site.url);
    await title(page);
    await kept(page);
    await page.evaluate(() => { localStorage.setItem('mark', 'kept'); });
    site.release = broken;
    await page.reload();
    await takeOver(page, broken);
    await expect(page.getByText(says)).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText('Clear the save')).toHaveCount(0);

    // Without a net the kept game stays, broken or not: there is nothing to put in its place.
    site.down = true;
    await page.getByRole('button', { name: 'Try again' }).tap();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeEnabled({ timeout: 60_000 });
    await expect(page.getByText(says)).toBeVisible();
    await expect(page.getByText('Clear the save')).toHaveCount(0);

    site.down = false;
    site.release = 'second';
    await expect(async () => {
      // The page goes under the finger while it taps.
      await page.getByRole('button', { name: 'Try again' }).tap({ timeout: 2000 }).catch(() => undefined);
      expect(await release(page)).toBe('second');
    }).toPass();
    await title(page);
    expect(await page.evaluate(() => localStorage.getItem('mark'))).toBe('kept');
    await kept(page);
  });
}

test('the save is only blamed once the newest release has broken too, and not for what broke before', async ({ page, site }) => {
  const clear = page.getByText('Clear the save'), again = page.getByRole('button', { name: 'Try again' });
  await page.goto(site.url);
  await title(page);
  await kept(page);
  site.release = 'breaking';
  await page.reload();
  await takeOver(page, 'breaking');
  await expect(again).toBeVisible({ timeout: 60_000 });
  site.release = 'second';
  await again.tap();
  await title(page);
  await kept(page);

  site.release = 'worse';
  await page.reload();
  await takeOver(page, 'worse');
  await expect(again).toBeVisible({ timeout: 60_000 });
  expect(await release(page)).toBe('worse');
  await expect(clear).toHaveCount(0);
  await again.tap();
  await expect(clear).toBeVisible({ timeout: 60_000 });
});

test('going back to an earlier release finds all its files, also after two windows', async ({ page, site, context }) => {
  await page.goto(site.url);
  await title(page);
  await kept(page);
  const other = await context.newPage();
  await other.goto(site.url);
  site.release = 'second';
  await page.reload();
  await takeOver(page, 'second');
  await title(page);
  site.release = 'first';
  await page.reload();
  await expect(page.getByTestId('fresh')).toBeVisible({ timeout: 60_000 });
  await other.close();
  await page.reload();
  await title(page);
  const sizes = (): Promise<number[]> => page.evaluate(async () => Promise.all((await caches.keys()).map(async (name) => (await (await caches.open(name)).keys()).length)));
  await page.waitForTimeout(1000);
  const [first, second] = await sizes();
  expect(first).toBeGreaterThan(5);
  expect(first).toBe(second);
});

test('what was dropped is fetched again at once, also while another window holds on to the old worker', async ({ page, site, context }) => {
  await page.goto(site.url);
  await title(page);
  await kept(page);
  const other = await context.newPage();
  await other.goto(site.url);
  await title(other);
  await page.goto(`${site.url}?fresh`);
  await title(page);
  const whole = async (): Promise<number> => page.evaluate(async () => { let most = 0; for (const name of await caches.keys()) most = Math.max(most, (await (await caches.open(name)).keys()).length); return most; });
  const all = readFileSync('dist/sw.js', 'utf8').match(/sha256-/g)?.length ?? 0;
  expect(all).toBeGreaterThan(20);
  await expect.poll(whole, { timeout: 60_000 }).toBeGreaterThanOrEqual(all);
  await other.close();
  site.down = true;
  await page.goto('about:blank');
  await page.goto(site.url);
  await title(page);
});

test('the link that starts afresh drops what was kept, and not the save', async ({ page, site }) => {
  await page.goto(site.url);
  await title(page);
  await kept(page);
  await page.evaluate(() => { localStorage.setItem('mark', 'kept'); });
  site.release = 'second';
  await page.goto(`${site.url}?fresh`);
  await page.waitForURL(site.url);
  await title(page);
  expect(await release(page)).toBe('second');
  expect(await page.evaluate(() => localStorage.getItem('mark'))).toBe('kept');
});
