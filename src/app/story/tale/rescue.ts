/** The flight in which we fetch Odo: what is said and heard on it, and how it begins again. Its rules are in src/game/rescue.ts. */
import type { Point } from '@game/board';
import { distance } from '@game/board';
import { mixSeed } from '@game/rng';
import { BOAT, kindnessAfter, newRescue, stepRescue, type Rescue, type RescueEvent } from '@game/rescue';
import type { Adrift } from '@render/Adrift';
import type { RescueLine } from '../../../story/tale/rescue';
import type { Cue, CueName } from '../../audio/cues';
import { speech, spokenIn } from '../../audio/speech';
import { freshSeed, type Game } from '../../Game';
import { loadTale, taleWords } from '../told';

/** How far the thumb goes for full power, in pixels. */
export const THUMB = 58;
/** How long we look at what went wrong before the next try, which is under way while Odo still speaks. */
const AGAIN = 1.9;
/** These cannot wait until the last line is over. */
const URGENT: ReadonlySet<RescueLine> = new Set<RescueLine>(['rescue-hard', 'rescue-seen-1', 'rescue-seen-2', 'rescue-out-1', 'rescue-kinder', 'rescue-aboard']);
const CUES: Partial<Readonly<Record<RescueEvent, CueName>>> = { seen: 'glare', bump: 'place', hard: 'place', held: 'built', away: 'whoosh', found: 'glare', shot: 'broadside', burst: 'wreck', caught: 'siren', out: 'powerCut' };
const LINES: Partial<Readonly<Record<RescueEvent, RescueLine>>> = { near: 'rescue-near', hard: 'rescue-hard', aboard: 'rescue-aboard', away: 'rescue-away', burst: 'rescue-burst' };
const KNOCKS = 3;
/** How hard a key pushes near the wreck. Keys know no half measures, and the hatch takes nobody who arrives with full power. */
const KEYS_SOFTLY = 0.7;

/** `skipped` also when it could not be shown. Whoever had it broken off, because the game has gone elsewhere, has yet to fly it. */
export type HowEnded = 'finished' | 'skipped' | 'brokenOff';
type Told = Pick<Game, 'cue'> & { readonly changed: () => void; readonly done: (how: HowEnded) => void };

export class Fetching {
  flight: Rescue;
  failures = 0;
  /** Whoever has seen it in an earlier charter may go on at once. */
  readonly seen: boolean;
  /** The line that is being said. */
  line: RescueLine = 'rescue-start';
  /** Nothing moves until somebody puts a thumb down. */
  waits = true;
  steered = false;
  /** Where the thumb went down, and where it is now, in pixels of the screen. */
  thumb: { readonly id: number; from: Point; at: Point } | null = null;
  /** Where the arrow keys push, for whoever has no thumb to put down. */
  #keys: Point | null = null;
  readonly #seed: number;
  readonly #told: Told;
  readonly #next: RescueLine[] = [];
  readonly #said = new Set<RescueLine>();
  #speaks = 0;
  #pump = 0;
  #knock = 1.2;
  #picture: Pick<Adrift, 'draw' | 'knock'> | null = null;
  #over = false;
  #looked = '';

