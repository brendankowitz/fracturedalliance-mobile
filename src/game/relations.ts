/**
 * What rivals think of us, and what follows from it: calls, demands, truces, standing deals, agents, and the raids
 * they send of their own accord. What they say is in src/story/people.ts, and the app picks the words.
 */
import type { Situation } from '../story/people';
import { daysTo } from './belt';
import { count, flag, isRecord, list, number, one, orNull, shape, upTo, type Check } from './check';
import { bank, supply } from './colony';
import { DAY, ORES, TANK, type Ore } from './content';
import { sendOff } from './journeys';
import { clearDay, isWar, planRaid, warning, type Coming } from './raid';
import { isPart } from './pieces';
import { createRng } from './rng';
import { isLast } from './court';
import { enemyOf, refusedBy } from './sides';
import { isCalm } from './storm';
import { colonyAt, contractOf, isEnemy, underAttack, type Colony, type GameState, type Owner, type Rival } from './state';
import type { Command, GameEvent, System } from './systems';
import { newShip, newWarship } from './hulls';
import { hauler, midVisit, priceOf, shipOne } from './trade';
import { isTurret } from './turrets';

export const RIVALS: readonly Rival[] = ['kryll', 'hollum', 'grund'];
export const MOST_TRUST = 5;
/** The trust at which they sign a truce. */
export const TRUCE_TRUST = 3;
/** How long a truce runs, and how many days of it kept earn trust. */
export const TRUCE = { days: 40, earns: 20 } as const;
/** Between the call that sounds slightly wrong and the attack. Never fewer than 6. */
const BREAKING_DAYS = 8;
/** Between an announcement and the raid, and between two raids by somebody who has no trust left at all. */
export const ANNOUNCED_DAYS = 6;
const ANGRY_DAYS = 11;
/** Between any two raids by the same rival, whatever each is about. */
export const APART_DAYS = 8;
/** The first day that each comes at the start of a contract, so that two never come at once. The Grund only pay back. */
const PEACE_DAYS: Readonly<Record<Rival, number>> = { kryll: 34, hollum: 26, grund: Infinity };
export const DEMAND = { answerDays: 8, ships: [2, 2, 3, 3, 4, 4, 5] } as const;
export const GIFT: Readonly<{ crates: number; likes: Readonly<Record<Rival, Ore>> }> = { crates: 10, likes: { kryll: 'greyline', hollum: 'ember', grund: 'verdite' } };

/** A few crates for every hauler, at a share of the market's price. The Elder's people want water instead, and pay a round sum. */
export type DealTerms = { readonly ore: Ore; readonly crates: number; readonly price: number } | { readonly spare: number; readonly pay: number };
export const DEALS: Readonly<Record<Rival, DealTerms>> = {
  kryll: { ore: 'greyline', crates: 4, price: 1.5 }, hollum: { ore: 'ember', crates: 4, price: 1.4 }, grund: { spare: 6, pay: 70 },
};
/** Haulers kept in a row for a point of trust, and missed in a row before they give up on us. */
const DEAL = { earns: 2, ends: 2, everyTicks: 12 } as const;

export type Task = 'look' | 'meddle' | 'frame';
export const AGENTS: Readonly<Record<Task, { readonly cost: number; /** One in so many is caught. */ readonly caught: number }>> = {
  look: { cost: 60, caught: 8 }, meddle: { cost: 120, caught: 4 }, frame: { cost: 150, caught: 3 },
};
export const CAUGHT_TRUST = 2;
export const SLEEP_DAYS = 10;
/** Steps of the map an agent goes in a day, and how long an attack that somebody else is blamed for may last. */
const AGENT_SPEED = 14, BLAME_DAYS = 5;

/** What a call can be about. All but a demand are in src/story/people.ts under the same name. */
export type Topic = 'demand' | 'truceOffer' | 'breakingWarning' | 'attack' | 'orderOffer' | 'agentCaught';
export interface Waiting {
  readonly id: number;
  readonly who: Rival;
  readonly about: Topic;
  /** Which of the ways to say it. The app wraps it round to those there are. */
  readonly line: number;
  /** The order it is about. A save from before two of one buyer could be open says nothing of it. */
  readonly order?: number;
}
export interface StandingDeal {
  readonly who: Rival;
  /** Crates given to the hauler that is here, or that waits out a battle and may come back for the rest. */
  sent: number;
  /** In a row. */
  kept: number;
  missed: number;
  /** Signed while a hauler was in, which is not held against us. */
  fresh: boolean;
}

const perRival = <T>(of: (who: Rival) => T): Record<Rival, T> => ({ kryll: of('kryll'), hollum: of('hollum'), grund: of('grund') });

