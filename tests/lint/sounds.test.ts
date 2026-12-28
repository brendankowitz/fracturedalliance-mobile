/** The noises that tools/sounds/pack.py has packed. What they sound like is measured by tools/sounds/check.py. */
import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { CueName } from '../../src/app/audio/cues';
import { unpack } from '../../src/app/audio/sounds';
import { RECIPES } from '../../src/app/audio/synth';

const file = readFileSync('design/sounds/effects.pack'), takes = unpack(new Uint8Array(file).buffer), names = Object.keys(RECIPES) as CueName[];

it('holds something for every cue, and for nothing else', () => { expect([...new Set(takes.map(({ name }) => name))].sort()).toEqual([...names].sort()); });
it('what is heard most is never quite the same', () => {
  for (const cue of ['tap', 'dig', 'gun', 'zap', 'boom', 'sell', 'place', 'wreck', 'impact']) expect(takes.filter(({ name }) => name === cue).length, cue).toBeGreaterThanOrEqual(3);
});
it('is no more than 1.2 MB', () => { expect(file.length).toBeLessThan(1_200_000); });
it('is an mp3 wherever it says so, from the first byte to the last', () => {
  const bytes = takes.reduce((sum, take) => sum + take.file.byteLength, 0);
  expect(bytes + 8 + file.readUInt32LE(4)).toBe(file.length);
  // Eleven bits that begin every frame, or the letters before a title.
  for (const { name, file: take } of takes) { const [a = 0, b = 0] = new Uint8Array(take); expect((a === 0xff && b >= 0xe0) || (a === 0x49 && b === 0x44), name).toBe(true); }
});
it('is the only file of them that is kept', () => { expect(readdirSync('design/sounds').filter((name) => name !== 'rendered')).toEqual(['effects.pack']); });
