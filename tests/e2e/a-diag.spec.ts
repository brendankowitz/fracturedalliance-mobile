/* eslint-disable */
// @ts-nocheck
import { test } from '@playwright/test';
/* Temporary: what blocks the page after the first tap, here and in the game that is live, in turn on one machine. It goes before the merge. */
const LIVE = 'https://brendankowitz.github.io/fracturedalliance-mobile/', HERE = process.env['DIAG_HERE'] ?? 'http://localhost:4173/';
const watch = () => {
  const ev = [], t0 = performance.now(), at = () => ((performance.now() - t0) / 1000).toFixed(2), say = (...a) => { ev.push(`${at()} ${a.join(' ')}`); };
  window.ev = ev;
  const wrap = (on, name, label, least) => { const real = on?.[name]; if (typeof real !== 'function') return; on[name] = function (...a) { const from = performance.now(); try { return real.apply(this, a); } finally { const took = performance.now() - from; if (took >= least) say('SYNC', label, Math.round(took)); } }; };
  const Real = window.AudioContext; window.AudioContext = class extends Real { constructor(...a) { const from = performance.now(); super(...a); say('SYNC new AudioContext', Math.round(performance.now() - from), this.state); this.addEventListener('statechange', () => { say('state', this.state); }); } };
  for (const n of ['resume', 'suspend', 'close']) wrap(Real.prototype, n, n, 0);
  for (const n of ['decodeAudioData', 'createBuffer', 'createGain', 'createBufferSource', 'createOscillator', 'createBiquadFilter', 'createDynamicsCompressor']) wrap(BaseAudioContext.prototype, n, n, 30);
  for (const p of [AudioNode.prototype, AudioScheduledSourceNode.prototype, AudioBufferSourceNode.prototype]) for (const n of ['connect', 'start', 'stop']) if (Object.hasOwn(p, n)) wrap(p, n, n, 30);
  wrap(window, 'fetch', 'fetch', 30);
  for (const P of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) if (P) for (const n of Object.getOwnPropertyNames(P.prototype)) { const d = Object.getOwnPropertyDescriptor(P.prototype, n); if (typeof d.value === 'function' && n !== 'constructor') wrap(P.prototype, n, `gl.${n}`, 60); }
  const raf = window.requestAnimationFrame; window.requestAnimationFrame = (cb) => raf.call(window, (t) => { const from = performance.now(); cb(t); const took = performance.now() - from; if (took > 150) say('FRAME', Math.round(took)); });
  const later = window.setTimeout; window.setTimeout = (cb, ...a) => later.call(window, typeof cb !== 'function' ? cb : (...b) => { const from = performance.now(); cb(...b); const took = performance.now() - from; if (took > 150) say('TIMER', Math.round(took)); }, ...a);
  let was = '', last = performance.now();
  document.addEventListener('DOMContentLoaded', () => { new MutationObserver(() => { const now = document.querySelector('.glassy') === null ? 'none' : `glassy deaf=${document.querySelector('.pick[inert]') !== null}`; if (now !== was) { was = now; say(now); } }).observe(document.body, { subtree: true, childList: true, attributes: true }); });
  for (const n of ['pointerdown', 'pointerup', 'click']) { let from = 0; window.addEventListener(n, () => { from = performance.now(); say(n); }, true); window.addEventListener(n, () => { const took = performance.now() - from; if (took > 50) say('HANDLED', n, Math.round(took)); }); }
  setInterval(() => { const n = performance.now(); if (n - last > 500) say('BLOCK', Math.round(n - last)); last = n; }, 50);
};
test('diag', async ({ playwright, browserName }) => {
  test.setTimeout(420_000);
  let n = 0;
  for (const [name, url, off] of [['live', LIVE], ['here', HERE], ['live', LIVE], ['here', HERE], ['nopack', HERE, 'pack'], ['live', LIVE], ['here', HERE], ['nopack', HERE, 'pack']]) {
    const browser = await playwright[browserName].launch();
    const tag = `DIAG ${++n} ${name}:`, context = await browser.newContext({ ...test.info().project.use, serviceWorkers: 'block' }), page = await context.newPage();
    try {
      if (off) await page.route(`**/*.${off}`, (route) => route.abort());
      await page.addInitScript(watch);
      await page.goto(`${url}?glass=sos`);
      const from = Date.now();
      await page.getByRole('button', { name: 'Ignore' }).tap();
      console.log(tag, 'tap took', Date.now() - from);
      await page.waitForTimeout(16000);
      console.log((await page.evaluate(() => window.ev)).map((line) => `${tag} ${line}`).join('\n'));
    } catch (e) { console.log(tag, 'FAILED', String(e).slice(0, 300)); }
    await browser.close();
  }
});
