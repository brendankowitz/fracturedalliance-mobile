/**
 * A rival on the screen, alive but calm: they breathe, lean a little, blink, and now and then look aside. Somebody
 * who is hiding something changes. Vex and the Elder stare and do not blink. Odo cannot look at you.
 * The lids and eyes are drawn over the picture, in the places where its eyes are.
 */
import { useId, type ReactElement } from 'react';
import type { Rival } from '@game/state';
import { urlOf } from '@render/pictures';
import './portrait.css';

interface Eye {
  /** What shows of it, as a path in the picture. */
  readonly open: string;
  readonly iris: readonly [x: number, y: number, rx: number, ry: number];
  readonly pupil: readonly [rx: number, ry: number];
  readonly white: readonly [lit: string, dark: string];
  readonly color: string;
}
interface Face { readonly art: string; /** The middle of a patch of plain skin, for the lids. */ readonly skin: readonly [x: number, y: number]; readonly eyes: readonly [Eye, Eye] }

const VEX = { pupil: [4.5, 12.5], color: '#ff8b45' } as const, ELDER = { pupil: [0, 0], white: ['#26221c', '#0c0a0c'], color: '#f6bb83' } as const;
const FACES: Readonly<Record<Rival, Face>> = {
  kryll: {
    art: 'kryll', skin: [400, 266],
    eyes: [
      { ...VEX, open: 'M283 351 C262 358 259 380 260 396 C262 420 284 438 308 437 C332 436 347 418 346 396 L341 377 L322 369 L301 362 Z', iris: [313, 398, 27, 27], white: ['#e4dccb', '#8d8372'] },
      { ...VEX, open: 'M499 351 C514 360 520 378 520 394 C518 420 498 438 474 437 C450 436 434 416 434 398 L437 382 L450 372 L481 366 Z', iris: [467, 398, 27, 27], white: ['#a99c92', '#d5b5b4'] },
    ],
  },
  hollum: {
    art: 'motkaj', skin: [330, 290],
    eyes: [
      { open: 'M274 379 L294 379 L304 370 L324 374 L342 388 L351 387 C349 410 334 424 313 424 C291 423 276 404 274 379 Z', iris: [317, 387, 23, 23], pupil: [10.5, 10.5], white: ['#bdb09b', '#6d6250'], color: '#6fc9b0' },
      { open: 'M436 368 C428 384 432 406 446 417 C462 428 486 426 498 412 C508 400 509 382 504 368 C486 362 456 362 436 368 Z', iris: [463, 387, 23, 23], pupil: [10.5, 10.5], white: ['#d8cbb6', '#cdb0a4'], color: '#eeaf3c' },
    ],
  },
  grund: {
    art: 'brakkat', skin: [420, 312],
    eyes: [
      { ...ELDER, open: 'M284 386 C284 372 298 366 314 366 C332 366 346 374 346 386 C346 400 332 407 314 407 C298 407 284 400 284 386 Z', iris: [316, 386.5, 26.5, 17] },
      { ...ELDER, open: 'M432 386 C432 372 446 366 462 366 C480 366 494 374 494 386 C494 400 480 407 462 407 C446 407 432 400 432 386 Z', iris: [464, 386.5, 26.5, 17] },
    ],
  },
};

export function Portrait({ who, odd = false, close = false, sour = false }: {
  readonly who: Rival;
  /** They are hiding something. */
  readonly odd?: boolean;
  /** Only the head, for a small picture. */
  readonly close?: boolean;
  /** With no trust at all, they narrow their eyes. */
  readonly sour?: boolean;
}): ReactElement {
  const id = useId(), { art, skin, eyes } = FACES[who], picture = urlOf(art);
  return (
    <div className={`portrait of-${who} ${odd ? 'odd' : ''} ${sour ? 'sour' : ''}`} aria-hidden="true">
      <svg viewBox={close ? '80 50 620 650' : '0 30 780 760'} preserveAspectRatio={close ? 'xMidYMid slice' : 'xMidYMid slice'}>
        <g className="lean">
          <image href={picture} width="780" height="840" />
          {eyes.map(({ open, iris: [x, y, rx, ry], pupil, white, color }, n) => (
            <g key={x} clipPath={`url(#${id}-open-${n})`}>
              <defs>
                <clipPath id={`${id}-open-${n}`}><path d={open} /></clipPath>
                <clipPath id={`${id}-lid-${n}`}><rect x={x - 62} y={y - 50} width="124" height="96" /></clipPath>
                <linearGradient id={`${id}-white-${n}`}><stop stopColor={white[0]} /><stop offset="1" stopColor={white[1]} /></linearGradient>
              </defs>
              <rect x={x - 62} y={y - 60} width="124" height="120" fill={`url(#${id}-white-${n})`} />
              <g className="gaze">
                <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={color} />
                {pupil[0] > 0 && <><ellipse cx={x} cy={y} rx={pupil[0]} ry={pupil[1]} /><circle cx={x - 12} cy={y - 13} r="4.5" fill="#fff" opacity=".7" /></>}
              </g>
              <g className="lid">
                <g clipPath={`url(#${id}-lid-${n})`}><image href={picture} width="780" height="840" x={x - skin[0]} y={y - skin[1]} /><rect x={x - 62} y={y - 50} width="124" height="96" opacity=".3" /></g>
                <path d={`M${x - 62} ${y + 45}h124`} stroke="#000" strokeWidth="5" opacity=".6" />
              </g>
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}