export interface RelationsState {
  /** From 0 to 5. */
  trust: Record<Rival, number>;
  /** How much of the trust they lost was over something destroyed. That part returns half as fast. */
  grudge: Record<Rival, number>;
  /** Whether half a step back from a grudge has been made. */
  halfway: Record<Rival, boolean>;
  /** The tick a truce was signed, or null without one. */
  truce: Record<Rival, number | null>;
  /** Rivals whose command we have broken. */
  broken: Rival[];
  /** Calls that wait under Comms to be opened. */
  calls: Waiting[];
  /** The last thing each of them said without calling. */
  said: Record<Rival, { readonly about: Situation; readonly line: number } | null>;
  /** How many lines have been said, so that the next is another one. */
  lines: number;
  /** The same for each of them and each thing that they say. Only the new story keeps it, and says everything once before it says anything twice. */
  turns?: Record<string, number>;
  /** Who has had the trust that a gift brings. */
  gifted: Rival[];
  /** Demands made and refused, and the tick by which the one that is open must be answered. */
  demands: { made: number; refused: number; due: number | null; /** Met one after another, with no truce between us. */ row: number };
  /** Truces about to be broken: when the raid comes, and how big it is. */
  breaking: Record<Rival, { readonly due: number; readonly ships: number } | null>;
  /** Raids each has sent over what they think of us, and when the last one lands. */
  raids: Record<Rival, { sent: number; last: number | null }>;
  /** Who has offered a truce and not taken it back. */
  offered: Rival[];
  deals: StandingDeal[];
  /** Rivals whose rock an agent has had a good look at. */
  known: Rival[];
  /** Who will be blamed for our next attack on `who`. `until` is set when that attack begins. */
  blame: { readonly who: Rival; readonly on: Rival; until: number | null } | null;
  /** Hits on the Grund that they have not paid back yet. */
  owed: number;
  /** Who has sent ships to help us in the raid that is on. */
  helper: Rival | null;
}
export type RelationsCommand =
  | { readonly type: 'heard'; readonly call: number }
  | { readonly type: 'answer'; readonly met: boolean }
  | { readonly type: 'truce' | 'deal'; readonly who: Rival }
  | { readonly type: 'present'; readonly who: Rival; readonly ore: Ore }
  | { readonly type: 'agent'; readonly who: Rival; readonly task: Task };
export type RelationsEvent =
  /** `n` is how far it really moved, up or down. */
  | { readonly type: 'trust'; readonly who: Rival; readonly n: number }
  /** We broke it, they did, or it ran out. */
  | { readonly type: 'truceBroken' | 'truceEnded' | 'truceOver'; readonly who: Rival }
  | { readonly type: 'calling' | 'truceSigned' | 'dealSigned' | 'dealKept' | 'dealMissed' | 'dealEnded' | 'help'; readonly who: Rival }
  /** Nobody is left to answer for: calls, orders and deals that were open are closed. */
  | { readonly type: 'letGo'; readonly who: Rival }
  | { readonly type: 'agentDone'; readonly who: Rival; readonly task: Task; readonly caught: boolean };

/** What an agent on the way carries, and the check for it in a save. */
export interface AgentLoad { readonly task: Task }
export const agentLoad = shape<AgentLoad>({ task: one('look', 'meddle', 'frame') });

/** The only way that trust moves. A grudge is for something of theirs destroyed. */
export function changeTrust(state: GameState, who: Rival, n: number, events: GameEvent[], { grudge = false } = {}): void {
  const { relations } = state, before = relations.trust[who];
  if (n < 0) {
    relations.trust[who] = Math.max(0, before + n);
    if (grudge) relations.grudge[who] += before - relations.trust[who];
  }
  for (let step = 0; step < n && relations.trust[who] < MOST_TRUST; step += 1) {
    if (relations.grudge[who] > 0) {
      relations.halfway[who] = !relations.halfway[who];
      if (relations.halfway[who]) continue;
      relations.grudge[who] -= 1;
    }
    relations.trust[who] += 1;
  }
  const moved = relations.trust[who] - before;
  if (moved !== 0) events.push({ type: 'trust', who, n: moved });
}

/** What they are given pleases them, and costs as much with whoever is at war with them. What wins no trust, because a grudge takes it or there is no more to win, costs none. */
function please(state: GameState, who: Rival, events: GameEvent[]): void {
  const enemy = enemyOf(state, who), { trust } = state.relations, before = trust[who];
  changeTrust(state, who, 1, events);
  if (enemy !== null && trust[who] > before) changeTrust(state, enemy, -1, events);
}

/** The same game with relations that can be changed without anybody noticing, for promising exactly what the rules themselves would do. */
export function whatIf(state: GameState): GameState {
  const { relations: now } = state;
  return { ...state, relations: { ...now, trust: { ...now.trust }, grudge: { ...now.grudge }, halfway: { ...now.halfway }, truce: { ...now.truce }, breaking: { ...now.breaking }, blame: now.blame === null ? null : { ...now.blame } } };
}
/** What a gift that they like would do to everybody's trust. */
export function giftBrings(state: GameState, who: Rival): Readonly<Record<Rival, number>> {
  const then = whatIf(state), { trust: now } = state.relations;
  please(then, who, []);
  const { trust } = then.relations;
  return { kryll: trust.kryll - now.kryll, hollum: trust.hollum - now.hollum, grund: trust.grund - now.grund };
}
/** Whether they would trust us more for a favour. Nobody does above the most there is, and a grudge takes the first of it. */
export function wouldTrust(state: GameState, who: Rival): boolean {
  const then = whatIf(state);
  changeTrust(then, who, 1, []);
  return then.relations.trust[who] > state.relations.trust[who];
}

/** Whether a truce holds with them. */
export const atPeace = (state: GameState, who: Rival): boolean => state.relations.truce[who] !== null;
/** Whether nobody is left to talk to, or to send ships: their command is gone, or they have become a part of us. */
export const isBroken = (state: GameState, who: Rival): boolean => state.relations.broken.includes(who) || isPart(state, who);
/** Whether the court has been opened, in the new story. Whoever was asked is a friend, and one that was stormed is empty: either way no ship of Vex's ever comes for us again. Nor does one while we have an appointment there. */
export const isSettled = ({ tale, storm }: GameState, who: Rival): boolean => who === 'kryll' && tale !== null && (tale.vex !== null || storm.phase === 'asked');
/** Whether we stormed them, so that nobody is there any more to sign, buy or be given anything. */
export const hasLeft = ({ tale }: GameState, who: Rival): boolean => who === 'kryll' && tale?.vex === 'stormed';
/** What somebody is to us for good, in the new story: a friend, once they have been asked, or gone, once they have been stormed or pushed. Null for as long as their trust still counts. The court is left as soon as the storm begins. */
export function bondOf({ tale, storm, joining: { pieces }, relations: { broken } }: GameState, who: Rival): 'friend' | 'gone' | null {
  const how = who === 'kryll' ? tale?.vex ?? (storm.how === 'stormed' ? storm.how : null) : pieces.find((piece) => piece.who === who)?.how ?? (who === 'grund' ? tale?.elder : null);
  return how == null ? null : how === 'asked' && !broken.includes(who) ? 'friend' : 'gone';
}
/** Ticks until a truce runs out. */
export function truceLeft(state: GameState, who: Rival): number | null {
  const signed = state.relations.truce[who];
  return signed === null ? null : signed + TRUCE.days * DAY - state.tick;
}

