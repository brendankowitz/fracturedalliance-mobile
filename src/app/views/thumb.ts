/** One thumb that steers from wherever it came down, and holds the one big button as well. Shared by whatever is flown by hand. */
import { useEffect, type KeyboardEvent as ReactKey, type MouseEvent, type PointerEvent as ReactPointer } from 'react';
import type { Session } from '../Session';

/** How far across the screen a thumb goes for the whole way to one side, in pixels, and how far one press of a key goes. */
const THUMB = 130, KEY = 0.1;

export interface Steered {
  /** Where it is steered to now, from -1 to 1, or null when there is nothing to steer. */
  readonly at: (session: Session) => number | null;
  readonly steer: (session: Session, across: number) => void;
  /** The big button goes down or comes up. */
  readonly lean: (session: Session, on: boolean) => void;
}
/** Which finger is on what, and where the finger and the thing it steers were when it came down. */
interface Hand { readonly by: Map<number | 'picture', { readonly x: number; readonly at: number }>; /** The one on the big button. */ holding: number | null }

export class Thumb {
  readonly #steered: Steered;
  readonly #hands = new WeakMap<Session, Hand>();
  constructor(steered: Steered) { this.#steered = steered; }

  #hand(session: Session): Hand {
    const hand = this.#hands.get(session) ?? { by: new Map(), holding: null };
    this.#hands.set(session, hand);
    return hand;
  }
  #to(session: Session, across: number): void { this.#steered.steer(session, Math.max(-1, Math.min(1, across))); }
  /** It never has to be in a certain place. */
  pull(session: Session, by: number | 'picture', from: number, x: number): void {
    const now = this.#steered.at(session), { by: all } = this.#hand(session);
    if (now === null) return;
    const start = all.get(by) ?? { x: from, at: now };
    all.set(by, start);
    this.#to(session, start.at + (x - start.x) / THUMB);
  }
  letGo(session: Session, by: number | 'picture'): void {
    const hand = this.#hand(session);
    hand.by.delete(by);
    if (hand.holding === by) { hand.holding = null; this.#steered.lean(session, false); }
  }
  /** Whether a finger is on the big button. */
  holds(session: Session): boolean { return this.#hand(session).holding !== null; }

  /** For whatever a thumb may steer on. */
  on(session: Session): { readonly onPointerDown: (event: ReactPointer) => void; readonly onPointerMove: (event: ReactPointer) => void; readonly onPointerUp: (event: ReactPointer) => void; readonly onPointerCancel: (event: ReactPointer) => void } {
    const up = (event: ReactPointer): void => { this.letGo(session, event.pointerId); };
    return {
      onPointerDown: (event) => { event.currentTarget.setPointerCapture(event.pointerId); this.pull(session, event.pointerId, event.clientX, event.clientX); },
      onPointerMove: (event) => { if (this.#hand(session).by.has(event.pointerId)) this.pull(session, event.pointerId, event.clientX, event.clientX); },
      onPointerUp: up, onPointerCancel: up,
    };
  }
  /** For the one big button. It steers as well while it is held. */
  onButton(session: Session): ReturnType<Thumb['on']> & { readonly onContextMenu: (event: MouseEvent) => void; readonly onKeyDown: (event: ReactKey) => void; readonly onKeyUp: (event: ReactKey) => void } {
    const all = this.on(session), { lean } = this.#steered;
    return {
      ...all,
      onPointerDown: (event) => { all.onPointerDown(event); this.#hand(session).holding = event.pointerId; lean(session, true); },
      onContextMenu: (event) => { event.preventDefault(); },
      onKeyDown: (event) => { if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) lean(session, true); },
      // An arrow that is let go of only steered.
      onKeyUp: (event) => { if (event.key === ' ' || event.key === 'Enter') lean(session, false); },
    };
  }
  /** Arrows steer, and the one down holds the button. */
  onKey(session: Session, event: KeyboardEvent): void {
    const now = this.#steered.at(session), down = event.type === 'keydown';
    if (now === null || !['ArrowLeft', 'ArrowRight', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'ArrowDown') { if (!event.repeat) this.#steered.lean(session, down); } else if (down) this.#to(session, now + (event.key === 'ArrowLeft' ? -KEY : KEY));
  }
  release(session: Session): void { this.#steered.lean(session, false); }
  /** Nothing is held any more once the game has stopped, whatever was held then. */
  drop(session: Session): void { const hand = this.#hand(session); hand.by.clear(); hand.holding = null; this.release(session); }
}

export function useKeys(thumb: Thumb, session: Session): void {
  const { stopped } = session;
  useEffect(() => {
    if (stopped) { thumb.drop(session); return undefined; }
    const key = (event: KeyboardEvent): void => { thumb.onKey(session, event); }, letGo = (): void => { thumb.release(session); };
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', key);
    window.addEventListener('blur', letGo);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('keyup', key); window.removeEventListener('blur', letGo); };
  }, [thumb, session, stopped]);
}
