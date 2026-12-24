import { describe, expect, it } from 'vitest';
import type { Kind } from '@game/content';
import type { ContractId } from '@game/contracts';
import { newGame } from '@game/newGame';
import { BLUEPRINT_IDS, CAPTAIN_IDS, CONDITION_IDS, PLAIN, type Setup } from '@game/rules';
import { BALANCED, GUARDED, play, sellAll } from './player';

const SETUPS: readonly (readonly [string, Partial<Setup>])[] = [
  ...CAPTAIN_IDS.map((captain) => [captain, { captain }] as const), ...BLUEPRINT_IDS.map((id) => [id, { blueprints: [id] }] as const), ...CONDITION_IDS.map((condition) => [condition, { condition }] as const),
];
const SEEDS = [1, 2, 3, 4];
/** How many of the four are won by somebody who only follows a list. */
const wins = (contract: ContractId, list: readonly Kind[], setup: Partial<Setup>): number =>
  SEEDS.filter((seed) => play(newGame(contract, seed, { ...PLAIN, ...setup }), list, 0.5, true, Infinity, { manage: sellAll, adapts: true }).state.result === 'won').length;

/** What goes badly together. Each is played by somebody who defends, repairs and answers alarms. */
const PAIRS: readonly (readonly [string, Partial<Setup>])[] = [
  ['the union rep at a festival', { captain: 'union', condition: 'festival' }], ['the union rep in the dust', { captain: 'union', condition: 'dust' }],
  ['nobody at a festival', { condition: 'festival' }], ['the racer in deep frost', { captain: 'racer', condition: 'frost' }], ['the smuggler in the dust', { captain: 'smuggler', condition: 'dust' }],
  ['the cartographer under a quiet sky', { captain: 'cartographer' }],
];
it('being well insured is no trap beside any captain or sky, and a great help to somebody without turrets', () => {
  const eight = [1, 2, 3, 4, 5, 6, 7, 8], won = (setup: Partial<Setup>, list = GUARDED): number =>
    eight.filter((seed) => play(newGame('2', seed, { ...PLAIN, ...setup }), list, 0.5, true, Infinity, { manage: sellAll, adapts: true }).state.result === 'won').length;
  let without = 0, insured = 0;
  for (const [name, setup] of PAIRS) {
    const plain = won(setup), covered = won({ ...setup, blueprints: ['insured'] });
    without += plain;
    insured += covered;
    expect(covered, name).toBeGreaterThanOrEqual(plain - 2);
  }
  expect(insured).toBeGreaterThanOrEqual(0.95 * without);
  expect(won({ blueprints: ['insured'] }, BALANCED)).toBeGreaterThan(2 * won({}, BALANCED));
}, 120_000);

describe('no captain, blueprint or sky makes a contract hopeless', () => {
  it.each(SETUPS)('%s', (_, setup) => {
    expect(wins('1', BALANCED, setup)).toBe(SEEDS.length);
    expect(wins('2', GUARDED, setup)).toBeGreaterThanOrEqual(SEEDS.length / 2);
  });
});
