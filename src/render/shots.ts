/** What guns and ships fire, wherever it is seen from. */
import type { Point } from '@game/board';
import type { Colony, Shot, Side } from '@game/state';
import type { Lights } from './Lights';

export const tintOf = (kind: Shot['kind'], side: Side): number => (side !== 'us' ? 0xff3a50 : kind === 'turret' ? 0xffa64a : 0x6fc8ff);
/** `part` is how far it is to the next tick. */
export function drawShots({ shots }: Colony, part: number, above: Lights): void {
  for (const shot of shots) {
    const p = Math.min(1, (shot.age + part) / shot.life), slug = shot.kind === 'slug', back = Math.max(0, p - (slug ? 0.22 : 0.34));
    const at = (q: number): Point => ({ x: shot.from.x + (shot.to.x - shot.from.x) * q, y: shot.from.y + (shot.to.y - shot.from.y) * q }), a = at(back), b = at(p);
    above.beam(a, b, slug ? 22 : 11, tintOf(shot.kind, shot.side), 0.85);
    above.beam(a, b, slug ? 9 : 4.5, 0xfff3d6, 1);
    if (slug) above.spot(b.x, b.y, 40, 0xff5060, 0.9);
  }
}
