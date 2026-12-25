/**
 * The show behind the title. The colony is the real game and plays itself. All that happens here is that ships and
 * missiles are sent in, act by act, that they come and go by the sides, and that everything is mended in between.
 * There is no cut: the last act runs into the first, and then the acts come in another order and with other numbers.
 */
import { cos, sin } from '@game/angle';
import type { Warhead } from '@game/barrage';
import { CELLS, distance, ground, TAU, touches, turnBetween } from '@game/board';
import { fits } from '@game/colony';
import { bringContempt, NEAREST } from '@game/contempt';
import { TICKS_PER_SECOND } from '@game/content';
import { lookOf, newWarship, WAR, type Hull, type Part } from '@game/hulls';
import { sendOff } from '@game/journeys';
import { ALTITUDE, inPicture } from '@game/raid';
import { createRng, type Rng } from '@game/rng';
import { finished, newBuilding, type GameState, type Ship, type Side } from '@game/state';
import { step } from '@game/step';
import type { GameEvent } from '@game/systems';
import { bank, fireRacks, flyOn } from '@game/war';
import type { TitleLook } from '@render/Board';
import { along, ARRIVE, berth, DEPART } from '@render/paths';
import type { Sheet } from '@render/Stage';
import { PEOPLE, showcase } from './showcase';

/** Where ships come in and go out: beyond the sides of the widest view. */
const SIDE = 330;
/** Higher than this in the picture, a ship would be behind the name of the game. */
export const CEILING = -322;
/** Where a ship that climbs is turned back, on the ground plane, and how fast: faster than any of them turns by itself. */
const HIGH = -300, TURN = 0.13, ROCKETS_TURN = 0.3;
/** The turn that brings a nose down to the horizon, on the side it points to. */
const level = (heading: number, turn = TURN): number => Math.max(-turn, Math.min(turn, turnBetween(heading, cos(heading) < 0 ? TAU / 2 : 0)));
const seconds = (n: number): number => Math.round(n * TICKS_PER_SECOND);
/** Between two acts, and the same once nobody has touched the phone for a long time. */
const PAUSE = seconds(8), LONG_PAUSE = seconds(28);
/** Between two repairs. */
const MENDS = seconds(0.9);
/** Missiles are seen coming this long before the first one is overhead, and one follows another after so many ticks. */
const WARNS = seconds(3), APART = 11;
/** How long an act waits for its pictures before another one takes its turn, and how often it looks. */
const PATIENCE = seconds(10), LOOKS = 10;
/** The gunship's hull when it comes, and when it has had enough. It is in its second act, so it smokes all the way home. */
const STURDY = 160, ENOUGH = 80;

/** How long the hauler stays at the dock, and all of its visit. With less movement asked for it is all that comes, every so often. */
const STAYS = seconds(11), VISIT = ARRIVE + STAYS + DEPART, CALLS = seconds(55);

type Way = -1 | 1;
interface Act {
  readonly name: string;
  readonly art: readonly Sheet[];
  /** It lasts at least this long, and after so long everybody goes home. */
  readonly least: number;
  readonly longest: number;
  start(show: Show): void;
  /** What happens later in the act, `t` ticks in. */
  during?(show: Show, t: number, events: readonly GameEvent[]): void;
}

