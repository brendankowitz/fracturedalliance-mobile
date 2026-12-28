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
  readonly #ended = new Map<Piece, number>();
  /** Counts up with every piece, so that one that comes too late is known. */
  #turn = 0;
  #calm: Piece = 'calm-2';

  constructor(player: Player) { this.#player = player; }

  set on(on: boolean) { this.#on = on; if (!on) this.#stop(0.1); }

  step(seconds: number, screen: Screen, fought: boolean): void {
    if (!this.#on || !this.#player.awake) return;
    this.#now += seconds;
    const place = PLACES[screen], fight = place === 'play' && fought;
    if (place === 'scene' || (this.#piece === 'battle' && !fight && place !== 'after')) { this.#stop(FOR_A_SCENE); return; }
    if (fight && this.#piece !== 'battle' && this.#rested('battle', FIGHT_AGAIN)) this.#begin('battle');
    else if (this.#piece !== null || place === 'after') return;
    // Whoever is in the game with the first touch hears it there.
    else if (place === 'title' ? this.#rested('title', TITLE_AGAIN) : !this.#ended.has('title')) this.#begin('title');
    else if (place === 'play' && !fight && this.#now - this.#quiet >= QUIET) this.#begin(this.#calm = this.#calm === 'calm-1' ? 'calm-2' : 'calm-1');
  }

  #rested(piece: Piece, seconds: number): boolean { return this.#now - (this.#ended.get(piece) ?? -Infinity) >= seconds; }
  #begin(piece: Piece): void {
    this.#stop(GIVES_WAY);
    this.#piece = piece;
    void this.#play(piece, this.#turn);
  }
  async #play(piece: Piece, turn: number): Promise<void> {
    const url = tuneUrl(piece), file = url === undefined ? null : await fetch(url).then((answer) => (answer.ok ? answer.arrayBuffer() : null)).catch(() => null);
    const sound = file === null || turn !== this.#turn ? null : await this.#player.decode(file);
    if (turn !== this.#turn) return;
    if (sound !== null) await this.#player.playMusic(sound);
    if (turn === this.#turn) this.#over();
  }
  #stop(seconds: number): void {
    if (this.#piece === null) return;
    this.#over();
    this.#player.stopMusic(seconds);
  }
  #over(): void {
    this.#turn += 1;
    if (this.#piece !== null) this.#ended.set(this.#piece, this.#now);
    this.#piece = null;
    this.#quiet = this.#now;
  }
}
