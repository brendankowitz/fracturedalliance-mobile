/** Runs everything outside the interface: which screen is up, what is saved, and what is on the canvas. */
import { step } from '@game/step';
import { dayOf, type GameState } from '@game/state';
import { TICKS_PER_SECOND, type ContractId } from '@game/content';
import { deal, newCharter, newProfile, parseProfile, settle, type Profile, type ProfileStore } from '@progress/profile';
import type { Stage } from '@render/Stage';
import { cuesFor, type CueName } from './audio/cues';
import { SoundEngine } from './audio/SoundEngine';
import { Session } from './Session';
import { showcase, SHOWCASE_DAYS } from './showcase';

export type Screen = 'loading' | 'failed' | 'title' | 'flight' | 'play' | 'plate' | 'lost' | 'over' | 'end';
/** What the last contract came to, for the screens after it. */
export interface Outcome { readonly contract: ContractId; readonly day: number; readonly shipped: number; readonly reason: 'late' | 'command' }

const freshSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;
const ENDING_SECONDS = 1.8;
/** The colony behind the title plays at double speed. */
const DEMO_TICKS = TICKS_PER_SECOND * 2;
/**
 * A phone on its side. A computer's short window has a fine pointer, and a keyboard only ever takes height
 * from an upright phone, which stays narrower than this.
 */
const SIDEWAYS = '(pointer: coarse) and (orientation: landscape) and (min-width: 540px) and (max-height: 500px)';

export class Game {
  screen: Screen = 'loading';
  loaded = 0;
  lit = 0;
  flightNote = '';
  profile: Profile;
  session: Session | null = null;
  outcome: Outcome | null = null;
  sideways = false;
  /** Whether the phone has taken its graphics away, or has given them back and the player has yet to go on. */
  graphics: 'fine' | 'lost' | 'back' = 'fine';
  version = 0;
  readonly #store: ProfileStore;
  readonly #sound = new SoundEngine();
  readonly #watchers = new Set<() => void>();
  #stage: Stage | null = null;
  #host: HTMLElement | null = null;
  #demo: GameState | null = null;
  /** Part of a tick owed to the colony behind the title. */
  #owed = 0;
  #ending = 0;
  /** The finger that went down on the picture. Only the same one, lifted there, is a tap. */
  #finger: number | null = null;