const GUN: readonly Part[] = ['gun'], RACKED: readonly Part[] = ['gun', 'rack'], HEAVY: readonly Part[] = ['gun', 'shield', 'rack', 'gun'];
const ACTS: readonly Act[] = [
  { name: 'visit', art: ['raider', 'scout'], least: seconds(10), longest: seconds(22), start(show) {
    const from = show.side();
    show.send('kryll', 'raider', 2, from, { volleys: 2 });
    show.send('us', 'scout', 1, from === 1 ? -1 : 1, { parts: GUN });
  } },
  { name: 'wave', art: ['raider', 'scout'], least: seconds(10), longest: seconds(26), start(show) {
    show.send('kryll', 'raider', 2, -1, { volleys: 2 });
    show.send('kryll', 'raider', show.some(2, 3), 1, { volleys: 2 });
    show.send('us', 'scout', 1, show.side(), { parts: GUN });
  } },
  { name: 'patrol', art: ['fighter', 'blast', 'trail'], least: seconds(10), longest: seconds(34), start(show) {
    show.from = show.side();
    show.send('us', 'fighter', show.some(3, 4), show.from, { parts: RACKED, form: true });
  }, during(show, t) {
    if (t === seconds(7)) show.send('kryll', 'raider', show.some(3, 4), show.from === 1 ? -1 : 1, { volleys: 1 });
    if (t === seconds(11)) show.racks();
  } },
  { name: 'launch', art: ['silo', 'trail', 'blast', 'scatter', 'decoy'], least: seconds(15), longest: seconds(20), start(show) { show.trade(); show.launch(show.some(5, 8)); },
    during(show, t) { if (t === seconds(5) || t === seconds(10)) show.launch(show.some(3, 5)); } },
  { name: 'barrage', art: ['trail', 'fire', 'decoy', 'scatter', 'burner'], least: seconds(18), longest: seconds(24), start(show) { show.bombard(show.some(2, 3), show.some(2, 4), show.some(1, 2)); } },
  { name: 'contempt', art: ['contempt', 'fighter', 'bastion', 'blast', 'trail'], least: seconds(10), longest: seconds(48), start(show) {
    show.from = show.side();
    show.summon(show.from);
    const ours = show.from === 1 ? -1 : 1;
    show.send('us', 'fighter', show.some(2, 3), ours, { parts: RACKED });
    show.send('us', 'bastion', 1, ours, { parts: HEAVY, behind: 2 });
  }, during(show, _t, events) {
    // Its vents are open now, so it can be hurt. The first time that is left to the guns, or it would be over too soon.
    if (events.some(({ type }) => type === 'vented') && show.vented++ > 0) show.racks();
  } },
  { name: 'dusk', art: ['freighter', 'odo', 'grund', 'hauler'], least: seconds(36), longest: seconds(40), start(show) { show.traffic(); } },
];
export const ACT_NAMES = ACTS.map(({ name }) => name);

/** Who passes, and how big each looks from so far away. */
const FAR_OFF = { freighter: 0.62, odo: 0.42, grund: 0.5, hauler: 0.5 } as const;
/** A ship that only passes behind the rock. It is not in the game, and neither is dusk. */
interface Passage { readonly look: keyof typeof FAR_OFF; readonly from: Way; readonly high: number; readonly starts: number; readonly lasts: number }
/** A rock that is on no map. */
const NOWHERE = 99;
const DUSK = { falls: seconds(9), stays: seconds(18) } as const;

/** As near the front as there is room, so that whatever climbs out of it has the whole picture before it. */
const siteOfSilo = (state: GameState): number => Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => fits(state, state.rocks[0], 'mine', cell) || fits(state, state.rocks[0], 'solar', cell))
  .sort((a, b) => ground(b).y - ground(a).y || Math.abs(ground(a).x) - Math.abs(ground(b).x))[0] ?? 0;

export class Show {
  readonly state = showcase();
  /** The act that is on, or null between two of them. */
  act: string | null = null;
  /** Nobody has touched the phone for a long time. */
  idle = false;
  /** Only the colony, and nobody who comes to fight. */
  calm = false;
  /** The side the main guest of this act came from. */
  from: Way = 1;
  /** How often the gunship has opened its vents in this act. */
  vented = 0;
  readonly #rng: Rng;
  #queue: Act[] = [...ACTS];
  #playing: Act | null = null;
  /** Nothing has been shown yet, so nobody should wait. */
  #opening = true;
  /** Ticks since the act or the pause began. */
  #t = 0;
  #passing: Passage[] = [];
  /** Ticks since dusk began. */
  #dusk = Infinity;
  /** The cells that are still to be hit. Once all of them have been, they come again in another order. */
  #victims: number[] = [];
  /** Ticks since the hauler came into sight. The game would have it flee from every battle and come back in the next, so here it only comes when nobody fights. */
  #hauler = Infinity;
  /** Whether the pictures of the acts have been let go, because nobody wants to see any. */
  #still = false;
  /** Ours stay in formation until their guests have come. */
  #waiting = false;
  /** What happened in the last tick, and what the show itself did in this one. */
  #events: GameEvent[] = [];
  /** What stands here, and where. The silo is only built once the show has begun. */
  readonly #plan = [...this.state.rocks[0].buildings.map(({ kind, cell }) => ({ kind, cell })), { kind: 'silo' as const, cell: siteOfSilo(this.state) }];
  readonly #fresh = structuredClone(this.state);