/** Whether somebody else is blamed for what we are doing to them now. */
export const isBlamed = ({ relations: { blame }, tick }: GameState, who: Rival): boolean => blame !== null && blame.who === who && blame.until !== null && tick <= blame.until;

/** Whether an attack on them would be held against somebody else. */
export const isFramed = ({ relations: { blame }, tick }: GameState, who: Rival): boolean => blame !== null && blame.who === who && (blame.until === null || tick <= blame.until);

/** Whether they and we leave each other alone on their rock: under a truce, or because we stand with them. An attack that somebody else is blamed for is one all the same, but nobody attacks their own side. */
export const isSpared = (state: GameState, who: Owner): boolean => who !== 'us' && (state.sides.ally === who || (atPeace(state, who) && !isFramed(state, who)));

/** Called by whoever attacks a rival. Breaking a truce costs all of their trust, and some of everybody else's. */
export function provoke(state: GameState, who: Rival, events: GameEvent[]): void {
  const { relations } = state, { blame } = relations;
  if (blame !== null && blame.who === who) blame.until ??= state.tick + BLAME_DAYS * DAY;
  if (isBlamed(state, who) || !atPeace(state, who)) return;
  relations.truce[who] = null;
  relations.breaking[who] = null;
  events.push({ type: 'truceBroken', who });
  for (const each of RIVALS) changeTrust(state, each, each === who ? -MOST_TRUST : -1, events);
}

/** Which of the ways to say it comes next. */
function nextLine({ relations, tale, seed }: GameState, who: Rival, about: Situation | Topic): number {
  if (tale === null) return relations.lines;
  const turns = relations.turns ??= {}, said = `${who} ${about}`, line = turns[said] ?? seed % 7;
  turns[said] = line + 1;
  return line;
}

/** Has them say something that needs no answer. It shows under their name in Comms. */
export function speak(state: GameState, who: Rival, about: Situation): void {
  state.relations.said[who] = { about, line: nextLine(state, who, about) };
  state.relations.lines += 1;
}
/** Has them call. The call waits until it is opened. A new one about the same thing takes the place of the old. Nobody is there to call for whoever is gone. */
export function ring(state: GameState, who: Rival, about: Topic, events: GameEvent[], order?: number): void {
  if (bondOf(state, who) === 'gone') return;
  const { relations } = state, id = relations.lines;
  // Each order has a call of its own.
  relations.calls = relations.calls.filter((call) => call.who !== who || call.about !== about || call.order !== order);
  relations.calls.push({ id, who, about, line: nextLine(state, who, about), ...(order === undefined ? {} : { order }) });
  relations.lines += 1;
  events.push({ type: 'calling', who });
}
/** The calls that somebody is still there for. A save may hold one of whoever has gone since. */
export const openCalls = (state: GameState): readonly Waiting[] => state.relations.calls.filter(({ who }) => bondOf(state, who) !== 'gone');
/** The call to open first. A demand has a deadline, so it never waits behind another. */
export const firstCall = ({ relations: { calls } }: GameState, who: Rival): Waiting | undefined =>
  calls.find((call) => call.who === who && call.about === 'demand') ?? calls.find((call) => call.who === who);
export function forgetCalls(state: GameState, who: Rival, ...about: readonly Topic[]): void {
  state.relations.calls = state.relations.calls.filter((call) => call.who !== who || !about.includes(call.about));
}
/** The call about an order that is over. */
export function forgetOrder(state: GameState, id: number, who: Rival): void {
  state.relations.calls = state.relations.calls.filter((call) => call.about !== 'orderOffer' || call.who !== who || (call.order !== undefined && call.order !== id));
}

/** How many buildings each ship of a raid goes for: the bigger the raid, the angrier. */
const volleysOf = (ships: number): number => Math.min(4, ships);

/** The ticks at which raids of theirs land, on any rock and for any reason. The gunship is no raid of theirs: it answers to nobody, and no truce covers it. */
export const raidsBy = ({ raid, belt }: GameState, who: Rival): number[] =>
  [...raid.coming.filter((coming) => coming.who === who), ...belt.journeys.filter((trip) => trip.kind === 'raid' && trip.side === who && trip.load.contempt !== true)].map(({ due }) => due);

/** The tick for a raid this many days from now, or later when the last one would still be fresh. */
function nextDue(state: GameState, who: Rival, days: number): number {
  const due = Math.max(state.tick + days * DAY, Math.max(state.relations.raids[who].last ?? -Infinity, ...raidsBy(state, who)) + APART_DAYS * DAY), hunt = nextHunt(state);
  // Nobody cares to be there at the same time as the gunship.
  if (hunt !== null && Math.abs(due - hunt) < APART_DAYS * DAY) return hunt + APART_DAYS * DAY;
  return contractOf(state).sides === undefined ? due : clearDay(state, who, 0, due);
}
/** The tick the gunship is over Anvil: now, while it is here. Null without one. */
function nextHunt({ rocks: [anvil], fleet: { contempt }, belt: { journeys }, tick }: GameState): number | null {
  if (contempt === null || contempt.hp <= 0) return null;
  return anvil.ships.some(({ hull }) => hull === 'contempt') ? tick : contempt.next ?? journeys.find((trip) => trip.kind === 'raid' && trip.load.contempt === true)?.due ?? null;
}