  constructor(store: ProfileStore) {
    this.#store = store;
    const seed = freshSeed();
    this.profile = parseProfile(store.read(), seed) ?? newProfile(seed);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.#leave(); else this.#sound.resume();
    });
    window.addEventListener('pagehide', () => { this.#leave(); });
    const turned = window.matchMedia(SIDEWAYS);
    this.sideways = turned.matches;
    turned.addEventListener('change', () => { this.sideways = turned.matches; this.hold(); this.#changed(); });
    // Heard before the picture hears it, so that a finger that goes down on a button is not a tap on the rock later.
    window.addEventListener('pointerdown', (event) => { if (event.pointerId === this.#finger) this.#finger = null; }, true);
    // A browser only lets sound start inside a tap.
    window.addEventListener('pointerup', () => { if (this.profile.sound) this.#sound.unlock(); });
  }

  readonly watch = (watcher: () => void): (() => void) => { this.#watchers.add(watcher); return () => { this.#watchers.delete(watcher); }; };
  #changed(): void { this.version += 1; for (const watcher of this.#watchers) watcher(); }
  #go(screen: Screen): void { this.screen = screen; this.#changed(); }

  attach(host: HTMLElement): void {
    if (this.#host !== null) return;
    this.#host = host;
    void this.start();
  }
  async start(): Promise<void> {
    if (this.#host === null) return;
    this.#go('loading');
    try {
      // The renderer is the biggest part of the download, so the loading screen does not wait for it.
      const { Stage: Canvas } = await import('@render/Stage');
      const stage = await Canvas.create(this.#host, (done) => { this.loaded = done; this.#changed(); });
      this.#stage = stage;
      stage.onFrame((seconds) => { this.#frame(seconds); });
      stage.onGraphics((lost) => { this.graphics = lost ? 'lost' : 'back'; this.hold(); this.#changed(); });
      this.title();
    } catch (error) {
      console.error(error);
      this.#go('failed');
    }
  }

  title(): void {
    this.#save();
    this.session = null;
    this.#demo = showcase();
    this.#stage?.showBoard();
    this.#go('title');
  }

  #save(): void {
    const { session } = this;
    if (session !== null && session.state.result === null) this.profile = { ...this.profile, run: session.state, heard: session.heard };
    this.#store.write(JSON.stringify(this.profile));
  }
  /** Pauses and saves. The player starts the clock again. */
  hold(): void {
    if (this.session !== null && this.session.state.result === null) this.session.setSpeed(0);
    this.#save();
  }
  carryOn(): void { this.graphics = 'fine'; this.#changed(); }
  #leave(): void { this.hold(); this.#sound.suspend(); }
  /** Forgets everything. Letting go of the contract stops it from being saved again on the way out. */
  clear(): void {
    this.session = null;
    this.profile = newProfile(freshSeed());
    this.#save();
  }

  play(): void {
    if (this.profile.licences <= 0) { this.#go('over'); return; }
    if (this.profile.run === null && this.profile.contract === 1 && !this.profile.flown) this.#fly(); else this.#begin();
  }
  #fly(): void {
    this.#demo = null;
    this.lit = 0;
    this.flightNote = 'Drag to steer through the beacons';
    this.#stage?.showFlight();
    this.#go('flight');
  }
  steer(across: number): void { this.#stage?.flight?.steer(across); }
  landed(): void { this.profile = { ...this.profile, flown: true }; this.#begin(); }

  #begin(): void {
    const { run } = this.profile, session = new Session(run ?? deal(this.profile), run === null ? [] : this.profile.heard, run !== null);
    this.#demo = null;
    this.session = session;
    this.#ending = 0;
    const board = this.#stage?.showBoard();
    session.listen((events) => {
      board?.events(session.state, events);
      this.#sound.play(cuesFor(events));
      // What was won or lost is kept at once. Only the next screen waits for the last explosion.
      if (events.some((e) => e.type === 'won' || e.type === 'lost')) { this.#settle(session.state); this.#ending = ENDING_SECONDS; }
      else if (events.some((e) => e.type === 'day')) this.#save();
    });
    this.#save();
    this.#go('play');
  }

  /** What moves is held to a tenth of a second a frame. What only waits, such as the ending and notes, goes by the clock. */
  #frame(seconds: number): void {
    const stage = this.#stage, dt = Math.min(0.1, seconds);
    if (stage === null || this.sideways || this.graphics !== 'fine') return;
    if (stage.flight !== null) {
      const flown = stage.flight.update(dt);
      if (flown.passed || flown.missed) {
        this.lit = flown.lit;
        this.flightNote = flown.passed ? ['Lined up', 'Lovely', 'Perfect. Hold it there'][flown.lit - 1] ?? '' : 'Missed one. Nobody saw';
        this.cue(flown.passed ? 'gate' : 'refuse');
        this.#changed();
      }
      if (flown.done) this.landed();
      return;
    }
    const { session } = this;
    if (session !== null) {
      session.advance(seconds);
      stage.board?.draw(session.state, session.look, session.part, dt);
      if (this.#ending > 0) { this.#ending -= seconds; if (this.#ending <= 0) this.#finish(session.state); }
    } else if (this.#demo !== null) {
      for (this.#owed += dt * DEMO_TICKS; this.#owed >= 1; this.#owed -= 1) stage.board?.events(this.#demo, step(this.#demo));
      stage.board?.draw(this.#demo, { kind: null, cell: null }, this.#owed, dt);
      if (dayOf(this.#demo) > SHOWCASE_DAYS || this.#demo.result !== null) this.#demo = showcase();
    }
  }

  #settle(state: GameState): void {
    this.outcome = { contract: state.contract, day: dayOf(state), shipped: state.shipped, reason: state.buildings.some((b) => b.kind === 'command') ? 'late' : 'command' };
    this.profile = settle(this.profile, state);
    this.#save();
  }
  #finish(state: GameState): void { this.#go(state.result === 'won' ? 'plate' : this.profile.licences > 0 ? 'lost' : 'over'); }
  afterPlate(): void { if (this.outcome?.contract === 2) this.#go('end'); else this.play(); }
  giveUp(): void {
    const state = this.session?.state;
    if (state === undefined || state.result !== null) return;
    state.result = 'lost';
    this.#settle(state);
    this.#finish(state);
  }
  startAgain(): void { this.profile = newCharter(this.profile, freshSeed()); this.session = null; this.#save(); this.play(); }

  press(finger: number): void { this.#finger = finger; }
  lift(finger: number, x: number, y: number): void {
    if (finger !== this.#finger) return;
    this.#finger = null;
    this.#tap(x, y);
  }
  #tap(x: number, y: number): void {
    const { session } = this, board = this.#stage?.board;
    if (session === null || board === null || board === undefined || session.call !== null || session.menu) return;
    const what = board.tap(x, y, session.state);
    if (what.type === 'ship') { session.send({ type: 'focus', ship: what.ship }); this.cue('tap'); }
    else if (what.type === 'cell') this.cue(session.pick(what.cell) ? 'tap' : 'refuse');
    else if (session.look.cell !== null || session.look.kind !== null) session.clear();
  }

  leave(top: number, bottom: number): void { this.#stage?.leave(top, bottom); }
  cue(name: CueName): void { this.#sound.play([{ name }]); }
  setSound(on: boolean): void {
    this.profile = { ...this.profile, sound: on };
    if (on) this.#sound.unlock(); else this.#sound.close();
    this.#save();
    this.#changed();
  }
}
