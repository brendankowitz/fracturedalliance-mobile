import type { Colony, GameState } from '@game/state';
import type { GameEvent } from '@game/systems';
import type { Cue } from '../audio/cues';

type Kind = GameEvent['type'];
/** The event of one type, though it may share its shape with others. */
type EventOf<Type extends Kind, Event = GameEvent> = Event extends { readonly type: infer Types } ? (Type extends Types ? Event : never) : never;

/** All that one system has to say to the player outside its own view. */
export interface Tells {
  /** A line for a few seconds, when something has just happened. The last one in a tick is the one that shows. */
  readonly notes?: { readonly [Type in Kind]?: (event: EventOf<Type>, state: GameState) => string | null };
  readonly cues?: Partial<Readonly<Record<Kind, Cue>>>;
  /** Advice that cannot wait, or null. Systems are asked in the order of `TELLS`, and the first answer shows. */
  readonly urgent?: (state: GameState, colony: Colony) => string | null;
  /** Advice for when nothing is urgent. */
  readonly calm?: (state: GameState, colony: Colony) => string | null;
}
