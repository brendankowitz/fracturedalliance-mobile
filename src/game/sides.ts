/** The Elder and Odo at war, and us between them: whom we stand with, what we are lent for it, and the raids of the one we refused. */
import { loadedNow, siloRoom, WARHEADS, type Warhead } from './barrage';
import type { Carry } from './carry';
import { count, list, one, orNull, shape } from './check';
import { DAY } from './content';
import { fleet, hasBerth } from './fleet';
import { CRAFT_HULLS, type CraftHull } from './hulls';
import { ANNOUNCED_DAYS, atPeace, comeFor, isBroken, raidsBy, ring } from './relations';
import { contractOf, type GameState, type Owner, type Rival } from './state';
import type { GameEvent, System } from './systems';

export type Party = 'hollum' | 'grund';
export type Loan = 'ships' | 'missiles';
export interface SidesState {
  /** Whom we stand with: 'nobody' for whoever wants peace, and null until that is decided. */
  ally: Party | 'nobody' | null;
  /** Whichever we have never fought with. */
  loan: Loan;
  /** The tick it is here, or null before the choice and once it has come. */
  due: number | null;
  /** Whether what is lent has come, and whether its missiles still wait for the silo that goes round them. */
  lent: boolean;
  crated: boolean;
  /** What has come and has no room yet: ships without a berth, and warheads that the silo does not hold. */
  waits: { ships: CraftHull[]; missiles: Warhead[] };
  /** What still stands round the command of each. Every hit takes one, and only then does the command feel anything. A rock flown into it does not ask. */
  walls: Record<Party, number>;
}
export interface SidesCommand { readonly type: 'side'; readonly ally: Party | 'nobody' }
export type SidesEvent = { readonly type: 'sided'; readonly ally: Party | 'nobody' } | { readonly type: 'loanHere'; readonly what: Loan }
  /** A hit on a command that its walls took, and how many more they take. */
  | { readonly type: 'walls'; readonly who: Party; readonly left: number };

const OTHER: Readonly<Record<Party, Party>> = { hollum: 'grund', grund: 'hollum' };
/** Days until what we are lent is here. */
const LENDS = 2;
/** What each has to spare. The crew ask around when nobody else will lend a thing. */
export const LENT = {
  ships: { hollum: ['fighter', 'fighter', 'fighter'], grund: ['bastion', 'bastion', 'bastion'], nobody: ['bastion', 'fighter'] },
  missiles: ['decoy', 'decoy', 'scatter', 'scatter', 'blast', 'blast'] satisfies readonly Warhead[],
} as const;

/** The one we said no to, who will not forget it. */
export const refusedBy = ({ sides: { ally } }: GameState): Party | null => (ally === null || ally === 'nobody' ? null : OTHER[ally]);

/** Whether a rock belongs to whoever we stand with. Nothing of ours is fired at them, and nothing is flown into them. */
export const onOurSide = ({ sides: { ally }, rocks }: GameState, rock: number): boolean => ally !== null && rocks.some((colony) => colony.rock === rock && colony.owner === ally);
export const OUR_SIDE = 'They are on our side';

/** Whose command wins the war for us: the one we refused, or either while we stand in the middle. */
export const losers = (state: GameState): readonly Party[] => { const against = refusedBy(state); return against === null ? ['hollum', 'grund'] : [against]; };

/** Whoever is at war with them, and holds against us what we give them. Null when there is no war, or it is over. */
export function enemyOf(state: GameState, who: Rival): Party | null {
  if (who === 'kryll' || contractOf(state).sides === undefined || isBroken(state, who) || isBroken(state, OTHER[who])) return null;
  return OTHER[who];
}

/** How each will come to Tribunal, as far as the contracts so far decide it. */
export function stands({ trust, refused }: Pick<Carry, 'trust' | 'refused'>, who: Party | 'kryll'): 'friend' | 'enemy' | 'neither' {
  const now = trust?.[who] ?? 1;
  return refused === who || now === 0 ? 'enemy' : now >= 3 ? 'friend' : 'neither';
}

/** The walls that still stand round the command of whoever lives there. */
export const wallsOf = ({ sides: { walls } }: GameState, owner: Owner): number => (owner === 'hollum' || owner === 'grund' ? walls[owner] : 0);
/** Whether their walls have taken a hit that was meant for a command, and one of them with it. */
export function walled({ sides: { walls } }: GameState, who: Party, events: GameEvent[]): boolean {
  if (walls[who] === 0) return false;
  walls[who] -= 1;
  events.push({ type: 'walls', who, left: walls[who] });
  return true;
}

