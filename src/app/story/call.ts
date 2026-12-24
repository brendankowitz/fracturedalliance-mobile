/** A call as the game rings it: the words from src/story, with when it comes and what each reply does. */
import type { ContractId } from '@game/contracts';
import type { GameState } from '@game/state';
import type { Command } from '@game/systems';
import type { Call as Written, Deed, Effect, Speaker, TruthId } from '../../story/types';

export interface Reply {
  readonly text: string;
  /** What it will probably cost or bring, shown under it. */
  readonly likely?: string;
  /** Credits, crates or people to give up. A reply with a cost asks to be tapped twice, and cannot be given without the means. */
  readonly cost?: readonly Effect[];
  /** What it sets in motion, once it is paid for. */
  readonly then: readonly Command[];
  /** What they say to that, at once. */
  readonly after?: Call;
}
export interface Call {
  readonly id: string;
  readonly who: Speaker;
  readonly lines: readonly string[];
  readonly replies: readonly Reply[];
  /** One that waits under Comms, and can be put off. The others ring until they are answered. */
  readonly waits?: boolean;
  /** By when it must be answered, in words. */
  readonly until?: string;
  /** Something about whoever is calling is slightly wrong. */
  readonly odd?: boolean;
}

/** What the story so far has to do with who calls. */
export interface Charter { readonly truth: TruthId | null; readonly path: readonly ContractId[] }
/** For a contract that stands by itself. */
export const NO_CHARTER: Charter = { truth: null, path: [] };
export type When = (state: GameState, charter: Charter) => boolean;

/** What one contract adds to its calls in src/story/contracts.ts. A call that is not in `when` never comes. */
export interface ContractCalls {
  readonly when: Readonly<Record<string, When>>;
  readonly deeds?: Readonly<Partial<Record<Deed, readonly Command[]>>>;
}

const isCost = (effect: Effect): boolean => ('credits' in effect && effect.credits < 0) || ('crates' in effect && effect.crates.n < 0) || ('people' in effect && effect.people < 0);

/** Everything a reply brings lands on Anvil. */
export function toCall({ id, who, lines, replies }: Written, deeds: ContractCalls['deeds'] = {}): Call {
  return {
    id, who, lines,
    replies: replies.map(({ text, likely, effects = [], deed }) => {
      const cost = effects.filter(isCost);
      return {
        text, ...(likely === undefined ? {} : { likely }), ...(cost.length === 0 ? {} : { cost }),
        then: [...effects.filter((effect) => !isCost(effect)).map((effect) => ({ type: 'effect', rock: 0, effect }) as const), ...(deed === undefined ? [] : deeds[deed] ?? [])],
      };
    }),
  };
}
