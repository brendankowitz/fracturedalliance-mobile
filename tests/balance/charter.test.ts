/**
 * The new story, whole. What stands here is quick: one charter to each of its two endings. To have every road played and
 * written down, name a folder, and if you like seeds and captains:
 * `CHARTERS=/tmp/told SEEDS=1,2 CAPTAINS=0,1 npx vitest run tests/balance/charter.test.ts`
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadTale } from '../../src/app/story/told';
import { begin, goOn, whole, written, type Charter, type Road } from './charter';

beforeAll(loadTale);
const KIND: Road = { third: '3a', fifth: '5a', recordings: 'kept', vex: 'asked', elder: 'asked', end: 'choice' }, HARD: Road = { third: '3b', fifth: '5b', recordings: 'burned', vex: 'stormed', elder: 'pushed', end: 'force' };
const { CHARTERS: folder, SEEDS: seeds = '1', CAPTAINS: captains = '0' } = process.env, numbers = (text: string): number[] => text.split(',').map(Number);

describe.skipIf(folder !== undefined)('a whole charter', () => {
  it.each([['by asking', KIND], ['by force', HARD]] as const)('can be played to its last word, %s', (_, road) => {
    const { profile, said } = whole(2, 0, road);
    expect(profile.path).toEqual(['1', '2', road.third, '4', road.fifth, '6', '7']);
    expect(profile.tale).toMatchObject({ vex: road.vex, elder: road.elder, [road.recordings]: [1, 2, 3, 4] });
    expect(said.at(-2)?.id).toBe('last');
  }, 300_000);
  it('waits for Odo in contract 5, for whoever never picked up', () => {
    const { said, profile } = whole(2, 0, { ...KIND, late: true });
    expect(said.filter(({ id }) => id === 'captain-3-sos').map(({ contract, reply }) => [contract, reply === 'Ignore'])).toEqual([['3a', true], ['4', true], ['5a', false]]);
    expect(profile.path.at(-1)).toBe('7');
  }, 300_000);
});

/** What is settled by each contract, so that every part of a road that two roads share is played only once. */
const FORKS: readonly ((road: Road) => readonly Road[])[] = [
  (road) => [road],
  (road) => [road, { ...road, recordings: 'burned' }],
  (road) => [road, { ...road, third: '3b' }],
  (road) => [road],
  (road) => (['asked', 'stormed'] as const).flatMap((vex) => (['5a', '5b'] as const).map((fifth) => ({ ...road, vex, fifth }))),
  (road) => [road, { ...road, elder: 'pushed' }],
  (road) => (road.vex === 'stormed' && road.elder === 'pushed' ? [{ ...road, end: 'force' }] : [road, { ...road, end: 'force' }]),
];
describe.skipIf(folder === undefined)('every road', () => {
  it.each(numbers(seeds).flatMap((seed) => numbers(captains).map((which) => [seed, which] as const)))('seed %i, captain %i', (seed, which) => {
    const out = folder ?? '', stuck: string[] = [];
    mkdirSync(out, { recursive: true });
    const on = (charter: Charter, road: Road, step: number): void => {
      const fork = FORKS[step], name = [seed, which, road.recordings, road.third, road.fifth, road.vex, road.elder, road.end].join('-');
      if (fork === undefined) { writeFileSync(`${out}/${name}.txt`, written(charter)); return; }
      for (const next of fork(road)) try { on(goOn(charter, next), next, step + 1); } catch (error) { stuck.push(`${name} step ${String(step + 1)}: ${String(error)}`); }
    };
    on(begin(seed, which), KIND, 0);
    writeFileSync(`${out}/${String(seed)}-${String(which)}-stuck.txt`, stuck.join('\n'));
    expect(stuck).toEqual([]);
  }, 3_600_000);
});
