/** What a bad line does to a picture: snow in a small canvas, drawn 12 times a second and made bigger. It is always equally bright as a whole, so it never flashes. */
import { useEffect, useRef, type ReactElement } from 'react';
import { POSE } from '../alive';

const WIDE = 144, HIGH = 162;
type Draw = (pixels: Uint8ClampedArray, n: number) => void;

const put = (pixels: Uint8ClampedArray, at: number, [r, g, b]: readonly [number, number, number], a: number): void => { pixels[at] = r; pixels[at + 1] = g; pixels[at + 2] = b; pixels[at + 3] = a * 255; };
const AMBER = [255, 190, 104] as const, PALE = [255, 214, 190] as const;
const clamp = (n: number): number => Math.max(0, Math.min(1, n));

/** Somebody's head and shoulders, dark against the snow. Nobody may be able to tell who it is, or of which people: the edge is soft, and there is nothing inside it. */
const somebody: Draw = (pixels, n) => {
  const acrossAt = WIDE / 2 + 2.4 * Math.sin(n / 13), downAt = HIGH * 0.4 + 1.2 * Math.sin(n / 9);
  for (let y = 0; y < HIGH; y += 1) {
    // Here and there a few rows are out of place.
    const slips = Math.sin(y * 0.5 + n * 0.21) * Math.sin(y * 0.07 - n * 0.05) > 0.86 ? 6 : 0;
    for (let x = 0; x < WIDE; x += 1) {
      const dx = x - acrossAt + slips, dy = y - downAt;
      const head = (dx / 23) ** 2 + (dy / 29) ** 2, neck = dy > 0 && y < HIGH * 0.8 ? (dx / 15) ** 2 : 9, body = (dx / 62) ** 2 + ((y - HIGH * 1.02) / 56) ** 2;
      const dark = clamp((1.45 - Math.min(head, neck, body)) / 0.85), snow = Math.random(), rows = 0.88 + 0.12 * Math.sin(y * 0.6 + n * 0.4);
      put(pixels, (y * WIDE + x) * 4, AMBER, clamp(((0.2 + 0.5 * snow) * (1 - 0.92 * dark) + 0.1 * snow) * rows));
    }
  }
};
/** Thin snow everywhere, and now and then a band of it that wanders down. */
const crackle: Draw = (pixels, n) => {
  const band = (n * 1.6) % (HIGH * 1.9), other = (n * 0.9 + 60) % (HIGH * 2.6);
  for (let y = 0; y < HIGH; y += 1) {
    const near = Math.max(1 - Math.abs(y - band) / 8, 1 - Math.abs(y - other) / 4, 0);
    for (let x = 0; x < WIDE; x += 1) put(pixels, (y * WIDE + x) * 4, PALE, Math.random() ** 3 * (0.16 + 0.5 * near));
  }
};

export function Snow({ of, still }: { readonly of: 'somebody' | 'crackle'; readonly still: boolean }): ReactElement {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (context === null || context === undefined) return undefined;
    const image = context.createImageData(WIDE, HIGH), draw = of === 'somebody' ? somebody : crackle;
    let n = 0;
    const next = (): void => { if (document.hidden) return; draw(image.data, n); context.putImageData(image, 0, 0); n += 1; };
    next();
    if (still) return undefined;
    const clock = setInterval(next, POSE);
    return () => { clearInterval(clock); };
  }, [of, still]);
  return <canvas ref={canvas} className={`snow ${of}`} width={WIDE} height={HIGH} aria-hidden="true" />;
}
