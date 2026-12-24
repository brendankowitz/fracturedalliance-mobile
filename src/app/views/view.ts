import type { ReactElement } from 'react';
import type { Point } from '@game/board';
import type { NavView } from '@game/contracts';
import type { GameState } from '@game/state';
import type { SceneName, Scenes } from '@render/Stage';
import type { CueName } from '../audio/cues';
import type { IconName } from '../components/icons';
import type { Session } from '../Session';

/** The five on the buttons, and the two that another view opens with `session.open`. */
export type ViewId = NavView | 'barrage' | 'burn';

export interface Drag { readonly from: Point; readonly to: Point; readonly phase: 'move' | 'drop' | 'cancel' }

/** One way of looking at the game: a scene, the panel under it, and what a finger on the scene does. */
export interface View<Name extends SceneName = SceneName> {
  readonly id: ViewId;
  /** Its button, if it has one. */
  readonly button?: { readonly name: string; readonly icon: IconName };
  readonly scene: Name;
  /** Whether its panel may cover more of the scene than the usual one. */
  readonly tall?: boolean;
  readonly Panel: (props: { readonly session: Session }) => ReactElement;
  /** What it asks of the player, on the line above its panel. Null leaves that to the usual advice. */
  tell?(session: Session): string | null;
  /** Whether its button should ask to be pressed. */
  wants?(state: GameState): boolean;
  /** Points are in pixels of the canvas. Returns the sound it makes. */
  tap?(session: Session, scene: Scenes[Name], at: Point): CueName | null;
  /** A view without this takes every touch for a tap. */
  drag?(session: Session, scene: Scenes[Name], drag: Drag): void;
}