  constructor(seed: number, seen: boolean, told: Told) {
    this.#seed = seed;
    this.seen = seen;
    this.#told = told;
    this.flight = newRescue(seed, 0);
  }
  show(picture: Pick<Adrift, 'draw' | 'knock'>): void { this.#picture = picture; speech.ready(Object.keys(taleWords().RESCUE_LINES)); this.#say('rescue-start'); }

  get said(): string { return taleWords().RESCUE_LINES[this.line]; }
  /** What the thumb has to do now, or null when that is plain. */
  get hint(): string | null {
    const { flight: { phase, lit, near, ship, air, shots } } = this;
    if (this.waits && this.steered) return 'Put your thumb down to go on';
    if (!this.steered) return 'Put your thumb down, and push it the way to go';
    if (phase !== 'fly') return phase === 'away' && shots === 0 ? 'Down, and away from here' : null;
    if (lit) return 'The light is on you! Get behind the wreckage';
    if (ship.y < BOAT.y) return 'Too far! The green lamps are under the wreck';
    if (near && distance(ship, BOAT) < 190) return 'Push only a little, up to the green lamps';
    return air < 0.3 ? 'His air is running out' : null;
  }

  press(id: number, at: Point): void { if (this.thumb !== null) return; this.thumb = { id, from: at, at }; this.waits = false; this.#told.changed(); }
  move(id: number, at: Point): void {
    const { thumb } = this;
    if (thumb?.id !== id) return;
    thumb.at = at;
    const far = distance(thumb.from, at);
    // The middle comes along behind a thumb that goes far, so that turning back is felt at once.
    if (far > THUMB) thumb.from = { x: at.x + (thumb.from.x - at.x) * THUMB / far, y: at.y + (thumb.from.y - at.y) * THUMB / far };
    if (far > 12 && !this.steered) { this.steered = true; this.#told.changed(); }
  }
  lift(id: number): void { if (this.thumb?.id === id) this.thumb = null; }
  /** The game was put away. */
  rest(): void { this.thumb = null; this.#keys = null; if (!this.#over && this.flight.phase !== 'done') { this.waits = true; this.#told.changed(); } }
  /** The arrow keys that are down, each way from -1 to 1. */
  steer(x: number, y: number): void {
    const far = Math.hypot(x, y);
    this.#keys = far === 0 ? null : { x: x / far, y: y / far };
    if (this.#keys === null || (this.steered && !this.waits)) return;
    this.steered = true;
    this.waits = false;
    this.#told.changed();
  }
  get push(): Point | null { const { thumb } = this; return thumb === null ? this.#pushed : { x: (thumb.at.x - thumb.from.x) / THUMB, y: (thumb.at.y - thumb.from.y) / THUMB }; }

  get #pushed(): Point | null { const { flight: { near, phase } } = this, keys = this.#keys, hard = near && phase === 'fly' ? KEYS_SOFTLY : 1; return keys === null ? null : { x: keys.x * hard, y: keys.y * hard }; }

  /** One line after another, each with time to be spoken, or to be read. */
  #say(line: RescueLine): void {
    if (this.#said.has(line)) return;
    this.#said.add(line);
    if ((this.#speaks > 0 || speech.goesOn) && !URGENT.has(line)) { this.#next.push(line); return; }
    this.#speak(line);
  }
  #speak(line: RescueLine): void {
    this.line = line;
    this.#speaks = spokenIn(taleWords().RESCUE_LINES[line]);
    if (speech.say([line]) === null) this.#told.cue('hail');
    this.#told.changed();
  }

  update(dt: number): void {
    if (this.#over) return;
    if (!this.waits) this.#on(dt);
    this.#picture?.draw(this.flight, dt, this.thumb);
    if (this.flight.phase === 'done') this.#end('finished');
  }
  #on(dt: number): void {
    const { flight } = this;
    this.#speaks -= dt;
    if (this.#speaks <= 0 && !speech.goesOn) { const next = this.#next.shift(); if (next !== undefined) this.#speak(next); }
    for (const event of stepRescue(flight, this.push, dt)) this.#hear(event);
    this.#listen(dt);
    if (flight.phase === 'lost' && flight.since > AGAIN) this.#again();
    const look = `${flight.phase} ${Math.ceil(flight.air * 40)} ${this.hint ?? ''}`;
    if (look !== this.#looked) { this.#looked = look; this.#told.changed(); }
  }
  #hear(event: RescueEvent): void {
    const cue = CUES[event], line = LINES[event], soft: Partial<Cue> = event === 'bump' ? { pitch: 5, strength: 0.4 } : event === 'held' ? { pitch: -7 } : {};
    if (cue !== undefined) this.#told.cue(cue, soft);
    // What he still wanted to say from the wreck is out of date.
    if (event === 'aboard') this.#next.length = 0;
    if (line !== undefined) this.#say(line);
    if (event === 'pass') this.#say(this.#said.has('rescue-warship') ? 'rescue-waiting' : 'rescue-warship');
    // He has knocked long enough. Now somebody knocks back.
    if (event === 'aboard') this.#told.cue('knock', { pitch: -5 });
    if (event !== 'caught' && event !== 'out') return;
    this.failures += 1;
    this.#next.length = 0;
    this.#say(this.failures === 2 ? 'rescue-kinder' : event === 'out' ? 'rescue-out-1' : this.#said.has('rescue-seen-1') ? 'rescue-seen-2' : 'rescue-seen-1');
  }
  /** His air and his knocking. He keeps quiet while the light goes about. */
  #listen(dt: number): void {
    const { flight } = this, { air, phase } = flight;
    if (phase !== 'fly') return;
    if (air < 0.35) this.#say('rescue-low');
    this.#pump -= dt;
    if (this.#pump <= 0) { this.#pump = 1.7 + (1 - air) * 1.5; this.#told.cue('pip', { pitch: (air - 1) * 9, strength: 0.4 + 0.6 * air }); }
    if (!flight.near || flight.guard.lamp || flight.holding > 0) return;
    this.#knock -= dt;
    if (this.#knock > 0) return;
    this.#knock = KNOCKS;
    this.#told.cue('knock', { strength: Math.max(0.25, Math.min(1, 1.25 - distance(flight.ship, BOAT) / 430)) });
    this.#picture?.knock();
  }
  /** The same wreckage, so that what was learned is of use. What has been said is not said again. */
  #again(): void {
    this.flight = newRescue(this.#seed, kindnessAfter(this.failures));
    this.#knock = 1.2;
    this.waits = this.push === null;
    this.#told.changed();
  }
  skip(): void { if (this.seen) this.#end('skipped'); }
  /** The game has gone elsewhere, and does not come back here by itself. */
  breakOff(): void { this.#end('brokenOff'); }
  #end(how: HowEnded): void { if (this.#over) return; this.#over = true; speech.leave(); this.#told.done(how); }
}

/**
 * Opens the flight, and calls `done` once: when Odo is safe with us, when it was skipped, or when it was broken off,
 * because another tab is further on. Whoever opens it keeps in the save that it is done, but not after it was broken off:
 * then another screen is up already, and the flight starts from the beginning the next time.
 */
export async function openRescue(game: Game, { seed, seen, done }: { readonly seed: number; readonly seen: boolean; readonly done: (how: HowEnded) => void }): Promise<void> {
  const end = (how: HowEnded): void => { game.rescue = null; done(how); }, { screen, session } = game, elsewhere = (): boolean => game.screen !== screen || game.session !== session;
  try {
    const [{ Adrift }] = await Promise.all([import('@render/Adrift'), loadTale()]);
    // Whoever has gone elsewhere while it was loading is not fetched back.
    if (elsewhere()) { end('brokenOff'); return; }
    const rescue = new Fetching(mixSeed(seed, 303), seen, { cue: (name, how) => { game.cue(name, how); }, changed: () => { game.redraw(); }, done: end });
    game.rescue = rescue;
    const shown = game.receive((app, art) => {
      const picture = new Adrift(app, art);
      rescue.show(picture);
      return { resize: (top) => { picture.resize(top); }, update: (dt) => { rescue.update(dt); }, restored: () => { picture.restored(); }, destroy: () => { picture.destroy(); } };
    });
    if (!shown) rescue.breakOff();
  } catch (error) {
    // Without the picture nobody can fly, and nobody may be kept from the rest of the story by that. Once the flight is
    // there to be shown, the contract has been put away for it, and not by somebody who went elsewhere.
    console.error(error);
    end(game.rescue === null && elsewhere() ? 'brokenOff' : 'skipped');
  }
}

/** For the address `?rescue`: opens it as soon as the title is up, and goes back there. `?rescue=seen` can be skipped. */
export function tryRescue(game: Game): void {
  const seen = new URLSearchParams(window.location.search).get('rescue') === 'seen';
  let stop: (() => void) | null = null;
  const begin = (): void => {
    if (game.screen !== 'title') return;
    stop?.();
    void openRescue(game, { seed: freshSeed(), seen, done: (how) => { if (how !== 'brokenOff') game.title(); } });
  };
  // The title may be up before this has come.
  if (game.screen === 'title') begin(); else stop = game.watch(begin);
}