/** Sends a raid for what they think of us. Under a truce they first break it, and that takes longer. */
export function comeFor(state: GameState, who: Rival, ships: number, events: GameEvent[]): void {
  if (isCalm(state) || isSettled(state, who)) return;
  const { relations } = state, days = atPeace(state, who) ? BREAKING_DAYS : ANNOUNCED_DAYS, due = nextDue(state, who, days), before = relations.breaking[who];
  // They are on their way already, and only bring more.
  if (before !== null) { relations.breaking[who] = { ...before, ships: Math.max(ships, before.ships) }; return; }
  relations.raids[who] = { sent: relations.raids[who].sent + 1, last: due };
  if (atPeace(state, who)) {
    relations.breaking[who] = { due, ships };
    ring(state, who, 'breakingWarning', events);
  } else planRaid(state, { who, rock: 0, ships, volleys: volleysOf(ships), due }, events);
}

/** Whatever sent them, they have only just been, and the next raid of theirs keeps its distance. One that is planned for later still counts from its own day. */
function landed({ relations: { raids }, tick }: GameState, who: Rival): void {
  raids[who] = { ...raids[who], last: Math.max(raids[who].last ?? 0, tick) };
}
/**
 * A choice of ours has brought them on for the tick `due`, and that is when they come. Whatever they had planned (`own`)
 * near that day waits, unless it is on the map already, and so does anybody else who meant to come on that day.
 */
export function makeWay(state: GameState, who: Rival, due: number, own: readonly Coming[]): void {
  const { fleet: { contempt }, relations: { raids, breaking } } = state, apart = APART_DAYS * DAY;
  if (contempt !== null && contempt.next !== null && Math.abs(contempt.next - due) < DAY) contempt.next = clearDay(state, null, 0, due + DAY);
  for (const each of [who, ...RIVALS.filter((other) => other !== who)]) {
    const mine = each === who, warned = breaking[each], near = mine || contractOf(state).sides !== undefined ? apart : DAY;
    let free = mine ? due + apart : 0;
    const later = (planned: number, rock: number): number => {
      if (planned <= due - near) return planned;
      const day = clearDay(state, each, rock, Math.max(planned, free));
      if (day === planned) return planned;
      free = day + apart;
      raids[each] = { ...raids[each], last: Math.max(raids[each].last ?? 0, day) };
      return day;
    };
    for (const coming of (mine ? [...own] : state.raid.coming.filter((other) => other.who === each)).sort((a, b) => a.due - b.due)) {
      const day = later(coming.due, coming.rock);
      state.raid.coming = state.raid.coming.map((other) => (other === coming ? { ...other, due: day } : other));
    }
    if (warned !== null) breaking[each] = { ...warned, due: later(warned.due, 0) };
  }
}

/** Whether no trust at all is a reason for them to come. The Elder never does. Whoever is at war over us has a timetable, and needs no other reason. Whoever we stand with needs us, however little they like it. A timetable has also everybody on the way to the courthouse, and whoever minds whom we want beside us. */
export const canAnger = (state: GameState, who: Rival): boolean => !(PEACE_DAYS[who] === Infinity || isSettled(state, who) || isLast(state) || signsNothing(state, who) || who === refusedBy(state) || who === state.sides.ally || (state.sides.ally === 'nobody' && who !== 'kryll'));
/** At no trust at all they come, again and again. */
function angers(state: GameState, who: Rival, events: GameEvent[]): void {
  const { sent, last } = state.relations.raids[who];
  if (!canAnger(state, who) || state.relations.trust[who] > 0 || state.tick < (last === null || sent === 0 ? PEACE_DAYS[who] * DAY : last + (ANGRY_DAYS - ANNOUNCED_DAYS) * DAY)) return;
  if (!atPeace(state, who)) ring(state, who, 'attack', events);
  comeFor(state, who, 2 + Math.min(3, sent), events);
}

/** Whoever pays twice in a row has more to give, so they come and look. A refusal, a raid for it or a truce puts an end to that. */
const TOO_WILLING = 2;
/** What meeting the demand that is open would lead to: a raid at once, a word of warning, or neither. */
export function ifMet(state: GameState): 'raid' | 'warning' | 'nothing' {
  const { who } = contractOf(state).demands ?? {}, { row } = state.relations.demands;
  return who === undefined || atPeace(state, who) ? 'nothing' : row + 1 >= TOO_WILLING ? 'raid' : 'warning';
}
/** How many ships the last demand is worth. */
const shipsFor = ({ relations: { demands } }: GameState): number => DEMAND.ships[Math.min(demands.made, DEMAND.ships.length) - 1] ?? 2;
/** Twice as many come for whoever has paid twice: half to look, and half to carry. */
export const shipsIfMet = (state: GameState): number => shipsFor(state) * 2;

function refuse(state: GameState, who: Rival, events: GameEvent[]): void {
  const { demands } = state.relations;
  demands.due = null;
  demands.refused += 1;
  demands.row = 0;
  forgetCalls(state, who, 'demand');
  speak(state, who, 'refused');
  changeTrust(state, who, -1, events);
  comeFor(state, who, shipsFor(state), events);
}

