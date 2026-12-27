/** The call that is held open: a finger draws it on from lamp to lamp, and round whichever he puts out. */
import type { ReactElement } from 'react';
import type { Point } from '@game/board';
import { friendsOf } from '@game/harbour';
import { carried, isLit, isOut, laid, LAMPS, LINE_DAY, LINE_DAYS, reach, SILENCE, type LineState } from '@game/line';
import type { Line } from '@render/joining/Line';
import type { CueName } from '../audio/cues';
import { Icon } from '../components/icons';
import type { Session } from '../Session';
import { taleWords } from '../story/told';
import './joining.css';
import './line.css';
import type { View } from './view';

/** How near to a lamp a finger takes hold of it, reaches it, and reaches one that needs a ferry, in pixels. */
const HOLDS = 40, REACHES = 27, FERRIED = 17;

const names = { wren: 'Wren', odo: 'Odo', crew: 'The crew', vex: 'Vex', elder: 'The Elder', marlow: 'Marlow' } as const;
/** What the others say meanwhile, each at a moment of its own. Their voices will sound here, and here only. */
function saidIn({ state }: Session, line: LineState): string | null {
  const open = state.harbour.streets.filter((street) => street === 'open').length, days = line.heard * LINE_DAYS, into = days - open * (LINE_DAYS / 4), friends = friendsOf(state);
  const id = line.quiet !== null ? 'choice-doors' : !line.taught || into > 0.6 ? null : open === 1 ? 'choice-street' : open === 2 ? (friends.includes('kryll') ? 'choice-letter' : 'choice-brill') : open === 3 ? (friends.includes('grund') ? 'choice-ringing' : 'choice-brill') : null;
  const said = id === null ? undefined : taleWords().TALE_ENDINGS.choice.during.find(({ voiced }) => voiced?.includes(id));
  return said === undefined ? null : `${names[said.who as keyof typeof names]}: “${said.lines.join(' ')}”`;
}
function wordsFor(session: Session, line: LineState): string {
  const { LINE } = taleWords(), hears = reach(line), open = session.state.harbour.streets.filter((street) => street === 'open').length, end = line.cord.length > 1;
  if (!line.taught) return line.threats.length > 0 ? LINE.lesson : hears === 0 ? LINE.begin : LINE.heard[hears] ?? '';
  const said = saidIn(session, line);
  if (said !== null) return said;
  if (hears === 0) return end ? LINE.dark : LINE.dead;
  if (line.threats.some(({ by }) => by === 'ships')) return LINE.ships;
  if (line.threats.length > 0) return LINE.plug;
  return hears <= open ? LINE.low : LINE.heard[hears] ?? '';
}

/** Whether the finger may let go of it like this: it reaches as far up as before, or what it had was about to break. */
function helps(line: LineState, path: readonly number[], done: boolean): boolean {
  const next = laid(line, path), live = carried(line), at = line.cord.indexOf(path[0] ?? -1);
  if (next === null) return false;
  if (at >= live.length - 1) return true;
  const before = reach(line), after = reach({ ...line, ...next });
  return after >= before && (next.loose.length === 0 || done) ? true : done && line.threats.some(({ lamp }) => lamp === live[at + 1]);
}
function lay(session: Session, path: readonly number[]): void { session.send({ type: 'lay', path }); }

/** Every lamp that the finger can go to from the last one it was on. */
const around = (line: LineState, path: readonly number[]): readonly number[] => (LAMPS[path.at(-1) ?? 0]?.to ?? []).filter((n) => isOut(line, n) && !path.slice(0, -2).includes(n) && (isLit(line, n) || laid(line, [...path, n]) !== null));

