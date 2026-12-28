import { existsSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { spokenIn } from '../../src/app/audio/speech';
import { CAPTAINS } from '../../src/story/captains';
import * as contract1 from '../../src/story/tale/contract-1';
import * as contract2 from '../../src/story/tale/contract-2';
import * as contract3 from '../../src/story/tale/contract-3';
import * as contract6 from '../../src/story/tale/contract-6';
import * as contract7 from '../../src/story/tale/contract-7';
import { COURT } from '../../src/story/tale/court';
import { TALE_ENDINGS } from '../../src/story/tale/endings';
import { RECORDINGS } from '../../src/story/tale/recordings';
import { RESCUE_LINES } from '../../src/story/tale/rescue';

/** Bytes in a second at 64 kbit/s, with some room for what else is in a file. */
const SECOND = 8000 * 1.15;
/** Every line that has a lasting name, wherever it is in the words. */
function named(thing: unknown, found: Map<string, string>): Map<string, string> {
  if (typeof thing !== 'object' || thing === null) return found;
  const { voiced, lines, id, voice, text } = thing as Record<string, unknown>;
  if (Array.isArray(voiced) && Array.isArray(lines)) voiced.forEach((each, n) => { found.set(String(each), String(lines[n])); });
  if (typeof id === 'string' && voice !== undefined && typeof text === 'string') found.set(id, text);
  for (const each of Object.values(thing)) named(each, found);
  return found;
}
const LINES = named([contract1, contract2, contract3, contract6, contract7, COURT, TALE_ENDINGS, RECORDINGS], new Map([...Object.entries(RESCUE_LINES), ...Object.entries(CAPTAINS).flatMap(([captain, { says, hello }]): [string, string][] => [[`pick-${captain}`, says], ...hello.marlow.map((line, n): [string, string] => [`hello-${captain}-${String(n + 1)}`, line])])]));
function wrongIn(folder: string): string[] {
  return (existsSync(folder) ? readdirSync(folder) : []).flatMap((file) => {
    const text = LINES.get(file.replace(/\.mp3$/, ''));
    if (!file.endsWith('.mp3') || text === undefined) return [`${file}: no line has this name`];
    return statSync(join(folder, file)).size > 1.5 * spokenIn(text) * SECOND ? [`${file}: too long, or too big`] : [];
  });
}

it('every recorded voice belongs to a line, and is no longer than it should be', () => { expect(wrongIn('design/voices')).toEqual([]); });
it('they are no more than 8 MB together', () => {
  const folder = 'design/voices', bytes = (existsSync(folder) ? readdirSync(folder) : []).reduce((sum, file) => sum + statSync(join(folder, file)).size, 0);
  expect(bytes).toBeLessThan(8_000_000);
});
it('finds what is wrong with them', () => {
  const folder = mkdtempSync(join(tmpdir(), 'voices-'));
  try {
    for (const [file, seconds] of [['sos-dead.mp3', 3], ['court-no.mp3', 9], ['sos-ded.mp3', 1], ['sos-fetched.wav', 1]] as const) writeFileSync(join(folder, file), new Uint8Array(seconds * 8000));
    expect(wrongIn(folder)).toEqual(['court-no.mp3: too long, or too big', 'sos-ded.mp3: no line has this name', 'sos-fetched.wav: no line has this name']);
  } finally { rmSync(folder, { recursive: true }); }
});
it('knows the lines that are to be recorded', () => { expect(LINES.size).toBeGreaterThan(170); });
it('every piece of music is there, and is no bigger than a phone should have to fetch for it', () => {
  const sizes = readdirSync('design/music').sort().map((file) => [file, statSync(join('design/music', file)).size < 1_500_000]);
  expect(sizes).toEqual([['battle.mp3', true], ['calm-1.mp3', true], ['calm-2.mp3', true], ['title.mp3', true]]);
});
