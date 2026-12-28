/** The recorded voices, in both kinds of browser: they come, they are sound, and they are heard. */
import { expect, test } from '@playwright/test';
import { broken } from './between';

test('a call with a voice fetches it, and it is heard', async ({ page }) => {
  const errors = broken(page), came: string[] = [];
  page.on('response', (response) => { const voice = /assets\/([\w-]+)-[\w-]{8}\.mp3$/.exec(response.url()); if (voice !== null && response.ok()) came.push(voice[1] ?? ''); });
  await page.addInitScript(() => {
    const heard: number[] = [];
    Object.assign(window, { heard });
    // eslint-disable-next-line @typescript-eslint/unbound-method -- it is called on the node it was called on
    AudioBufferSourceNode.prototype.start = new Proxy(AudioBufferSourceNode.prototype.start, {
      apply: (start, node: AudioBufferSourceNode, when: []) => { const long = node.buffer?.duration ?? 0; if (long > 1 && !node.loop) heard.push(long); Reflect.apply(start, node, when); },
    });
  });
  await page.goto('/?glass=3-sos');
  await page.getByRole('button', { name: 'Answer' }).tap();
  await expect(page.getByRole('dialog', { name: 'Call from SOS' })).toBeVisible();
  await expect.poll(() => came.length).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(() => (window as unknown as { heard: number[] }).heard.length)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