function demand(state: GameState, events: GameEvent[]): void {
  const plan = contractOf(state).demands, { demands } = state.relations;
  if (plan === undefined || isBroken(state, plan.who)) return;
  // Whoever does not answer has answered.
  if (demands.due !== null && demands.due <= state.tick) refuse(state, plan.who, events);
  if (demands.made >= DEMAND.ships.length || state.tick < (plan.first - 1 + demands.made * plan.every) * DAY) return;
  demands.made += 1;
  demands.due = state.tick + DEMAND.answerDays * DAY;
  ring(state, plan.who, 'demand', events);
}

/** It is looked at once a day, and may have been signed at any moment of one. */
const fullTurns = (age: number): number => Math.floor(Math.max(0, age) / (TRUCE.earns * DAY));
function keepTruce(state: GameState, who: Rival, events: GameEvent[]): void {
  const { relations } = state, signed = relations.truce[who];
  if (signed !== null && relations.breaking[who] === null) {
    const age = state.tick - signed;
    if (fullTurns(age) > fullTurns(age - DAY)) { speak(state, who, 'trustUp'); changeTrust(state, who, 1, events); }
    if (age >= TRUCE.days * DAY) { relations.truce[who] = null; events.push({ type: 'truceOver', who }); }
  }
  // Whoever makes demands has a truce of their own to offer, in the story. A friend need not offer to stop.
  if (canSign(state, who) && !isSettled(state, who) && !relations.offered.includes(who) && contractOf(state).demands?.who !== who) {
    relations.offered.push(who);
    ring(state, who, 'truceOffer', events);
  }
}

/** The raid is near enough to be seen coming, so there is no more pretending. */
function breakTruces(state: GameState, events: GameEvent[]): void {
  for (const who of RIVALS) {
    const coming = state.relations.breaking[who];
    if (coming === null || coming.due - state.tick > warning(state)) continue;
    state.relations.breaking[who] = null;
    state.relations.truce[who] = null;
    forgetCalls(state, who, 'breakingWarning');
    planRaid(state, { who, rock: 0, ...coming, volleys: volleysOf(coming.ships) }, events);
    events.push({ type: 'truceEnded', who });
  }
}

/** Whether a raid of theirs on us is announced, on its way or here. The gunship is none, nor are the ships that come with it. */
export const isRaiding = (state: GameState, who: Rival): boolean =>
  raidsBy(state, who).length > 0 || state.rocks.some(({ owner, ships }) => owner === 'us' && ships.some(({ side }) => side === who) && !ships.some(({ side, hull }) => side === who && hull === 'contempt'));
/** What has been announced still comes. A truce is for afterwards. */
/** Whoever comes for us because of whom we want beside us signs nothing before that is settled, and whoever has something to hide never does. */
export const signsNothing = (state: GameState, who: Rival): boolean => { const { joins, harbour } = contractOf(state); return hasLeft(state, who) || harbour?.against.who === who || (joins?.against.who === who && !isPart(state, joins.who)); };
export const canSign = (state: GameState, who: Rival): boolean => !signsNothing(state, who) && state.relations.trust[who] >= TRUCE_TRUST && !atPeace(state, who) && !isBroken(state, who) && !isRaiding(state, who);
/** An offer that can no longer be signed is taken back, and may be made again. */
function takeBack(state: GameState): void {
  for (const who of RIVALS) if (!canSign(state, who)) {
    state.relations.offered = state.relations.offered.filter((other) => other !== who);
    forgetCalls(state, who, 'truceOffer');
  }
}
function sign(state: GameState, who: Rival, events: GameEvent[]): void {
  if (!canSign(state, who)) return;
  state.relations.truce[who] = state.tick;
  if (contractOf(state).demands?.who === who) state.relations.demands.row = 0;
  forgetCalls(state, who, 'attack');
  speak(state, who, 'truceSigned');
  events.push({ type: 'truceSigned', who });
}

/** In the last contract of the new story he cannot be bought either. */
export const takesNothing = (state: GameState, who: Rival): boolean => hasLeft(state, who) || contractOf(state).harbour?.against.who === who;
export const canGift = (state: GameState, who: Rival, ore: Ore): boolean => { const { relations, rocks: [{ stores }] } = state; return !takesNothing(state, who) && !relations.gifted.includes(who) && !relations.broken.includes(who) && relations.trust[who] < MOST_TRUST && stores[ore] >= GIFT.crates; };
/** What we could send: what they like, or else whatever there is enough of. */
export const giftFor = (state: GameState, who: Rival): Ore => [GIFT.likes[who], ...ORES].find((ore) => canGift(state, who, ore)) ?? GIFT.likes[who];

export const dealWith = (state: GameState, who: Rival): StandingDeal | undefined => state.relations.deals.find((deal) => deal.who === who);
/** Whether standing deals are to be had in this contract at all. */
export const hasDeals = (state: GameState): boolean => contractOf(state).deals === true;
export const hasAgents = (state: GameState): boolean => contractOf(state).agents === true;
/** Whether their rock can be looked at. Where agents can be hired, one has to have been there, or our own ships. The Annex is in our sights from the start. */
export const canVisit = (state: GameState, who: Rival): boolean => !hasAgents(state) || state.relations.known.includes(who) || onAnnex(state, who);
export const canDeal = (state: GameState, who: Rival): boolean => hasDeals(state) && (atPeace(state, who) || (bondOf(state, who) === 'friend' && !isBroken(state, who))) && dealWith(state, who) === undefined;

/** Water that our own buildings make and nobody here needs. A hired tank is not ours to give away. */
export const spareWater = (state: GameState): number => { const [anvil] = state.rocks; return supply(state, anvil).water - (anvil.tanks.water > state.tick ? TANK.people : 0) - anvil.people; };

