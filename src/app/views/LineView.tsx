/** The call that is held open: a finger draws it on from lamp to lamp, and round whichever he puts out. */
import { useEffect, type CSSProperties, type ReactElement } from 'react';
import type { Point } from '@game/board';
import { TICKS_PER_SECOND } from '@game/content';
import { friendsOf, STREETS } from '@game/harbour';
import { carried, highestWay, isLit, isOut, laid, LAMPS, LINE_DAY, LINE_DAYS, reach, SILENCE, type LineState } from '@game/line';
import type { GameState } from '@game/state';
import type { Line, LineLook } from '@render/joining/Line';
import type { CueName } from '../audio/cues';
import { useSpeech, useVoicesOf } from '../audio/useSpeech';
import { urlOf } from '@render/pictures';
import { Icon } from '../components/icons';
import { Portrait } from '../components/Portrait';
import type { Session } from '../Session';
import { taleWords } from '../story/told';
import './joining.css';
import './line.css';
import type { Drag, View } from './view';

/** How near to a lamp a finger takes hold of it, reaches it, and reaches one that needs a ferry, in pixels. */
const HOLDS = 40, REACHES = 27, FERRIED = 17;

const openIn = ({ harbour: { streets } }: GameState): number => streets.filter((street) => street === 'open').length;
const names = { wren: 'Wren', odo: 'Odo', crew: 'The crew', vex: 'Vex', elder: 'The Elder', marlow: 'Marlow' } as const;
/** What the others say meanwhile: with how many streets open, how many days after that, and only when this one is with us. Whoever is not with us leaves the moment to Odo. */
export const MEANWHILE = [
  { open: 1, after: 0, id: 'choice-street' }, { open: 2, after: 0, id: 'choice-letter', friend: 'kryll' }, { open: 3, after: 0, id: 'choice-ringing', friend: 'grund' }, { open: 3, after: 1.5, id: 'choice-brill' },
] as const;
/** Days that a line of theirs stays, and the seconds before his first plug: so many for the first of his lines, and for the second. */
const SAID = 0.75, FIRST = 5;
/** What somebody says just now, if anybody does. */
export function saidNow({ state }: Session, line: LineState): string | null {
  const open = openIn(state), into = line.heard * LINE_DAYS - open * (LINE_DAYS / STREETS), friends: readonly string[] = friendsOf(state), waits = line.plug / TICKS_PER_SECOND;
  if (line.quiet !== null) return 'choice-doors';
  if (!line.taught) return line.threats.length > 0 || reach(line) === 0 ? null : waits > 2 * FIRST ? null : waits > FIRST ? 'choice-cut' : 'choice-which';
  return MEANWHILE.find((each) => each.open === open && into >= each.after && into < each.after + SAID && (!('friend' in each) || friends.includes(each.friend)))?.id ?? null;
}
function saidIn(session: Session, line: LineState): string | null {
  const id = saidNow(session, line), talk = id === null ? undefined : taleWords().TALE_ENDINGS.choice.during.find(({ voiced }) => voiced?.includes(id));
  if (talk === undefined || id === null) return null;
  // Wren says his first two one after the other.
  return `${names[talk.who as keyof typeof names]}: “${line.taught || line.quiet !== null ? talk.lines.join(' ') : talk.lines[talk.voiced?.indexOf(id) ?? 0] ?? ''}”`;
}
function wordsFor(session: Session, line: LineState): string {
  const { LINE } = taleWords(), hears = reach(line), open = openIn(session.state), end = line.cord.length > 1, said = saidIn(session, line), ferry = line.ferries.some(({ state }) => state === 'home');
  if (said !== null) return said;
  if (!line.taught) return line.threats.length > 0 ? LINE.lesson : hears === 0 ? LINE.begin : LINE.heard[hears] ?? '';
  if (session.note !== '') return session.note;
  if (hears === 0) return !end ? LINE.dead : highestWay(line) > 0 ? (ferry ? LINE.darkOrFerry : LINE.dark) : ferry ? LINE.darkFerry : LINE.darkWait;
  if (line.threats.some(({ by }) => by === 'ships')) return LINE.ships;
  if (line.threats.length > 0) return highestWay(line) >= hears ? LINE.plug : ferry ? LINE.plugFerry : LINE.plugWait;
  return hears <= open ? LINE.low : LINE.heard[hears] ?? '';
}

/** A finger that is still down, an arrow, which nobody lifts, and either of them once it is done: a finger that is lifted, or Enter. */
type Hand = 'finger' | 'arrow' | 'done';
/** Whether the line may be laid like this: it reaches as far up as before, or what it had was about to break. A finger that is down may still be on its way to all the rest of it. */
function helps(line: LineState, path: readonly number[], hand: Hand): boolean {
  const next = laid(line, path), live = carried(line), at = line.cord.indexOf(path[0] ?? -1);
  if (next === null) return false;
  if (at >= live.length - 1) return true;
  const before = reach(line), after = reach({ ...line, ...next });
  return after >= before && (next.loose.length === 0 || hand !== 'finger') ? true : hand === 'done' && line.threats.some(({ lamp }) => lamp === live[at + 1]);
}
function lay(session: Session, path: readonly number[]): void { session.send({ type: 'lay', path }); }

