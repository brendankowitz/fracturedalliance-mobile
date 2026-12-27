/** Inside the courthouse: who speaks when, where Odo goes meanwhile, and how it ends. The words are in src/story/tale. */
import type { Tale } from '@game/tale';
import { lastingNames } from '@progress/profile';
import type { Courthouse, Place } from '@render/Courthouse';
import type { Step } from '../../../story/tale/court';
import type { Recording } from '../../../story/tale/recordings';
import type { TaleTalk } from '../../../story/tale/types';
import type { CueName } from '../../audio/cues';
import { speech, spokenIn } from '../../audio/speech';
import type { Game } from '../../Game';
import { loadTale, taleWords } from '../told';

/** Seconds that a noise lasts on the recording, and the quiet before the first. */
const NOISE = 1.8, QUIET = 0.8;
/** For how long a new line does not listen, so that the second half of a hasty double tap does not turn two pages. */
const DEAF = 0.35;
/** Where Odo is from the line of this name on. */
const GOES: Readonly<Record<string, Place>> = { 'storm-tidy': 'middle', 'storm-chair': 'chair', 'storm-letters': 'letters', 'storm-copies': 'copies', 'court-blew': 'middle', 'turn-twenty': 'seat' };

const isTalk = (step: Step): step is Extract<Step, { who: unknown }> => 'who' in step;
/** The scene as this charter has it. */
export function sceneFor(steps: readonly Step[], vex: Tale['vex'], { elder, kept }: Tale, path: readonly string[], heard: readonly string[] = []): Step[] {
  const { isFor } = taleWords();
  return steps.filter(({ only }) => isFor(only, { path, guest: true, vex, elder, kept: kept.length, heard: lastingNames(heard) }));
}

/** `brokenOff` when the game has gone elsewhere. Then it has not been read, and begins from the top the next time. */
type HowEnded = 'read' | 'brokenOff';
interface Told { readonly cue: (name: CueName) => void; readonly changed: () => void; readonly done: (how: HowEnded) => void }

export class Reading {
  readonly recording: Recording;
  /** How much of the recording has been heard. */
  heard = 0;
  /** Odo is not in the room until he comes through its door. */
  place: Place;
  /** Counts up with every step, so that each is a new one on the screen. */
  turn = 0;
  readonly #steps: Step[];
  readonly #told: Told;
  #since = 0;
  #next = QUIET;
  #over = false;
  #picture: Pick<Courthouse, 'draw'> | null = null;

  constructor(steps: readonly Step[], recording: Recording, told: Told) {
    this.#steps = [...steps];
    this.recording = recording;
    this.#told = told;
    this.place = 'outside';
    this.#begin();
  }
  show(picture: Pick<Courthouse, 'draw'>): void { this.#picture = picture; }

  get step(): Step | undefined { return this.#steps[0]; }
  get talk(): (TaleTalk & Extract<Step, { who: unknown }>) | null { const { step } = this; return step !== undefined && isTalk(step) ? step : null; }
  /** Whether a tap goes on: where nothing is asked, and nothing is still to be heard. */
  get waits(): boolean { const { step, talk } = this; return step !== undefined && (talk?.replies ?? []).length === 0 && !this.plays; }
  get plays(): boolean { const { step } = this; return step !== undefined && 'recording' in step && this.heard < this.recording.heard.length; }

  #begin(): void {
    const { step, talk } = this;
    this.turn += 1;
    this.#since = 0;
    if (step === undefined) { this.#end('read'); return; }
    for (const id of talk?.voiced ?? []) this.place = GOES[id] ?? this.place;
    // Whoever has no voice is announced by a small noise.
    const voiced = speech.say(talk?.voiced ?? []);
    if (talk !== null && voiced === null) this.#told.cue(talk.who === 'marlow' && !this.#hasMarlow ? 'call' : 'hail');
    this.#hasMarlow ||= talk?.who === 'marlow';
    if (!('recording' in step) && !('page' in step)) return;
    if ('recording' in step) { this.heard = 0; this.#next = QUIET; }
    this.place = 'table';
  }
  #hasMarlow = false;

  /** Whoever taps before the recording is over has read faster than it speaks. */
  tap(): void {
    if (this.#over || this.#since < DEAF) return;
    if (this.plays) { this.#hear(); return; }
    if (this.waits) this.#on([]);
  }
  answer(n: number): void {
    const reply = this.talk?.replies?.[n];
    if (this.#over || reply === undefined || this.#since < DEAF) return;
    this.#on(reply.after ?? []);
  }
  #on(after: readonly TaleTalk[]): void { this.#steps.splice(0, 1, ...after); this.#begin(); this.#told.changed(); }
  #hear(): void {
    const next = this.recording.heard[this.heard];
    if (next === undefined) return;
    this.heard += 1;
    if ('noise' in next) { speech.hush(); this.#told.cue('click'); } else if (speech.say([next.id]) === null) this.#told.cue('hail');
    this.#next = 'noise' in next ? NOISE : spokenIn(next.text);
    this.#told.changed();
  }
  update(dt: number): void {
    if (this.#over) return;
    this.#since += dt;
    if (this.plays) { this.#next -= dt; if (this.#next <= 0 && !speech.goesOn) this.#hear(); }
    this.#picture?.draw(this.place, this.plays, dt);
  }
  breakOff(): void { this.#end('brokenOff'); }
  #end(how: HowEnded): void { if (this.#over) return; this.#over = true; speech.leave(); this.#told.done(how); }
}

/** Goes in. The contract waits in the save meanwhile, and is won with the command that says that we have read the record. */
export async function openHall(game: Game): Promise<void> {
  const { session } = game;
  if (session === null) return;
  const { storm: { how, phase }, tale } = session.state;
  if (phase !== 'open' || tale === null) return;
  const loaded = await Promise.all([
    // Without its picture it is told in the dark, because nobody may be kept from the rest of the story.
    import('@render/Courthouse').then(({ Courthouse }) => Courthouse, () => null), loadTale(),
  ]).catch((error: unknown) => { console.error(error); return null; });
  if (loaded === null) { session.enter(false); return; }
  const [Picture] = loaded;
  if (game.screen !== 'play' || game.session !== session) return;
  const { COURT, RECORDINGS, voicesIn } = taleWords(), steps = sceneFor(COURT, how, tale, [session.state.contract], session.heard);
  speech.ready(voicesIn(steps));
  const reading = new Reading(steps, RECORDINGS[5], {
    cue: (name) => { game.cue(name); }, changed: () => { game.redraw(); },
    done: (end) => {
      game.hall = null;
      if (end === 'brokenOff') return;
      game.play();
      game.session?.send({ type: 'readRecord' });
    },
  });
  game.hall = reading;
  const shown = game.receive((app, art) => {
    const picture = Picture === null ? null : new Picture(app, art);
    if (picture !== null) reading.show(picture);
    return { resize: (top, bottom) => { picture?.resize(top, bottom); }, update: (dt) => { reading.update(dt); }, restored: () => undefined, destroy: () => { picture?.destroy(); } };
  });
  if (!shown) reading.breakOff();
}
