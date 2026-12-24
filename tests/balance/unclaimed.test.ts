import { describe, expect, it } from 'vitest';
import { newGame } from '@game/newGame';
import { BLUEPRINT_IDS, CAPTAIN_IDS, CONDITION_IDS, PLAIN, type ConditionId, type Setup } from '@game/rules';
import { SHAPES } from '@game/shapes';
import { CARELESS, SENSIBLE, settle, SLOW, type Manner, type Settled } from './settler';

/** The first 24 seeds have every shape of belt among them. */
const FIRST = Array.from({ length: 24 }, (_, n) => n + 1);
/** Belts where something once went wrong: a freighter that never got to unload, and Odo one day ahead of us. The rest are any. */
const MORE = [47514, 15838, 1081, 1036, ...Array.from({ length: 60 }, (_, n) => 5000 + n * 37)];
/** A handful at a time, so that no test takes long on a busy machine. */
const handfuls = (seeds: readonly number[], size = 11): number[][] => Array.from({ length: Math.ceil(seeds.length / size) }, (_, n) => seeds.slice(n * size, (n + 1) * size));
const all = (manner: Manner, seeds: readonly number[], condition: ConditionId | null = null): Settled[] => seeds.map((seed) => settle(newGame('3a', seed, { ...PLAIN, condition }), manner));
const won = (runs: readonly Settled[]): Settled[] => runs.filter(({ state }) => state.result === 'won');

it('the first seeds have belts of every shape', () => {
  expect(new Set(FIRST.map((seed) => newGame('3a', seed).belt.shape))).toEqual(new Set(SHAPES));
});
describe.each([null, 'dust', 'frost', 'minefield'] as const)('Unclaimed: a sensible player wins with days to spare (%s)', (condition) => {
  it.each(handfuls([...FIRST, ...MORE]).map((seeds) => ({ seeds })))('on $seeds', ({ seeds }) => {
    const runs = all(SENSIBLE, seeds, condition);
    expect(won(runs)).toHaveLength(seeds.length);
    expect(Math.max(...runs.map(({ day }) => day))).toBeLessThanOrEqual(110);
  });
});
it('Unclaimed: a slow one finds Odo there first now and then, and still wins more often than not', () => {
  const runs = all(SLOW, FIRST.slice(0, 14));
  expect(won(runs).length).toBeGreaterThan(8);
  expect(runs.filter(({ claimed }) => claimed !== null).length).toBeGreaterThan(1);
});
it('Unclaimed: whoever never opens the map loses, however good the colony', () => {
  expect(won(all(CARELESS, FIRST.slice(0, 10)))).toEqual([]);
});

/** One belt of every shape. */
const EACH = SHAPES.map((shape) => FIRST.find((seed) => newGame('3a', seed).belt.shape === shape) ?? 1);
const SETUPS: readonly (readonly [string, Partial<Setup>])[] = [
  ...CAPTAIN_IDS.map((captain) => [captain, { captain }] as const), ...BLUEPRINT_IDS.map((id) => [id, { blueprints: [id], friend: id === 'friends' ? 'hollum' : null }] as const), ...CONDITION_IDS.map((condition) => [condition, { condition }] as const),
  ['the racer in deep frost, behind paper walls', { captain: 'racer', condition: 'frost', blueprints: ['paper'] }], ['the union rep at a festival, on deep veins', { captain: 'union', condition: 'festival', blueprints: ['veins'] }],
  ['loud neighbours in a minefield', { captain: 'cartographer', condition: 'minefield', blueprints: ['loud'] }],
];
describe('Unclaimed: no captain, blueprint or sky makes it hopeless, in a belt of any shape', () => {
  it.each(SETUPS)('%s', (_, setup) => { expect(EACH.filter((seed) => settle(newGame('3a', seed, { ...PLAIN, ...setup }), SENSIBLE).state.result !== 'won')).toEqual([]); });
});
