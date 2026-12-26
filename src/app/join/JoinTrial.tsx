/** The trial of two rocks becoming one place, by a developer's address only: ?join, ?join=asked or ?join=pushed. */
import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent, type ReactElement } from 'react';
import type { ProfileStore } from '@progress/profile';
import { joined } from '@render/joining/Beside';
import { Joining, type Noise } from '@render/joining/Joining';
import { isStraight, newApproach, offOf, offsetOf, SIDE, SLOW, wayOf, type Approach, type Mood } from '@render/joining/model';
import type { CueName } from '../audio/cues';
import { App } from '../App';
import { Game } from '../Game';
import { rockName } from '../rockName';
import './join.css';
import { Carts, newPlace, profileFor, type Place } from './place';

/** Nothing that happens here is kept. */
const NOWHERE: ProfileStore = { read: () => null, write: () => undefined };
/** How far across the screen a thumb goes for the whole way to one side, in pixels. */
const THUMB = 130;
const CUES: Readonly<Record<Noise, CueName>> = { roar: 'roar', siren: 'siren', grind: 'grind', touch: 'thud', fall: 'thud', bridge: 'dock', done: 'gate', boat: 'whoosh' };

class Trial {
  readonly game = new Game(NOWHERE);
  readonly mood: Mood;
  readonly place: Place;
  readonly approach: Approach;
  readonly #carts = new Carts();
  #picture: Joining | null = null;
  #then = 0;
  #watching: (() => void) | null = null;

