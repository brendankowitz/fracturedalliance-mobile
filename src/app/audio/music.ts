/**
 * Which music plays, and when there is none. The title theme begins with the first touch, goes on into whatever comes
 * next, and is followed by a while of quiet. After that there is a calm piece now and then, and one for a fight.
 *
 * It is told of every frame, so its time stands still while the game is put away. Music that does not come is not missed.
 */
import type { Screen } from '../Game';
import type { SoundEngine } from './SoundEngine';
import { tuneUrl, type Piece } from './tunes';

/** Seconds of quiet after any piece before a calm one, and before the title theme or the one for a fight comes again. */
export const QUIET = 60, TITLE_AGAIN = 180, FIGHT_AGAIN = 240;
/** Seconds in which a piece gives way to the next, and in which it dies away for a scene that has none. */
const GIVES_WAY = 1.5, FOR_A_SCENE = 3;
/** Seconds without an enemy after which a fight is over. The next wave may be just behind the first. */
export const FIGHT_OVER = 6;
/** Seconds that a piece may take to come, on a slow line too, and before one that did not come is asked for again. That doubles each time, up to eight minutes. */
export const TOO_LATE = 120, TRY_AGAIN = 30, AT_MOST = 480;

/** What each screen is for the music. A scene has its own voices, and none of it. After a contract what plays goes on, and nothing begins. */
const PLACES: Readonly<Record<Screen, 'title' | 'play' | 'after' | 'scene'>> = {
  loading: 'after', failed: 'after', title: 'title', belt: 'title', archive: 'title', settings: 'title', words: 'title', captain: 'title', name: 'title', flight: 'title', blueprint: 'title', choice: 'title',
  play: 'play', plate: 'after', lost: 'after', over: 'after', beltOver: 'after', ended: 'after', recording: 'scene', parting: 'scene', finale: 'scene', guest: 'scene', opening: 'title', scene: 'scene',
};

type Player = Pick<SoundEngine, 'awake' | 'decode' | 'playMusic' | 'stopMusic'>;

export class Music {
  readonly #player: Player;
  #on = false;
  /** Seconds that the game has been seen for. */
  #now = 0;
  /** What plays, or is on its way. */
  #piece: Piece | null = null;
  /** Since when nothing plays. */
  #quiet = 0;
  /** When each was last heard, and when it last did not come, and how often in a row. */
  readonly #ended = new Map<Piece, number>();
  readonly #missed = new Map<Piece, { readonly at: number; readonly times: number }>();
  /** When it was asked for, and whether it has begun. */
  #asked = 0;
  #heard = false;
  /** When there was last an enemy. */
  #fought = -Infinity;
  /** Ends the wait for a file. */
  #enough: AbortController | null = null;
  /** Counts up with every piece, so that one that comes too late is known. */
  #turn = 0;
  #calm: Piece = 'calm-2';

  constructor(player: Player) { this.#player = player; }

  set on(on: boolean) {
    // Whoever turns it on wants to hear some.
    if (on && !this.#on) { this.#ended.clear(); this.#missed.clear(); this.#quiet = -Infinity; }
    // It also cuts short what dies away for a scene.
    if (!on && this.#on) { if (this.#piece !== null) this.#over(); this.#player.stopMusic(0.1); }
    this.#on = on;
  }

  /** `spoken` is for a scene with voices that has no screen of its own. */
  step(seconds: number, screen: Screen, fought: boolean, spoken = false): void {
    if (!this.#on || !this.#player.awake) return;
    this.#now += seconds;
    if (fought) this.#fought = this.#now;
    // Nothing need say so when it does not come: a line can hang, and what is decoded can go with the sound that was to play it.
    if (this.#piece !== null && !this.#heard && this.#now - this.#asked >= TOO_LATE) { this.#miss(this.#piece); this.#over(); }
    const place = spoken && PLACES[screen] === 'play' ? 'scene' : PLACES[screen], fight = place === 'play' && this.#now - this.#fought < FIGHT_OVER;
    if (place === 'scene' || (this.#piece === 'battle' && !fight && place !== 'after')) { this.#stop(FOR_A_SCENE); return; }
    if (fight && fought && this.#piece !== 'battle' && this.#rested('battle', FIGHT_AGAIN)) this.#begin('battle');
    else if (this.#piece !== null || place === 'after') return;
    // Whoever is in the game with the first touch hears it there.
    else if (place === 'title' ? this.#rested('title', TITLE_AGAIN) : !this.#ended.has('title') && !this.#missed.has('title')) this.#begin('title');
    else if (place === 'play' && !fight && this.#now - this.#quiet >= QUIET) {
      this.#calm = this.#calm === 'calm-1' ? 'calm-2' : 'calm-1';
      if (this.#rested(this.#calm, 0)) this.#begin(this.#calm);
    }
  }

  #rested(piece: Piece, seconds: number): boolean {
    const ended = this.#ended.get(piece), missed = this.#missed.get(piece);
    return (ended === undefined || this.#now - ended >= seconds) && (missed === undefined || this.#now - missed.at >= Math.min(AT_MOST, TRY_AGAIN * 2 ** (missed.times - 1)));
  }
  #begin(piece: Piece): void {
    this.#stop(GIVES_WAY);
    this.#piece = piece;
    this.#asked = this.#now;
    void this.#play(piece, this.#turn);
  }
  #miss(piece: Piece): void { this.#missed.set(piece, { at: this.#now, times: (this.#missed.get(piece)?.times ?? 0) + 1 }); }
  async #play(piece: Piece, turn: number): Promise<void> {
    const url = tuneUrl(piece), enough = this.#enough = new AbortController();
    const file = url === undefined ? null : await fetch(url, { signal: enough.signal }).then((answer) => (answer.ok ? answer.arrayBuffer() : null)).catch(() => null);
    const sound = file === null || turn !== this.#turn ? null : await this.#player.decode(file);
    if (turn !== this.#turn) return;
    if (sound === null) this.#miss(piece);
    else { this.#heard = true; this.#missed.delete(piece); await this.#player.playMusic(sound); }
    if (turn === this.#turn) this.#over();
  }
  #stop(seconds: number): void {
    if (this.#piece === null) return;
    this.#over();
    this.#player.stopMusic(seconds);
  }
  #over(): void {
    this.#turn += 1;
    this.#enough?.abort();
    this.#enough = null;
    if (this.#piece !== null && this.#heard) this.#ended.set(this.#piece, this.#now);
    this.#piece = null;
    this.#heard = false;
    this.#quiet = this.#now;
  }
}
