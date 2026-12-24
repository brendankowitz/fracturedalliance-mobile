/** A call as the game rings it: the words from src/story, with when it comes and what each reply does. */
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
  /** What it is about, shown in place of the caller's face. */
  readonly picture?: { readonly art: string; readonly title: string };
}

/** What one contract adds to its calls in src/story/contracts.ts. A call that is not in `when` never comes. */
export interface ContractCalls {
  readonly when: Readonly<Record<string, (state: GameState) => boolean>>;
  readonly deeds?: Readonly<Partial<Record<Deed, readonly Command[]>>>;
}

const isCost = (effect: Effect): boolean => ('credits' in effect && effect.credits < 0) || ('crates' in effect && effect.crates.n < 0) || ('people' in effect && effect.people < 0);

/** Ends a call in which every other answer has a price, so that nobody is ever stuck in one. */
const NOT_TODAY: Reply = { text: 'Not today', likely: 'Costs nothing, and brings nothing.', then: [] };

/** Everything a reply brings lands on Anvil. */
export function toCall({ id, who, lines, replies }: Written, deeds: ContractCalls['deeds'] = {}): Call {
  const ready = replies.map(({ text, likely, effects = [], deed }): Reply => {
    const cost = effects.filter(isCost);
    return {
      text, ...(likely === undefined ? {} : { likely }), ...(cost.length === 0 ? {} : { cost }),
      then: [...effects.filter((effect) => !isCost(effect)).map((effect) => ({ type: 'effect', rock: 0, effect }) as const), ...(deed === undefined ? [] : deeds[deed] ?? [])],
    };
  });
  return { id, who, lines, replies: ready.every(({ cost }) => cost !== undefined) ? [...ready, NOT_TODAY] : ready };
}
