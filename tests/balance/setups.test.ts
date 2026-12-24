import { describe, expect, it } from 'vitest';
import type { Kind } from '@game/content';
import type { ContractId } from '@game/contracts';
import { newGame } from '@game/newGame';
import { BLUEPRINT_IDS, CAPTAIN_IDS, CONDITION_IDS, PLAIN, type Setup } from '@game/rules';
import { BALANCED, GUARDED, play } from './player';

const SETUPS: readonly (readonly [string, Partial<Setup>])[] = [
  ...CAPTAIN_IDS.map((captain) => [captain, { captain }] as const), ...BLUEPRINT_IDS.map((id) => [id, { blueprints: [id] }] as const), ...CONDITION_IDS.map((condition) => [condition, { condition }] as const),
];
const SEEDS = [1, 2, 3, 4];
/** How many of the four are won by somebody who only follows a list. */
const wins = (contract: ContractId, list: readonly Kind[], setup: Partial<Setup>): number =>
  SEEDS.filter((seed) => play(newGame(contract, seed, { ...PLAIN, ...setup }), list, 0.5, true, Infinity, true).state.result === 'won').length;

describe('no captain, blueprint or sky makes a contract hopeless', () => {
  it.each(SETUPS)('%s', (_, setup) => {
    expect(wins('1', BALANCED, setup)).toBe(SEEDS.length);
    expect(wins('2', GUARDED, setup)).toBeGreaterThanOrEqual(SEEDS.length / 2);
  });
});
