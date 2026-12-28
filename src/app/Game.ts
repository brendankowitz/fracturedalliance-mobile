/** Runs everything outside the interface: which screen is up, what is saved, and what is on the canvas. */
import type { Point } from '@game/board';
import { TICKS_PER_SECOND } from '@game/content';
import { beltOfDay, CODES, dayNumber } from '@game/code';
import type { ContractId } from '@game/contracts';
import { goalOf, type Progress } from '@game/goal';
import { newGame } from '@game/newGame';
import { kindOf, scenarioSetup, setupOf } from '@game/quick';
import type { BlueprintId, Scenario } from '@game/rules';
import { isAtHarbour } from '@game/harbour';
import { dayOf, underAttack, type GameState } from '@game/state';
import {
  blueprintsFor, choicesOf, choose, deal, decide, fetched, hasFetched, hearNews, isAhead, isNewer, isParting, isUntouched, joined, letIn, mustFetch, lasting, mustName, name, newCharter, newsHeard, newProfile, openProfile, parseOther, pick, settle, undecided,
  scenariosFor, type Friend, type Profile, type ProfileStore, type Settings,
} from '@progress/profile';
import type { Noise } from '@render/joining/Meeting';
import { motion } from '@render/motion';
import { PARTING } from '@render/paths';
import type { SceneId } from '@render/scenes/tell';
import type { Told } from '@render/scenes/Told';
import type { SceneName, Scenes, Stage } from '@render/Stage';
import type { CaptainId } from '../story/captains';
import type { EndingId } from '../story/endings';
import type { Said } from '../story/tale/types';
import type { TruthId } from '../story/types';
import { netIsThere, rememberBack, startAfresh, takeBack, type Back } from './afresh';
import { cuesFor, fromAfar, type Cue, type CueName } from './audio/cues';
import { Music } from './audio/music';
import { SoundEngine } from './audio/SoundEngine';
import { speech } from './audio/speech';
import { Show } from './director';
import { Voyage } from './flight';
import { offline } from './offline';
import { ANVIL, rockName } from './rockName';
import { awaitsLight, HAS_SCENES, isPastLight, LIGHT, losesOdo, opens, SEEN, Showing } from './scenes';
import { Session } from './Session';
import { lastWord } from './story';
import { isTold, loadTale } from './story/told';
import type { Reading } from './story/tale/hall';
import type { Fetching, HowEnded } from './story/tale/rescue';
import { VIEWS } from './views';
import { whyLost } from './why';
import type { Drag, ViewId } from './views/view';

/** How long a part of the new story may take before the player is asked whether to try again. */
const WORDS_MS = 15_000;
/** The tap that starts a new release must not fetch any sound first: what is still on its way holds on to the old one. */
const startsRelease = (at: EventTarget | null): boolean => at instanceof Element && at.closest('.go.fresh') !== null;
/** Whether there are enemies over any rock of ours. */
const isFought = ({ rocks }: GameState): boolean => rocks.some((colony) => colony.owner === 'us' && underAttack(colony));
/** Something that needs files which are not here yet. */
interface Errand {
  /** Where to go on if the page has to start afresh for them. */
  readonly back: Back;
  /** Fetches them, and gives what to do then. `bare` when a file does not come though the net is there and the page is fresh: then it goes on without it, if it can. */
  load(bare: boolean): Promise<() => void>;
}
export type Screen = 'loading' | 'failed' | 'title' | 'flight' | 'play' | 'plate' | 'recording' | 'parting' | 'lost' | 'over' | 'choice'
  | 'words' | 'captain' | 'name' | 'finale' | 'blueprint' | 'belt' | 'beltOver' | 'archive' | 'settings' | 'guest' | 'ended'
  /** A short scene of the story. The first of all keeps the music of the title, and the others have none. */
  | 'opening' | 'scene';
/** What the last contract came to, for the screens after it. */
export interface Outcome { readonly contract: ContractId; readonly day: number; readonly goal: Progress; readonly reason: 'late' | 'command' | 'gaveUp';
  /** Somebody's last word on it. Nobody has one for a captain who gave up. */
  readonly said: Said | null;
  /** What went wrong, where the state shows it. */
  readonly why?: string | null }

/** What a round of the open belt came to. */
export interface BeltOutcome { readonly state: GameState; readonly best: number;
  /** The day it was the belt of, if it was one. */
  readonly day: number | null }

