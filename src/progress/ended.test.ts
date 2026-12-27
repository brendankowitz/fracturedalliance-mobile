import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contractsOf } from '@game/contracts';
import type { End } from '@game/harbour';
import { step, apply } from '@game/step';
import { NEW_TALE } from '@game/tale';
import { taleFrom } from './address';
import { canSkipAhead, CHOICE_OPEN, deal, hasSeen, joined, newCharter, parseProfile, scenariosFor, settle, wasOpen, type Profile } from './profile';

// It can be played before it is let into the charts.
beforeEach(() => { vi.spyOn(contractsOf(NEW_TALE)['7'], 'ready', 'get').mockReturnValue(true); });
afterEach(() => { vi.restoreAllMocks(); });

const last = (): Profile => ({ ...taleFrom(new URLSearchParams('tale=7'), 5), flown: true });
/** Plays the last scenes of the story, and banks it. */
function over(profile: Profile, end: End): Profile {
  const run = deal(profile);
  Object.assign(run.harbour, { phase: end === 'choice' ? 'line' : 'push', end, settled: true });
  expect(settle(profile, run)).toBe(profile);
  apply(run, { type: 'closeStory' });
  step(run);
  expect(run.result).toBe('won');
  return settle(profile, run);
}
const saved = (profile: Profile): Profile | null => parseProfile(JSON.stringify(profile));

describe('the end of the new story', () => {
  it.each([['choice', 'patches'], ['force', 'owned']] as const)('by %s is kept with the charter and for good, and opens its own belt only', (end, belt) => {
    const after = over(last(), end);
    expect([after.ended, after.run, after.ending, scenariosFor(after)]).toEqual([end, null, null, [belt]]);
    expect(saved(after)).toMatchObject({ ended: end, unlocks: after.unlocks, contract: '7' });
  });
  it('is not one before the last call has been answered, nor after a loss', () => {
    const run = deal(last());
    Object.assign(run.harbour, { phase: 'away', end: null });
    run.result = 'lost';
    const after = settle(last(), run);
    expect([after.ended, scenariosFor(after)]).toEqual([null, []]);
  });
  it('counts once each, also when both are seen in two tabs', () => {
    const one = over(last(), 'choice'), other = over(last(), 'force'), both = joined(one, other, null);
    expect(scenariosFor(both)).toEqual(['patches', 'owned']);
    expect(over({ ...last(), unlocks: both.unlocks }, 'force').unlocks.filter((id) => id.startsWith('end-'))).toEqual(['end-choice', 'end-force']);
    expect(scenariosFor(joined(other, one, 'contract'))).toHaveLength(2);
  });
  it('lets the next charter begin from the first day or past the first two contracts, and nothing seen is lost', () => {
    const after = over(last(), 'force');
    expect(canSkipAhead(after)).toBe(true);
    const fresh = newCharter(after, 9, 'union'), ahead = newCharter(after, 9, 'union', true);
    expect([fresh.contract, fresh.ended, fresh.tale?.kept]).toEqual(['1', null, []]);
    expect([ahead.contract, ahead.path, ahead.ended, ahead.tale?.kept]).toEqual(['2', ['1', '2'], null, [1, 2]]);
    expect([fresh, ahead].every((next) => hasSeen(next, 'force') && !hasSeen(next, 'choice'))).toBe(true);
  });
  it.each([['asked', 'pushed', true], ['stormed', 'asked', true], ['stormed', 'pushed', false]] as const)('remembers for good whether the choice was open too: Vex %s, the Elder %s', (vex, elder, open) => {
    const begun = last(), after = over({ ...begun, tale: { ...NEW_TALE, vex, elder } }, 'force'), before = { ...after, unlocks: after.unlocks.filter((id) => id !== CHOICE_OPEN) };
    // A save from before it was kept is worked out when it is read, and once only.
    for (const each of [after, saved(before), saved(after)]) {
      if (each === null) throw new Error('No save');
      expect(each.unlocks.filter((id) => id === CHOICE_OPEN)).toHaveLength(open ? 1 : 0);
      expect([each, newCharter(each, 9, 'union')].map((profile) => wasOpen(profile, 'choice'))).toEqual([open, open]);
      expect(wasOpen(each, 'force')).toBe(true);
    }
    // Whoever has not come to the end yet is told nothing by it.
    expect(saved({ ...begun, tale: { ...NEW_TALE, vex, elder } })?.unlocks).not.toContain(CHOICE_OPEN);
  });
  it('is not believed of a save that never won it, nor of the old story', () => {
    expect(saved({ ...last(), ended: 'choice' })?.ended).toBeNull();
    expect(saved({ ...over(last(), 'choice'), tale: null })?.ended).toBeNull();
    expect(parseProfile(JSON.stringify({ ...over(last(), 'choice'), ended: 'both' }))?.ended).toBeNull();
  });
});
