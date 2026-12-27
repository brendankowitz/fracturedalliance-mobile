/** Joins the pictures of `readme.shots.ts` into strips of three. One strip looks the same on every page and in every app, and is one thing to load. */
import { readFileSync } from 'node:fs';
import { test } from '@playwright/test';

const ROWS = {
  start: ['title', 'build', 'raid'], money: ['trade', 'money', 'plans'], story: ['flight', 'call', 'recording'], belt: ['map', 'second', 'find'],
  people: ['choice', 'neighbours', 'elder'], war: ['battle', 'aiming', 'barrage'], again: ['captain', 'round', 'postcard'], crisis: ['recall', 'tide', 'caretakers'],
  // Only for docs/story, which gives everything away.
  spoilers: ['court', 'joining', 'harbour'],
} as const;

test.use({ viewport: { width: 1290, height: 892 }, deviceScaleFactor: 1.25, isMobile: false, hasTouch: false });
for (const [name, shots] of Object.entries(ROWS)) test(name, async ({ page }) => {
  const pictures = shots.map((shot) => `<img src="data:image/png;base64,${readFileSync(`test-results/shots/${shot}.png`).toString('base64')}">`).join('');
  await page.setContent(`<style>body { margin: 0; padding: 24px; display: flex; gap: 36px; background: #0b0e16 } img { width: 390px; height: 844px; border-radius: 18px }</style>${pictures}`);
  await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode())));
  await page.screenshot({ path: `docs/screenshots/${name}.jpg`, type: 'jpeg', quality: 84 });
});