function endHaul(state: GameState, deal: StandingDeal, events: GameEvent[]): void {
  const { who } = deal, terms = DEALS[who];
  const kept = 'crates' in terms ? deal.sent >= terms.crates : spareWater(state) >= terms.spare;
  if (kept && 'pay' in terms) bank(state, terms.pay, events);
  const excused = deal.fresh && !kept;
  deal.sent = 0;
  deal.fresh = false;
  if (excused) return;
  if (kept) {
    deal.kept += 1;
    deal.missed = 0;
    events.push({ type: 'dealKept', who });
    if (deal.kept % DEAL.earns === 0) please(state, who, events);
    return;
  }
  deal.kept = 0;
  deal.missed += 1;
  changeTrust(state, who, -1, events);
  speak(state, who, 'trustDown');
  if (deal.missed >= DEAL.ends) state.relations.deals = state.relations.deals.filter((other) => other !== deal);
  events.push({ type: deal.missed >= DEAL.ends ? 'dealEnded' : 'dealMissed', who });
}
/** What they pay for a crate that was promised to them, at today's price. */
export const dealPrice = (state: GameState, { ore, price }: Extract<DealTerms, { crates: number }>): number => priceOf(state, ore) * price;
/** One promised crate. The hauler carries it, so whoever has a claim on what goes that way takes theirs first. */
export function sendPromised(state: GameState, deal: StandingDeal, events: GameEvent[]): boolean {
  const terms = DEALS[deal.who], [{ stores, rock }] = state.rocks;
  if (!('crates' in terms) || deal.sent >= terms.crates || stores[terms.ore] < 1) return false;
  const price = dealPrice(state, terms), credits = bank(state, shipOne(state, terms.ore, true) ? price : 0, events);
  stores[terms.ore] -= 1;
  deal.sent += 1;
  events.push({ type: 'sold', rock, ore: terms.ore, credits });
  return true;
}
/** Before we load any of an ore ourselves, what we promised of it goes aboard. Otherwise a quick thumb would break the promise. */
export function promisedFirst(state: GameState, command: Command, events: GameEvent[]): void {
  if (command.type !== 'load' || command.rock !== state.rocks[0].rock || !hauler(state).docked) return;
  for (const deal of state.relations.deals) {
    const terms = DEALS[deal.who];
    if ('crates' in terms && terms.ore === command.ore) while (sendPromised(state, deal, events));
  }
}
/** What was promised goes aboard first, crate by crate, without being asked for. */
function runDeals(state: GameState, events: GameEvent[]): void {
  const { deals } = state.relations;
  if (deals.length === 0) return;
  if (events.some(({ type }) => type === 'visitOver')) for (const deal of deals) endHaul(state, deal, events);
  if (!hauler(state).docked || state.tick % DEAL.everyTicks !== 0) return;
  for (const deal of deals) sendPromised(state, deal, events);
}

/** Their rock on the map, if they have one. Without it there is nowhere to send an agent. */
export const homeOf = (state: GameState, who: Rival): Colony | undefined => state.rocks.find((colony) => colony.owner === who && state.belt.map.some((rock) => rock.id === colony.rock));
/** The agent who is out, if there is one. */
export const agentOut = (state: GameState): GameState['belt']['journeys'][number] | undefined => state.belt.journeys.find(({ kind, side }) => kind === 'agent' && side === 'us');
const onAnnex = (state: GameState, who: Rival): boolean => state.barrage.annex !== null && homeOf(state, who)?.rock === state.barrage.annex;
/** What makes a task pointless, or null. Before the fifth contract there is nothing to attack a rival with. The Annex can be seen as it is, and nobody is blamed for what happens to it. */
export function pointless(state: GameState, who: Rival, task: Task): 'unarmed' | 'seen' | 'unminded' | null {
  if (task !== 'look' && Number.parseInt(state.contract) < 5) return 'unarmed';
  return task === 'meddle' || !onAnnex(state, who) ? null : task === 'look' ? 'seen' : 'unminded';
}
export const canSend = (state: GameState, who: Rival, task: Task): boolean =>
  pointless(state, who, task) === null &&
  homeOf(state, who) !== undefined && !isBroken(state, who) && agentOut(state) === undefined && state.credits >= AGENTS[task].cost;
export const agentDays = (state: GameState, who: Rival): number => Math.max(3, Math.ceil(daysTo(state, 0, homeOf(state, who)?.rock ?? 0, AGENT_SPEED)));
/** Who takes the blame when an agent frames somebody: the one who likes us less. */
export const scapegoat = (state: GameState, who: Rival): Rival =>
  RIVALS.filter((other) => other !== who).reduce((least, other) => (state.relations.trust[other] < state.relations.trust[least] ? other : least));

function see({ relations }: GameState, who: Rival): void { if (!relations.known.includes(who)) relations.known = [...relations.known, who]; }
function agentArrives(state: GameState, to: number, task: Task, events: GameEvent[]): void {
  const colony = colonyAt(state, to), { relations } = state;
  if (colony === undefined || colony.owner === 'us') return;
  const who = colony.owner, rng = createRng(state.rng), gone = bondOf(state, who) === 'gone', caught = rng.next() * AGENTS[task].caught < 1 && !isBroken(state, who) && !gone;
  state.rng = rng.state;
  if (caught) {
    ring(state, who, 'agentCaught', events);
    changeTrust(state, who, -CAUGHT_TRUST, events);
  } else if (gone) {
    // Nobody is left to look at, to frame, or to put to sleep.
  } else if (task === 'look') see(state, who);
  else if (task === 'frame') relations.blame = { who, on: scapegoat(state, who), until: null };
  else for (const b of colony.buildings) if (isTurret(b)) b.restUntil = state.tick + SLEEP_DAYS * DAY;
  events.push({ type: 'agentDone', who, task, caught });
}