  constructor(seed: number) { this.#rng = createRng(seed); }

  some(least: number, most: number): number { return least + Math.floor(this.#rng.next() * (most - least + 1)); }
  side(): Way { return this.#rng.next() < 0.5 ? -1 : 1; }

  /** One tick. `hold` fetches the pictures of the next act in place of those of the last, and says whether they are here. During an act nobody asks, so nothing is let go. */
  step(hold: (sheets: readonly Sheet[]) => boolean): GameEvent[] {
    const { state } = this, [anvil] = state.rocks, before = this.#events, events: GameEvent[] = this.#events = [];
    this.#t += 1;
    this.#dusk += 1;
    this.#hauler += 1;
    if (!this.calm) this.#still = false;
    if (this.calm) this.#quiet(hold);
    else if (this.#playing === null) this.#rest(hold);
    else this.#direct(this.#playing, before);

    // The game would send whoever leaves up or down, so the show flies them itself.
    const going = anvil.ships.filter(({ mode }) => mode === 'leave');
    anvil.ships = anvil.ships.filter(({ mode }) => mode !== 'leave');
    // The game has raiders go for the vault, every time. Here everybody should see something else hit.
    for (const ship of anvil.ships) if (ship.volleys > 0 && ship.hull !== 'contempt') ship.target ??= this.#victim();
    if (this.#waiting) for (const ship of anvil.ships) if (ship.mode === 'form') ship.coast = LOOKS;
    events.push(...step(state));
    if (events.some(({ type }) => type === 'marked')) {
      const gunship = anvil.ships.find(({ hull }) => hull === 'contempt');
      if (gunship !== undefined && gunship.target !== null) gunship.target = this.#victim((cell) => distance(inPicture(gunship, ALTITUDE), inPicture(ground(cell))) > NEAREST) ?? gunship.target;
    }
    for (const ship of going) this.#leave(ship);
    // With no map there is nobody to say that a missile has arrived.
    state.belt.journeys = state.belt.journeys.filter(({ due }) => due > state.tick);
    anvil.ships.push(...going.filter(({ x }) => Math.abs(x) < SIDE + 60));
    for (const ship of anvil.ships) if (ship.y < HIGH && sin(ship.heading) < 0) ship.heading += level(ship.heading) - ship.spin;
    // Ships also push one another aside, and beside the gunship that can be upwards.
    for (const ship of anvil.ships) if (ship.y < HIGH - 25) ship.y += (HIGH - 25 - ship.y) * 0.15;
    for (const rocket of anvil.rockets) if (rocket.y < HIGH && sin(rocket.heading) < 0) rocket.heading += level(rocket.heading, ROCKETS_TURN);
    return events;
  }

  /** Between two acts: everything is mended, and then the next one may begin. */
  #rest(hold: (sheets: readonly Sheet[]) => boolean): void {
    const next = this.#queue[0], whole = this.#mend();
    if (this.idle && this.#t === 1) this.trade();
    if (next === undefined || this.#t % LOOKS !== 0) return;
    const here = hold(next.art), pause = this.#opening ? LOOKS : this.idle ? LONG_PAUSE : PAUSE;
    if (this.#t < pause || this.#hauler < VISIT || !(whole || this.#opening)) return;
    if (!here) { if (this.#t > pause + PATIENCE) this.#drop(next); return; }
    this.#opening = false;
    this.#playing = next;
    this.act = next.name;
    this.#t = 0;
    next.start(this);
  }

  #direct(act: Act, before: readonly GameEvent[]): void {
    const [anvil] = this.state.rocks;
    act.during?.(this, this.#t, before);
    if (this.#t >= act.longest) this.#sendHome();
    const busy = anvil.ships.length + anvil.missiles.length + anvil.rockets.length + anvil.shots.length + this.state.belt.journeys.length > 0 || this.#passing.some(({ starts, lasts }) => this.#dusk < starts + lasts);
    if (!busy && this.#t >= act.least) this.#end();
  }
  #end(): void {
    const last = this.#playing;
    this.#playing = this.act = null;
    this.#waiting = false;
    this.#passing = [];
    this.#t = 0;
    this.#tidy();
    if (last !== null) this.#drop(last);
  }
  /** An act is over, or cannot be shown. After the last one all of them come again, in another order, but never the same one twice running. */
  #drop(last: Act): void {
    this.#queue = this.#queue.filter((act) => act !== last);
    if (this.#queue.length === 0) this.#queue = ACTS.map((act) => ({ act, at: act === last ? 1 : this.#rng.next() })).sort((a, b) => a.at - b.at).map(({ act }) => act);
  }

  /** Whoever is still here flies home. The gunship has had enough. */
  #sendHome(): void {
    this.#waiting = false;
    for (const ship of this.state.rocks[0].ships) if (ship.hull === 'contempt' && ship.mode !== 'leave') ship.hp = Math.min(ship.hp, ENOUGH); else ship.mode = 'leave';
  }
  /** No battles: whatever was in the sky is gone at once, because less movement may be asked for in the middle of one. */
  #quiet(hold: (sheets: readonly Sheet[]) => boolean): void {
    const { state } = this, [anvil] = state.rocks;
    if (this.#playing !== null) {
      anvil.ships = []; anvil.missiles = []; anvil.rockets = []; anvil.shots = [];
      state.belt.journeys = []; state.barrage.salvos = [];
      this.#dusk = Infinity;
      this.#end();
    }
    if (!this.#still) { this.#still = true; hold([]); }
    if (this.#hauler > CALLS) this.trade();
    this.#mend();
  }

  /** Mends or builds one thing at a time. Returns whether all of it stands and is whole. */
  #mend(): boolean {
    const { state } = this, [anvil] = state.rocks, hurt = anvil.buildings.find((b) => b.hurt), gone = this.#plan.find(({ cell }) => !anvil.buildings.some((b) => b.cell === cell));
    if (hurt === undefined && gone === undefined) return anvil.buildings.every(finished);
    if (this.#t % MENDS !== 0) return false;
    if (hurt !== undefined) {
      hurt.hurt = false;
      this.#events.push({ type: 'repaired', rock: 0, cell: hurt.cell });
    } else if (gone !== undefined) {
      anvil.buildings.push(newBuilding(state.nextId, gone.kind, gone.cell));
      state.nextId += 1;
      this.#events.push({ type: 'placed', rock: 0, cell: gone.cell });
    }
    return false;
  }
  /** Nothing that a show uses up runs out, and nothing it leaves behind piles up. */
  #tidy(): void {
    const { state } = this, [anvil] = state.rocks, [fresh] = this.#fresh.rocks;
    state.credits = this.#fresh.credits;
    anvil.people = PEOPLE;
    anvil.stores = { ...fresh.stores };
    anvil.tanks = { ...fresh.tanks };
    anvil.site = structuredClone(fresh.site);
    anvil.worn = {};
    state.fleet.contempt = structuredClone(this.#fresh.fleet.contempt);
    state.fleet.sunk = [];
  }

  /** Whoever is hit next: something whole, and not what was hit a moment ago. The command centre stays out of it. */
  #victim(may: (cell: number) => boolean = () => true): number | null {
    const open = this.state.rocks[0].buildings.filter((b) => b.kind !== 'command' && finished(b) && !b.hurt && may(b.cell)).map(({ cell }) => cell);
    if (!this.#victims.some((cell) => open.includes(cell))) this.#victims = this.#plan.map(({ cell }) => ({ cell, at: this.#rng.next() })).sort((a, b) => a.at - b.at).map(({ cell }) => cell);
    const next = this.#victims.find((cell) => open.includes(cell)) ?? null;
    this.#victims = this.#victims.filter((cell) => cell !== next);
    return next;
  }

  #leave(ship: Ship): void {
    const out = ship.x + cos(ship.heading) * 120 < 0 ? -1 : 1;
    bank(ship, { x: out * 1000, y: Math.max(-250, Math.min(20, ship.y)) }, WAR[lookOf(ship)].turn * 1.4);
    flyOn(this.state, ship, ship.hull === 'contempt' ? 1.9 : 1.25);
  }

  /** Ships come in from one side, a little apart. */
  send(side: Side, hull: Hull, many: number, from: Way, { volleys = 0, parts = [], form = false, behind = 0 }: { readonly volleys?: number; readonly parts?: readonly Part[]; readonly form?: boolean; readonly behind?: number } = {}): void {
    const { state } = this;
    this.#waiting = form;
    for (let n = 0; n < many; n += 1) {
      const at = { x: from * (SIDE + 34 * (n + behind)), y: -250 + 62 * ((n * 2 + behind) % 5), heading: from === 1 ? TAU / 2 : 0 };
      state.rocks[0].ships.push(newWarship(state, side, hull, at, { parts, volleys, mode: form ? 'form' : 'attack' }));
    }
  }
  /** The hauler comes, unless it is here already. */
  trade(): void { if (this.#hauler >= VISIT) this.#hauler = 0; }
  racks(): void { fireRacks(this.state, this.state.rocks[0], this.#events); }
  /** Missiles for somebody far away, who is on no map. */
  launch(many: number): void {
    const mix: readonly Warhead[] = ['blast', 'scatter', 'decoy'], shots = Array.from({ length: many }, (_, n) => ({ warhead: mix[n % mix.length] ?? 'blast', cell: 0 }));
    sendOff(this.state, { kind: 'missiles', side: 'us', from: 0, to: NOWHERE, due: this.state.tick + seconds(5), load: { shots } }, this.#events);
  }
  /** Decoys for the turrets, a few that they shoot down, and one or two that get through, and burn. */
  bombard(decoys: number, others: number, burners: number): void {
    const { state } = this, [anvil] = state.rocks, salvo = state.nextId, shields = anvil.buildings.filter(({ kind }) => kind === 'shield').map(({ cell }) => cell), guns = anvil.buildings.filter(({ kind }) => kind === 'turret' || kind === 'silo').map(({ cell }) => cell);
    const all: Warhead[] = [...new Array<Warhead>(decoys).fill('decoy'), ...new Array<Warhead>(others).fill('scatter'), ...new Array<Warhead>(burners).fill('burner')];
    state.nextId += 1;
    all.forEach((warhead, n) => {
      const start = { x: (n % 2 === 0 ? 1 : -1) * SIDE, y: this.some(60, 190) };
      anvil.missiles.push({
        id: state.nextId, side: 'kryll', warhead, target: this.#victim((cell) => !guns.includes(cell) && !shields.some((shield) => shield === cell || touches(shield, cell))) ?? 0, ...start, start, bend: this.some(-30, 30), heading: 0, high: SIDE, salvo, age: -WARNS - n * APART, life: 120,
        // One hit is enough for some. The burners come last, and nothing stops them.
        hp: warhead === 'decoy' ? 10 : warhead === 'scatter' ? 1 : 1000,
      });
      state.nextId += 1;
    });
    state.barrage.salvos.push({ id: salvo, side: 'kryll', rock: 0, size: all.length, left: all.length, down: 0, soaked: 0, flat: [], hurt: [] });
  }
  summon(from: Way): void {
    const { state } = this, [anvil] = state.rocks, it = state.fleet.contempt;
    if (it === null) return;
    this.vented = 0;
    Object.assign(it, { act: 1, hp: STURDY });
    bringContempt(state, anvil);
    // It comes alone.
    anvil.ships = anvil.ships.filter(({ hull }) => hull === 'contempt');
    for (const ship of anvil.ships) Object.assign(ship, { x: from * (SIDE + 40), y: -230, heading: from === 1 ? TAU / 2 : 0, way: { x: 70 * from, y: -250 } });
  }
  /** Freighters on their way past, one after another, while the light goes. */
  traffic(): void {
    const looks = ['freighter', 'odo', 'grund', 'hauler'] as const, from = this.side(), first = this.some(0, 3);
    this.#dusk = 0;
    this.#passing = [0, 1, 2, 3].map((n) => ({
      look: looks[(first + n) % looks.length] ?? 'freighter', from: n % 2 === 0 ? from : from === 1 ? -1 : 1, high: -286 + 24 * ((n * 2) % 3), starts: seconds(2 + 6.5 * n), lasts: seconds(this.some(13, 17)),
    }));
  }

  /** What the board has to know that is not in the game. */
  look(part: number, wide: boolean): TitleLook {
    const t = this.#t + part, gone = this.#dusk + part, { falls, stays } = DUSK, h = this.#hauler, dark = Math.max(0, Math.min(1, gone / falls, (falls * 2 + stays - gone) / falls));
    return {
      wide, hauler: berth({ docked: h >= ARRIVE && h < ARRIVE + STAYS, ticks: h < ARRIVE ? ARRIVE - h : h < ARRIVE + STAYS ? h - ARRIVE : Infinity, sinceLeft: h < ARRIVE ? Infinity : h - ARRIVE - STAYS }, h + part, part, true),
      dusk: dark * dark * (3 - 2 * dark),
      passers: this.#passing.map(({ look, from, high, starts, lasts }) => ({
        look, size: FAR_OFF[look], ...along({ x: from * (SIDE + 60), y: high + 60 }, { x: from * 130, y: high - 10 }, { x: from * -130, y: high - 10 }, { x: from * -(SIDE + 60), y: high + 40 }, (t - starts) / lasts),
      })).filter(({ x }) => Math.abs(x) < SIDE + 59),
    };
  }
}
