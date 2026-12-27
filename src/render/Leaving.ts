/** The courthouse on its rock in the new story: a light in every window, and how everybody goes home when it is stormed. They have a drill for that, with a whistle. */
import { Container } from 'pixi.js';
import { TICKS_PER_SECOND } from '@game/content';
import { AROUND_POSTS, GUARD, isCourt, posts } from '@game/storm';
import { contractOf, type GameState } from '@game/state';
import type { Art } from './art';
import type { Lights } from './Lights';
import { motion } from './motion';
import { along, type Pose } from './paths';
import { Turned } from './Turned';

/** Between the columns of both wings, in the picture of the rock, in the order in which they go dark: from the ends to the middle. */
const WINDOWS = [[-67, -108], [62, -108], [-54, -116], [52, -116], [-42, -123], [42, -123], [-31, -129], [32, -129]] as const;
const DOME = { x: 2.5, y: -178 } as const, DOWNSTAIRS = { x: -88, y: 120 } as const;
/** They leave by the side entrance, one boat after another: when it begins, and the last of them when the way is open. In seconds. */
const DOOR = { x: 85, y: -112 } as const, BOATS = { size: 0.42, first: 1.2, apart: 2.1, takes: 7, guard: 5, open: 3 } as const;

/** Where a boat is, so many seconds after its row began to leave, or null while it is not in the sky. Each climbs a little less than the one before, so that the row is seen. */
export function boatAt(n: number, since: number): Pose | null {
  const p = (since - BOATS.first - n * BOATS.apart) / BOATS.takes;
  if (p <= 0 || p >= 1) return null;
  const low = (n % 3) * 16;
  return along(DOOR, { x: 128, y: -122 }, { x: 170, y: -205 + low }, { x: 330, y: -300 + low }, p ** 1.25);
}
/** How many windows are lit. One light downstairs is always left on. */
export function windowsLit(state: GameState): number {
  const { storm: { how, phase, guards } } = state;
  if (how !== 'stormed') return WINDOWS.length;
  if (phase !== 'guard') return 0;
  return Math.ceil((contractOf(state).storm === 'ships' ? guards / GUARD.ships : posts(state) / AROUND_POSTS) * WINDOWS.length);
}

export class Leaving {
  readonly view = new Container();
  /** Only the court needs them, so only there is their picture fetched. */
  #boats: readonly Turned[] = [];
  readonly #art: Art;
  /** How bright each window is, so that they go out and are not cut off. */
  readonly #bright: number[] = WINDOWS.map(() => 1);

  constructor(art: Art) { this.#art = art; }

  draw(state: GameState, rock: number, part: number, dt: number, below: Lights, above: Lights): void {
    this.view.visible = isCourt(state, rock);
    if (!this.view.visible) return;
    if (this.#boats.length === 0) {
      this.#boats = Array.from({ length: Math.max(BOATS.guard, BOATS.open) }, () => new Turned(this.#art, 'freighter', BOATS.size));
      this.view.addChild(...this.#boats.map(({ view }) => view));
    }
    const { storm: { how, phase, since } } = state, stormed = how === 'stormed', gone = (state.tick + part - since) / TICKS_PER_SECOND, lit = windowsLit(state);
    WINDOWS.forEach(([x, y], n) => {
      const on = n >= WINDOWS.length - lit ? 1 : 0, was = this.#bright[n] ?? on, now = was + (on - was) * Math.min(1, dt * 2.5);
      this.#bright[n] = now;
      if (now > 0.02) { below.spot(x, y, 30, 0xffb45a, 0.75 * now); below.spot(x, y, 11, 0xffe9b8, now); }
    });
    below.spot(DOWNSTAIRS.x, DOWNSTAIRS.y, 54, 0xffb45a, 0.6);
    // A red lamp that goes round on the roof: it is seen from the front once in every turn.
    if (stormed && phase === 'guard') {
      const turn = motion.calm ? 0.6 : Math.max(0, Math.sin(gone * 4.2)) ** 2;
      above.spot(DOME.x, DOME.y, 40 + 100 * turn, 0xff3a30, 0.25 + 0.6 * turn);
      above.spot(DOME.x, DOME.y, 16, 0xffc0a0, 0.4 + 0.6 * turn);
    }
    const many = !stormed ? 0 : phase === 'guard' ? BOATS.guard : phase === 'open' ? BOATS.open : 0;
    this.#boats.forEach((boat, n) => {
      const pose = n < many ? boatAt(n, gone) : null;
      boat.view.visible = pose !== null;
      if (pose === null) return;
      boat.pose(pose.x, pose.y, pose.heading);
      boat.burn(below, 0.7, motion.calm ? 0 : Math.random() * 0.2);
      above.spot(pose.x, pose.y - 2, 12, 0xffe0a0, 0.7);
    });
  }
}
