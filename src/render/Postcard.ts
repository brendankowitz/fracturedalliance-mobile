/** The picture of a finished round: the colony as it stood, drawn on the phone itself and sent nowhere. */
import { ground, type Point } from '@game/board';
import { codeOf, dateOf } from '@game/code';
import { inPicture } from '@game/raid';
import { finished, type GameState } from '@game/state';
import { seamArt, sizeOf, urlOf } from './art';
import { CHEST, FIGURES, HEAD, PASSING, type FigureId } from './figures';
import { skyOf } from './pictures';

const WIDTH = 1080, HEIGHT = 1350, MIDDLE: Point = { x: WIDTH / 2, y: 720 }, SCALE = 2.15;

/** How long to wait for the pictures, in ms. */
const PATIENCE = 15_000;

export interface Caption { readonly captain: FigureId; readonly shape: string;
  /** The day it was the belt of, if it was one. */
  readonly day: number | null;
  /** What it held out against, if anything came and it did. */
  readonly held: string | null }

function load(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  return image.decode().then(() => image);
}

export async function postcard(state: GameState, { captain, shape, day, held }: Caption): Promise<File> {
  const [anvil] = state.rocks, standing = [...anvil.buildings].filter(finished), canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
  if (pen === null) throw new Error('This browser cannot draw');
  const seams = anvil.site.seams.flatMap((seam, cell) => (seam === null ? [] : [{ cell, name: seamArt(seam), worked: standing.some((b) => b.cell === cell) }]));
  const names = [...new Set([skyOf(state.condition), 'home', 'smoke', ...seams.map(({ name }) => name), ...standing.map(({ kind }) => kind)])];
  let clock = 0;
  const late = new Promise<never>((_, fail) => { clock = window.setTimeout(() => { fail(new Error('The pictures did not come')); }, PATIENCE); });
  const [bust, ...stills] = await Promise.race([late, Promise.all([load(urlOf(`figure-${captain}`)), ...names.map((name) => load(urlOf(name))), document.fonts.load('700 60px "Chakra Petch"').then(() => undefined)])]).finally(() => { clearTimeout(clock); });
  const art = new Map(names.map((name, n) => [name, stills[n]]));
  canvas.width = WIDTH;
  canvas.height = HEIGHT;

  const sky = art.get(skyOf(state.condition));
  if (sky !== undefined) { const tall = (sky.height / sky.width) * WIDTH; pen.drawImage(sky, 0, (HEIGHT - tall) / 2, WIDTH, tall); }
  const put = (name: string, at: Point, share = 1): void => {
    const image = art.get(name), size = sizeOf(name);
    if (image !== undefined) pen.drawImage(image, MIDDLE.x + (at.x - size.x * share) * SCALE, MIDDLE.y + (at.y - size.y * share) * SCALE, size.width * share * SCALE, size.height * share * SCALE);
  };
  put('home', { x: 0, y: 0 });
  // Farther things first, as on the board.
  const things = [
    ...seams.map(({ cell, name, worked }) => ({ name, at: inPicture(ground(cell)), worked })), ...standing.map(({ kind, cell }) => ({ name: kind, at: inPicture(ground(cell)), worked: false })),
  ].sort((a, b) => a.at.y - b.at.y);
  for (const { name, at, worked } of things) put(name, worked ? { x: at.x + 17, y: at.y - 5 } : at, worked ? 0.55 : 1);
  for (const b of standing) if (b.hurt) put('smoke', inPicture(ground(b.cell), 26), 0.6);

  const shade = pen.createLinearGradient(0, 0, 0, HEIGHT);
  shade.addColorStop(0, 'rgba(3,4,9,.82)'); shade.addColorStop(0.24, 'rgba(3,4,9,0)'); shade.addColorStop(0.68, 'rgba(3,4,9,0)'); shade.addColorStop(0.84, 'rgba(3,4,9,.92)');
  pen.fillStyle = shade;
  pen.fillRect(0, 0, WIDTH, HEIGHT);

  const write = (words: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left'): void => {
    pen.font = `700 ${size}px "Chakra Petch", sans-serif`;
    pen.textAlign = align;
    pen.fillStyle = color;
    pen.shadowColor = 'rgba(0,0,0,.9)';
    pen.shadowBlur = 16;
    pen.fillText(words, x, y);
    pen.shadowBlur = 0;
  };
  write('FRACTURED', WIDTH / 2, 96, 68, '#f4ead2', 'center');
  write('ALLIANCE', WIDTH / 2, 180, 92, '#ffd992', 'center');
  if (held !== null) write(held, WIDTH / 2, 244, 44, '#7ff0b4', 'center');
  const { filled } = state.quick, code = codeOf(state.seed);
  // The captain at rest, from the pieces.
  const { frame: [wide], parts } = FIGURES[captain], big = 425 / wide;
  for (const piece of [...CHEST, ...HEAD]) {
    const place = parts[piece];
    if (place === undefined || PASSING.has(piece)) continue;
    const [x, y, w, h, sheetX, sheetY] = place;
    pen.drawImage(bust, sheetX, sheetY, w, h, WIDTH - 412 + x * big, HEIGHT - 425 + y * big, w * big, h * big);
  }
  write(String(filled), 60, HEIGHT - 190, 210, '#ffc877');
  const after = pen.measureText(String(filled)).width + 84;
  write(filled === 1 ? 'hauler' : 'haulers', after, HEIGHT - 268, 56, '#f4ead2');
  write('filled', after, HEIGHT - 204, 56, '#f4ead2');
  write(shape, 64, HEIGHT - 120, 38, '#9db4ff');
  if (code !== null) write(code, 64, HEIGHT - 58, 56, '#7ff0b4');
  if (day !== null) write(`Belt of the day, ${dateOf(day)}`, 64, HEIGHT - 20, 26, '#dcd8cc');

  const blob = await new Promise<Blob | null>((done) => { canvas.toBlob(done, 'image/jpeg', 0.9); });
  if (blob === null) throw new Error('The picture could not be saved');
  return new File([blob], `fractured-alliance-${(code ?? 'belt').toLowerCase().replaceAll(' ', '-')}.jpg`, { type: 'image/jpeg' });
}
