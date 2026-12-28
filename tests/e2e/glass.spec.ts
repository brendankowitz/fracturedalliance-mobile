import { expect, test, type Page } from '@playwright/test';
import { CONTRACT_3A } from '../../src/story/tale/contract-3a';
import { CONTRACT_3B } from '../../src/story/tale/contract-3b';
import { CONTRACT_4, ODO_ON_DEMANDS } from '../../src/story/tale/contract-4';
import { CONTRACT_5A } from '../../src/story/tale/contract-5a';
import { CONTRACT_5B } from '../../src/story/tale/contract-5b';
import { CONTRACT_6 } from '../../src/story/tale/contract-6';
import { CONTRACT_7 } from '../../src/story/tale/contract-7';
import type { TaleCall } from '../../src/story/tale/types';

const CALLERS = ['vex', 'odo', 'hiding', 'elder', 'wren', 'marlow', 'advisor', 'crew', 'news', 'sos', 'recording', 'somebody', 'demand', 'find'];
/** Those that wait for somebody to answer. */
const RINGS = ['sos', 'somebody'];
async function call(page: Page, who: string): Promise<void> {
  await page.goto(`/?glass=${who}`);
  if (RINGS.includes(who)) await page.getByRole('button', { name: 'Answer' }).tap();
  await expect(page.locator('.glassy.open')).toBeVisible({ timeout: 20_000 });
}

for (const size of [{ width: 390, height: 844 }, { width: 360, height: 640 }]) {
  test(`at ${size.width} by ${size.height} everybody fits on the glass, and every reply under it`, async ({ page }) => {
    test.slow();
    await page.setViewportSize(size);
    for (const who of CALLERS) {
      await call(page, who);
      expect(await page.locator('.glassy').evaluate((over) => {
        const boxes = [...over.querySelectorAll('.pane, .brass, .speech, .go')].map((piece) => piece.getBoundingClientRect()), names = [...over.querySelectorAll('.plaque h2, .status')].map((name) => name.scrollWidth - name.clientWidth);
        return [over.scrollHeight - over.clientHeight, boxes.every(({ top, left, right, bottom }) => top >= 0 && left >= 0 && right <= innerWidth && bottom <= innerHeight), [...over.querySelectorAll('.go')].every((button) => button.getBoundingClientRect().height >= 44), Math.max(0, ...names)];
      }), who).toEqual([0, true, true, 0]);
    }
  });
}
/** Every call in contracts 3 to 7 of the new story, and every demand under Comms. */
const WRITTEN: readonly Pick<TaleCall, 'id' | 'odo' | 'rings' | 'replies'>[] = [...new Map([CONTRACT_3A, CONTRACT_3B, CONTRACT_4, CONTRACT_5A, CONTRACT_5B, CONTRACT_6, CONTRACT_7].flatMap(({ opening, mid }) => [...opening, ...mid]).map((call) => [call.id, call])).values(), ...Object.entries(ODO_ON_DEMANDS).map(([id, odo]) => ({ id, odo, replies: [] }))];
const PARTS = 8;
for (let part = 0; part < PARTS; part += 1) test(`at 360 by 640 every written call fits, with what Odo thinks of it and what is said to each answer: ${part + 1} of ${PARTS}`, async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 360, height: 640 });
  const small: string[] = [], over = page.locator('.glassy.open');
  const look = async (id: string): Promise<void> => {
    if (await over.evaluate((all) => all.scrollHeight > all.clientHeight || [...all.querySelectorAll('.pane, .speech, .go')].some((piece) => { const { top, bottom } = piece.getBoundingClientRect(); return top < 0 || bottom > innerHeight; }))) small.push(id);
  };
  for (const { id, rings, odo, replies } of WRITTEN.filter((_, n) => n % PARTS === part)) {
    const open = async (): Promise<void> => {
      await page.goto(`/?glass=${id}`);
      if (rings === true) await page.getByRole('button', { name: 'Answer' }).tap();
      await expect(over, id).toBeVisible({ timeout: 20_000 });
    };
    await open();
    if (odo !== undefined) await expect(page.locator('.aside'), id).toContainText(odo);
    await look(id);
    for (const [n, { text, effects, after = [] }] of replies.entries()) {
      if (after.length === 0) continue;
      // Each answer is given to a call that has only just come.
      if (n > 0) await open();
      await over.getByRole('button', { name: text }).tap();
      // What costs something asks first, and takes a second tap that comes at once for a slip.
      if (effects?.some((effect) => 'crates' in effect || 'credits' in effect) === true) { await look(`${id}, ${text}, really`); await page.waitForTimeout(400); await over.getByRole('button', { name: `Really? ${text}` }).tap(); }
      for (const [at, { lines: [first = ''] }] of after.entries()) {
        // The pane goes up again for whoever takes over the line.
        await expect(over.locator('.speech'), id).toContainText(first.slice(0, 20), { timeout: 20_000 });
        await look(`${id}, ${text}, page ${at + 1}`);
        if (at + 1 < after.length) await over.getByRole('button', { name: 'Go on' }).tap();
      }
    }
  }
  expect(small).toEqual([]);
});
test('an ordinary call needs no tap but the reply', async ({ page }) => {
  await call(page, 'odo');
  await page.getByRole('button', { name: 'You are very kind' }).tap();
  await expect(page.locator('.glassy')).toHaveCount(0);
});
test('an ignored call rings again', async ({ page }) => {
  await page.goto('/?glass=sos');
  const ignore = page.getByRole('button', { name: 'Ignore' });
  await expect(ignore).toBeVisible();
  // It is gone for three seconds, and a machine without a graphics chip can take as long to draw what was behind it. So the page itself writes down what it sees.
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    new MutationObserver(() => {
      const now = document.querySelector('.glassy') === null ? 'gone' : document.querySelector('.glassy.ringing') === null ? 'open' : 'rings';
      if (now !== (seen.at(-1) ?? 'rings')) seen.push(now);
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  });
  await ignore.tap();
  await expect.poll(() => page.evaluate(() => (window as unknown as { seen: string[] }).seen), { timeout: 20_000 }).toEqual(['gone', 'rings']);
  await expect(page.locator('.glassy.ringing')).toBeVisible();
});
test('nothing on the glass moves for whoever asked for less movement', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const who of ['sos', 'marlow', 'recording']) {
    await call(page, who);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => document.getAnimations().filter((one) => one.playState === 'running').length), who).toBe(0);
  }
});
test('looking at a call touches nothing that is saved', async ({ page }) => {
  await call(page, 'wren');
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});
