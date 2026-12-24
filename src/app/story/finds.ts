/** What a scout has found, as a call with choices. The words are in src/story/finds.ts. */
import { beltRock } from '@game/belt';
import { affords } from '@game/colony';
import { findOf, isOpen, landsOn } from '@game/finds';
import { colonyAt, type GameState } from '@game/state';
import type { Choice } from '../../story/finds';
import { TRUTHS } from '../../story/truths';
import type { TruthId } from '../../story/types';
import { toCall, useless, type Call } from './call';

/** What a find has just taught us about the last night. */
function hintCall({ finds }: GameState, truth: TruthId): Call {
  const line = TRUTHS.find(({ id }) => id === truth)?.hints[finds.hints - 1] ?? '';
  return { id: `hint-${finds.hints}`, who: 'crew', lines: [line], replies: [{ text: 'Write that down', then: [{ type: 'hinted' }] }] };
}

export function findCall(state: GameState, truth: TruthId): Call | null {
  const { open, hinting } = state.finds, find = open === null ? undefined : findOf(open.id);
  if (hinting) return hintCall(state, truth);
  if (open === null || find === undefined) return null;
  const choices = find.choices.filter((choice) => isOpen(state, choice)), rock = landsOn(state, open.rock), colony = colonyAt(state, rock) ?? state.rocks[0], name = beltRock(state, open.rock)?.name;
  const call = toCall({ id: `find-${find.id}`, who: 'crew', lines: find.lines, replies: choices }, {}, rock);
  const replies = call.replies.map((reply, n) => ({ ...reply, then: [...reply.then, { type: 'found', choice: find.choices.indexOf(choices[n] as Choice) } as const] }));
  // Nobody is ever left with nothing to say, however poor they are.
  if (!replies.some((reply) => useless(state, reply) === null && (reply.cost ?? []).every((effect) => affords(state, colony, effect)))) replies.push({ text: 'Not today', likely: 'Costs nothing. Brings nothing.', then: [{ type: 'found', choice: -1 }] });
  return { ...call, rock, replies, scene: { art: find.art, title: find.title, where: name === undefined ? 'Out in the dark' : `Late Fee, at ${name}` } };
}
