import { expect, it } from 'vitest';
import { harbourRock } from '@game/harbour';
import type { GameState } from '@game/state';
import { apply, step } from '@game/step';
import { taleFrom } from './address';
import { deal, parseProfile, settle, type Profile } from './profile';

/** Lies down beside the harbour and pushes it in, until only the last words are to come. */
function pushIn(run: GameState): void {
  const there = harbourRock(run), [anvil] = run.belt.map;
  Object.assign(anvil ?? {}, { x: (there?.x ?? 0) + 8, y: there?.y });
  step(run);
  apply(run, { type: 'playEvidence' });
  apply(run, { type: 'chooseEnd', end: 'force' });
  Object.assign(run.harbour.push ?? {}, { phase: 'resting' });
  apply(run, { type: 'stepOut' });
}

it('a harbour that was pushed in is a harbour again when the last contract is dealt once more, and every save can be read', () => {
  let profile: Profile = taleFrom(new URLSearchParams('tale=7'), 3);
  for (let n = 0; n < 3; n += 1) {
    const run = deal(profile);
    expect(run.joining.pieces.map(({ who }) => who)).toEqual(['grund']);
    pushIn(run);
    expect(run.joining.pieces.map(({ who }) => who)).toEqual(['grund', 'hollum']);
    expect(parseProfile(JSON.stringify({ ...profile, run }))?.run).toEqual(run);
    apply(run, { type: 'closeStory' });
    expect(run.result).toBe('won');
    profile = settle(profile, run);
    expect(profile.contract).toBe('7');
  }
});
