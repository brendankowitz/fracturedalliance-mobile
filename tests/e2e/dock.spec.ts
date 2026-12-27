import { expect, test, type Page } from '@playwright/test';
import { expectWhole } from './between';
import { touching } from './touching';

/** Opens the trial of the last contract, on a small phone. */
async function open(page: Page, trial: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(`/?join=dock${trial}`);
  return errors;
}
const tap = (page: Page, id: string): Promise<void> => page.getByTestId(id).first().tap({ timeout: 30_000 });

test('the gate, the evidence and the choice fit on a small phone, and the choice can wait', async ({ page }) => {
  test.slow();
  const errors = await open(page, '-gate');
  await tap(page, 'answer');
  await expectWhole(page);
  while (await page.getByTestId('next').isVisible()) await tap(page, 'next');
  while (await page.getByTestId('says').isVisible()) { await expectWhole(page); await tap(page, 'answer'); }
  await tap(page, 'way-force');
  await expectWhole(page);
  await tap(page, 'not-yet');
  await tap(page, 'gate');
  await expect(page.getByTestId('way-choice')).toBeVisible();
  expect(errors).toEqual([]);
});

test('on the way in a thumb swings the gun, and one button does the rest', async ({ page }) => {
  test.slow();
  const errors = await open(page, '');
  await tap(page, 'go-on');
  const hold = page.getByTestId('hold'), box = await hold.boundingBox();
  if (box === null) throw new Error('There is nothing to hold');
  await expectWhole(page);
  const touch = await touching(page), thumb = { id: 1, x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await touch('touchStart', [thumb]);
  await expect(hold).toHaveText('Holding back');
  await touch('touchEnd', []);
  await expect(hold).toHaveText('Hold to slow down');
  await expect(page.getByTestId('siren')).toBeVisible({ timeout: 90_000 });
  await expectWhole(page);
  await tap(page, 'siren');
  await expect(page.getByTestId('push')).toHaveText('Wait for the ferries');
  await expectWhole(page);
  expect(errors).toEqual([]);
});

for (const size of [{ width: 360, height: 640 }, { width: 390, height: 844 }]) {
  test(`at ${String(size.width)}x${String(size.height)} the way back to the gate covers nothing, on both rocks`, async ({ page }) => {
    test.slow();
    const errors = await open(page, '-gate');
    await page.setViewportSize(size);
    await tap(page, 'answer');
    while (await page.getByTestId('next').isVisible()) await tap(page, 'next');
    while (await page.getByTestId('says').isVisible()) await tap(page, 'answer');
    await tap(page, 'not-yet');
    const clear = async (): Promise<void> => {
      const gate = await page.getByTestId('gate').boundingBox(), panel = await page.locator('.metal.bottom').boundingBox(), others = await page.locator('.hop button, .hop h2').all();
      if (gate === null || panel === null) throw new Error('There is no way back');
      expect(others.length).toBeGreaterThan(1);
      for (const other of others) {
        // A name is as wide as its words, whatever room it has.
        const box = await other.evaluate((element) => { const words = document.createRange(); words.selectNodeContents(element); const { x, y, width, height } = (element.tagName === 'H2' ? words : element).getBoundingClientRect(); return { x, y, width, height }; });
        expect(box.y + box.height <= gate.y || gate.y + gate.height <= box.y || box.x + box.width <= gate.x || gate.x + gate.width <= box.x, (await other.textContent()) ?? '').toBe(true);
      }
      expect(gate.y + gate.height).toBeLessThanOrEqual(panel.y);
      expect(gate.height).toBeGreaterThanOrEqual(43.5);
    };
    await expect(page.getByTestId('gate')).toBeVisible();
    await clear();
    await page.locator('.hop button.ahead').tap();
    await expect(page.locator('.hop h2')).not.toHaveText('Anvil');
    await clear();
    expect(errors).toEqual([]);
  });
}
