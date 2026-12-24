/** A rock seen down the sights: the line of a strike, where each warhead comes down, and what that does if all get through. */
import { Graphics, Sprite, type Application } from 'pixi.js';
import { fallOf, WARHEADS, type Warhead } from '@game/barrage';
import { FLAT, ground, type Point } from '@game/board';
import { inPicture } from '@game/raid';
import { colonyAt, type GameState } from '@game/state';
import type { GameEvent } from '@game/systems';
import type { Art } from './art';
import { Board } from './Board';
import { forecast } from './forecast';
import { WARHEAD_TINT } from './Missiles';
import type { Scene } from './scene';

/** The line, on the ground of the rock that is up, and the kinds that stay in the silo. */
export interface BarrageLook { readonly from: Point | null; readonly to: Point | null; readonly kept: readonly Warhead[] }
const NOTHING = { kind: null, cell: null } as const;

export class Barrage implements Scene<BarrageLook> {
  readonly #board: Board;
  readonly #art: Art;
  readonly #line = new Graphics();
  readonly #rings: Sprite[] = [];
  readonly #still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  #time = 0;

  constructor(app: Application, art: Art) {
    this.#board = new Board(app, art);
    this.#art = art;
    this.#board.over.addChild(this.#line);
  }
  resize(top: number, bottom: number): void { this.#board.resize(top, bottom); }
  events(state: GameState, rock: number, events: readonly GameEvent[]): void { this.#board.events(state, rock, events); }
  /** From pixels of the canvas to the ground. */
  aim(at: Point): Point { const { x, y } = this.#board.place(at); return { x, y: y / FLAT }; }

  draw(state: GameState, rock: number, look: BarrageLook, part: number, dt: number): void {
    this.#time += dt;
    this.#board.near = !state.barrage.salvos.some(({ side }) => side === 'us');
    this.#board.draw(state, rock, NOTHING, part, dt);
    this.#line.clear();
    const colony = colonyAt(state, rock), { from, to, kept } = look;
    const shots = colony === undefined || colony.owner === 'us' || from === null || to === null ? [] : fallOf(state.barrage.stock, WARHEADS.filter((kind) => !kept.includes(kind)), from, to);
    if (colony !== undefined && from !== null && to !== null && shots.length > 0) {
      const a = inPicture(from, 4), b = inPicture(to, 4), far = Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2), run = this.#still ? 0 : (this.#time * 26) % 14;
      for (let n = run; n < far; n += 14) {
        const p = n / Math.max(1, far), q = Math.min(1, (n + 7) / Math.max(1, far));
        this.#line.moveTo(a.x + (b.x - a.x) * p, a.y + (b.y - a.y) * p).lineTo(a.x + (b.x - a.x) * q, a.y + (b.y - a.y) * q);
      }
      this.#line.stroke({ color: 0xffd0a0, width: 3, cap: 'round' });
      const { flat, hurt } = forecast(state, rock, shots);
      // A cross on whatever goes, and an exclamation mark on whatever is only damaged.
      for (const cell of flat) { const p = inPicture(ground(cell), 34); this.#line.circle(p.x, p.y, 11).fill({ color: 0x3a0a06, alpha: 0.9 }).stroke({ color: 0xff6a50, width: 2 }).moveTo(p.x - 5, p.y - 5).lineTo(p.x + 5, p.y + 5).moveTo(p.x + 5, p.y - 5).lineTo(p.x - 5, p.y + 5).stroke({ color: 0xffffff, width: 2.6, cap: 'round' }); }
      for (const cell of hurt) { const p = inPicture(ground(cell), 34); this.#line.circle(p.x, p.y, 8).fill({ color: 0x2a1c08, alpha: 0.9 }).stroke({ color: 0xffb347, width: 2 }).moveTo(p.x, p.y - 4).lineTo(p.x, p.y + 1).moveTo(p.x, p.y + 4).lineTo(p.x, p.y + 4.5).stroke({ color: 0xffe0a8, width: 2.4, cap: 'round' }); }
    }
    this.#mark(shots);
  }

  /** One ring for each warhead. Those that fall on the same cell stand inside each other. */
  #mark(shots: ReturnType<typeof fallOf>): void {
    const on = new Map<number, number>();
    for (let n = this.#rings.length; n < shots.length; n += 1) {
      const ring = new Sprite(this.#art.ring);
      ring.anchor.set(0.5);
      this.#board.over.addChildAt(ring, 0);
      this.#rings.push(ring);
    }
    this.#rings.forEach((ring, n) => {
      const shot = shots[n];
      ring.visible = shot !== undefined;
      if (shot === undefined) return;
      const before = on.get(shot.cell) ?? 0, p = inPicture(ground(shot.cell), 2), size = Math.max(20, 76 - before * 18) * (1 + (this.#still ? 0 : 0.05 * Math.sin(this.#time * 5 + n)));
      on.set(shot.cell, before + 1);
      ring.position.set(p.x, p.y);
      ring.width = size;
      ring.height = size * FLAT;
      ring.tint = WARHEAD_TINT[shot.warhead];
    });
  }
  destroy(): void { this.#board.destroy(); }
}
