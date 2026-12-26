/** The caretakers: for some days Concord's repair machines put everything back where it was at midnight, and glue it there. People who have nothing else to do can talk them out of it. */
import { share, supply } from './colony';
import { BUILDINGS, DAY } from './content';
import { areTidying } from './glue';
import { mixSeed } from './rng';
import { at, finished, type GameState } from './state';
import type { GameEvent } from './systems';

/** One building of ours that they are busy with. */
export interface Mark {
  /** The building's. */
  readonly id: number;
  glued: boolean;
  /** The tick the glue comes. */
  due: number;
  /** Ticks that one person has to talk until it is off again. */
  left: number;
}
/**
 * Days they stay, flags they put up in a day, and how long a flag stands before the glue. In the middle they are in a hurry.
 * We are lost once `most` buildings are glued. A flag is talked away in so many days by one person, and glue takes longer.
 */
export const CARE = { days: 10, flags: 1, notice: 1, high: { from: 4, days: 3, flags: 4 }, most: 6, talk: { flag: 8.5, glue: 12 }, lent: 6 } as const;

const dayOfCare = ({ tick, crisis }: GameState): number => Math.floor((tick - crisis.due) / DAY);
const isHurry = (state: GameState): boolean => areTidying(state) && dayOfCare(state) >= CARE.high.from && dayOfCare(state) < CARE.high.from + CARE.high.days;
export const gluedNow = ({ crisis: { marks } }: Pick<GameState, 'crisis'>): number => marks.filter(({ glued }) => glued).length;

/** Whoever has no job, and those a friend has lent us. When we go all out it is everybody: nobody raids us, so what else runs can do without them for a while. */
export function talkers({ crisis, rocks: [anvil] }: GameState, out = crisis.hard): number {
  return CARE.lent + (out ? anvil.people : Math.max(0, anvil.people - anvil.buildings.reduce((sum, { on, kind }) => sum + (on ? BUILDINGS[kind].workers : 0), 0)));
}

/** Whether everyone would still have air, water and a bed with these stopped, as far as they have now. Each counts on its own: too few beds are no reason to take the air. A hired tank is left out, because the glue may well outlast it. */
function canSpare(state: GameState, ids: readonly number[]): boolean {
  const anvil = { ...state.rocks[0], tanks: { air: 0, water: 0 } }, without = { ...anvil, buildings: anvil.buildings.map((b) => ({ ...b, hurt: b.hurt || ids.includes(b.id) })) };
  share(state, without);
  const now = supply(state, anvil), then = supply(state, without);
  return (['housing', 'air', 'water'] as const).every((need) => then[need] >= Math.min(anvil.people, now[need]));
}

/** They put a flag on something that we can do without, and never on the command centre. */
function putFlag(state: GameState): void {
  const { crisis: { marks }, rocks: [anvil], seed, tick } = state, ids = marks.map(({ id }) => id);
  const able = anvil.buildings.filter((b) => b.kind !== 'command' && finished(b) && !b.hurt && !ids.includes(b.id) && canSpare(state, [...ids, b.id])), next = able[mixSeed(seed, tick) % able.length];
  if (next !== undefined) marks.push({ id: next.id, glued: false, due: tick + CARE.notice * DAY, left: CARE.talk.flag * DAY });
}

/** All of them talk about one thing at a time: what the player chose, or the flag that has stood longest, or else the glue. */
export const talkedTo = ({ crisis: { marks, first } }: Pick<GameState, 'crisis'>): Mark | undefined => marks.find(({ id }) => id === first) ?? marks.find(({ glued }) => !glued) ?? marks[0];

/** One tick of it. Says how it ended, when it has. */
export function stepCare(state: GameState, events: GameEvent[]): 'held' | 'lost' | null {
  const { crisis, rocks: [anvil], tick } = state;
  if (!areTidying(state)) return null;
  // They leave before they glue what they flagged a day ago.
  if (tick >= crisis.due + CARE.days * DAY) return 'held';
  if (tick === crisis.due) { crisis.news.push('arrival'); events.push({ type: 'caretakersCame' }); }
  if (tick === crisis.due + CARE.high.from * DAY) { crisis.news.push('middle'); events.push({ type: 'caretakersHurry' }); }
  crisis.marks = crisis.marks.filter(({ id }) => anvil.buildings.some((b) => b.id === id));
  if ((tick - crisis.due) % Math.round(DAY / (isHurry(state) ? CARE.high.flags : CARE.flags)) === 0) putFlag(state);
  for (const mark of crisis.marks) {
    if (mark.glued || tick < mark.due) continue;
    // Something else has stopped since the flag went up, and without this one somebody would go short. They wait, and ask again.
    if (!canSpare(state, crisis.marks.flatMap(({ id, glued }) => (glued || id === mark.id ? [id] : [])))) { mark.due += DAY / 2; continue; }
    mark.glued = true;
    mark.left = CARE.talk.glue * DAY;
    events.push({ type: 'glued', id: mark.id });
  }
  const now = talkedTo(state);
  if (now !== undefined) {
    now.left -= talkers(state);
    if (now.left <= 0) {
      crisis.marks = crisis.marks.filter((mark) => mark !== now);
      if (now.glued) events.push({ type: 'freed', id: now.id });
    }
  }
  return gluedNow(state) >= CARE.most ? 'lost' : null;
}

/** How many ticks so many people need for what is left. They start on the next thing with the tick after. */
export const talkTicks = (left: number, people: number): number => Math.ceil(left / people);
/** Whether a flag is glue by the time they have talked it away. On its last tick the glue comes first. */
export const comesLate = ({ tick }: GameState, { due }: Mark, ticks: number): boolean => tick + ticks >= due;
/** Whether some flag turns to glue before those who have no job get to it. */
export function isFlagLate(state: GameState): boolean {
  const pace = talkers(state, false);
  let ticks = 0;
  // In the order in which they talk: what the player chose, which can be a glued one, and then the flags.
  const { marks, first } = state.crisis, chosen = marks.filter(({ id }) => id === first), flags = marks.filter(({ id, glued }) => id !== first && !glued);
  return [...chosen, ...flags].some((mark) => { ticks += talkTicks(mark.left, pace); return !mark.glued && comesLate(state, mark, ticks); });
}
/** Whether those who have no job are too few: a flag is late, or half of what we may lose is glued already. */
export const areBehind = (state: GameState): boolean => gluedNow(state) >= CARE.most / 2 || isFlagLate(state);

/** The player sends everybody to one building first. */
export function sendTo(state: GameState, cell: number): void {
  const b = at(state.rocks[0], cell);
  if (b !== undefined && state.crisis.marks.some(({ id }) => id === b.id)) state.crisis.first = b.id;
}