/** Their command is gone, so they ask for nothing any more, and nothing that was open costs trust. What had been sent for an order is paid for. */
export function silence(state: GameState, who: Rival, events: GameEvent[]): void {
  const { relations, orders } = state, open = (thing: { readonly who: Rival }): boolean => thing.who === who;
  if (relations.calls.some(open) || relations.deals.some(open) || orders.open.some(open)) events.push({ type: 'letGo', who });
  for (const { sent, unpaid, ore } of orders.open.filter(open)) bank(state, (sent - unpaid) * priceOf(state, ore), events);
  orders.open = orders.open.filter((order) => !open(order));
  relations.calls = relations.calls.filter((call) => !open(call));
  relations.deals = relations.deals.filter((deal) => !open(deal));
  relations.offered = relations.offered.filter((other) => other !== who);
  relations.truce[who] = relations.breaking[who] = null;
  if (contractOf(state).demands?.who === who) relations.demands.due = null;
  if (who === 'grund') relations.owed = 0;
  speak(state, who, 'defeated');
}

/** Something of theirs has been hit by us. The Grund count every hit, and each one destroyed is a grudge. */
function suffer(state: GameState, who: Rival, destroyed: boolean, events: GameEvent[]): void {
  if (isBlamed(state, who)) return;
  if (who === 'grund') state.relations.owed += 1;
  if (destroyed) changeTrust(state, who, -1, events, { grudge: true });
}
/** The Grund pay back twice what was done to them, once it is over. */
function payBack(state: GameState, events: GameEvent[]): void {
  const { relations } = state, { owed } = relations;
  if (owed === 0 || isBroken(state, 'grund') || state.rocks.some((colony) => colony.owner === 'grund' && underAttack(colony))) return;
  // In a war over us they come by a timetable as well. So what they pay back is smaller, and one visit pays for every salvo up to then.
  const { sides } = contractOf(state);
  if (sides !== undefined && raidsBy(state, 'grund').length > 0) return;
  const ships = Math.min(sides?.paysBack ?? 6, owed), volleys = Math.min(4, Math.ceil((2 * owed) / ships)), due = nextDue(state, 'grund', ANNOUNCED_DAYS);
  relations.owed = 0;
  relations.raids.grund = { sent: relations.raids.grund.sent + 1, last: due };
  ring(state, 'grund', 'attack', events);
  planRaid(state, { who: 'grund', rock: 0, ships, volleys, due }, events);
}

/** At trust 5 they send help to a raid on us, but never against their own. */
function sendHelp(state: GameState, colony: Colony, events: GameEvent[]): void {
  const who = RIVALS.find((each) => state.relations.trust[each] === MOST_TRUST && !isBroken(state, each) && !hasLeft(state, each) && !colony.ships.some((ship) => ship.side === each));
  if (who === undefined) return;
  state.relations.helper = who;
  // Over our rock they are ours, and are drawn as theirs.
  for (const x of [330, 400]) colony.ships.push((isWar(state) ? newWarship : newShip)(state, 'us', 'raider', { x, y: 200, heading: Math.PI }));
  speak(state, who, 'help');
  events.push({ type: 'help', who });
}

function obey(state: GameState, command: Parameters<System['apply']>[1], events: GameEvent[]): boolean {
  const { relations } = state;
  switch (command.type) {
    case 'effect':
      if (!('trust' in command.effect)) return false;
      changeTrust(state, command.effect.trust.who, command.effect.trust.n, events);
      return true;
    case 'heard':
      relations.calls = relations.calls.filter(({ id }) => id !== command.call);
      return true;
    case 'answer': {
      const who = contractOf(state).demands?.who;
      if (who === undefined || relations.demands.due === null) return true;
      if (!command.met) { refuse(state, who, events); return true; }
      const then = ifMet(state);
      relations.demands.due = null;
      relations.demands.row = then === 'warning' ? relations.demands.row + 1 : 0;
      forgetCalls(state, who, 'demand');
      speak(state, who, 'accepted');
      changeTrust(state, who, 1, events);
      if (then === 'raid') comeFor(state, who, shipsIfMet(state), events);
      return true;
    }
    case 'truce': sign(state, command.who, events); return true;
    case 'deal':
      if (!canDeal(state, command.who)) return true;
      relations.deals.push({ who: command.who, sent: 0, kept: 0, missed: 0, fresh: midVisit(state) });
      events.push({ type: 'dealSigned', who: command.who });
      return true;
    case 'present':
      if (!canGift(state, command.who, command.ore)) return true;
      state.rocks[0].stores[command.ore] -= GIFT.crates;
      // It is the thought that counts, but not for trust, and they still have a proper one to come.
      if (command.ore !== GIFT.likes[command.who]) { speak(state, command.who, 'giftUnwanted'); return true; }
      relations.gifted.push(command.who);
      speak(state, command.who, 'gift');
      please(state, command.who, events);
      return true;
    case 'agent': {
      const { who, task } = command, home = homeOf(state, who);
      if (home === undefined || !canSend(state, who, task)) return true;
      state.credits -= AGENTS[task].cost;
      sendOff(state, { kind: 'agent', side: 'us', from: 0, to: home.rock, due: state.tick + agentDays(state, who) * DAY, load: { task } }, events);
      return true;
    }
    default: return false;
  }
}

