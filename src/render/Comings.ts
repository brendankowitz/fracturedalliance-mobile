/**
 * What is drawn of the hauler. A battle, a halt or a change of course can put it somewhere else from one tick to the
 * next. Whatever the cause, nobody sees it jump: the old one flies on and fades, while the new one fades in.
 */
import type { Point } from '@game/board';
import { TICKS_PER_SECOND } from '@game/content';
import type { Berth } from './paths';

export interface Shown { readonly pose: Berth; readonly alpha: number }
interface Coming extends Shown { /** How far it goes in a second. */ readonly pace: Point }

/** Seconds to fade in or out. */
const FADE = 0.5;
/** It never moves more than this in a tick by itself, and a little is let pass. */
const FASTEST = 9, SLACK = 3;

export class Comings {
  #here: Coming | null = null;
  #gone: Coming | null = null;

  /** Another rock, or another game. */
  clear(): void { this.#here = this.#gone = null; }

  /** Where it is now, after so many seconds and as many ticks of the game. Returns all there is to draw: the one that is here first. */
  follow(pose: Berth | null, dt: number, ticks: number): readonly Shown[] {
    const was = this.#here, moved = was === null || pose === null ? Infinity : Math.hypot(pose.x - was.pose.x, pose.y - was.pose.y);
    const jumped = moved > SLACK + FASTEST * Math.max(ticks, dt * TICKS_PER_SECOND);
    const old = jumped && was !== null ? was : this.#gone, left = old === null ? 0 : old.alpha - dt / FADE;
    this.#gone = old === null || left <= 0 ? null : { ...old, alpha: left, pose: { ...old.pose, x: old.pose.x + old.pace.x * dt, y: old.pose.y + old.pace.y * dt } };
    if (pose === null) this.#here = null;
    else if (jumped || was === null) this.#here = { pose, alpha: 0, pace: { x: 0, y: 0 } };
    else this.#here = { pose, alpha: Math.min(1, was.alpha + dt / FADE), pace: dt > 0 ? { x: (pose.x - was.pose.x) / dt, y: (pose.y - was.pose.y) / dt } : was.pace };
    return [this.#here, this.#gone].filter((ship) => ship !== null);
  }
}
