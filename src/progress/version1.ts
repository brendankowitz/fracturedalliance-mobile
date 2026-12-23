/**
 * Turns a save of the first released game into one of today's. It only moves things to where they are kept now.
 * Whether they are any good is then checked just as for any other save, so nothing here may trust what it finds.
 */
import { isRecord } from '@game/check';
import { ORES } from '@game/content';

/** Our ships and their shots were "ours", and are now "us". */
const sides = (value: unknown): unknown =>
  Array.isArray(value) ? value.map((thing: unknown) => (isRecord(thing) && thing['side'] === 'ours' ? { ...thing, side: 'us' } : thing)) : value;

function run(old: unknown): unknown {
  if (!isRecord(old) || old['version'] !== 1) return null;
  const { contract, seed, rng, tick, nextId, credits, shipped, prices, loan, result, raids } = old;
  const { site, people, stores, buildings, short, tanks, alert, focus, ships, shots } = old;
  return {
    version: 2, mode: 'contract', contract: String(contract), seed, rng, tick, nextId, credits, shipped, prices, loan, result, raid: { sent: raids, coming: [] },
    // It never counted one ore apart from another, and no contract it had asks for that.
    shippedOf: Object.fromEntries(ORES.map((ore) => [ore, 0])),
    rocks: [{ rock: 0, owner: 'us', site, people, stores, buildings, short, tanks, alert, focus, ships: sides(ships), shots: sides(shots) }],
  };
}

export function fromVersion1(old: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const { contract, plates, charter, sound } = old, second = contract === 2;
  // Plates are kept from charter to charter, so only in the first do they say that the second contract was won.
  const wonBoth = second && charter === 1 && Array.isArray(plates) && plates.includes(2);
  return {
    ...old, version: 2, contract: typeof contract === 'number' ? String(contract) : contract,
    path: wonBoth ? ['1', '2'] : second ? ['1'] : [], settings: { sound }, run: run(old['run']),
  };
}
