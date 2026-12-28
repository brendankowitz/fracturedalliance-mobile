/** A call as the game rings it: the words from src/story, with when it comes and what each reply does. */
import { allSeen } from '@game/belt';
import type { ContractId } from '@game/contracts';
import { hasBerth } from '@game/fleet';
import { canAnger } from '@game/relations';
import type { End } from '@game/harbour';
import type { GameState } from '@game/state';
import { undecided } from '@game/storm';
import type { Command } from '@game/systems';
import type { Tale } from '@game/tale';
import { LASTING } from '@progress/profile';
import type { FigureId } from '@render/figures';
import type { EndingId } from '../../story/endings';
import { isFor, type SoFar, type TaleCall as Written, type TaleDeed, type TaleSpeaker, type TaleTalk } from '../../story/tale/types';
import type { Effect, TruthId } from '../../story/types';
import { shortOf } from './who';

export interface Reply {
  readonly text: string;
  /** What it will probably cost or bring, shown under it. */
  readonly likely?: string;
  /** The same with the numbers in it, for a choice that cannot be taken back. It is asked twice, and this shows in between. */
  readonly sure?: string;
  /** Credits, crates or people to give up. A reply with a cost asks to be tapped twice, and cannot be given without the means. */
  readonly cost?: readonly Effect[];
  /** What it sets in motion, once it is paid for. */
  readonly then: readonly Command[];
  /** Kept with the calls that were heard, under this name. */
  readonly leaves?: string;
  /** The sheet that comes after it, where storming the court takes its second yes. */
  readonly opens?: 'sure';
  /** What comes at once after it: another call, or a page of this one. */
  readonly after?: Call;
}
/** Who or what is on the glass, in the new story. src/app/components/glass/looks.ts says how each of them looks. */
export type GlassLook = 'vex' | 'odo' | 'hiding' | 'elder' | 'wren' | 'marlow' | 'advisor' | 'helion' | 'crew' | 'news' | 'sos' | 'recording' | 'somebody';

export interface Call {
  readonly id: string;
  readonly who: TaleSpeaker;
  readonly lines: readonly string[];
  readonly replies: readonly Reply[];
  /** One that waits under Comms, and can be put off. The others ring until they are answered. */
  readonly waits?: boolean;
  /** It is said to an answer, and belongs to the call that was answered: that is over, and heard, with the last page. */
  readonly page?: true;
  /** By when it must be answered, in words. */
  readonly until?: string;
  /** What it means for the player, in plain words under theirs: the local condition of a contract, or what a crisis asks and costs. */
  readonly plain?: string;
  /** What Odo has to say about it, from the store room. It is only his opinion. */
  readonly odo?: string;
  /** Something about whoever is calling is slightly wrong. */
  readonly odd?: boolean;
  /** On the glass, when it is not simply whoever is calling. */
  readonly look?: GlassLook;
  /** On the glass, it rings until somebody answers. The others are put through by themselves. */
  readonly rings?: true;
  /** It rings, and cannot be ignored. */
  readonly insists?: true;
  /** The picture on the news, and the two lines under it. */
  readonly news?: { readonly of: FigureId; readonly headline: string; readonly under: string };
  /** In a key scene, a lasting name for each line, by which its recorded voice will be found. Never change one. */
  readonly voiced?: readonly string[];
  /** The rock that pays and is paid. Anvil when it is not given. */
  readonly rock?: number;
  /** A picture instead of the caller, for something found. */
  readonly scene?: { readonly art: string; readonly title: string; readonly where: string };
}

/** The lasting names of all that may still be said in this call: its own lines, then what follows each reply, and so on. */
export function voicesInCall(call: Call): string[] {
  const all = [call];
  for (const { replies } of all) all.push(...replies.flatMap(({ after }) => after ?? []));
  return all.flatMap(({ voiced }) => voiced ?? []);
}

/** What the story so far has to do with who calls. */
export interface Charter { readonly truth: TruthId | null; readonly path: readonly ContractId[]; /** How the charter before this one ended. */ readonly before: EndingId | null; /** What was settled in the new story, and how that ended. */ readonly tale?: Tale | null; readonly ended?: End | null }
/** For a contract that stands by itself. */
export const NO_CHARTER: Charter = { truth: null, path: [], before: null };
export type When = (state: GameState, charter: Charter) => boolean;

