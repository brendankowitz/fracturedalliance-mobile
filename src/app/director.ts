/**
 * The show behind the title. The colony is the real game and plays itself. All that happens here is that ships and
 * missiles are sent in, act by act, that they come and go by the sides, and that everything is mended in between.
 * There is no cut: the last act runs into the first, and then the acts come in another order and with other numbers.
 */
import { cos } from '@game/angle';
import { fallAt, type Warhead } from '@game/barrage';
import { FLAT, turnBetween } from '@game/board';
import { fits } from '@game/colony';
import { bringContempt } from '@game/contempt';
import { CELLS } from '@game/board';
import { DAY, ORES, TICKS_PER_SECOND } from '@game/content';
import { newWarship, WAR, lookOf, type Hull, type Part } from '@game/hulls';
import { sendOff } from '@game/journeys';
import { ALTITUDE } from '@game/raid';
import { createRng, type Rng } from '@game/rng';
import { newBuilding, underAttack, type GameState, type Ship, type Side } from '@game/state';
import { apply, step } from '@game/step';
import type { GameEvent } from '@game/systems';
import { bank, flyOn } from '@game/war';
import type { Look, Passer } from '@render/Board';
import { along } from '@render/paths';
import type { Sheet } from '@render/Stage';
import { PEOPLE, showcase } from './showcase';

/** Where ships come in and go out: beyond the sides of the widest view. */
export const SIDE = 330;
/** Higher than this in the picture, a ship would be behind the name of the game. */
export const CEILING = -322;
/** Where a ship that climbs is turned back, on the ground plane, and how fast. */
const HIGH = -340, TURN = 0.06;
const seconds = (n: number): number => Math.round(n * TICKS_PER_SECOND);
/** Between two acts, and the same once nobody has touched the phone for a long time. */
const PAUSE = seconds(6), LONG_PAUSE = seconds(28);
/** Between two repairs. */
const MENDS = seconds(0.9);
/** Missiles are seen coming this long before the first one is overhead. */
const WARNS = seconds(4);
/** The gunship goes home with this much hull left, at most and at least: it smokes, and it gets there. */
const LIMPS = 90, LIVES = 40;

type Way = -1 | 1;
interface Act {
  readonly name: string;
  readonly art: readonly Sheet[];
  /** After this long everybody goes home. */
  readonly longest: number;
  start(show: Show): void;
  /** What happens later in the act, `t` ticks in. */
  during?(show: Show, t: number, events: readonly GameEvent[]): void;
}

const GUN: readonly Part[] = ['gun'], RACKED: readonly Part[] = ['gun', 'rack'], HEAVY: readonly Part[] = ['gun', 'shield', 'rack', 'gun'];
const enemies = ({ rocks: [anvil] }: GameState): Ship[] => anvil.ships.filter(({ side }) => side !== 'us');

const ACTS: readonly Act[] = [
  { name: 'visit', art: ['raider', 'scout'], longest: seconds(22), start(show) {
    const from = show.side();
    show.send('kryll', 'raider', 2, from, { volleys: 2 });
    show.send('us', 'scout', 1, from === 1 ? -1 : 1, { parts: GUN });
  } },
  { name: 'wave', art: ['raider', 'scout'], longest: seconds(26), start(show) {
    show.send('kryll', 'raider', 2, -1, { volleys: 2 });
    show.send('kryll', 'raider', show.some(2, 3), 1, { volleys: 2 });
    show.send('us', 'scout', 1, show.side(), { parts: GUN });
  } },
  { name: 'patrol', art: ['fighter', 'blast', 'trail'], longest: seconds(34), start(show) {
    show.from = show.side();
    show.send('us', 'fighter', show.some(3, 4), show.from, { parts: RACKED, form: true });
  }, during(show, t) {
    if (t === seconds(5)) show.send('kryll', 'raider', show.some(3, 4), show.from === 1 ? -1 : 1, { volleys: 1 });
    if (t === seconds(11)) show.racks();
  } },
  { name: 'launch', art: ['silo', 'trail', 'blast', 'scatter', 'decoy'], longest: seconds(14), start(show) { show.launch(show.some(5, 8)); },
    during(show, t) { if (t === seconds(5)) show.launch(show.some(3, 5)); } },
  { name: 'barrage', art: ['trail', 'fire', 'decoy', 'scatter', 'burner'], longest: seconds(24), start(show) { show.bombard(show.some(3, 5), show.some(1, 2)); } },
  { name: 'contempt', art: ['contempt', 'fighter', 'bastion', 'blast', 'trail'], longest: seconds(48), start(show) {
    show.from = show.side();
    show.summon(show.from);
    const ours = show.from === 1 ? -1 : 1;
    show.send('us', 'fighter', show.some(2, 3), ours, { parts: RACKED, form: true });
    show.send('us', 'bastion', 1, ours, { parts: HEAVY, form: true, behind: 2 });
  }, during(show, _t, events) {
    // Its vents are open now, so it can be hurt.
    if (events.some(({ type }) => type === 'vented')) show.racks();
  } },
  { name: 'dusk', art: ['freighter', 'odo', 'grund'], longest: seconds(34), start(show) { show.traffic(); } },
];
export const ACT_NAMES = ACTS.map(({ name }) => name);

/** Ships that only pass behind the rock, and dusk. Neither is in the game. */
interface Passage { readonly look: Passer['look']; readonly from: Way; readonly high: number; readonly size: number; readonly starts: number; readonly lasts: number }
const DUSK = { falls: seconds(9), stays: seconds(18) } as const;

export class Show {
  readonly state = showcase();
  /** The act that is on, or null between two of them. */
  act: string | null = null;
  /** Nobody has touched the phone for a long time. */
  idle = false;
  /** The side the main guest of this act came from. */
  from: Way = 1;
  readonly #rng: Rng;
  /** Only the colony, and nobody who comes to fight. */
  readonly #calm: boolean;
  #queue: Act[] = [...ACTS];
  #playing: Act | null = null;
  /** Ticks since the act or the pause began. */
  #t = 0;
  /** How many of the sheets of the next act are here. */
  #here = 0;
  #passing: Passage[] = [];
  /** When dusk began. */
  #dusk = -Infinity;
  /** What stood here, and where. */
  readonly #plan = this.state.rocks[0].buildings.map(({ kind, cell }) => ({ kind, cell }));
  readonly #tanks = structuredClone(this.state.rocks[0].tanks);

  constructor(seed: number, calm = false) { this.#rng = createRng(seed); this.#calm = calm; }

  some(least: number, most: number): number { return least + Math.floor(this.#rng.next() * (most - least + 1)); }
  side(): Way { return this.#rng.next() < 0.5 ? -1 : 1; }
}