/** Every lamp that the finger can go to from the last one it was on. */
const around = (line: LineState, path: readonly number[]): readonly number[] => (LAMPS[path.at(-1) ?? 0]?.to ?? []).filter((n) => isOut(line, n) && !path.slice(0, -2).includes(n) && (isLit(line, n) || laid(line, [...path, n]) !== null));

/** Where it goes on by itself: at its end, or before the first lamp that he is about to put out. */
function endOf(line: LineState): number {
  const live = carried(line), threat = live.findIndex((n) => line.threats.some(({ lamp }) => lamp === n));
  return (threat > 0 ? live[threat - 1] : live.at(-1)) ?? 0;
}
/** On to this lamp, or back to the one before. Whatever helps as it is becomes a part of the line at once. */
function goOn(session: Session, line: LineState, path: readonly number[], to: number, hand: Hand): { readonly path: readonly number[]; readonly laid: boolean } {
  const next = path.at(-2) === to ? path.slice(0, -1) : [...path, to];
  if (next.length < 2 || !helps(line, next, hand)) return { path: next, laid: false };
  lay(session, next);
  return { path: next.slice(-1), laid: true };
}

/** A finger that comes down beside the lamps draws as well, from wherever it is: the end of the line goes the way it goes, only further. So a thumb can stay low, and hides nothing. */
const FURTHER = 1.5;
/** Where the line starts under a finger, and from which place on the screen when that is not where the finger is. */
function begin(line: LineState, held: number | null): Pick<LineLook, 'path' | 'from'> {
  if (held !== null && line.cord.includes(held)) return { path: [held], from: null };
  const last = line.cord.at(-1) ?? 0;
  if (held !== null && LAMPS[held]?.to.includes(last) === true) return { path: [last, held], from: null };
  return { path: [endOf(line)], from: endOf(line) };
}
function drag(session: Session, scene: Line, { from, to, held, phase }: Drag): CueName | null {
  const { line } = session.state.harbour, look = session.looks.line;
  const stop = (cue: CueName | null): CueName | null => { session.looks.line = null; session.changed(); return cue; };
  if (line === null || line.quiet !== null || phase === 'cancel') return look === null ? null : stop(null);
  // What the arrows were drawing gives way to a finger.
  const hand = look === null || look.at === null ? begin(line, held) : look, start = hand.from === null ? null : scene.place(hand.from), at = start === null ? to : { x: start.x + (to.x - from.x) * FURTHER, y: start.y + (to.y - from.y) * FURTHER };
  let { path } = hand, cue: CueName | null = null;
  const by = phase === 'drop' ? 'done' : 'finger';
  // Whatever it began on has gone dark under the finger.
  if (!line.cord.includes(path[0] ?? -1)) return stop(null);
  const last = path.at(-1) ?? 0, ways = around(line, path), next = scene.nearest(at, [last, ...ways], 90), over = next === null || next === last ? null : next;
  const reached = over !== null && scene.nearest(at, [over], isLit(line, over) ? REACHES : FERRIED) !== null;
  if (over !== null && (reached || phase === 'drop')) { const on = goOn(session, line, path, over, by); path = on.path; cue = on.laid ? null : 'tap'; } else if (path.length > 1 && helps(line, path, by)) { lay(session, path); path = path.slice(-1); }
  if (phase === 'drop') return stop(path.length > 1 ? 'refuse' : cue);
  session.looks.line = { path, next: reached ? null : over, at, from: hand.from };
  session.changed();
  return cue;
}

