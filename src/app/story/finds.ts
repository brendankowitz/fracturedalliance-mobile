/** What the crew have found, as a call with choices. The words are in src/story/finds.ts. */
import { beltRock } from '@game/belt';
import { findOf, landsOn } from '@game/finds';
import { isOpen } from '@game/quick';
import type { GameState } from '@game/state';
import { TRUTHS } from '../../story/truths';
import type { TruthId } from '../../story/types';
import { toCall, type Call } from './call';

/** What a find has just taught us about the last night. */
function hintCall({ finds }: GameState, truth: TruthId): Call {
  const line = TRUTHS.find(({ id }) => id === truth)?.hints[finds.hints - 1] ?? '';
  return { id: `hint-${finds.hints}`, who: 'crew', lines: [line], replies: [{ text: 'Write that down', then: [{ type: 'hinted' }] }] };
}

export function findCall(state: GameState, truth: TruthId): Call | null {
  const { open, hinting } = state.finds, find = open === null ? undefined : findOf(open.id);
  if (hinting) return hintCall(state, truth);
  if (open === null || find === undefined) return null;
  const replies = find.choices.filter((choice) => isOpen(state, choice)), name = beltRock(state, open.rock)?.name;
  const close = (n: number): Call['replies'][number]['then'] => { const reply = replies[n]; return [{ type: 'found', choice: reply === undefined ? -1 : find.choices.indexOf(reply) }]; };
  return {
    ...toCall(state, { id: `find-${find.id}`, who: 'crew', lines: find.lines, replies }, { rock: landsOn(state, open.rock), close }),
    scene: { art: find.art, title: find.title, where: name === undefined ? 'Out in the dark' : `Late Fee, at ${name}` },
  };
}
