/** Contracts 5a and 5b as they are really reached: after four others, with the trust, the grudges, the captain, the sky and the blueprints that came of them. */
import { expect, it } from 'vitest';
import { goToWar, untilWar } from './paths';

/** All 20 seeds, both ways through contract 3, were played when the war opened: 5a was won 37 times out of 40, and 5b 31 times. These tell a change for the worse. */
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

it.each(['3a', '3b'] as const)('is won, at the first try and by way of %s, seven times out of ten', (third) => {
  const ready = SEEDS.flatMap((seed) => { const profile = untilWar(seed, third); return profile === null ? [] : [profile]; });
  expect(ready).toHaveLength(SEEDS.length);
  for (const contract of ['5a', '5b'] as const) {
    const won = ready.filter((profile) => goToWar(profile, contract).won).length;
    expect(won, contract).toBeGreaterThanOrEqual(7);
  }
}, 180_000);