function apply(state: GameState, command: Parameters<System['apply']>[1], events: GameEvent[]): boolean {
  const done = obey(state, command, events);
  if (done) takeBack(state);
  return done;
}

function step(state: GameState, events: GameEvent[]): void {
  const { relations } = state;
  for (const event of [...events]) {
    // The Annex runs on a timetable of its own, and nobody over there minds what happens to it.
    if ('rock' in event && event.rock === state.barrage.annex) continue;
    if (event.type === 'fallen' && event.owner !== 'us' && !relations.broken.includes(event.owner)) {
      relations.broken.push(event.owner);
      silence(state, event.owner, events);
    } else if (event.type === 'hit' || event.type === 'destroyed') {
      const owner = colonyAt(state, event.rock)?.owner;
      if (owner !== undefined && owner !== 'us') suffer(state, owner, event.type === 'destroyed', events);
    } else if (event.type === 'raid') {
      const colony = colonyAt(state, event.rock);
      if (colony === undefined || !contractOf(state).views.includes('comms')) continue;
      if (colony.owner !== 'us') { see(state, colony.owner); continue; }
      const rival = RIVALS.find((who) => who === event.who);
      if (rival !== undefined) landed(state, rival);
      if (colony.ships.some((ship) => isEnemy(colony, ship))) sendHelp(state, colony, events);
    } else if (event.type === 'arrived' && event.journey.kind === 'agent' && event.journey.side === 'us') agentArrives(state, event.journey.to, event.journey.load.task, events);
  }
  runDeals(state, events);
  breakTruces(state, events);
  takeBack(state);
  // Nobody can be talked to before Comms opens, so until then nobody takes offence either.
  if (state.tick % DAY !== 0 || !contractOf(state).views.includes('comms')) return;
  demand(state, events);
  for (const who of RIVALS) if (!isBroken(state, who)) { keepTruce(state, who, events); if (!isCalm(state)) angers(state, who, events); }
  if (!isCalm(state)) payBack(state, events);
}

/** All that they can have said last. A save with anything else in it is not one of ours. */
const SITUATIONS: Readonly<Record<Situation, true>> = {
  greeting: true, refused: true, accepted: true, truceOffer: true, truceSigned: true, breakingWarning: true, attack: true, gift: true, giftUnwanted: true,
  orderOffer: true, orderFilled: true, orderMissed: true, trustUp: true, trustDown: true, agentCaught: true, defeated: true, help: true,
};
const everyRival = (check: Check): Check => shape<Record<Rival, unknown>>(perRival(() => check));
const rival = one(...RIVALS);
export const relations: System = {
  slice: {
    name: 'relations',
    whole: shape<RelationsState>({
      trust: everyRival(upTo(MOST_TRUST)), grudge: everyRival(count), halfway: everyRival(flag), truce: everyRival(orNull(count)), broken: list(rival),
      calls: list(shape<Waiting>({ id: count, who: rival, about: one('demand', 'truceOffer', 'breakingWarning', 'attack', 'orderOffer', 'agentCaught'), line: count, order: (id) => id === undefined || count(id) })),
      said: everyRival(orNull(shape<{ about: Situation; line: number }>({ about: one(...Object.keys(SITUATIONS)), line: count }))), lines: count, turns: (all) => all === undefined || (isRecord(all) && Object.values(all).every(count)), gifted: list(rival), offered: list(rival), known: list(rival),
      demands: shape<RelationsState['demands']>({ made: upTo(DEMAND.ships.length), refused: count, due: orNull(count), row: count }),
      breaking: everyRival(orNull(shape<{ due: number; ships: number }>({ due: count, ships: count }))),
      raids: everyRival(shape<{ sent: number; last: number | null }>({ sent: count, last: orNull(count) })),
      deals: list(shape<StandingDeal>({ who: rival, sent: count, kept: count, missed: count, fresh: flag })),
      blame: orNull(shape<NonNullable<RelationsState['blame']>>({ who: rival, on: rival, until: orNull(count) })), owed: number, helper: orNull(rival),
    }),
  },
  start(state) {
    const { trustKryll, trustHollum, trustGrund } = state.rules;
    state.relations = {
      trust: { kryll: trustKryll, hollum: trustHollum, grund: trustGrund }, grudge: perRival(() => 0), halfway: perRival(() => false), truce: perRival(() => null), broken: [],
      calls: [], said: perRival(() => null), lines: state.seed % 7, gifted: [], offered: [], known: [], demands: { made: 0, refused: 0, due: null, row: 0 },
      breaking: perRival(() => null), raids: perRival(() => ({ sent: 0, last: null })), deals: [], blame: null, owed: 0, helper: null,
    };
  },
  carryIn(state, { trust, grudge }) {
    const { relations: now, rules } = state, { demands, mostTrust, joins } = contractOf(state);
    now.grudge = { ...grudge };
    if (trust !== null) now.trust = { ...trust };
    for (const who of RIVALS) now.trust[who] = Math.min(now.trust[who], mostTrust?.[who] ?? MOST_TRUST);
    now.trust.hollum = Math.max(now.trust.hollum, rules.leastHollum);
    now.trust.grund = Math.max(now.trust.grund, rules.leastGrund);
    // Whoever is to be won over listens at least, whatever has been.
    if (joins !== undefined) { now.trust[joins.who] = Math.max(now.trust[joins.who], 1); now.grudge[joins.who] = Math.min(now.grudge[joins.who], 1); }
    if (demands !== undefined) now.trust[demands.who] = Math.min(now.trust[demands.who], demands.mostTrust);
  },
  carryOut: ({ relations: { trust, grudge } }) => ({ trust: { ...trust }, grudge: { ...grudge } }),
  apply,
  step,
};