/** What one contract adds to its calls in src/story/contracts.ts. A call that is not in `when` never comes. */
export interface ContractCalls {
  readonly when: Readonly<Record<string, When>>;
  readonly deeds?: Readonly<Partial<Record<TaleDeed, readonly Command[]>>>;
  /** What the first answer to a call will bring as things are, where the words in src/story could promise too much. */
  readonly likely?: Readonly<Partial<Record<string, (state: GameState) => string>>>;
  /** What a deed comes to exactly, for one that is asked about twice. */
  readonly sure?: Readonly<Partial<Record<TaleDeed, (state: GameState) => string>>>;
  /** Those that ring in the middle of a raid too. In the new story the others wait until it is over. */
  readonly alarms?: readonly string[];
  /** Those that ring, and that nobody can ignore here, though they can elsewhere. */
  readonly insists?: readonly string[];
}

const isCost = (effect: Effect): boolean => ('credits' in effect && effect.credits < 0) || ('crates' in effect && effect.crates.n < 0) || ('people' in effect && effect.people < 0);

/** Ends a call in which every other answer has a price, or brings nothing, so that nobody is ever stuck in one. */
const NOT_TODAY: Written['replies'][number] = { text: 'Not today', likely: 'Costs nothing, and brings nothing.' };

/** Why an answer could not bring what it says, in words for the player: rocks cannot light up when none are dark, and a ship needs a berth. Null when it can. */
export function useless(state: GameState, reply: Reply): string | null {
  if (reply.then.some(({ type }) => type === 'askCourt')) return undecided(state, 'asked');
  const effects = reply.then.flatMap((command) => (command.type === 'effect' ? [command.effect] : []));
  if (effects.some((effect) => 'scan' in effect) && allSeen(state)) return 'Every rock is lit already.';
  return effects.some((effect) => 'ship' in effect) && !hasBerth(state) ? 'Every berth is taken.' : null;
}

/** In the new story, what a loss of trust comes to as things are: nothing where there is none left, and ships where it is the last. */
function trusting(state: GameState, effects: readonly Effect[], likely: string): string {
  const [loss] = effects.flatMap((effect) => ('trust' in effect && effect.trust.n < 0 ? [effect.trust] : []));
  if (state.tale === null || loss === undefined) return likely;
  const left = state.relations.trust[loss.who], name = shortOf(loss.who, state);
  if (left === 0) return likely.replace(/1 trust with [^.,]+(, who [^.]+)?/, `no trust, as ${name} has none left`);
  return left + loss.n <= 0 && canAnger(state, loss.who) ? `${likely} That leaves ${name} at 0, and ships come for us.` : likely;
}

interface Around {
  readonly deeds?: ContractCalls['deeds'];
  readonly sure?: ContractCalls['sure'];
  readonly likely?: ContractCalls['likely'];
  /** What this charter has come to, for what is only said to some. */
  readonly now?: SoFar | undefined;
  /** Where everything a reply brings lands. Anvil when it is not given. */
  readonly rock?: number;
  /** What tells the game that this reply was given, by its place among them. -1 is for "Not today". */
  readonly close?: (reply: number) => readonly Command[];
}
/** What is said to an answer, one after another. */
const afterwards = (state: GameState, id: string, all: readonly TaleTalk[], now?: SoFar): Call | undefined => all.filter(({ only }) => now === undefined || isFor(only, now)).reduceRight<Call | undefined>((next, talk, n) => ({
  ...toCall(state, { ...talk, id: `${id}-after-${n}`, replies: [] }), page: true, replies: [{ text: next === undefined ? 'All right' : 'Go on', then: [], ...(next === undefined ? {} : { after: next }) }],
}), undefined);
export function toCall(state: GameState, { replies, ...call }: Omit<Written, 'when'>, { deeds = {}, sure = {}, likely: brings = {}, rock = 0, now, close = () => [] }: Around = {}): Call {
  const { id } = call, ready = ({ text, likely: usual, effects = [], deed, sure: always, leaves, after = [] }: Written['replies'][number], n: number): Reply => {
    const likely = n === 0 ? brings[id]?.(state) ?? usual : usual, cost = effects.filter(isCost), exact = (deed === undefined ? undefined : sure[deed]?.(state)) ?? always, next = afterwards(state, id, after, now);
    return {
      text, ...(likely === undefined ? {} : { likely: trusting(state, effects, likely) }), ...(exact === undefined ? {} : { sure: exact }), ...(cost.length === 0 ? {} : { cost }),
      then: [...effects.filter((effect) => !isCost(effect)).map((effect) => ({ type: 'effect', rock, effect }) as const), ...(deed === undefined ? [] : deeds[deed] ?? []), ...close(n)],
      ...(leaves === undefined ? {} : { leaves: LASTING + leaves }), ...(next === undefined ? {} : { after: next }),
    };
  };
  const all = replies.map(ready);
  return { ...call, rock, replies: all.some((reply) => reply.cost === undefined && useless(state, reply) === null) ? all : [...all, ready(NOT_TODAY, -1)] };
}
