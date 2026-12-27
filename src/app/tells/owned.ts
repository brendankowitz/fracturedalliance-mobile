/** What there is to say in the belt that is all ours. */
import { supply } from '@game/colony';
import { DAY, type Kind } from '@game/content';
import { crewOf, goersOf, goingOf, idleOn, isOwned, wantOut } from '@game/owned';
import { finished, type GameState } from '@game/state';
import { hauler, staysFor } from '@game/trade';
import type { Tells } from './tells';
import { where } from '../where';
import { days } from './words';

/** Who works in what, and what they call it. */
const CREWS: Readonly<Partial<Record<Kind, readonly [who: string, what: string]>>> = {
  mine: ['miners', 'mine'], refinery: ['smelters', 'refinery'], canteen: ['cooks', 'canteen'], popgun: ['gunners', 'pop gun'], turret: ['gunners', 'turret'], catcher: ['gunners', 'catcher'], engine: ['stokers', 'engine'], silo: ['gunners', 'silo'],
};
/** The crew that has had enough, and what they work in. Null when everybody who is left is without work. */
export function tired(state: GameState): { readonly who: string; readonly what: string; readonly cell: number } | null {
  const b = crewOf(state), names = b && CREWS[b.kind];
  return b === undefined || names === undefined ? null : { who: names[0], what: names[1], cell: b.cell };
}
/** Which hauler all this is about: the one that is here, or else the next one. */
export const thisOne = (state: GameState): string => (hauler(state).docked ? 'This hauler' : 'The next hauler');
const goes = (n: number, state: GameState): string => (n === 0 ? `${thisOne(state)} goes without them.` : `${thisOne(state)} takes ${n} of them.`);

export const ownedTells: Tells = {
  notes: {
    peoplePaid: (_, state) => `They have unpacked. ${goes(0, state)}`,
    closeDown(_, state) {
      const go = goersOf(state), stay = wantOut(state) - go;
      return `Closed for good. ${stay === 0 ? '' : `${stay} of them ${stay === 1 ? 'has' : 'have'} found something else to do. `}${goes(go, state)}`;
    },
    shut: ({ frees }) => `Shut. ${frees ? 'Its people are free for other work, and it' : 'It'} costs nothing.`,
    opened: () => 'Open again.',
    lightSeen: () => 'There is a light on the empty rock. Somebody could go and look: open Trade.',
    sentOut: () => 'They have gone to look. They are back when two more haulers have left.',
    broughtBack: ({ is, brings }) => (is === 'people' ? `They are back, and ${brings} more with them. Somebody had stayed there.` : `They are back, with ${brings} credits. There was nobody to give them to.`),
  },
  cues: { peoplePaid: { name: 'sell', pitch: -4 }, closeDown: { name: 'powerCut', pitch: -3 }, shut: { name: 'powerCut' }, opened: { name: 'built' }, lightSeen: { name: 'gate' }, broughtBack: { name: 'gate', pitch: 3 } },
  urgent(state, colony) {
    if (!isOwned(state)) return null;
    const { lack, of, crew } = goingOf(state), clock = hauler(state), go = (n: number): string => `${n} ${n === 1 ? 'leaves' : 'leave'} in ${days(staysFor(state))}`;
    if (clock.docked && staysFor(state) <= 2 * DAY) {
      // Nothing in Trade keeps those.
      if (lack > 0) return `${go(lack)}: not enough ${of}.`;
      if (state.owned.answer === null && crew > 0) return `${go(crew)}: open Trade.`;
    }
    // Nobody will come to run them, so what matters less has to make room for what matters more.
    const plan = supply(state, colony), idle = colony.buildings.some((b) => finished(b) && !b.hurt && !b.on && b.shut !== true);
    return idle && plan.powerUsed + 1 <= plan.power ? 'Too few people for all of it. Tap a building you can spare, and shut it.' : null;
  },
  calm(state) {
    if (!isOwned(state)) return null;
    const { light, answer } = state.owned, crew = tired(state), free = idleOn(state);
    if (light !== null && light.back === null) return `A light on the empty rock. ${free >= light.needs ? `${light.needs} without work could look: open Trade.` : `It takes ${light.needs} without work, and you have ${Math.max(0, free)}.`}`;
    return answer === null && crew !== null ? `The ${crew.who} have had enough, in the ${crew.what} ${where(crew.cell)}.` : null;
  },
};
