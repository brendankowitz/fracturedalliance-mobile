import type { GameState } from '@game/state';
import type { GameEvent } from '@game/systems';
import type { Noise } from './joining/Meeting';

/** Something that can be on the canvas while a contract is played. `Look` is what the player holds over it. */
export interface Scene<Look> {
  /** Fits it into what the panels leave free. Called at once, and whenever the panels or the screen change. */
  resize(top: number, bottom: number): void;
  /** What has just happened, for bangs and sparks. Whatever happened on another rock than `rock` is to be left out. */
  events(state: GameState, rock: number, events: readonly GameEvent[]): void;
  /** `part` is how far it is to the next tick, from 0 to 1. `dt` is real seconds. */
  draw(state: GameState, rock: number, look: Look, part: number, dt: number): void;
  /** Cues for what only the picture knows the moment of, since it was last asked. */
  heard?(): readonly Noise[];
  destroy(): void;
}
