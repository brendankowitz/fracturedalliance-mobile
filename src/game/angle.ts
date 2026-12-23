/**
 * Sines and arctangents that come out the same on every phone. The browser's own may differ in the last digit from
 * one engine to the next, and a shared belt code would then play out differently. Only + - * / are used here, which
 * every engine must round alike. The method and the numbers are fdlibm's (Sun Microsystems, 1993, freely granted),
 * and nearly always give exactly what a browser does.
 */
const HALF = Math.PI / 2;
/** A quarter turn in three pieces. The first is short, so that whole multiples of it are exact. */
const QUARTER = [1.57079632673412561417, 6.07710050630396597660e-11, 2.02226624879595063154e-21] as const;

/** For x within an eighth of a turn. `rest` is the part of the angle too small to fit in x. */
function smallSin(x: number, rest: number): number {
  const z = x * x, v = z * x;
  const r = 8.33333333332248946124e-3 + z * (-1.98412698298579493134e-4 + z * (2.75573137070700676789e-6 + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10)));
  return x - (z * (0.5 * rest - v * r) - rest + v * 1.66666666666666324348e-1);
}
function smallCos(x: number, rest: number): number {
  const z = x * x, half = z / 2, most = 1 - half;
  const r = z * (4.16666666666666019037e-2 + z * (-1.38888888888741095749e-3 + z * (2.48015872894767294178e-5
    + z * (-2.75573143513906633035e-7 + z * (2.08757232129817482790e-9 + z * -1.13596475577881948265e-11)))));
  return most + (1 - most - half + (z * r - x * rest));
}
/** The sine, or that of an angle some quarter turns further on. */
function sineOf(angle: number, on: number): number {
  const n = Math.round(angle / HALF), first = angle - n * QUARTER[0], second = n * QUARTER[1], left = first - second;
  const lost = n * QUARTER[2] - (first - left - second), x = left - lost, rest = left - x - lost;
  switch ((((n + on) % 4) + 4) % 4) {
    case 0: return smallSin(x, rest);
    case 1: return smallCos(x, rest);
    case 2: return -smallSin(x, rest);
    default: return -smallCos(x, rest);
  }
}
export const sin = (angle: number): number => sineOf(angle, 0);
export const cos = (angle: number): number => sineOf(angle, 1);

/** Slopes whose angle is known, and the digits of it that do not fit in one number. */
const KNOWN = [
  { angle: 4.63647609000806093515e-1, rest: 2.26987774529616870924e-17 }, { angle: 7.85398163397448278999e-1, rest: 3.06161699786838301793e-17 },
  { angle: 9.82793723247329054082e-1, rest: 1.39033110312309984516e-17 }, { angle: HALF, rest: 6.12323399573676603587e-17 },
] as const;
function bend(x: number): number {
  const z = x * x, w = z * z;
  const even = z * (3.33333333333329318027e-1 + w * (1.42857142725034663711e-1 + w * (9.09088713343650656196e-2 + w * (6.66107313738753120669e-2 + w * (4.97687799461593236017e-2 + w * 1.62858201153657823623e-2)))));
  const odd = w * (-1.99999999998764832476e-1 + w * (-1.11111104054623557880e-1 + w * (-7.69187620504482999495e-2 + w * (-5.83357013379057348645e-2 + w * -3.65315727442169155270e-2))));
  return x * (even + odd);
}
/** For a slope of nought or more. */
function atan(slope: number): number {
  if (slope < 0.4375) return slope - bend(slope);
  const [known, x] = slope < 0.6875 ? [KNOWN[0], (2 * slope - 1) / (2 + slope)] as const : slope < 1.1875 ? [KNOWN[1], (slope - 1) / (slope + 1)] as const
    : slope < 2.4375 ? [KNOWN[2], (slope - 1.5) / (1 + 1.5 * slope)] as const : [KNOWN[3], -1 / slope] as const;
  return known.angle - (bend(x) - known.rest - x);
}

/** The heading of a step of x across and y down, from -PI to PI. */
export function headingOf(y: number, x: number): number {
  if (y === 0) return x < 0 ? Math.PI : 0;
  const first = x === 0 ? HALF : atan(Math.abs(y / x)), turned = x < 0 ? Math.PI - (first - 1.2246467991473531772e-16) : first;
  return y < 0 ? -turned : turned;
}
