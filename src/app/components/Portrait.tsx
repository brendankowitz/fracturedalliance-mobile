/**
 * A rival on the screen, alive but calm. Somebody who is hiding something changes: they stare and do not blink, and Odo
 * cannot look at you.
 */
import type { ReactElement } from 'react';
import type { Rival } from '@game/state';
import type { FigureId } from '@render/figures';
import { Figure } from './Figure';
import './portrait.css';

/** The first bakes were named before the people were. */
const FACES: Readonly<Record<Rival, FigureId>> = { kryll: 'kryll', hollum: 'motkaj', grund: 'brakkat' };

export function Portrait({ who, odd = false, close = false, sour = false }: {
  readonly who: Rival;
  /** They are hiding something. */
  readonly odd?: boolean;
  /** Only the head, for a small picture. */
  readonly close?: boolean;
  /** With no trust at all, they narrow their eyes. */
  readonly sour?: boolean;
}): ReactElement {
  return <div className={`portrait of-${who} ${close ? 'close' : ''} ${odd ? 'odd' : ''} ${sour ? 'sour' : ''}`} aria-hidden="true"><Figure who={FACES[who]} stares={odd} /></div>;
}
