import { describe, expect, it } from 'vitest';
import { step } from '@game/step';
import { afterLoss, afterWin, deal, newCharter, newProfile, parseProfile } from './profile';

describe('a profile', () => {
  it('comes back from a save with its contract half played', () => {
    const run = deal(newProfile(5));
    for (let n = 0; n < 500; n += 1) step(run);
    const saved = { ...newProfile(5), run };
    expect(parseProfile(JSON.stringify(saved))).toEqual(saved);
  });
  it('is refused when damaged, and keeps the rest when only the contract is', () => {
    expect(parseProfile('{"version":1')).toBeNull();
    expect(parseProfile('{"version":9,"seed":1}')).toBeNull();
    expect(parseProfile(null)).toBeNull();
    expect(parseProfile(JSON.stringify({ ...newProfile(5), licences: 2, run: { version: 1 } }))).toMatchObject({ licences: 2, run: null });
  });
  it('deals the same gentle rock first, and new ones after that', () => {
    expect(deal(newProfile(1)).seed).toBe(deal(newProfile(2)).seed);
    expect(deal(afterLoss(newProfile(1))).seed).not.toBe(deal(newProfile(1)).seed);
  });
  it('costs a licence to lose, and keeps plates in a new charter', () => {
    const won = afterWin(newProfile(1), 1, 80);
    expect(won).toMatchObject({ contract: 2, plates: [1], best: { 1: 80 } });
    expect(afterWin(won, 1, 90).best[1]).toBe(80);
    expect(afterLoss(won).licences).toBe(2);
    expect(newCharter(afterLoss(won), 7)).toMatchObject({ licences: 3, contract: 1, plates: [1], charter: 2 });
  });
});
