/** Bringing two rocks together: steer, hold back for their boats, and press. One thumb does all of it. */
import { useEffect, type PointerEvent as ReactPointer, type ReactElement } from 'react';
import { crossing, HOT, isStraight, offOf, SIDE, SLOW, STRAIGHT, wayOf, type Approach } from '@game/approach';
import type { Coming } from '@game/joining';
import { Icon } from '../components/icons';
import type { Session } from '../Session';
import { taleWords } from '../story/told';
import './joining.css';
import type { View } from './view';

/** How far across the screen a thumb goes for the whole way to one side, in pixels. */
const THUMB = 130;
/** Which finger is on what, and where the finger and the line were when it came down. */
interface Hand { readonly by: Map<number | 'picture', { readonly x: number; readonly aim: number }>; /** The one on the big button. */ holding: number | null }
const hands = new WeakMap<Session, Hand>();
function handOf(session: Session): Hand {
  const hand = hands.get(session) ?? { by: new Map(), holding: null };
  hands.set(session, hand);
  return hand;
}
const steer = (session: Session, across: number): void => { session.send({ type: 'line', across: Math.max(-1, Math.min(1, across)) }); };
/** Steers from wherever the thumb came down, so that it never has to be in a certain place. */
function pull(session: Session, by: number | 'picture', from: number, x: number): void {
  const { run } = session.state.joining, hand = handOf(session);
  if (run === null) return;
  const start = hand.by.get(by) ?? { x: from, aim: run.aim / SIDE };
  hand.by.set(by, start);
  steer(session, start.aim + (x - start.x) / THUMB);
}
/** The one big button: it holds back on the way, and pushes once they touch. */
const lean = (session: Session, on: boolean): void => { const { run } = session.state.joining; if (run !== null && (on || run.held || run.pushing)) session.send({ type: 'lean', on }); };
function press(session: Session, finger: number): void { handOf(session).holding = finger; lean(session, true); }
function lift(session: Session, finger: number): void {
  const hand = handOf(session);
  hand.by.delete(finger);
  if (hand.holding === finger) { hand.holding = null; lean(session, false); }
}