  constructor(mood: Mood) {
    this.mood = mood;
    this.place = newPlace(mood);
    this.approach = newApproach(mood);
  }
  /** Begins once the pictures are here. */
  begin(): void {
    const { game, place: { ours, theirs }, approach } = this;
    game.receive((app, art) => {
      const picture = this.#picture = new Joining(app, art, approach, { ours, theirs });
      return {
        resize(top, bottom) { picture.resize(top, bottom); },
        update: (dt) => {
          for (const noise of picture.update(dt)) game.cue(CUES[noise]);
          if (picture.isHome) this.settle();
        },
        destroy() { picture.destroy(); },
      };
    });
  }
  goHome(): void { this.#picture?.goHome(); }
  /** `aim` is how far to the right of where we began. */
  steer(aim: number): void { this.approach.aim = Math.max(-SIDE, Math.min(SIDE, aim)); }
  hold(on: boolean): void { this.approach.held = on && this.approach.phase === 'closing'; }
  /** Straight to what comes after it. */
  skip(): void {
    const { approach } = this;
    approach.gap = 0;
    approach.phase = 'resting';
    approach.theirs = approach.x;
    this.settle();
  }
  /** On to the rock view, where the other rock lies beside ours. */
  settle(): void {
    const { game, approach, place, mood } = this, { x, y } = offsetOf(approach);
    joined.now = { rock: place.theirs.rock, mood, at: { x, y }, look: 'rival-grund', sent: [] };
    game.profile = profileFor(place);
    game.play();
    const { session } = game;
    if (session === null) return;
    session.setSpeed(1);
    session.say('Swipe left to cross over to Kettle.');
    this.#then = performance.now();
    this.#watching = session.watch(() => {
      const now = performance.now(), seconds = Math.min(0.5, (now - this.#then) / 1000);
      this.#then = now;
      if (!session.stopped) this.#carts.update(place, seconds * session.speed);
    });
  }
  end(): void { this.#watching?.(); joined.now = null; }
}

const wordsFor = (a: Approach): string => {
  const way = wayOf(a);
  if (a.phase === 'pressing') return a.mood === 'asked' ? (a.landed?.theirs === 0 ? 'The Elder: “Was that it? I have sat down harder.”' : 'The Elder: “That was the shelf. I have another.”') : 'Stone on stone. It does not stop.';
  if (a.phase === 'bridging') return a.mood === 'asked' ? 'The bridge is coming down.' : 'It has stopped. Somebody lays plates over the seam.';
  if (a.phase === 'resting') return a.mood === 'asked' ? 'The Elder: “Come over. There is soup left.”' : 'One half is lit, and the other is dark.';
  if (a.mood === 'asked') return way < 0.3 ? 'The Elder: “You read it to the end. We will come and stand by you.”' : way < 0.65 ? 'Boats go over and back. One of them brings soup.' : 'The Elder: “Gently now. My teapot is still on its shelf.”';
  return way < 0.2 ? 'They said no. Their sirens have started.' : way < 0.8 ? 'Their lights go out, street by street. Their boats are leaving.' : 'The last boat is away. Nobody is there now.';
};
const buildings = (n: number): string => (n === 0 ? 'no building' : `${n} ${n === 1 ? 'building' : 'buildings'}`);

function Result({ trial, on }: { readonly trial: Trial; readonly on: () => void }): ReactElement | null {
  const { approach: { landed, mood } } = trial;
  if (landed === null) return null;
  const straight = Math.abs(landed.off) <= 14, slow = landed.speed <= SLOW;
  return (
    <div className="metal bottom join">
      <div className="led" role="status" data-testid="joined">
        <h2>One place now</h2>
        <p>{straight && slow ? (mood === 'asked' ? 'Straight and slowly, as it should be.' : 'Straight and slowly. It was heavy all the same.') : straight ? 'Straight, but too fast.' : slow ? 'Slowly, but crooked.' : 'Crooked, and too fast.'}</p>
        <p>{landed.ours + landed.theirs === 0 ? <b className="green">Every building still stands.</b> : <>We lost <b className={landed.ours === 0 ? 'green' : 'amber'}>{buildings(landed.ours)}</b>, and they lost <b className={landed.theirs === 0 ? 'green' : 'amber'}>{buildings(landed.theirs)}</b>.</>}{mood === 'pushed' && ' All of them were empty.'}</p>
      </div>
      <button type="button" className="go whole" data-testid="look" onClick={on}>Look around</button>
    </div>
  );
}

/** How it stands, and what the thumb does. Everything on the picture steers, and so does the big button while it is held. */
function Flying({ trial, on }: { readonly trial: Trial; readonly on: () => void }): ReactElement {
  const { approach: a, game } = trial, [, draw] = useState(0), top = useRef<HTMLDivElement>(null), bottom = useRef<HTMLDivElement>(null), thumbs = useRef(new Map<number, { readonly x: number; readonly aim: number }>()), holding = useRef<number | null>(null);
  useEffect(() => { const timer = setInterval(() => { draw((n) => n + 1); }, 80); return () => { clearInterval(timer); }; }, []);
  useEffect(() => {
    const fit = (): void => { game.leave(top.current?.offsetHeight ?? 0, bottom.current?.offsetHeight ?? 0); }, watcher = new ResizeObserver(fit);
    if (top.current !== null) watcher.observe(top.current);
    if (bottom.current !== null) watcher.observe(bottom.current);
    fit();
    return () => { watcher.disconnect(); };
  }, [game]);
  useEffect(() => {
    const key = (event: KeyboardEvent): void => {
      const down = event.type === 'keydown';
      if (event.key === 'ArrowDown') { trial.hold(down); event.preventDefault(); }
      if (down && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) { trial.steer(a.aim + (event.key === 'ArrowLeft' ? -9 : 9)); event.preventDefault(); }
    };
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', key);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('keyup', key); };
  }, [a, trial]);
  const down = (event: PointerEvent): void => { event.currentTarget.setPointerCapture(event.pointerId); thumbs.current.set(event.pointerId, { x: event.clientX, aim: a.aim }); };
  const move = (event: PointerEvent): void => { const from = thumbs.current.get(event.pointerId); if (from !== undefined) trial.steer(from.aim + ((event.clientX - from.x) / THUMB) * SIDE); };
  const up = (event: PointerEvent): void => { thumbs.current.delete(event.pointerId); if (holding.current === event.pointerId) { holding.current = null; trial.hold(false); } };
  const closing = a.phase === 'closing', off = offOf(a), straight = isStraight(a), slow = a.speed <= SLOW, at = (n: number): string => `${50 + (Math.max(-SIDE, Math.min(SIDE, n)) / SIDE) * 44}%`;
  return (
    <div className="play">
      <header ref={top} className="metal join-top"><p className="led" role="status">{wordsFor(a)}</p></header>
      <div className="join-sky" data-testid="steer" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      {a.phase === 'resting' ? <div ref={bottom}><Result trial={trial} on={on} /></div> : (
        <div ref={bottom} className="metal bottom join">
          <div className="row">
            <div className={`led tell ${!closing ? 'blue' : straight ? 'green' : 'amber'}`}><small>Line</small><b>{!closing ? 'Together' : straight ? 'Straight' : off > 0 ? 'Go right ›' : '‹ Go left'}</b></div>
            <div className={`led tell ${!closing ? 'blue' : slow ? 'green' : 'amber'}`}><small>Speed</small><b>{!closing ? 'Touching' : slow ? 'Slow enough' : a.gap < 170 ? 'Too fast' : 'Fast'}</b></div>
          </div>
          <div className="wheel" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-hidden="true">
            <i className={`goal-mark ${straight ? 'met' : ''}`} style={{ left: at(a.theirs) }} /><i className="knob" style={{ left: at(a.x) }} />
          </div>
          <button type="button" className={`go hot whole hold ${a.held ? 'pressed' : ''}`} data-testid="hold" disabled={!closing}
            onPointerDown={(event) => { down(event); holding.current = event.pointerId; trial.hold(true); }} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
            onKeyDown={(event) => { if (event.key === ' ' || event.key === 'Enter') trial.hold(true); }} onKeyUp={() => { trial.hold(false); }}>
            {a.held ? 'Holding back' : 'Hold to slow down'}
          </button>
        </div>
      )}
    </div>
  );
}

function Running({ trial, straightOn }: { readonly trial: Trial; readonly straightOn: boolean }): ReactElement {
  const { game } = trial;
  useSyncExternalStore(game.watch, () => game.version);
  const { screen } = game;
  useEffect(() => {
    if (screen !== 'title') return;
    if (straightOn) trial.skip(); else trial.begin();
  }, [screen, trial, straightOn]);
  useEffect(() => () => { trial.end(); }, [trial]);
  return <><App game={game} />{screen === 'guest' && <div className="fa join-over"><Flying trial={trial} on={() => { trial.goHome(); }} /></div>}</>;
}

const MOODS: readonly Mood[] = ['asked', 'pushed'];
export function JoinTrial({ asked }: { readonly asked: string }): ReactElement {
  const [mood, straightOn] = asked.split('-'), [trial, start] = useState(() => { const first = MOODS.find((one) => one === mood); return first === undefined ? null : new Trial(first); });
  if (trial !== null) return <Running trial={trial} straightOn={straightOn === 'after'} />;
  return (
    <main className="fa"><div className="over solid"><div className="metal sheet">
      <div className="led center"><h2>Two rocks, one place</h2><p>A trial in {rockName.is}&rsquo;s neighbourhood. Nothing here is saved.</p></div>
      <button type="button" className="go whole" onClick={() => { start(new Trial('asked')); }}>They were asked<small>And said yes</small></button>
      <button type="button" className="go dim whole" onClick={() => { start(new Trial('pushed')); }}>They were pushed<small>And said no</small></button>
    </div></div></main>
  );
}
