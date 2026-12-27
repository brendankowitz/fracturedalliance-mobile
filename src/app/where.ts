/** Where a square is on the rock, in words. */
import { ground } from '@game/board';
import { inPicture } from '@game/raid';

/** Nearer to the middle than this, it is in the middle. */
const MIDDLE = { x: 45, y: 24 };
export function where(cell: number): string {
  const { x, y } = inPicture(ground(cell)), deep = y < -MIDDLE.y ? 'at the back' : y > MIDDLE.y ? 'at the front' : '', side = x < -MIDDLE.x ? 'left' : x > MIDDLE.x ? 'right' : '';
  return deep === '' ? (side === '' ? 'in the middle' : `on the ${side}`) : side === '' ? deep : `${deep}, on the ${side}`;
}
