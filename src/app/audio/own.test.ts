import { expect, it } from 'vitest';
import { LOOKS } from '../components/glass/looks';
import type { Own } from './cues';
import { RECIPES } from './synth';
import { VoiceLimiter } from './VoiceLimiter';

const all = [...new Set(Object.values(LOOKS).flatMap(({ own }) => own ?? []))];
it('everybody we know has a sound of their own, and it is short', () => {
  expect(all.sort()).toEqual(['ownCrew', 'ownElder', 'ownMarlow', 'ownOdo', 'ownVex', 'ownWren'] satisfies Own[]);
  for (const own of all) {
    const from = Math.min(...RECIPES[own].map(({ at = 0 }) => at)), to = Math.max(...RECIPES[own].map(({ at = 0, seconds }) => at + seconds));
    expect(to - from, own).toBeLessThanOrEqual(0.5 + 1e-9);
  }
});
it('is not heard twice within a few seconds, whoever calls', () => {
  const limiter = new VoiceLimiter();
  expect([limiter.admit('ownOdo', 0, 0.6), limiter.admit('ownOdo', 3, 0.6), limiter.admit('ownVex', 3.9, 0.6), limiter.admit('ownVex', 4.1, 0.6), limiter.admit('ownOdo', 8, 0.6)]).toEqual([true, false, false, true, false]);
});
