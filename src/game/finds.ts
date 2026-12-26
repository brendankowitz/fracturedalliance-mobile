/**
 * Strange things that scouts turn up. What they say, cost and bring is in src/story/finds.ts. Here is which one comes,
 * where and when, and the effects that no other system has: double digging, hints and what goes into the archive.
 */
import { FINDS, type Choice, type Find } from '../story/finds';
import type { Effect } from '../story/types';
import { beltRock } from './belt';
import { count, flag, list, orNull, shape, text } from './check';
import { DAY } from './content';
import { hasDock } from './fleet';
import { createRng, mixSeed } from './rng';
import { colonyAt, type GameState } from './state';
import type { System } from './systems';

/** A find, and the rock it is on. */
interface Place { readonly id: string; readonly rock: number }
export interface FindsState {
  /** The find that waits for a choice. */
  open: Place | null;
  /** Later steps, and finds that wait for the open one. */
  coming: (Place & { readonly due: number })[];
  /**
   * What finds have unlocked for good, in this contract or before it. Every find seen is there as `find:` and its id,
   * for the archive, and so that it does not come again while there are others.
   */
  unlocks: string[];
  /** Hints about the truth heard in this charter, and whether the last one has still to be read out. */
  hints: number;
  hinting: boolean;
  /** Rocks whose mines dig double, and until when. */
  rich: { readonly rock: number; readonly until: number }[];
}
export type FindsCommand =
  /** Closes the open find. The effects of the choice are commands of their own. */
  | { readonly type: 'found'; readonly choice: number }
  | { readonly type: 'hinted' };
export type FindsEvent = { readonly type: 'find'; readonly rock: number; readonly id: string };

export const RICH_DAYS = 40;
/** A truth has this many hints. After that, and in the new story, papers from the last night are only worth something to a collector. */
const HINTS = 4, SPARE_HINT = 40;

export const findOf = (id: string): Find | undefined => FINDS.find((find) => find.id === id);
export const isRich = (state: GameState, rock: number): boolean => state.finds.rich.some((seam) => seam.rock === rock && seam.until > state.tick);
/** Where the effects of a find land: on its own rock when we live there, and on Anvil when not. */
export const landsOn = (state: GameState, rock: number): number => (colonyAt(state, rock)?.owner === 'us' ? rock : 0);

/** What a choice can do in the open belt, where there is no map and nobody keeps count of trust. */
const works = (effect: Effect): boolean => ['credits', 'crates', 'people', 'tank', 'hurt', 'raid'].some((name) => name in effect);
const good = ({ effects }: Choice): boolean => effects.every(works);
/** Whether this choice can be offered in the open belt. */
export const isQuick = (choice: Choice): boolean => good(choice) && (choice.next === undefined || findOf(choice.next.find)?.choices.some(good) === true);
/** Whether this choice can be offered. Nobody sells a ship where there is no dock to see it in. */
export const isOpen = (state: GameState, choice: Choice): boolean => (state.mode === 'quick' ? isQuick(choice) : hasDock(state) || !choice.effects.some((effect) => 'ship' in effect));

export const SEEN = 'find:';
export const seen = (state: GameState, id: string): boolean => state.finds.unlocks.includes(SEEN + id);
/** One that has not been seen. Once all have been, it may be any. */
function pick(state: GameState): string | undefined {
  const { finds, seed } = state, able = FINDS.filter(({ startable }) => startable);
  const idle = able.filter(({ id }) => !finds.coming.some((find) => find.id === id)), fresh = idle.filter(({ id }) => !seen(state, id));
  const [from, turn] = fresh.length > 0 ? [fresh, able.filter(({ id }) => seen(state, id)).length] : [idle, state.tick];
  return from[Math.floor(createRng(mixSeed(mixSeed(seed, 0xf1d), turn)).next() * from.length)]?.id;
}

/** The next step turns up on some other rock. */
function elsewhere(state: GameState, rock: number): number {
  const others = state.belt.map.filter(({ id, owner }) => id !== rock && id !== 0 && (owner === null || owner === 'us'));
  return others[Math.floor(createRng(mixSeed(state.seed, state.tick)).next() * others.length)]?.id ?? rock;
}

export const finds: System = {
  slice: {
    name: 'finds',
    whole: shape<FindsState>({
      open: orNull(shape<Place>({ id: text, rock: count })), coming: list(shape<FindsState['coming'][number]>({ id: text, rock: count, due: count })),
      unlocks: list(text), hints: count, hinting: flag, rich: list(shape<FindsState['rich'][number]>({ rock: count, until: count })),
    }),
  },
  start(state) { state.finds = { open: null, coming: [], unlocks: [], hints: 0, hinting: false, rich: [] }; },
  carryIn(state, { unlocks, hints }) { state.finds.unlocks = [...unlocks]; state.finds.hints = hints; },
  carryOut: ({ finds: { unlocks, hints } }) => ({ unlocks: [...unlocks], hints }),
  apply(state, command, events) {
    const { finds: mine } = state;
    if (command.type === 'found') {
      const { open } = mine, next = open === null ? undefined : findOf(open.id)?.choices[command.choice]?.next;
      if (open === null) return true;
      if (next !== undefined) mine.coming.push({ id: next.find, rock: elsewhere(state, open.rock), due: state.tick + next.days * DAY });
      mine.open = null;
      return true;
    }
    if (command.type === 'hinted') { mine.hinting = false; return true; }
    if (command.type !== 'effect') return false;
    const { effect, rock } = command;
    if ('rich' in effect) {
      // What made them dig double may be on another rock than whoever puts a stop to it.
      mine.rich = effect.rich ? mine.rich.filter((seam) => seam.rock !== rock) : [];
      if (effect.rich) mine.rich.push({ rock, until: state.tick + RICH_DAYS * DAY });
    } else if ('unlock' in effect) mine.unlocks = [...new Set([...mine.unlocks, effect.unlock])];
    else if ('plateHint' in effect) {
      if (state.tale === null && mine.hints < HINTS) { mine.hints += 1; mine.hinting = true; } else state.credits += SPARE_HINT;
    } else return false;
    events.push(command);
    return true;
  },
  step(state, events) {
    const { finds: mine } = state;
    for (const event of [...events]) {
      if (event.type !== 'odd') continue;
      const id = pick(state);
      if (id !== undefined) mine.coming.push({ id, rock: event.rock, due: state.tick });
    }
    if (mine.open !== null) return;
    const due = mine.coming.find((find) => find.due <= state.tick);
    if (due === undefined) return;
    mine.coming = mine.coming.filter((find) => find !== due);
    mine.open = { id: due.id, rock: due.rock };
    if (!seen(state, due.id)) mine.unlocks.push(SEEN + due.id);
    events.push({ type: 'find', rock: due.rock, id: due.id });
    // Whoever went there to look has lit the place.
    const rock = beltRock(state, due.rock);
    if (rock !== undefined && !rock.seen) { rock.seen = true; events.push({ type: 'lit', rock: rock.id }); }
  },
};
