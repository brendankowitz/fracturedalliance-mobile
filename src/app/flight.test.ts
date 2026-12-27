import { expect, it } from 'vitest';
import type { ContractId } from '@game/contracts';
import { NEW_TALE } from '@game/tale';
import { conditionOf, newProfile, type Profile } from '@progress/profile';
import { Voyage } from './flight';
import { CONDITIONS } from './names';

const to = (contract: ContractId, more: Partial<Profile> = {}): Profile => ({ ...newProfile(4), contract, ...more });
/** Everything said on the way, by somebody who misses every beacon or none. */
function heard(voyage: Voyage, hits: boolean): string[] {
  const said = [voyage.said], { gates, over } = voyage.way;
  let lit = 0;
  for (let age = 0; age < over; age += 0.1) {
    const reached = gates.some(({ at }) => at > age - 0.1 && at <= age), passed = reached && hits;
    if (passed) lit += 1;
    if (voyage.hear({ age, lit, passed, missed: reached && !hits, met: false, done: false }, 0.1)) said.push(voyage.said);
  }
  return said;
}

it('says on the way where it goes, what the sky is like, and who goes by', () => {
  const seed = Array.from({ length: 200 }, (_, n) => n).find((n) => conditionOf(to('3b', { seed: n, captain: 'union' })) === 'festival') ?? 0, voyage = new Voyage(to('3b', { seed, captain: 'union' })), said = heard(voyage, true).join(' ');
  expect([voyage.contract, voyage.place]).toEqual([3, 'The long haul']);
  for (const word of ['by day 130', CONDITIONS.festival.line, 'Uncle Odo', 'Perfect']) expect(said).toContain(word);
  expect(voyage.beacons).toEqual([true, true, true]);
});
it('does not meet the gunship on the way to the Elder once it was stopped', () => {
  const meets = (path: readonly ContractId[]): boolean => [1, 2, 3, 4, 5, 6, 7].some((charter) => new Voyage(to('6', { charter, path, tale: NEW_TALE })).way.passer?.ship === 'gunship');
  expect([meets(['4', '5b']), meets(['4', '5a'])]).toEqual([true, false]);
});
it('goes on just the same past beacons that were missed', () => {
  const voyage = new Voyage(to('2'));
  expect(heard(voyage, false).filter((line) => line.startsWith('Missed'))).toHaveLength(3);
  expect(voyage.beacons).toEqual([false, false, false]);
});
it('is not the same flight twice, and only the first of all is a long one', () => {
  const first = new Voyage(to('1')).way, flights = (['1', '2', '3a'] as const).flatMap((contract) => [1, 2, 3].map((charter) => new Voyage(to(contract, { charter, seed: charter * 31 })).way));
  expect(new Set(flights.map((way) => JSON.stringify(way))).size).toBe(9);
  expect(flights.filter(({ over }) => over >= first.over)).toHaveLength(1);
  // Whoever is on one side has the time to get to the other, and every hoop is within reach.
  for (const { gates, over } of flights) { expect(over).toBeLessThan(23); for (const { x } of gates) expect(Math.abs(x)).toBeLessThan(80); }
});
it('takes along a rock that has become one with ours, and only then', () => {
  expect(new Voyage(to('2')).way.beside).toBeNull();
  const at = { x: 190, y: -120 }, site = { seams: Array<null>(36).fill(null), craters: [] };
  expect(new Voyage(to('7', { joined: [{ who: 'grund', how: 'pushed', rock: { name: 'the Hold', at, site, people: 0, buildings: [] } }] })).way.beside).toEqual({ who: 'grund', how: 'pushed', at });
});
