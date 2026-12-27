import type { ReactElement } from 'react';
import type { Point } from '@game/board';
import type { NavView } from '@game/contracts';
import type { GameState } from '@game/state';
import type { SceneName, Scenes } from '@render/Stage';
import type { CueName } from '../audio/cues';
import type { IconName } from '../components/icons';
import type { Session } from '../Session';

/** The five on the buttons, and the five that another view opens with `session.open`. */
export type ViewId = NavView | 'barrage' | 'burn' | 'joining' | 'dock' | 'line';

export interface Drag {
  readonly from: Point;
  readonly to: Point;
  /** What `grab` found when the finger went down. The picture may have moved since. */
  readonly held: number | null;
  readonly phase: 'move' | 'drop' | 'cancel';
}

/** One way of looking at the game: a scene, the panel under it, and what a finger on the scene does. */
export interface View<Name extends SceneName = SceneName> {
  readonly id: ViewId;
  /** Its button, if it has one. */
  readonly button?: { readonly name: string; readonly icon: IconName };
  /** Whether something there waits for the player. Its button then glows. */
  readonly rings?: (session: Session) => boolean;
  readonly scene: Name;
  /** Whether its panel may cover more of the scene than the usual one. */
  readonly tall?: boolean;
  /** Stands in for the usual top of the screen. A view with one has no buttons to other views either. */
  readonly Top?: (props: { readonly session: Session }) => ReactElement | null;
  readonly Panel: (props: { readonly session: Session }) => ReactElement | null;
  /** Buttons that lie over the picture itself. */
  readonly Over?: (props: { readonly session: Session }) => ReactElement | null;
  /** Whether its button should ask to be pressed. */
  readonly wants?: (state: GameState) => boolean;
  /** Points are in pixels of the canvas. Returns the sound it makes. */
  tap?(session: Session, scene: Scenes[Name], at: Point): CueName | null;
  /** What lies under a finger that goes down, for a drag that starts from something. Asked once. */
  grab?(scene: Scenes[Name], at: Point): number | null;
  /** A view without this takes every touch for a tap. Returns the sound it makes. */
  drag?(session: Session, scene: Scenes[Name], drag: Drag): CueName | null;
  /** What to do here next, or null for the usual advice. */
  hint?(session: Session): string | null;
}
