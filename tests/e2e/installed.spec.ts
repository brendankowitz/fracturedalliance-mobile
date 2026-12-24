import { expect, test } from '@playwright/test';

/** What an iPhone does to a game on the home screen can only be seen on one. This is the arithmetic, with its numbers. */
test('from the home screen, the game asks for the strip that the phone keeps back, and in a browser it does not', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('start')).toBeVisible({ timeout: 30_000 });
  const height = (): Promise<number> => page.evaluate(() => document.querySelector('.fa')?.getBoundingClientRect().height ?? 0), window = await page.evaluate(() => innerHeight);
  expect(await height()).toBe(window);
  /** No browser here can be told that it is on a home screen, so the rule for it is made to hold everywhere. */
  const rule = await page.evaluate(() => {
    const inside = (rules: CSSRuleList): CSSRule[] => [...rules].flatMap((one) => 'cssRules' in one ? [one, ...inside(one.cssRules as CSSRuleList)] : [one]);
    const found = [...document.styleSheets].flatMap((sheet) => inside(sheet.cssRules)).find((one): one is CSSMediaRule => one instanceof CSSMediaRule && /display-mode: ?standalone/.test(one.media.mediaText));
    if (found === undefined) return '';
    found.media.mediaText = 'all';
    return found.cssText;
  });
  // Nothing is missing here, so nothing hangs below the edge.
  expect(await height()).toBe(window);
  // An iPhone 15 as it opens: 852 high, of which 793 are given, under a status bar of 59.
  const sum = (/--screen: ?([^;}]+)/.exec(rule)?.[1] ?? '').replace('100lvh', '852px').replace('100dvh', '793px').replace(/env\(safe-area-inset-top[^)]*\)/, '59px');
  expect(await page.evaluate((asked) => { document.documentElement.style.setProperty('--screen', asked); return document.querySelector('.fa')?.getBoundingClientRect().height; }, sum)).toBe(852);
});
