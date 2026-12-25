import { areBehind, CARE, gluedNow } from '@game/care';
import { RECALL } from '@game/crisis';
import { BUILDINGS, DAY } from '@game/content';
import { areTidying } from '@game/glue';
import { at, finished, isEnemy, type Building, type Colony, type GameState } from '@game/state';
import { emberADay, enginesHere, FALL, forecast, isFalling, openBells } from '@game/tide';
import { shootsShips } from '@game/turrets';
import type { Tells } from './tells';
import { days } from './words';

/** From here on the slipping is a danger. */
const NEAR = 0.6;
/** What the header counts down to, in the place of the raids that have stopped. */
export function crisisWatch(state: GameState): { readonly text: string; readonly near: boolean; readonly part?: number } | null {
  const { crisis: { now, over, due, waves, closer, slip }, tick } = state;
  if (now === null || over !== null) return null;
  if (now === 'tide') return isFalling(state) ? { text: `Slipped ${Math.floor(slip * 100)}%`, near: slip >= NEAR, part: slip } : { text: `Tide in ${days(due - tick)}`, near: false };
  if (now === 'caretakers') { const glued = gluedNow(state); return areTidying(state) ? { text: `Tidied ${glued} of ${CARE.most}`, near: glued >= CARE.most * NEAR, part: glued / CARE.most } : { text: `Caretakers in ${days(due - tick)}`, near: false }; }
  if (closer !== null) return { text: 'Closing ship', near: true };
  return waves > 0 ? { text: `Wave ${waves} of ${RECALL.escorts.length}`, near: true } : { text: `Recall in ${days(due - tick)}`, near: false };
}

const several = (n: number, one: string): string => (n === 0 ? `no ${one}` : `${n} ${one}${n === 1 ? '' : 's'}`);

/** What the tide asks for most just now, or null. */
function pressing(state: GameState, colony: Colony): string | null {
  if (!isFalling(state)) return null;
  const { hard } = state.crisis, { ember } = colony.stores, engines = enginesHere(state).length;
  if (engines === 0) {
    const built = colony.buildings.filter(({ kind }) => kind === 'engine');
    return built.length === 0 ? 'Nothing holds us. Build an engine.' : built.some(finished) ? 'No engine runs. Give one power, a worker or a repair.' : 'The engine is still being built.';
  }
  const odo = state.quick.stock > 0 ? 'Odo sells it at cost.' : 'Odo has more after the next hauler.';
  if (ember === 0 && state.crisis.fuel < emberADay(state)) return `The engines have no ember. ${odo}`;
  // From here on it asks only for what turns a loss into a win, so that the hauler has its say while we hold.
  if (forecast(state, engines, hard) < 1) return null;
  if (forecast(state, engines, hard, true) < 1) return `The ember lasts ${days((ember * DAY + state.crisis.fuel) / emberADay(state))} more. ${odo}`;
  if (!hard) return 'We are slipping. Tap Burn!';
  return openBells(state).length > 0 ? 'We are still slipping. Build one more engine.' : 'We are slipping, and burn all we can.';
}
/** How to get ready for it. */
function preparing(state: GameState, colony: Colony): string {
  const { due } = state.crisis, wait = `The tide comes in ${days(due - state.tick)}.`, engines = colony.buildings.filter(({ kind }) => kind === 'engine').length, bells = openBells(state), built = bells.map((cell) => at(colony, cell)).filter((b) => b !== undefined), [first] = built;
  if (engines === 0) return first !== undefined && built.length === bells.length ? `${wait} Clear the ${BUILDINGS[first.kind].name.toLowerCase()} on a lit square, for an engine.` : `${wait} Build an engine on a lit square.`;
  return `${wait} You have ${several(engines, 'engine')} and ${colony.stores.ember} ember. With Burn on, ${Math.ceil(engines * FALL.days * FALL.ember * 2)} last to the end.`;
}

/** Whether everybody has to help against the caretakers, or can go back to work. */
function talking(state: GameState): string | null {
  const { hard, marks } = state.crisis;
  if (!areTidying(state)) return null;
  if (!hard && areBehind(state)) return marks.some(({ glued }) => !glued) ? 'They glue faster than we can talk. Tap All out!' : `${marks.length} buildings are glued. Tap All out to talk them free!`;
  if (!hard) return null;
  return marks.length === 0 ? 'No flag is left. Tap All out again, and the mines go on.' : null;
}

export const crisisTells: Tells = {
  notes: {
    waveCame: ({ wave }) => `Wave ${wave} of ${RECALL.escorts.length}.`,
    glued: ({ id }, { rocks: [{ buildings }] }) => { const b = buildings.find((one) => one.id === id); return b === undefined ? null : `They have glued the ${BUILDINGS[b.kind].name.toLowerCase()}. Tap it to send our people there.`; },
    freed: ({ id }, { rocks: [{ buildings }] }) => { const b = buildings.find((one) => one.id === id); return b === undefined ? null : `The ${BUILDINGS[b.kind].name.toLowerCase()} is out of the glue.`; },
    crisisHeld: (_, { crisis: { now } }) => (now === 'tide' ? 'The tide has turned. We are still here!' : now === 'caretakers' ? 'The caretakers have gone home. We are still untidy!' : 'The closing ship is down. The belt stays open!'),
    crisisLost: (_, { crisis: { now } }) => (now === 'tide' ? 'We have slipped all the way.' : now === 'caretakers' ? 'We have been tidied up.' : 'They have closed the belt, and gone home.'),
    enginesOut: () => 'The engines have gone out!',
  },
  cues: { crisisWarned: { name: 'call' }, tideCame: { name: 'roar', strength: 1.3 }, highTide: { name: 'roar', pitch: -4, strength: 1.5 }, enginesOut: { name: 'cough' }, caretakersCame: { name: 'call' }, caretakersHurry: { name: 'call', pitch: 3 }, glued: { name: 'place', pitch: -7 }, freed: { name: 'built', pitch: 3 }, crisisHeld: { name: 'won' }, crisisLost: { name: 'powerCut' } },
  urgent(state, colony) {
    const { now, over } = state.crisis;
    if (now === 'tide') return pressing(state, colony);
    if (now === 'caretakers') return talking(state);
    if (now === null || over !== null || !colony.ships.some((ship) => isEnemy(colony, ship))) return null;
    const turrets = colony.buildings.filter(shootsShips);
    if (turrets.length === 0) return 'We have no turret. Build one!';
    if (!turrets.some(({ on }) => on)) return 'No turret runs. Give one power, a worker or a repair.';
    return colony.alert ? null : 'Tap Alert! Every turret fires twice as fast.';
  },
  calm(state, colony) {
    const { now, over, waves, due } = state.crisis, standing = (what: (b: Building) => boolean): number => colony.buildings.filter((b) => what(b) && finished(b)).length;
    if (now === 'tide' && over === null) return isFalling(state) ? null : preparing(state, colony);
    // Before the caretakers there is nothing to build, and the header counts the days.
    return now !== 'recall' || over !== null || waves > 0 ? null : `The recall comes in ${days(due - state.tick)}. You have ${several(standing(shootsShips), 'turret')} and ${several(standing(({ kind }) => kind === 'shield'), 'shield')}.`;
  },
};
