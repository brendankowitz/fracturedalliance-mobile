/* eslint-disable */
// @ts-nocheck
import { test } from '@playwright/test';
/* Temporary: what the first tap costs in each engine, with and without the sounds. It goes before the merge. */
for (const [name, off] of [['all', []], ['no music', ['mp3']], ['no noises', ['pack']], ['neither', ['mp3', 'pack']]] as const) test(`diag ${name}`, async ({ page }) => {
  for (const end of off) await page.route(`**/*.${end}`, (route) => route.abort());
  await page.addInitScript(() => {
    const ev: string[] = [], t0 = performance.now(), say = (...a: unknown[]): void => { ev.push(`${((performance.now() - t0) / 1000).toFixed(2)} ${a.join(' ')}`); };
    Object.assign(window, { ev });
    let was = '', last = performance.now();
    document.addEventListener('DOMContentLoaded', () => { new MutationObserver(() => { const now = document.querySelector('.glassy') === null ? 'none' : `glassy ${String(document.querySelector('.pick[inert]') !== null)}`; if (now !== was) { was = now; say(now); } }).observe(document.body, { subtree: true, childList: true, attributes: true }); });
    for (const n of ['pointerdown', 'pointerup', 'click']) window.addEventListener(n, () => { say(n); }, true);
    setInterval(() => { const n = performance.now(); if (n - last > 300) say('BLOCK', Math.round(n - last)); last = n; }, 50);
    const real = BaseAudioContext.prototype.decodeAudioData; let k = 0;
    BaseAudioContext.prototype.decodeAudioData = async function (file: ArrayBuffer) { const at = performance.now(), size = file.byteLength; const it = real.call(this, file), sync = performance.now() - at; const got = await it; k += 1; if (k < 6 || size > 1e5 || k % 20 === 0) say('decoded', k, size, 'sync', Math.round(sync), 'all', Math.round(performance.now() - at)); return got; } as never;
  });
  await page.goto('/?glass=sos');
  const at = Date.now();
  await page.getByRole('button', { name: 'Ignore' }).tap();
  console.log(`DIAG ${name}: tap took ${String(Date.now() - at)}`);
  await page.waitForTimeout(9000);
  console.log((await page.evaluate(() => (window as unknown as { ev: string[] }).ev)).map((line) => `DIAG ${name}: ${line}`).join('\n'));
});