function drag(session: Session, scene: Line, { to, held, phase }: { readonly to: Point; readonly held: number | null; readonly phase: 'move' | 'drop' | 'cancel' }): CueName | null {
  const { line } = session.state.harbour, look = session.looks.line;
  const stop = (cue: CueName | null): CueName | null => { session.looks.line = null; session.changed(); return cue; };
  if (line === null || held === null || line.quiet !== null || phase === 'cancel') return look === null ? null : stop(null);
  // One that waits for a ferry can be drawn on already.
  const live = line.cord;
  let path = look?.path ?? (live.includes(held) ? [held] : LAMPS[held]?.to.includes(live.at(-1) ?? 0) === true ? [live.at(-1) ?? 0, held] : null), cue: CueName | null = null;
  // Whatever it began on has gone dark under the finger.
  if (path === null || !live.includes(path[0] ?? -1)) return stop(null);
  const last = path.at(-1) ?? 0, ways = around(line, path), next = scene.nearest(to, [last, ...ways], 90), over = next === null || next === last ? null : next;
  const reached = over !== null && scene.nearest(to, [over], isLit(line, over) ? REACHES : FERRIED) !== null;
  if (over !== null && (reached || phase === 'drop')) {
    path = path.at(-2) === over ? path.slice(0, -1) : [...path, over];
    cue = 'tap';
  }
  if (path.length > 1 && helps(line, path, phase === 'drop')) { lay(session, path); path = path.slice(-1); }
  if (phase === 'drop') return stop(path.length > 1 ? 'refuse' : cue);
  session.looks.line = { path, next: reached ? null : over, at: to };
  session.changed();
  return cue;
}
/** A tap on a lamp takes the line there from the nearest one below it that carries the call. */
function tap(session: Session, scene: Line, at: Point): CueName | null {
  const { line } = session.state.harbour;
  if (line === null || line.quiet !== null) return null;
  const n = scene.nearest(at, LAMPS.map((_, lamp) => lamp).filter((lamp) => lamp > 0 && isOut(line, lamp)), HOLDS), live = carried(line), from = n === null ? undefined : [...live].reverse().find((lamp) => helps(line, [lamp, n], true));
  if (n === null || live.includes(n)) return null;
  if (from === undefined) return 'refuse';
  lay(session, [from, n]);
  return 'place';
}

function LinePanel({ session }: { readonly session: Session }): ReactElement | null {
  const { line, streets } = session.state.harbour;
  if (line === null) return null;
  // A game that is opened again stands still, wherever it was left.
  if (session.speed === 0) return <div className="join"><button type="button" className="go whole" data-testid="go-on" onClick={() => { session.setSpeed(1); }}>Carry on</button></div>;
  if (line.quiet !== null) return null;
  const hears = reach(line), day = Math.min(LINE_DAYS, Math.floor(line.heard * LINE_DAYS) + 1), left = Math.ceil((SILENCE - line.silent) / LINE_DAY), free = line.ferries.filter(({ state }) => state === 'home').length;
  return (
    <div className="join">
      <div className="led gauge" data-testid="days"><small>The call has been heard</small><div className="bar believed marked"><i style={{ width: `${String(line.heard * 100)}%` }} /></div><b>Day {day} of {LINE_DAYS}</b></div>
      <div className="row">
        <div className={`led tell ${hears === 0 ? 'red' : hears > streets.filter((street) => street === 'open').length ? 'green' : 'amber'}`} data-testid="hears"><small>Who hears us</small><b>{hears === 0 ? (line.silent > 0 ? `Nobody, ${String(left)} ${left === 1 ? 'day' : 'days'} left` : 'Nobody yet') : `${String(hears)} of 4 decks`}</b></div>
        <div className="led tell" data-testid="ferries"><small>Ferries</small><b>{free === 0 ? 'All busy' : `${String(free)} ready`}</b></div>
      </div>
    </div>
  );
}
function LineTop({ session }: { readonly session: Session }): ReactElement | null {
  const { line } = session.state.harbour;
  if (line === null) return null;
  return <header className="metal join-top"><p className="led" role="status" data-testid="said">{wordsFor(session, line)}</p><button type="button" className="key small" aria-label="Menu" onClick={() => { session.setMenu(true); }}><Icon name="menu" /></button></header>;
}

export const lineView: View<'line'> = {
  id: 'line',
  scene: 'line',
  Top: LineTop,
  Panel: LinePanel,
  tap,
  grab(scene, at) { return scene.nearest(at, LAMPS.map((_, n) => n), HOLDS); },
  drag,
};