/** Ships that we are lent take a berth each, as soon as there is one. */
function moor(state: GameState, events: GameEvent[]): void {
  const { waits } = state.sides;
  while (hasBerth(state)) { const ship = waits.ships.shift(); if (ship === undefined) return; fleet.apply(state, { type: 'effect', rock: 0, effect: { ship } }, events); }
}
function lend(state: GameState, ally: Party | 'nobody', events: GameEvent[]): void {
  const { sides } = state;
  sides.due = null;
  sides.lent = true;
  if (sides.loan === 'ships') { sides.waits.ships = [...LENT.ships[ally]]; moor(state, events); }
  else { state.quick.free.push('silo'); sides.crated = true; }
  events.push({ type: 'loanHere', what: sides.loan });
}
/** What came with the silo goes in as soon as it stands, and what it does not hold as soon as there is room. */
function unpack(state: GameState): void {
  const { sides } = state, room = siloRoom(state);
  if (room === 0) return;
  if (sides.crated) { sides.crated = false; sides.waits.missiles = [...LENT.missiles]; }
  while (loadedNow(state) < room) { const warhead = sides.waits.missiles.shift(); if (warhead === undefined) return; state.barrage.stock[warhead] += 1; }
}
/** Whoever we refused. In the middle it is the one who trusts us least, or the other while a truce holds that one. */
function comesNext(state: GameState): Party | null {
  if (state.sides.ally !== 'nobody') return refusedBy(state);
  const { trust, raids } = state.relations, fresh = raids.hollum.sent <= raids.grund.sent ? 'hollum' : 'grund';
  const [first, second]: readonly [Party, Party] = trust.hollum === trust.grund ? [fresh, OTHER[fresh]] : trust.hollum < trust.grund ? ['hollum', 'grund'] : ['grund', 'hollum'];
  return atPeace(state, first) ? second : first;
}
/** They come by a timetable, for as long as there is a command to send them and no truce to hold them. */
function comeAgain(state: GameState, events: GameEvent[]): void {
  const who = comesNext(state), plan = contractOf(state).sides;
  if (who === null || plan === undefined || isBroken(state, who) || atPeace(state, who) || raidsBy(state, who).length > 0) return;
  const { raids } = state.relations, both = [raids.hollum, raids.grund] as const, sent = both[0].sent + both[1].sent, last = both.reduce<number | null>((late, each) => (each.last === null ? late : Math.max(late ?? 0, each.last)), null), next = last === null ? (plan.first - 1) * DAY : last + plan.every * DAY;
  if (state.tick < next - ANNOUNCED_DAYS * DAY) return;
  ring(state, who, 'attack', events);
  comeFor(state, who, plan.ships[who][Math.min(sent, plan.ships[who].length - 1)] ?? 2, events);
}

export const sides: System = {
  slice: {
    name: 'sides',
    // Put together only when a save is read, because these files import one another.
    whole: (value) => shape<SidesState>({ ally: one(null, 'hollum', 'grund', 'nobody'), loan: one('ships', 'missiles'), due: orNull(count), lent: one(true, false), crated: one(true, false), waits: shape<SidesState['waits']>({ ships: list(one(...CRAFT_HULLS)), missiles: list(one(...WARHEADS)) }), walls: shape({ hollum: count, grund: count }) })(value),
  },
  start(state) {
    state.sides = { ally: null, loan: 'ships', due: null, lent: false, crated: false, waits: { ships: [], missiles: [] }, walls: { ...(contractOf(state).sides?.walls ?? { hollum: 0, grund: 0 }) } };
  },
  apply(state, command, events) {
    if (command.type !== 'side') return false;
    if (contractOf(state).sides === undefined || state.sides.ally !== null) return true;
    state.sides.ally = command.ally;
    state.sides.due = state.tick + LENDS * DAY;
    events.push({ type: 'sided', ally: command.ally });
    return true;
  },
  carryOut: (state) => (contractOf(state).sides === undefined ? {} : { refused: refusedBy(state) }),
  step(state, events) {
    const { ally, due, crated, waits } = state.sides;
    if (ally === null) return;
    if (due !== null && state.tick >= due) lend(state, ally, events);
    if (waits.ships.length > 0) moor(state, events);
    if (crated || waits.missiles.length > 0) unpack(state);
    if (state.tick % DAY === 0) comeAgain(state, events);
  },
};