/** Always one that has a belt code. */
export const freshSeed = (): number => (crypto.getRandomValues(new Uint32Array(1))[0] ?? 1) % CODES;
/** What is heard while two rocks are brought together. */
const NOISES: Readonly<Record<Noise, CueName>> = { roar: 'roar', siren: 'siren', horn: 'horn', grind: 'grind', touch: 'thud', crack: 'thud', fall: 'thud', bridge: 'dock', laid: 'place', done: 'gate', boat: 'whoosh', over: 'built', back: 'refuse', burst: 'boom', round: 'gun', dark: 'powerCut', lit: 'chime' };
const LESS_MOTION = '(prefers-reduced-motion: reduce)';
const ENDING_SECONDS = 1.8;
/** After the last button of the new story nothing explodes any more. It only has to be seen to go down. */
const CLOSING_SECONDS = 0.25;
/** Whoever has just brought two rocks together may look at them for so long, or until they touch something, and so soon after that touch the sheet comes. Not at once, or the same finger would press what is on it. */
const LOOK_SECONDS = 8, LOOKED = 0.3;
/** A finger that moves less than this has only trembled. */
const DRAG_PIXELS = 12;
/** After so many seconds without a touch, the show behind the title takes longer pauses. */
const IDLE = 240;
/**
 * A phone on its side. A computer's short window has a fine pointer, and a keyboard only ever takes height
 * from an upright phone, which stays narrower than this.
 */
const SIDEWAYS = '(pointer: coarse) and (orientation: landscape) and (min-width: 540px) and (max-height: 500px)';

/** The screens that ask something, and whether a charter still waits for the answer. */
const ASKED: Partial<Record<Screen, (profile: Profile) => boolean>> = {
  captain: isUntouched, recording: (profile) => undecided(profile) !== null, parting: isParting, blueprint: (profile) => blueprintsFor(profile).length > 0, choice: (profile) => choicesOf(profile).length > 0, name: mustName, flight: ({ run, flown }) => run === null && !flown, opening: ({ run, flown }) => run === null && !flown,
};

export class Game {
  screen: Screen = 'loading';
  loaded = 0;
  /** The way to the next place, while we are on it. */
  voyage: Voyage | null = null;
  /** What waits for a part of the new story, while that is fetched. */
  #errand: Errand | null = null;
  /** Why it is not here: the request failed, or nothing has answered it. Or we are looking whether the net is there, or the page is about to go. */
  wordless: 'failed' | 'silent' | 'looking' | 'leaving' | null = null;
  /** What the page was started afresh for, until that is settled. */
  #came: Back | null = null;
  /** The flight to somebody who called for help, while we are on it. See `openRescue`. */
  rescue: Fetching | null = null;
  /** The courthouse, while we are inside. See `openHall`. */
  hall: Reading | null = null;
  /** The short scene of the story that is up. */
  showing: Showing | null = null;
  /** The same on the canvas, as soon as it is there. */
  #told: Told | null = null;
  profile: Profile;
  session: Session | null = null;
  outcome: Outcome | null = null;
  /** Where we are with Odo's last visit: what he says, seconds since he cast off, or what comes after. */
  parting: 'goodbye' | number | 'news' = 'news';
  belt: BeltOutcome | null = null;
  /** The seed of the charter or the belt that is being offered. */
  offer = 0;
  /** The belt after the new story that is being offered, or null for one of the others. */
  scenario: Scenario | null = null;
  /** Whether the rock of the next charter has been given its name, so that nobody is asked twice. */
  named = false;
  sideways = false;
  /** False when the save is from a later game than this one. It is left as it is, and nothing here is saved. */
  kept: boolean;
  /** Whether the phone has taken its graphics away, or has given them back and the player has yet to go on. */
  graphics: 'fine' | 'lost' | 'back' = 'fine';
  version = 0;
  readonly #store: ProfileStore;
  /** The save as this tab last saw it. Anything else there is from another one. */
  #seen: string | null;
  readonly #sound = new SoundEngine(() => { this.#leave(); });
  readonly #music: Music;
  readonly #watchers = new Set<() => void>();
  #stage: Stage | null = null;
  #host: HTMLElement | null = null;
  #demo: Show | null = null;
  /** Seconds since the last touch. */
  #untouched = 0;
  /** Part of a tick owed to the colony behind the title. */
  #owed = 0;
  #ending = 0;
  #looking = false;
  readonly #lessMotion = window.matchMedia(LESS_MOTION);
  /** Every finger that is down, wherever it is. */
  readonly #down = new Set<number>();
  /** The finger that went down on the picture, and where. Only the same one, lifted there, is a tap. */
  #finger: { readonly id: number; readonly from: Point; readonly view: ViewId; readonly held: number | null; at: Point; dragging: boolean } | null = null;

  #broken = false;

