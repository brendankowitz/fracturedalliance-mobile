/** Runs everything outside the interface: which screen is up, what is saved, and what is on the canvas. */
import type { Point } from '@game/board';
import { TICKS_PER_SECOND } from '@game/content';
import { nextContracts, type ContractId } from '@game/contracts';
import { goalOf, type Progress } from '@game/goal';
import { dayOf, type GameState } from '@game/state';
import { step } from '@game/step';
import { choicesOf, choose, deal, isNewer, newCharter, newProfile, openProfile, settle, type Profile, type ProfileStore } from '@progress/profile';
import type { SceneName, Scenes, Stage } from '@render/Stage';
import { cuesFor, type CueName } from './audio/cues';
import { SoundEngine } from './audio/SoundEngine';
import { Session } from './Session';
import { showcase, SHOWCASE_DAYS } from './showcase';
import { VIEWS } from './views';
import type { Drag, ViewId } from './views/view';

export type Screen = 'loading' | 'failed' | 'title' | 'flight' | 'play' | 'plate' | 'lost' | 'over' | 'choice' | 'end';
/** What the last contract came to, for the screens after it. */
export interface Outcome { readonly contract: ContractId; readonly day: number; readonly goal: Progress; readonly reason: 'late' | 'command' | 'gaveUp' }

const freshSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;
const ENDING_SECONDS = 1.8;
/** A finger that moves less than this has only trembled. */
const DRAG_PIXELS = 12;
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
  /** False when the save is from a later game than this one. It is left as it is, and nothing here is saved. */
  kept: boolean;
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
  /** The finger that went down on the picture, and where. Only the same one, lifted there, is a tap. */
  #finger: { readonly id: number; readonly from: Point; readonly view: ViewId; readonly held: number | null; at: Point; dragging: boolean } | null = null;

  constructor(store: ProfileStore) {
    this.#store = store;
    const { profile, writable } = openProfile(store, freshSeed());
    this.profile = profile;
    this.kept = writable;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.#leave(); else this.#sound.resume();
    });
    window.addEventListener('pagehide', () => { this.#leave(); });
    const turned = window.matchMedia(SIDEWAYS);
    this.sideways = turned.matches;
    turned.addEventListener('change', () => { this.sideways = turned.matches; this.hold(); this.#changed(); });
    // Heard before the picture hears it, so that a finger that goes down on a button is not a tap on the rock later.
    window.addEventListener('pointerdown', (event) => { if (event.pointerId === this.#finger?.id) this.#letGo(); }, true);
    // A browser only lets sound start inside a tap.
    window.addEventListener('pointerup', () => { if (this.profile.settings.sound) this.#sound.unlock(); });
  }

  readonly watch = (watcher: () => void): (() => void) => { this.#watchers.add(watcher); return () => { this.#watchers.delete(watcher); }; };
  #changed(): void { this.version += 1; for (const watcher of this.#watchers) watcher(); }
  #go(screen: Screen): void { this.#letGo(); this.screen = screen; this.#changed(); }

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
    this.#stage?.show('board');
    this.#go('title');
  }

  #save(): void {
    const { session } = this;
    if (session !== null && session.state.result === null) this.profile = { ...this.profile, run: session.state, heard: session.heard };
    // Another tab may have a later version of the game open.
    this.kept &&= !isNewer(this.#store.read());
    if (this.kept) this.#store.write(JSON.stringify(this.profile));
  }
  /** Pauses and saves. The player starts the clock again. */
  hold(): void {
    this.#letGo();
    if (this.session !== null && this.session.state.result === null) this.session.setSpeed(0);
    this.#save();
  }
  carryOn(): void { this.graphics = 'fine'; this.#changed(); }
  #leave(): void { this.hold(); this.#sound.suspend(); }
  /** Forgets everything. Letting go of the contract stops it from being saved again on the way out. */
  clear(): void {
    this.kept = true;
    this.session = null;
    this.profile = newProfile(freshSeed());
    this.#store.write(JSON.stringify(this.profile));
  }

  play(): void {
    if (this.profile.licences <= 0) { this.#go('over'); return; }
    if (choicesOf(this.profile).length > 0) { this.#go('choice'); return; }
    if (this.profile.run === null && this.profile.contract === '1' && !this.profile.flown) this.#fly(); else this.#begin();
  }
  /** Answers the choice between two contracts, and starts the one chosen. */
  choose(contract: ContractId): void { this.profile = choose(this.profile, contract); this.#save(); this.play(); }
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
    const { run } = this.profile, session = new Session(run ?? deal(this.profile), run === null ? [] : this.profile.heard, run !== null, this.profile);
    this.#demo = null;
    this.session = session;
    this.#ending = 0;
    this.#stage?.show(VIEWS[session.view].scene);
    session.watch(() => { if (this.#finger !== null && (this.#open === null || this.#finger.view !== session.view)) this.#letGo(); });
    session.listen((events) => {
      this.#stage?.scene?.events(session.state, session.rock, events);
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
      const { scene } = VIEWS[session.view];
      if (stage.shown !== scene) stage.show(scene);
      // The picture may have moved under a finger that keeps still.
      if (this.#finger?.dragging === true) this.#drag(this.#finger, 'move');
      stage.scene?.draw(session.state, session.rock, session.looks[scene], session.part, dt);
      if (this.#ending > 0) { this.#ending -= seconds; if (this.#ending <= 0) this.#finish(session.state); }
    } else if (this.#demo !== null) {
      for (this.#owed += dt * DEMO_TICKS; this.#owed >= 1; this.#owed -= 1) stage.scene?.events(this.#demo, 0, step(this.#demo));
      stage.scene?.draw(this.#demo, 0, { kind: null, cell: null }, this.#owed, dt);
      if (dayOf(this.#demo) > SHOWCASE_DAYS || this.#demo.result !== null) this.#demo = showcase();
    }
  }

  #settle(state: GameState, gaveUp = false): void {
    this.outcome = { contract: state.contract, day: dayOf(state), goal: goalOf(state), reason: gaveUp ? 'gaveUp' : state.rocks[0].buildings.some((b) => b.kind === 'command') ? 'late' : 'command' };
    this.profile = settle(this.profile, state);
    this.#save();
  }
  #finish(state: GameState): void { this.#go(state.result === 'won' ? 'plate' : this.profile.licences > 0 ? 'lost' : 'over'); }
  afterPlate(): void { if (this.outcome !== null && nextContracts(this.outcome.contract).length === 0) this.#go('end'); else this.play(); }
  giveUp(): void {
    const state = this.session?.state;
    if (state === undefined || state.result !== null) return;
    state.result = 'lost';
    this.#settle(state, true);
    this.#finish(state);
  }
  startAgain(): void { this.profile = newCharter(this.profile, freshSeed()); this.session = null; this.#save(); this.play(); }

  press(id: number, at: Point): void {
    // One finger drags at a time. The others wait until it has been lifted.
    if (this.#finger !== null && this.#finger.dragging && this.#finger.id !== id) return;
    this.#letGo();
    const session = this.#open, scene = this.#stage?.scene, view = session?.view ?? 'rock';
    const held = session === null || scene === null || scene === undefined ? null : VIEWS[view].grab?.(scene as Scenes[SceneName], at) ?? null;
    this.#finger = { id, from: at, at, view, held, dragging: false };
  }
  move(id: number, at: Point): void {
    const finger = this.#finger;
    if (finger?.id !== id) return;
    finger.at = at;
    finger.dragging ||= Math.abs(at.x - finger.from.x) + Math.abs(at.y - finger.from.y) > DRAG_PIXELS;
    if (finger.dragging) this.#drag(finger, 'move');
  }
  lift(id: number, at: Point): void {
    const finger = this.#finger;
    if (finger?.id !== id) return;
    finger.at = at;
    this.#finger = null;
    if (!finger.dragging || !this.#drag(finger, 'drop')) this.#tap(at);
  }
  cancel(id: number, at: Point): void {
    const finger = this.#finger;
    if (finger?.id !== id) return;
    finger.at = at;
    this.#letGo();
  }
  /** Ends the drag under way. The view always hears of it, also with a call or the menu over its picture. */
  #letGo(): void {
    const finger = this.#finger, { session } = this, scene = this.#stage?.scene;
    this.#finger = null;
    if (finger?.dragging !== true || session === null || scene === null || scene === undefined) return;
    VIEWS[finger.view].drag?.(session, scene as Scenes[SceneName], { from: finger.from, to: finger.at, held: finger.held, phase: 'cancel' });
  }
  /** The contract, while nothing lies over its picture, and that picture is up. A new view gets its own with the next frame. */
  get #open(): Session | null {
    const { session } = this;
    return session === null || session.call !== null || session.menu || this.#stage?.shown !== VIEWS[session.view].scene ? null : session;
  }
  /** Returns false when the view up now knows nothing of dragging. */
  #drag({ from, at: to, held }: Pick<Drag, 'from' | 'held'> & { readonly at: Point }, phase: Drag['phase']): boolean {
    const session = this.#open, scene = this.#stage?.scene;
    if (session === null || scene === null || scene === undefined) return false;
    const view = VIEWS[session.view];
    if (view.drag === undefined) return false;
    const cue = view.drag(session, scene as Scenes[SceneName], { from, to, held, phase });
    if (cue !== null) this.cue(cue);
    return true;
  }
  #tap(at: Point): void {
    const session = this.#open, scene = this.#stage?.scene;
    if (session === null || scene === null || scene === undefined) return;
    const cue = VIEWS[session.view].tap?.(session, scene as Scenes[SceneName], at) ?? null;
    if (cue !== null) this.cue(cue);
  }

  leave(top: number, bottom: number): void { this.#stage?.leave(top, bottom); }
  cue(name: CueName): void { this.#sound.play([{ name }]); }
  setSound(on: boolean): void {
    this.profile = { ...this.profile, settings: { ...this.profile.settings, sound: on } };
    if (on) this.#sound.unlock(); else this.#sound.close();
    this.#save();
    this.#changed();
  }
}
