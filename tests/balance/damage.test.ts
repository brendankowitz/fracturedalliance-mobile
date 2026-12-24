import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { step } from '@game/step';
import { deal, parseProfile, type Profile } from '@progress/profile';

type Json = Record<string, unknown>;
const saved = (name: string): Json => (JSON.parse(readFileSync(`tests/balance/saves/${name}.json`, 'utf8')) as { save: Json }).save;
const BROKEN: readonly unknown[] = [null, undefined, -1, 0.5, 9e99, 'x', '', true, [], {}, [null], { x: 1 }];

/** Every place in a save, down to the last number, as the keys that lead to it. Long lists are only entered at their start. */
function places(value: unknown, at: readonly string[] = []): (readonly string[])[] {
  if (typeof value !== 'object' || value === null) return [at];
  const keys = Object.keys(value).slice(0, Array.isArray(value) ? 2 : undefined);
  return [...(at.length > 0 ? [at] : []), ...keys.flatMap((key) => places((value as Json)[key], [...at, key]))];
}
function damaged(save: Json, at: readonly string[], value: unknown): string {
  const copy = structuredClone(save), last = at[at.length - 1] ?? '';
  let inner = copy;
  for (const key of at.slice(0, -1)) inner = inner[key] as Json;
  inner[last] = value;
  return JSON.stringify(copy);
}
/** What the page does with a profile as it opens: play the contract in it, or deal a new one. */
function playable(profile: Profile): void {
  const run = profile.run ?? deal(profile);
  for (let n = 0; n < 3; n += 1) step(run);
  expect(Number.isFinite(run.credits)).toBe(true);
}

describe('a save of the released game', () => {
  it('keeps everything it had', () => {
    expect(parseProfile(JSON.stringify(saved('between')))).toMatchObject({
      version: 2, seed: 77, charter: 2, licences: 2, contract: '1', attempts: 1, plates: [1, 2], best: { 1: 83, 2: 101 }, flown: true, settings: { sound: false }, path: [], run: null,
    });
    expect(parseProfile(JSON.stringify(saved('raid')))).toMatchObject({ contract: '2', path: ['1'], plates: [1], best: { 1: 83 }, run: { version: 2, contract: '2' } });
  });
  it('becomes the same profile however often it is read, and that one stays as it is', () => {
    for (const name of ['between', 'raid', 'owing', 'tank', 'first-minutes']) {
      const once = parseProfile(JSON.stringify(saved(name)));
      expect(parseProfile(JSON.stringify(saved(name)))).toEqual(once);
      expect(parseProfile(JSON.stringify(once))).toEqual(once);
    }
  });
});

it.each(['version 1', 'version 2'])('a save of %s with anything at all broken in it still opens a game that runs', (version) => {
  const old = saved('raid'), save = version === 'version 1' ? old : JSON.parse(JSON.stringify(parseProfile(JSON.stringify(old)))) as Json;
  const all = places(save);
  expect(all.length).toBeGreaterThan(100);
  for (const at of all) for (const value of BROKEN) {
    const text = damaged(save, at, value);
    const profile = parseProfile(text);
    // Only without a version is there nothing to go by.
    if (profile === null) expect(at).toEqual(['version']);
    else { playable(profile); if (at[0] !== 'plates') expect(profile.plates).toEqual([1]); }
  }
}, 60_000);
