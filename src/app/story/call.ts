/** A call as the game rings it: the words from src/story, with when it comes and what each reply does. */
import { allSeen } from '@game/belt';
import { hasBerth } from '@game/fleet';
import type { GameState } from '@game/state';
import type { Command } from '@game/systems';
import type { Call as Written, Deed, Effect, Speaker } from '../../story/types';

export interface Reply {
  readonly text: string;
  /** What it will probably cost or bring, shown under it. */
  readonly likely?: string;
  /** Credits, crates or people to give up. A reply with a cost asks to be tapped twice, and cannot be given without the means. */
  readonly cost?: readonly Effect[];
  /** What it sets in motion, once it is paid for. */
  readonly then: readonly Command[];
}
export interface Call {
  readonly id: string;
  readonly who: Speaker;
  readonly lines: readonly string[];
  readonly replies: readonly Reply[];
  /** The rock that pays and is paid. Anvil when it is not given. */
  readonly rock?: number;
  /** A picture instead of the caller, for something found. */
  readonly scene?: { readonly art: string; readonly title: string; readonly where: string };
}

/** What one contract adds to its calls in src/story/contracts.ts. A call that is not in `when` never comes. */
export interface ContractCalls {
  readonly when: Readonly<Record<string, (state: GameState) => boolean>>;
  readonly deeds?: Readonly<Partial<Record<Deed, readonly Command[]>>>;
}

const isCost = (effect: Effect): boolean => ('credits' in effect && effect.credits < 0) || ('crates' in effect && effect.crates.n < 0) || ('people' in effect && effect.people < 0);

/** Everything a reply brings lands on Anvil, unless another rock is named. */
export function toCall({ id, who, lines, replies }: Omit<Written, 'when'> & Partial<Written>, deeds: ContractCalls['deeds'] = {}, rock = 0): Call {
  return {
    id, who, lines,
    replies: replies.map(({ text, likely, effects = [], deed }) => {
      const cost = effects.filter(isCost);
      return {
        text, ...(likely === undefined ? {} : { likely }), ...(cost.length === 0 ? {} : { cost }),
        then: [...effects.filter((effect) => !isCost(effect)).map((effect) => ({ type: 'effect', rock, effect }) as const), ...(deed === undefined ? [] : deeds[deed] ?? [])],
      };
    }),
  };
}

/** Why an answer could not bring what it says, in words for the player: rocks cannot light up when none are dark, and a ship needs a berth. Null when it can. */
export function useless(state: GameState, reply: Reply): string | null {
  const effects = reply.then.flatMap((command) => (command.type === 'effect' ? [command.effect] : []));
  if (effects.some((effect) => 'scan' in effect) && allSeen(state)) return 'Every rock is lit already.';
  return effects.some((effect) => 'ship' in effect) && !hasBerth(state) ? 'Every berth is taken.' : null;
}