const ARROWS: Readonly<Record<string, Point>> = { ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 }, ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 } };
/** An arrow takes the line to the lamp that lies that way, from its end or from before a lamp that he is after. It is laid as soon as it reaches as high as before, or with Enter. Escape lets go of it. */
export function press(session: Session, key: string): boolean {
  const { line } = session.state.harbour, way = ARROWS[key], look = session.looks.line;
  if (line === null || line.quiet !== null || (way === undefined && key !== 'Escape' && key !== 'Enter')) return false;
  if (way === undefined) {
    if (look === null || (key === 'Enter' && !helps(line, look.path, 'done'))) return false;
    if (key === 'Enter') lay(session, look.path);
    session.looks.line = null;
    session.changed();
    return true;
  }
  const path = look !== null && line.cord.includes(look.path[0] ?? -1) ? look.path : [endOf(line)], here = LAMPS[path.at(-1) ?? 0] ?? { x: 0, y: 0 };
  const best = around(line, path).map((n) => { const { x = 0, y = 0 } = LAMPS[n] ?? {}, dx = x - here.x, dy = y - here.y; return { n, straight: (dx * way.x + dy * way.y) / Math.hypot(dx, dy) }; }).filter(({ straight }) => straight > 0.35).sort((a, b) => b.straight - a.straight)[0];
  if (best === undefined) return true;
  const on = goOn(session, line, path, best.n, 'arrow');
  session.looks.line = on.path.length > 1 ? { path: on.path, next: null, at: null, from: null } : null;
  session.changed();
  return true;
}
function useKeys(session: Session): void {
  const { stopped } = session;
  useEffect(() => {
    if (stopped) return undefined;
    const key = (event: KeyboardEvent): void => { if (press(session, event.key)) event.preventDefault(); };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); };
  }, [session, stopped]);
}
/** A tap on a lamp takes the line there from the nearest one below it that carries the call. */
function tap(session: Session, scene: Line, at: Point): CueName | null {
  const { line } = session.state.harbour;
  if (line === null || line.quiet !== null) return null;
  const n = scene.nearest(at, LAMPS.map((_, lamp) => lamp).filter((lamp) => lamp > 0 && isOut(line, lamp)), HOLDS), live = carried(line), from = n === null ? undefined : [...live].reverse().find((lamp) => helps(line, [lamp, n], 'done'));
  if (n === null || live.includes(n)) return null;
  if (from === undefined) return 'refuse';
  lay(session, [from, n]);
  return null;
}

/** One door to a deck. Those that listen have light under them, and what has opened stays open. */
const Doors = ({ open, hears }: { readonly open: number; readonly hears: number }): ReactElement => <span className="doors" aria-hidden="true">{Array.from({ length: STREETS }, (_, n) => <i key={n} className={n < open ? 'open' : n < hears ? 'hears' : ''} />)}</span>;

function LinePanel({ session }: { readonly session: Session }): ReactElement | null {
  const { line } = session.state.harbour;
  useKeys(session);
  if (line === null) return null;
  // A game that is opened again stands still, wherever it was left.
  if (session.speed === 0) return <div className="join"><button type="button" className="go whole" data-testid="go-on" onClick={() => { session.setSpeed(1); }}>Carry on</button></div>;
  if (line.quiet !== null) return null;
  const hears = reach(line), open = openIn(session.state), day = Math.min(LINE_DAYS, Math.floor(line.heard * LINE_DAYS) + 1), left = Math.ceil((SILENCE - line.silent) / LINE_DAY), free = line.ferries.filter(({ state }) => state === 'home').length;
  return (
    <div className="join">
      <div className="led gauge" data-testid="days"><small>The call has been heard</small><div className="bar believed marked"><i style={{ width: `${String(line.heard * 100)}%` }} /></div><b>Day {day} of {LINE_DAYS}</b></div>
      <div className="row">
        {hears === 0 && line.silent > 0
          ? <div className="led tell red" data-testid="doors"><small>Nobody hears us</small><b>{left} {left === 1 ? 'day' : 'days'} left</b></div>
          : <div className={`led tell ${open === 0 ? '' : 'green'}`} data-testid="doors"><small>Doors open</small><b>{open} of {STREETS}<Doors open={open} hears={hears} /></b></div>}
        <div className="led tell" data-testid="ferries"><small>Ferries</small><b>{free === 0 ? 'All busy' : `${String(free)} ready`}</b></div>
      </div>
    </div>
  );
}
function LineTop({ session }: { readonly session: Session }): ReactElement | null {
  const { line } = session.state.harbour, id = line === null || session.speed === 0 ? null : saidNow(session, line);
  useVoicesOf(taleWords().TALE_ENDINGS.choice.during);
  useSpeech(id === null ? null : [id]);
  if (line === null) return null;
  return <header className="metal join-top"><p className="led" role="status" data-testid="said">{wordsFor(session, line)}</p><button type="button" className="key small" aria-label="Menu" onClick={() => { session.setMenu(true); }}><Icon name="menu" /></button></header>;
}

/** He is still there at the end, on a small glass, with the only plug that is left. The lights go up behind him. */
function LineOver({ session }: { readonly session: Session }): ReactElement | null {
  return session.state.harbour.line?.quiet == null ? null : <div className="last-glass" data-testid="last-plug" style={{ '--plug': `url(${urlOf('last-plug')})` } as CSSProperties}><Portrait who="wren" /></div>;
}

export const lineView: View<'line'> = {
  id: 'line',
  scene: 'line',
  Top: LineTop,
  Panel: LinePanel,
  Over: LineOver,
  tap,
  grab(scene, at) { return scene.nearest(at, LAMPS.map((_, n) => n), HOLDS); },
  drag,
};