  constructor(store: ProfileStore) {
    this.#store = store;
    speech.mouth = this.#sound;
    this.#music = new Music(this.#sound);
    this.#seen = store.read();
    const { profile, writable } = openProfile(store, freshSeed());
    this.profile = profile;
    this.kept = writable;
    this.#settled();
    this.#lessMotion.addEventListener('change', () => { this.#settled(); this.#changed(); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.#leave(); else { this.#catchUp(); this.#sound.resume(); }
      this.#hasten();
    });
    // Headphones pulled out must not leave the game playing aloud. The types do not say that a page without https has no devices.
    (navigator.mediaDevices as MediaDevices | undefined)?.addEventListener('devicechange', () => { this.#leave(); });
    window.addEventListener('pagehide', () => { this.#leave(); });
    // Only other tabs are told of a save.
    window.addEventListener('storage', () => { this.#catchUp(); });
    offline.watch(() => { this.#settled(); });
    const turned = window.matchMedia(SIDEWAYS);
    this.sideways = turned.matches;
    turned.addEventListener('change', () => { this.sideways = turned.matches; this.hold(); this.#hasten(); this.#changed(); });
    // Heard before the picture hears it, so that a finger that goes down on a button is not a tap on the rock later.
    window.addEventListener('pointerdown', (event) => { this.#untouched = 0; if (this.#looking) this.#ending = Math.min(this.#ending, LOOKED); if (event.isPrimary) this.#down.clear(); this.#down.add(event.pointerId); this.#touch(); if (event.pointerId === this.#finger?.id) this.#letGo(); }, true);
    // A browser only lets sound start inside a tap.
    window.addEventListener('pointercancel', (event) => { this.#down.delete(event.pointerId); this.#touch(); });
    window.addEventListener('pointerup', (event) => { this.#down.delete(event.pointerId); this.#touch(); if (!startsRelease(event.target)) this.#unlock(); });
  }

  #touch(): void { if (this.session !== null) this.session.touched = this.#down.size > 0; }
  readonly watch = (watcher: () => void): (() => void) => { this.#watchers.add(watcher); return () => { this.#watchers.delete(watcher); }; };
  /** For whoever is a guest here, and has something new to show. */
  redraw(): void { this.#changed(); }
  #changed(): void { this.version += 1; for (const watcher of this.#watchers) watcher(); }
  #go(screen: Screen): void { this.#letGo(); this.screen = screen; if (screen !== 'guest') { this.rescue?.breakOff(); this.hall?.breakOff(); } if (screen !== 'opening' && screen !== 'scene') { this.showing = null; this.#told = null; } this.#changed(); }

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
      stage.onFrame((seconds) => { this.#frame(seconds); this.#hasten(); });
      stage.onGraphics((lost) => { this.graphics = lost ? 'lost' : 'back'; this.hold(); this.#changed(); });
      this.title();
    } catch (error) {
      console.error(error);
      this.#go('failed');
      return;
    }
    this.#comeBack(takeBack());
  }
  /** Tries again, and starts the page afresh if that is no use though the net is there: some browsers never ask twice for a file of the game that did not come. True when the page is about to go. */
  async startAgain(): Promise<boolean> {
    await this.start();
    if (this.screen !== 'failed' || !await netIsThere()) return false;
    startAfresh(false);
    return true;
  }
  /** Goes on where the page had to start afresh. Whatever has to be signed or chosen is asked again. */
  #comeBack(back: Back | null): void {
    this.#came = back;
    if (back === null) return;
    if (back === 'archive') this.archive(); else if (back === 'belt') this.offerBelt(); else if (back === 'hall') this.enterHall();
    else if (back === 'play' || back === 'rescue') this.play(); else this.offerCharter(Number(back.slice('captain '.length)));
  }

  title(): void {
    this.#save();
    this.session = null;
    // Coming back from the archive finds the colony where it was.
    if (this.#demo === null) { this.#demo = new Show(freshSeed()); this.#settled(); this.#stage?.show('board'); }
    this.#go('title');
  }
  /** Puts something on the canvas that no contract knows of. Whoever does so draws the interface for it. False when the title is up instead. */
  receive(make: Parameters<Stage['showGuest']>[0]): boolean {
    // The contract that is open here is kept as it is, unless another tab is further on.
    if (!this.#catchUp()) return false;
    this.#save();
    this.session = null; this.#demo = null; this.#stage?.showGuest(make);
    this.#go('guest');
    return true;
  }
  archive(): void { this.#tell(this.profile.tale !== null, 'archive', () => { this.#go('archive'); }); }
  /** Does something as soon as the words of the new story are here, if it needs them. */
  #tell(needed: boolean, back: Back, what: () => void): void {
    if (!needed || isTold()) { what(); return; }
    this.#send({ back, load: async () => { await loadTale(); return what; } });
  }
  /** Until everything is here nothing is begun, ended or saved, so whoever turns back has lost nothing. */
  #send(errand: Errand): void {
    this.#errand = errand;
    this.#go('words');
    void this.#ask(errand, false);
  }
  /** `pressed` when the player has asked for it again, and must not have to do so twice. */
  async #ask(errand: Errand, pressed: boolean): Promise<void> {
    const waits = (): boolean => this.#waits(errand) && this.wordless !== 'leaving';
    this.#say(null);
    // Whatever comes after that is still taken.
    const silent = setTimeout(() => { if (waits()) this.#say('silent'); }, WORDS_MS);
    let next: (() => void) | null = null;
    try { next = await errand.load(false); } catch (error) { console.error(error); } finally { clearTimeout(silent); }
    if (!waits()) return;
    const fresh = this.#came === errand.back;
    if (fresh) this.#came = null;
    if (next !== null) { next(); return; }
    if (!pressed && !fresh) { this.#say('failed'); return; }
    if (!fresh) { await this.#leaveIfThere(errand, 'failed'); return; }
    if (await netIsThere()) await this.#doWithout(errand); else if (waits()) this.#say('failed');
  }
  /** Goes on without what cannot be had, if the story can. */
  async #doWithout(errand: Errand): Promise<void> {
    let next: (() => void) | null = null;
    try { next = await errand.load(true); } catch (error) { console.error(error); }
    if (!this.#waits(errand)) return;
    if (next === null) this.#say('failed'); else next();
  }
  #waits(errand: Errand): boolean { return this.screen === 'words' && this.#errand === errand; }
  #say(why: Game['wordless']): void { this.wordless = why; this.#changed(); }
  /** One more try. A request that was never answered would only be waited for once more, so there the page is what starts again. */
  askAgain(): void {
    const errand = this.#errand;
    if (errand === null) return;
    if (this.wordless === 'silent') void this.#leaveIfThere(errand, 'silent'); else void this.#ask(errand, true);
  }
  /** Some browsers never ask again for a file of the game that once failed, until the page goes. But without a net the page has to stay, because nothing would come in its place. */
  async #leaveIfThere(errand: Errand, why: 'failed' | 'silent'): Promise<void> {
    this.#say('looking');
    const there = await netIsThere();
    if (!this.#waits(errand)) return;
    if (!there) { this.#say(why); return; }
    // Another tab may be further on, and then this leads to the title.
    this.#save();
    if (!this.#waits(errand)) return;
    // A phone that keeps nothing would lose what was played since it last did.
    if (this.kept && this.#store.read() !== JSON.stringify(this.profile)) { if (why === 'failed') await this.#doWithout(errand); else this.#say(why); return; }
    this.#say('leaving');
    rememberBack(errand.back);
    // It was the net that failed, and not this release.
    startAfresh(false);
  }
  settings(): void { this.#go('settings'); }

  /**
   * Takes in what another tab has saved, before anything here is changed or kept. Where that is further on, the contract
   * here is over. A round of the open belt goes on, unless everything was forgotten. Returns false when that has led
   * back to the title, and whatever was asked here is not to be done any more.
   */
  #catchUp(open = this.session?.state.result === null ? this.session.state.mode : null): boolean {
    const text = this.#store.read();
    if (text === this.#seen) return true;
    this.#seen = text;
    // It may have a later version of the game open.
    this.kept &&= !isNewer(text);
    const before = this.profile, theirs = this.kept ? parseOther(text, before) : null;
    if (theirs === null) return true;
    const behind = isAhead(theirs, before), forgotten = theirs.cleared > before.cleared, asked = ASKED[this.screen];
    this.profile = letIn(joined(before, theirs, open));
    this.#settled();
    this.#changed();
    // Somebody may have answered in the other tab what is asked here.
    const answered = asked?.(before) === true && !asked(this.profile);
    if ((!behind && !answered) || (!forgotten && this.session?.state.mode === 'quick') || this.screen === 'loading' || this.screen === 'failed') return true;
    this.session = null;
    this.title();
    return false;
  }
  #save(): void {
    this.#catchUp();
    const { session } = this;
    if (session !== null && session.state.result === null) {
      this.profile = session.state.mode === 'quick' ? { ...this.profile, quickRun: session.state } : { ...this.profile, run: session.state, heard: session.heard };
    }
    if (this.kept) this.#write();
  }
  #write(): void {
    const text = JSON.stringify(this.profile), before = this.#store.read();
    this.#store.write(text);
    // A full store still has the old one. Anything else that is not ours has just come from another tab, and is still to be taken in.
    this.#seen = this.#store.read() === before ? before : text;
  }
  /** Pauses and saves. The player starts the clock again. */
  hold(): void {
    this.#letGo();
    this.rescue?.rest();
    if (this.session !== null && this.session.state.result === null) this.session.setSpeed(0);
    this.#save();
  }
  /** The interface is gone, and with it everything that could be drawn for. */
  broke(): void { this.#broken = true; this.hold(); this.#hasten(); }
  carryOn(): void { this.graphics = 'fine'; this.#changed(); }
  /** Nobody tells us of a finger that is lifted while we are away. */
  #leave(): void { this.#down.clear(); this.#touch(); this.hold(); this.#sound.suspend(); }
  /** Forgets everything. Letting go of the contract stops it from being saved again on the way out. */
  clear(): void {
    this.#catchUp();
    this.kept = true;
    this.session = null;
    this.profile = { ...letIn(newProfile(freshSeed())), cleared: this.profile.cleared + 1 };
    this.#write();
    this.#settled();
    this.#changed();
  }

  /** Goes on with the charter, by way of whatever has to be answered first. */
  play(): void { this.#catchUp(); this.#tell(this.profile.tale !== null && !isUntouched(this.profile), 'play', () => { this.#onward(); }); }
  #onward(): void {
    const { profile } = this, { run, flown } = profile;
    if (profile.licences <= 0) { this.#go('over'); return; }
    if (profile.ending !== null) { this.#last(profile.ending); return; }
    if (profile.ended !== null) { this.session = null; this.#go('ended'); return; }
    if (!flown && isUntouched(profile)) { this.offerCharter(profile.seed); return; }
    if (undecided(profile) !== null) { this.#go('recording'); return; }
    // Whoever has just won it still has the colony to see his boat leave from.
    if (isParting(profile)) { this.#part(); return; }
    if (mustFetch(profile)) { this.#fetch(); return; }
    if (run === null && blueprintsFor(profile).length > 0) { this.#go('blueprint'); return; }
    if (choicesOf(profile).length > 0) { this.#go('choice'); return; }
    if (mustName(profile)) { this.#go('name'); return; }
    if (run === null && !flown) this.#fly(); else this.#begin(run ?? deal(profile), run !== null);
  }
  /** Shows the captains for a new charter. The one being played goes on until one of them is chosen. */
  offerCharter(seed = freshSeed()): void { this.offer = seed; if (this.profile.charter === 1 && isUntouched(this.profile)) this.#bring('opening'); this.#go('captain'); }
  startCharter(captain: CaptainId, ahead: boolean): void {
    this.#tell(true, `captain ${this.offer}`, () => {
      if (!this.#catchUp()) return;
      const signed = newCharter(this.profile, this.offer, captain, ahead);
      this.profile = { ...signed, heard: [...signed.heard, HAS_SCENES] };
      this.named = false;
      this.session = null;
      // Only whoever has just signed sees how it begins. Who comes back later goes on with the flight.
      const first = opens(this.profile);
      this.#save();
      if (first) this.show('opening', () => { this.play(); }); else this.play();
    });
  }
  pick(id: BlueprintId, friend: Friend | null): void { if (!this.#catchUp()) return; this.profile = pick(this.profile, id, friend); this.#save(); this.play(); }
  decide(what: 'kept' | 'burned'): void { if (!this.#catchUp()) return; this.profile = decide(this.profile, what); this.#save(); this.play(); }
  #part(): void {
    const { session } = this, isHere = session?.state.result === 'won' && newsHeard(this.profile) === 0;
    this.parting = isHere ? 'goodbye' : 'news';
    // While he fills the screen, his boat comes to the dock behind it.
    if (isHere) { session.visit(0); session.looks.board = { kind: null, cell: null, parting: 0 }; }
    this.#go('parting');
  }
  castOff(): void { this.parting = 0; this.#changed(); }
  hearNews(): void { this.parting = 'news'; this.#changed(); }
  /** One more of those who call with the news has been heard, of so many. */
  heardNews(of: number): void { if (!this.#catchUp()) return; this.profile = hearNews(this.profile, of); this.#save(); if (isParting(this.profile)) this.#changed(); else this.play(); }
  /** Puts the contract away in the save. False when another tab is further on, and the title is up instead. */
  #putAway(): boolean {
    if (!this.#catchUp()) return false;
    this.#save();
    this.session = null;
    return true;
  }
  /** Flies out to Odo, and then goes on with the contract as it was left. */
  #fetch(): void {
    if (!this.#putAway()) return;
    const done = (how: HowEnded): void => {
      // Another screen is up already. The flight comes again when the charter is resumed.
      if (how === 'brokenOff' || !this.#catchUp()) return;
      this.profile = fetched(this.profile, how === 'finished');
      this.#save();
      this.play();
    };
    this.#send({
      back: 'rescue',
      load: async (bare) => {
        // Nobody may be kept from the rest of the story by a file that cannot be had.
        if (bare) return () => { done('skipped'); };
        const [{ openRescue }, { Adrift }] = await Promise.all([import('./story/tale/rescue'), import('@render/Adrift'), loadTale()]);
        return () => { openRescue(this, Adrift, { seed: this.profile.seed, seen: hasFetched(this.profile), done }); };
      },
    });
  }
  /** Goes into the courthouse, where the record is read. */
  enterHall(): void {
    if (!this.#putAway()) return;
    this.#send({
      back: 'hall',
      load: async (bare) => {
        // Without its picture it is told in the dark.
        const [{ openHall }, picture] = await Promise.all([import('./story/tale/hall'), bare ? null : import('@render/Courthouse'), loadTale()]);
        return () => { this.play(); openHall(this, picture?.Courthouse ?? null); };
      },
    });
  }
  /** Names the rock of the next charter. False when that one has begun in another tab, and the title is here instead. */
  callRock(name: string): boolean { if (!this.#catchUp()) return false; this.named = true; this.profile = { ...this.profile, rock: name.trim() === '' ? ANVIL : name.trim() }; this.#settled(); this.#save(); return true; }
  /** Names whoever did it, or nobody. What they say to that is on the same screen, which goes on by itself. */
  accuse(who: TruthId | 'nobody'): void { if (!this.#catchUp()) return; this.profile = name(this.profile, who); this.#save(); this.#changed(); }
  /** Answers the choice between two contracts, and starts the one chosen. */
  choose(contract: ContractId): void { if (!this.#catchUp()) return; this.profile = choose(this.profile, contract); this.#save(); this.play(); }

  // The open belt
  /** Without a seed, the belt left half played, or else any. */
  offerBelt(seed?: number): void {
    if (!this.#catchUp()) return;
    const { quickRun } = this.profile, scenario = quickRun?.quick.scenario ?? null;
    this.offer = seed ?? quickRun?.seed ?? freshSeed();
    this.scenario = seed === undefined ? scenario : null;
    this.#tell(scenario !== null || scenariosFor(this.profile).length > 0, 'belt', () => { this.#go('belt'); });
  }
  /** One of the belts after the new story, or with null, the others. No code leads to them, and each is dealt anew. */
  offerScenario(scenario: Scenario | null): void {
    const { quickRun } = this.profile;
    this.scenario = scenario;
    this.offer = quickRun !== null && quickRun.quick.scenario === scenario ? quickRun.seed : freshSeed();
    this.#changed();
  }
  get today(): number { return dayNumber(Date.now()); }
  carryOnBelt(): void { this.#catchUp(); if (this.profile.quickRun !== null) this.#begin(this.profile.quickRun, true); }
  startBelt(): void {
    this.#catchUp();
    const { today, scenario } = this, { quickDay } = this.profile;
    if (scenario === null && this.offer === beltOfDay(today)) this.profile = { ...this.profile, quickDay: quickDay?.day === today ? quickDay : { day: today, best: 0 } };
    this.#begin(newGame('2', this.offer, scenario === null ? setupOf(this.offer) : scenarioSetup(scenario), 'quick'), false);
  }

  // The short scenes of the story
  /** Gets one ready, so that nobody waits for it when it is due. */
  #bring(id: SceneId): void { void import('@render/scenes/tellings').then(({ TELLINGS }) => { this.#stage?.bring(TELLINGS[id].needs); }, () => undefined); }
  /** Shows one, and then goes on with `then`. Without a canvas there is nothing to show it on. */
  show(id: SceneId, then: () => void): void {
    const stage = this.#stage;
    if (stage === null) { then(); return; }
    const showing = new Showing(id, then), isUp = (): boolean => this.showing === showing;
    this.#demo = null;
    stage.hold([]);
    stage.clear();
    this.showing = showing;
    this.#told = null;
    this.#go(id === 'opening' ? 'opening' : 'scene');
    import('@render/scenes/Told').then(({ Told: Scene }) => {
      if (isUp()) stage.showGuest((app, art) => this.#told = new Scene(app, art, id, ({ noise, ...how }) => { this.cue(NOISES[noise], how); }));
    }).catch((error: unknown) => { console.error(error); if (isUp()) this.skip(); });
  }
  /** Goes on with what comes after the scene. */
  skip(): void {
    const { showing } = this;
    if (showing === null) return;
    this.showing = null;
    this.#told = null;
    showing.then();
  }
  /** The halls light up just before somebody calls about them, over the contract as it is. What was seen is kept at once. */
  #light(session: Session): void {
    session.heard = [...session.heard, SEEN.halls];
    this.#save();
    if (this.session !== session) return;
    this.show('halls', () => {
      if (!this.#catchUp() || this.session !== session) return;
      this.#stage?.show(VIEWS[session.view].scene);
      this.#stage?.dawn();
      this.#go('play');
    });
  }

  #fly(): void {
    if (losesOdo(this.profile)) this.#bring('odo');
    this.#demo = null;
    this.voyage = new Voyage(this.profile);
    this.#stage?.hold([]);
    this.#stage?.showFlight(this.voyage.way);
    this.#go('flight');
  }
  steer(across: number): void {
    this.#stage?.flight?.steer(across);
    if (this.voyage !== null) this.voyage.steered = true;
    this.#changed();
  }
  landed(): void {
    if (!this.#catchUp()) return;
    const lost = losesOdo(this.profile), begin = (): void => { this.#begin(deal(this.profile), false); };
    this.profile = { ...this.profile, flown: true };
    if (!lost) { begin(); return; }
    // Kept before it is shown, so that whoever leaves in the middle comes back to the news of it.
    this.voyage = null;
    this.#save();
    this.show('odo', () => { if (!this.#catchUp()) return; begin(); this.#stage?.dawn(); });
  }

  #begin(state: GameState, paused: boolean): void {
    const session = new Session(state, this.profile.heard, paused, this.profile);
    this.#demo = null;
    this.session = session;
    // Whoever is past that moment, as in an old save, does not go back to it.
    const awaits = awaitsLight(this.profile, state, session.heard);
    if (awaits && isPastLight(state, session.heard)) session.heard = [...session.heard, SEEN.halls]; else if (awaits) this.#bring('halls');
    this.#touch();
    this.#ending = 0;
    this.#looking = false;
    this.#stage?.show(VIEWS[session.view].scene);
    session.watch(() => { if (this.#finger !== null && (this.#open === null || this.#finger.view !== session.view)) this.#letGo(); });
    const isDue = (): boolean => this.session === session && this.showing === null && session.call?.id === LIGHT.call && awaitsLight(this.profile, session.state, session.heard);
    session.watch(() => { if (isDue()) this.#light(session); });
    // As soon as his call is over.
    session.watch(() => { if (this.session === session && session.call === null && session.state.mode === 'contract' && mustFetch({ ...this.profile, heard: session.heard })) this.#fetch(); });
    session.listen((events) => {
      this.#stage?.scene?.events(session.state, session.rock, events);
      // The sound may be awake only for the voices.
      if (this.profile.settings.sound) this.#sound.play(cuesFor(events));
      // What was won or lost is kept at once. Only the next screen waits for the last explosion, which a rammed courthouse has had by then.
      if (events.some((e) => e.type === 'won' || e.type === 'lost')) { this.#settle(session.state); if (this.session === session) { this.#looking = events.some((e) => e.type === 'joined'); this.#ending = session.state.mode === 'contract' && this.profile.ending === 'ram' ? 0.01 : this.#looking ? LOOK_SECONDS : session.state.harbour.phase === 'over' ? CLOSING_SECONDS : ENDING_SECONDS; } }
      else if (events.some((e) => e.type === 'day')) this.#save();
    });
    this.#save();
    // He may be calling already, when we come back to a day on which he had been kept waiting.
    if (isDue()) this.#light(session); else if (this.session === session) this.#go('play');
  }

  /** Spares the battery while nothing happens that a player would see. */
  #hasten(): void {
    const { session, screen } = this, unseen = this.#broken || this.sideways || document.visibilityState === 'hidden';
    const busy = this.#finger !== null || this.#ending > 0 || screen === 'flight' || screen === 'finale' || screen === 'guest' || screen === 'opening' || screen === 'scene' || screen === 'title' || screen === 'parting' || (screen === 'play' && session?.stopped === false);
    this.#stage?.hurry(unseen ? 'none' : busy ? 'full' : 'half');
  }

  /** What moves is held to a tenth of a second a frame. What only waits, such as the ending and notes, goes by the clock. */
  #frame(seconds: number): void {
    const stage = this.#stage, dt = Math.min(0.1, seconds);
    this.#music.step(seconds, this.screen, this.session !== null && isFought(this.session.state), this.session !== null && isAtHarbour(this.session.state));
    if (stage === null || this.sideways || this.graphics !== 'fine') return;
    if (this.showing !== null) {
      this.#told?.update(dt);
      const { news, over } = this.showing.step(this.#told, seconds);
      if (over) this.skip(); else if (news) this.#changed();
      return;
    }
    if (stage.flight !== null) {
      const flown = stage.flight.update(dt);
      // A small speaker hardly has the low notes, so it is louder than the ram's.
      if (flown.roar !== null) this.cue('roar', { pitch: 3 * flown.roar - 3, strength: 0.6 + 0.9 * flown.roar });
      if (flown.met) this.cue('dock');
      if (flown.passed || flown.missed) this.cue(flown.passed ? 'gate' : 'refuse');
      if (this.voyage?.hear(flown, dt) === true) this.#changed();
      if (flown.done) this.landed();
      return;
    }
    if (stage.finale !== null) { stage.finale.update(dt); return; }
    if (this.screen === 'guest') { stage.guest?.update(dt); return; }
    const { session } = this;
    if (session !== null) {
      session.advance(seconds);
      if (this.screen === 'parting') this.#sail(session, dt);
      // Another tab has gone further, or a scene has just begun.
      if (this.session !== session || this.#isShowing) return;
      stage.warm(session.state);
      const { scene } = VIEWS[session.view];
      if (stage.shown !== scene) stage.show(scene);
      // The picture may have moved under a finger that keeps still.
      if (this.#finger?.dragging === true) this.#drag(this.#finger, 'move');
      stage.scene?.draw(session.state, session.rock, session.looks[scene], session.part, dt);
      for (const noise of stage.scene?.heard?.() ?? []) this.cue(NOISES[noise]);
      if (this.#ending > 0) { this.#ending -= seconds; if (this.#ending <= 0) this.#finish(session.state); }
    } else if (this.#demo !== null) {
      const show = this.#demo;
      this.#untouched += seconds;
      show.idle = this.#untouched > IDLE;
      for (this.#owed += dt * TICKS_PER_SECOND; this.#owed >= 1; this.#owed -= 1) {
        const events = show.step((sheets) => stage.hold(sheets));
        stage.scene?.events(show.state, 0, events);
        // Behind the other screens it is only a picture.
        if (this.screen === 'title' && this.profile.settings.sound) this.#sound.play(fromAfar(events));
      }
      stage.scene?.draw(show.state, 0, { kind: null, cell: null, title: show.look(this.#owed, this.screen === 'title') }, this.#owed, dt);
    }
  }

  get #isShowing(): boolean { return this.showing !== null; }

  /** His boat goes on, and the interface hears of it when there is something else to say. */
  #sail(session: Session, dt: number): void {
    const before = this.parting;
    if (typeof before === 'string') return;
    const now = before + dt, passes = (at: number): boolean => before < at && now >= at;
    this.parting = now > PARTING.over ? 'news' : now;
    session.looks.board = { kind: null, cell: null, parting: now };
    if (PARTING.shots.some(passes)) this.cue('zap');
    if (passes(PARTING.hit)) this.cue('wreck');
    if (passes(PARTING.hit) || passes(PARTING.said) || this.parting === 'news') this.#changed();
  }

  #settle(state: GameState, gaveUp = false): void {
    this.#catchUp(state.mode);
    if (this.session?.state !== state) return;
    if (state.mode === 'quick') {
      const { quickBest, quickDay } = this.profile;
      this.belt = { state, best: quickBest[kindOf(state)] ?? 0, day: quickDay !== null && state.quick.scenario === null && state.seed === beltOfDay(quickDay.day) ? quickDay.day : null };
      this.profile = settle(this.profile, state);
      this.#save();
      return;
    }
    this.profile = { ...this.profile, heard: this.session.heard };
    const reason = gaveUp ? 'gaveUp' : state.rocks[0].buildings.some((b) => b.kind === 'command') ? 'late' : 'command';
    this.outcome = { contract: state.contract, day: dayOf(state), goal: goalOf(state), reason, said: state.result === 'won' ? lastWord(state, 'won', this.session.heard) : reason === 'gaveUp' ? null : lastWord(state, reason, this.session.heard), why: state.result === 'won' ? null : whyLost(state, reason) };
    this.profile = settle(this.profile, state);
    this.#save();
  }
  #finish(state: GameState): void {
    const { ending, ended, licences } = this.profile;
    if (state.mode === 'contract' && state.result === 'won' && ending !== null) { this.#last(ending); return; }
    this.#go(state.mode === 'quick' ? 'beltOver' : state.result === 'won' ? (ended === null ? 'plate' : 'ended') : licences > 0 ? 'lost' : 'over');
  }
  /** The last picture. Whoever leaves before the last word finds it again behind the big button. */
  #last(ending: EndingId): void { this.session = null; this.#demo = null; this.#stage?.showFinale(ending); this.#go('finale'); }
  /** The same contract or belt again, on the same rock and from the first day. It costs no licence. What was found on the way is still there to be found, and its calls come again, because some of them ask something. */
  restart(): void {
    const { session } = this;
    if (session === null || session.state.result !== null || !this.#catchUp()) return;
    const { state } = session;
    if (state.mode === 'contract') this.profile = { ...this.profile, heard: lasting(session.heard) };
    this.session = null;
    this.#begin(state.mode === 'quick' ? newGame(state.contract, state.seed, state.quick.scenario === null ? setupOf(state.seed) : scenarioSetup(state.quick.scenario), 'quick') : deal(this.profile, state), false);
  }
  giveUp(): void {
    const state = this.session?.state;
    if (state === undefined || state.result !== null) return;
    state.result = 'lost';
    this.#settle(state, true);
    if (this.session?.state === state) this.#finish(state);
  }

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
    return session === null || session.covered || this.#stage?.shown !== VIEWS[session.view].scene ? null : session;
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
  cue(name: CueName, how: Omit<Cue, 'name'> = {}): void { if (this.profile.settings.sound) this.#sound.play([{ name, ...how }]); }
  get calm(): boolean { return this.profile.settings.calm ?? this.#lessMotion.matches; }
  get voices(): boolean { const { voices, sound } = this.profile.settings; return voices ?? sound; }
  get music(): boolean { const { music, sound } = this.profile.settings; return music ?? sound; }
  get #audible(): boolean { return this.profile.settings.sound || this.voices || this.music; }
  /** Only ever inside a tap, and only for whoever wants to hear anything. */
  #unlock(): void {
    if (offline.leaving) return;
    if (this.#audible) this.#sound.unlock();
    if (this.profile.settings.sound) this.#sound.bringNoises();
  }
  /** Passes the settings on to those who cannot ask for them. */
  #settled(): void { speech.on = this.voices; this.#music.on = this.music && !offline.leaving; motion.calm = this.calm; rockName.is = this.profile.rock; if (this.#demo !== null) this.#demo.calm = this.calm; }
  set(change: Partial<Settings>): void {
    this.#catchUp();
    this.profile = { ...this.profile, settings: { ...this.profile.settings, ...change } };
    // What is turned off is cut off, tails and all, and what is still on goes on afresh.
    if (change.sound === false || change.voices === false) { speech.hush(); this.#sound.close(); }
    this.#settled();
    if (!this.#audible) this.#sound.close();
    this.#unlock();
    this.#save();
    this.#changed();
  }
}
