/** Contracts 5a and 5b as they are really reached: after four others, with the trust, the grudges, the captain, the sky and the blueprints that came of them. */
import { expect, it } from 'vitest';
import { goToWar, untilWar } from './paths';

const SEEDS = Array.from({ length: 20 }, (_, n) => n + 1);

/** Fewer seeds than this tell luck rather than balance. When the war opened, 5a was won 19 times either way, and 5b 16 and 15 times. */
it.each(['3a', '3b'] as const)('is won, at the first try and by way of %s, seven times out of ten', (third) => {
  const ready = SEEDS.flatMap((seed) => { const profile = untilWar(seed, third); return profile === null ? [] : [profile]; });
  // One charter in forty never gets that far, whichever blueprints are drawn. Its war counts as lost.
  expect(ready.length).toBeGreaterThanOrEqual(SEEDS.length - 1);
  for (const contract of ['5a', '5b'] as const) expect(ready.filter((profile) => goToWar(profile, contract).won).length, contract).toBeGreaterThanOrEqual(0.7 * SEEDS.length);
}, 300_000);
