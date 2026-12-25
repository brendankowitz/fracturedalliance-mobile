/** What the caretakers have done to us, for whoever only has to know that. Their rules are in care.ts. */
import type { Building, GameState } from './state';

export const isCare = ({ crisis: { now, over } }: Pick<GameState, 'crisis'>): boolean => now === 'caretakers' && over === null;
/** While they are here. */
export const areTidying = (state: GameState): boolean => isCare(state) && state.tick >= state.crisis.due;
/** What they have put on a building: a flag, and a day later the glue. Null when it has neither. */
export const markOn = ({ crisis: { marks } }: Pick<GameState, 'crisis'>, { id }: Building): 'flag' | 'glue' | null => { const mark = marks.find((one) => one.id === id); return mark === undefined ? null : mark.glued ? 'glue' : 'flag'; };
/** Why a building can be neither scrapped nor upgraded just now, in words for the player. Null when it can. To get rid of whatever they have marked would be easier than to talk about it. */
export function stuck(state: GameState, b: Building): string | null {
  const mark = markOn(state, b);
  return mark === null ? null : mark === 'glue' ? 'It is glued' : 'It has a flag';
}
/** Everybody talks to them, and nobody digs. */
export const isAllOut = (state: GameState): boolean => areTidying(state) && state.crisis.hard;
