/** What a scout has found, as a call with choices. The words are in src/story/finds.ts. */
import { allSeen, beltRock } from '@game/belt';
import { affords } from '@game/colony';
import { findOf, landsOn } from '@game/finds';
import { colonyAt, type GameState } from '@game/state';
import { TRUTHS } from '../../story/truths';
import type { TruthId } from '../../story/types';
import { toCall, type Call, type Reply } from './call';

/** What a find has just taught us about the last night. */
function hintCall({ finds }: GameState, truth: TruthId): Call {
  const line = TRUTHS.find(({ id }) => id === truth)?.hints[finds.hints - 1] ?? '';
  return { id: `hint-${finds.hints}`, who: 'crew', lines: [line], replies: [{ text: 'Write that down', then: [{ type: 'hinted' }] }] };
}

export function findCall(state: GameState, truth: TruthId): Call | null {
  const { open, hinting } = state.finds, find = open === null ? undefined : findOf(open.id);
  if (hinting) return hintCall(state, truth);
  if (open === null || find === undefined) return null;
  const rock = landsOn(state, open.rock), colony = colonyAt(state, rock) ?? state.rocks[0], name = beltRock(state, open.rock)?.name;
  const call = toCall({ id: `find-${find.id}`, who: 'crew', lines: find.lines, replies: find.choices }, {}, rock);
  const replies = call.replies.map((reply, choice) => ({ ...reply, then: [...reply.then, { type: 'found', choice } as const] }))
    // There is no fleet yet to put a ship in, so nobody sells us one.
    .filter((reply) => ![...(reply.cost ?? []).map((effect) => ({ type: 'effect', effect }) as const), ...reply.then].some((command) => command.type === 'effect' && 'ship' in command.effect));
  // Nobody is ever left with nothing to say, however poor they are.
  const useless = (reply: Reply): boolean => allSeen(state) && reply.then.some((command) => command.type === 'effect' && 'scan' in command.effect);
  if (!replies.some((reply) => !useless(reply) && (reply.cost ?? []).every((effect) => affords(state, colony, effect)))) replies.push({ text: 'Not today', likely: 'Costs nothing. Brings nothing.', then: [{ type: 'found', choice: -1 }] });
  return { ...call, rock, replies, scene: { art: find.art, title: find.title, where: name === undefined ? 'Out in the dark' : `Late Fee, at ${name}` } };
}
