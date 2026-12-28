/** The short scenes of the new story: when each of them is due, what is written over it, and a way to look at one by itself. How they are drawn is in src/render/scenes. */
import type { GameState } from '@game/state';
import { DAY } from '@game/content';
import { LASTING, newProfile, type Profile, type ProfileStore } from '@progress/profile';
import type { SceneId } from '@render/scenes/tell';
import type { Told } from '@render/scenes/Told';

/** What is written over each, from and to a moment in seconds. The halls need no words. */
export const SAID: Readonly<Record<SceneId, readonly { readonly from: number; readonly to: number; readonly text: string }[]>> = {
  opening: [{ from: 0.7, to: 5.4, text: 'The last crew of Anvil is going home.' }, { from: 8.8, to: 13.2, text: 'The next captain is you.' }],
  halls: [],
  odo: [{ from: 1.1, to: 5, text: 'Far out in the belt: Uncle Odo\'s ship.' }],
};
/** What each shows, for whoever cannot see it. */
export const SHOWS: Readonly<Record<SceneId, string>> = {
  opening: 'Anvil by night. The last crew leaves, the lights go out, and a small ship comes. Then the lights go on again.',
  halls: 'A dark hall of stone on a rock of its own. One window lights up, then all of them, until it is a new star over Anvil.',
  odo: 'Half of a ship, adrift. Its lamps go out one after another.',
};
/** Seconds to wait for the pictures of a scene. Nobody is kept from the game for longer by something that is only to be looked at. */
export const PATIENCE = 4;

/** Kept with the calls that were heard, for as long as the charter goes on. */
export const SEEN: Readonly<Record<'halls', string>> = { halls: `${LASTING}scene-halls` };
/** Kept in the same way, in every charter that was signed since there are scenes: in one of those, a scene that is not marked as seen never was. */
export const HAS_SCENES = `${LASTING}has-scenes`;
/** The call that the halls come before, and the day from which it can. */
export const LIGHT = { call: '1-light', day: 32 } as const;

/** A charter begins with a scene only if it is the first one, and begins at the beginning. */
export const opens = ({ tale, charter, contract, run, flown }: Profile): boolean => tale !== null && charter === 1 && contract === '1' && run === null && !flown;
/** Whether the halls are still to be seen in this contract. A charter from before there were scenes may have seen the light in a try that is over, and nobody knows. */
export const awaitsLight = ({ tale, attempts }: Profile, { mode, contract }: GameState, heard: readonly string[]): boolean =>
  tale !== null && mode === 'contract' && contract === '1' && !heard.includes(SEEN.halls) && (attempts === 0 || heard.includes(HAS_SCENES));
/** Whether that moment has gone by already: once he has called about it. A raid or another call can keep him waiting beyond the day. A charter from before there were scenes goes by the day alone. */
export const isPastLight = ({ tick }: GameState, heard: readonly string[]): boolean => (heard.includes(HAS_SCENES) ? heard.includes(LIGHT.call) : tick >= (LIGHT.day - 1) * DAY);
/** Whether we have just come to the contract in which his ship is lost. It is landed on only once. */
export const losesOdo = ({ tale, contract, run, flown }: Profile): boolean => tale !== null && (contract === '3a' || contract === '3b') && run === null && !flown;

/** One of them, while it is up. */
export class Showing {
  readonly id: SceneId;
  /** What comes after it, whether it was seen or skipped. */
  readonly then: () => void;
  said = '';
  /** Seconds that its pictures have kept us waiting. */
  #waited = 0;

  constructor(id: SceneId, then: () => void) { this.id = id; this.then = then; }

  /** Once a frame, with what is on the canvas, if it is there yet. Returns whether there is something else to say, and whether it is over. */
  step(told: Pick<Told, 'age' | 'done' | 'failed'> | null, seconds: number): { readonly news: boolean; readonly over: boolean } {
    const age = told?.age ?? null, before = this.said;
    if (age === null) { this.#waited += seconds; return { news: false, over: told?.failed === true || this.#waited >= PATIENCE }; }
    this.said = SAID[this.id].find(({ from, to }) => age >= from && age < to)?.text ?? '';
    return { news: this.said !== before, over: told?.done === true };
  }
}

/** What `?scene=` asks for, or null. */
export function sceneIn(search: string): SceneId | null {
  const asked = new URLSearchParams(search).get('scene');
  return asked === 'opening' || asked === 'halls' || asked === 'odo' ? asked : null;
}
/** Keeps nothing, so that whoever only looks at a scene still has their own game afterwards. With `&calm` it is shown with less movement. */
export function sceneStore(search: string): ProfileStore {
  const fresh = newProfile(1), calm = new URLSearchParams(search).has('calm');
  let text: string | null = JSON.stringify(calm ? { ...fresh, settings: { ...fresh.settings, calm: true } } : fresh);
  return { read: () => text, write: (now) => { text = now; } };
}
