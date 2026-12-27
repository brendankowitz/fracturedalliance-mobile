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