function useKeys(session: Session): void {
  const { stopped } = session;
  useEffect(() => {
    // Nothing is held any more once the game has stopped, whatever was held then.
    if (stopped) { const hand = handOf(session); hand.by.clear(); hand.holding = null; lean(session, false); return undefined; }
    const key = (event: KeyboardEvent): void => {
      const { run } = session.state.joining, down = event.type === 'keydown';
      if (run === null || !['ArrowLeft', 'ArrowRight', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      if (event.key === 'ArrowDown') { if (!event.repeat) lean(session, down); } else if (down) steer(session, run.aim / SIDE + (event.key === 'ArrowLeft' ? -0.1 : 0.1));
    };
    const letGo = (): void => { lean(session, false); };
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', key);
    window.addEventListener('blur', letGo);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('keyup', key); window.removeEventListener('blur', letGo); };
  }, [session, stopped]);
}

/** What is to be said of it just now. */
function wordsFor(a: Approach): string {
  const { BOATS, JOINING: { asked, pushed } } = taleWords(), way = wayOf(a), n = a.boats.findIndex(({ state, age }) => state === 'crossing' || (state === 'back' && age < 4)), boat = BOATS[n], gentle = a.mood === 'asked';
  if (a.phase === 'closing') {
    if (boat !== undefined) return boat[a.boats[n]?.state === 'back' ? 1 : 0];
    return gentle ? asked.way[way < 0.24 ? 0 : way < 0.72 ? 1 : 2] : pushed.way[way < 0.2 ? 0 : way < 0.8 ? 1 : 2];
  }
  if (a.phase === 'pressing') return gentle ? (a.landed?.theirs === 0 ? asked.touch : asked.broke) : a.heat >= 1 ? pushed.hot : a.worked < 0.01 ? pushed.touch : a.push < 0.3 ? pushed.rests : pushed.push;
  return (gentle ? asked : pushed)[a.phase === 'bridging' ? 'bridge' : 'rest'];
}

const buildings = (n: number): string => (n === 0 ? 'no building' : `${n} ${n === 1 ? 'building' : 'buildings'}`);
/** What both sides have lost. Whoever was pushed has left before, so nobody was in theirs. */
function lossesOf({ mood, lost: { ours, theirs } }: Coming): ReactElement {
  if (ours.length + theirs.length === 0) return <b className="green">Every building still stands.</b>;
  const tint = (n: number): string => (n === 0 ? 'green' : 'amber'), empty = mood === 'asked' || theirs.length === 0 ? '' : theirs.length === 1 ? ', and it was empty' : ', and all of them were empty';
  return <>We lost <b className={tint(ours.length)}>{buildings(ours.length)}</b>. They lost <b className={tint(theirs.length)}>{buildings(theirs.length)}</b>{empty}.</>;
}
function Result({ session, run }: { readonly session: Session; readonly run: Coming }): ReactElement | null {
  const { landed, mood, boats, burnt } = run, over = boats.filter(({ state }) => state === 'over').length;
  if (landed === null) return null;
  const straight = Math.abs(landed.off) <= STRAIGHT, slow = landed.speed <= SLOW;
  return (
    <div className="join">
      <div className="led" role="status" data-testid="joined">
        <h2>One place now</h2>
        <p>{straight && slow ? (mood === 'asked' ? 'Straight and slowly, as it should be.' : 'Straight and slowly. It was heavy all the same.') : straight ? 'Straight, but too fast.' : slow ? 'Slowly, but crooked.' : 'Crooked, and too fast.'}</p>
        <p>{lossesOf(run)}</p>
        {mood === 'asked' ? <p>{over === boats.length ? <b className="green">All {over} of their ferries got over.</b> : over === 0 ? <><b className="amber">None of their ferries</b> got over. They come by the bridge.</> : <><b className="amber">{over} of {boats.length}</b> ferries got over. The others turned back.</>}</p> : <p>{burnt === 0 ? 'The seam never got too hot.' : <>The heat took <b className="amber">{buildings(burnt)}</b> of those.</>}</p>}
      </div>
      <button type="button" className="go whole" data-testid="look" onClick={() => { session.send({ type: 'landed' }); if (session.speed === 0) session.setSpeed(1); }}>Look around</button>
    </div>
  );
}

/** How it stands, and what the thumb does. Everything on the picture steers, and so does the big button while it is held. */
function JoiningPanel({ session }: { readonly session: Session }): ReactElement | null {
  const { run: a } = session.state.joining;
  useKeys(session);
  if (a === null) return null;
  if (a.phase === 'resting') return <Result session={session} run={a} />;
  // A game that is opened again stands still, wherever it was left.
  if (session.speed === 0) return <div className="join"><button type="button" className="go whole" data-testid="go-on" onClick={() => { session.setSpeed(1); }}>Carry on</button></div>;
  if (a.phase === 'bridging' || a.phase === 'leaving') return null;
  const closing = a.phase === 'closing';
  if (!closing && a.mood === 'asked') return null;
  const off = offOf(a), straight = isStraight(a), slow = a.speed <= SLOW, boat = closing && crossing(a) !== undefined, waits = a.speed < 5, at = (n: number): string => `${50 + (Math.max(-SIDE, Math.min(SIDE, n)) / SIDE) * 44}%`;
  const move = (event: ReactPointer): void => { if (handOf(session).by.has(event.pointerId)) pull(session, event.pointerId, event.clientX, event.clientX); };
  const down = (event: ReactPointer): void => { event.currentTarget.setPointerCapture(event.pointerId); pull(session, event.pointerId, event.clientX, event.clientX); };
  const up = (event: ReactPointer): void => { lift(session, event.pointerId); };
  const button = (on: boolean, label: string): ReactElement => (
    <button type="button" className={`go hot whole hold ${on ? 'pressed' : ''}`} data-testid={closing ? 'hold' : 'push'}
      onPointerDown={(event) => { down(event); press(session, event.pointerId); }} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(event) => { event.preventDefault(); }}
      onKeyDown={(event) => { if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) lean(session, true); }} onKeyUp={() => { lean(session, false); }}>{label}</button>
  );
  if (closing) return (
    <div className="join">
      <div className="row">
        <div className={`led tell ${straight ? 'green' : 'amber'}`}><small>Line</small><b>{straight ? 'Straight' : off > 0 ? 'Go right ›' : '‹ Go left'}</b></div>
        {boat ? <div className={`led tell ${waits ? 'green' : 'amber'}`} data-testid="boat"><small>Ferry crossing</small><b>{waits ? 'Waiting' : 'Hold back'}</b></div>
          : <div className={`led tell ${slow ? 'green' : 'amber'}`}><small>Speed</small><b>{slow ? 'Slow enough' : a.gap < 170 ? 'Too fast' : 'Fast'}</b></div>}
      </div>
      <div className="wheel" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-hidden="true">
        <i className={`goal-mark ${straight ? 'met' : ''}`} style={{ left: at(a.theirs) }} /><i className="knob" style={{ left: at(a.x) }} />
      </div>
      {button(a.held, a.held ? (boat ? 'Letting it by' : 'Holding back') : boat ? 'Hold to let it by' : 'Hold to slow down')}
    </div>
  );
  return (
    <div className="join">
      <div className="led gauge"><small>Pushed together</small><div className="bar"><i style={{ width: `${a.worked * 100}%` }} /></div></div>
      <div className={`led gauge ${a.heat >= 1 ? 'red' : a.heat >= HOT ? 'amber' : ''}`} data-testid="heat"><small>Heat in the seam</small><div className="bar hot"><i style={{ width: `${a.heat * 100}%` }} /></div><b>{a.heat >= 1 ? 'Too hot' : a.heat >= HOT ? 'Let it rest' : 'Fine'}</b></div>
      {/* A thumb that was holding back when they touched has to come up first: it must not push by mistake. */}
      {button(a.pushing, handOf(session).holding !== null && !a.pushing ? 'Lift your thumb, then push' : a.pushing ? 'Pushing' : 'Hold to push')}
    </div>
  );
}

function JoiningTop({ session }: { readonly session: Session }): ReactElement | null {
  const { run } = session.state.joining;
  if (run === null) return null;
  return <header className="metal join-top"><p className="led" role="status">{wordsFor(run)}</p><button type="button" className="key small" aria-label="Menu" onClick={() => { session.setMenu(true); }}><Icon name="menu" /></button></header>;
}

export const joiningView: View<'joining'> = {
  id: 'joining',
  scene: 'joining',
  Top: JoiningTop,
  Panel: JoiningPanel,
  drag(session, _scene, { from, to, phase }) { if (phase === 'move') pull(session, 'picture', from.x, to.x); else handOf(session).by.delete('picture'); return null; },
};
