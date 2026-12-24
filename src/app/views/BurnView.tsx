/** Flying the rock into another: steer, overburn, veer off, and brace. One thumb does all of it. */
import { useRef, type ReactElement } from 'react';
import { canVeer, likelyNow, secondsLeft, WAY } from '@game/ram';
import type { Session } from '../Session';
import { nameOf } from '../tells/belt';
import './burn.css';
import type { View } from './view';

/** How far across the screen a thumb goes for the whole way, in pixels. */
const THUMB = 120;
/** Steers from wherever the thumb went down, so that it never has to be in a certain place. */
function steer(session: Session, from: number, by: number): void {
  const across = Math.max(-1, Math.min(1, from + by / THUMB)), { run } = session.state.burn;
  if (run !== null && Math.abs(run.aim / WAY.side - across) > 0.004) session.send({ type: 'steer', across });
}

function BurnPanel({ session }: { readonly session: Session }): ReactElement | null {
  const { state } = session, { run } = state.burn, start = useRef({ x: 0, aim: 0 });
  if (run === null) return null;
  const engines = state.rocks[0].buildings.filter((b) => b.kind === 'engine' && b.on), { ours, theirs, breaks } = run.kept === null ? likelyNow(state, run) : { ...run.kept, breaks: run.kept.theirs === 0 };
  const flying = run.phase === 'flying', name = nameOf(state, run.target);
  const hold = (on: boolean): void => { if (run.overburn !== on) session.send({ type: 'overburn', on }); };
  return (
    <div className="ram">
      <div className="led">
        <div className="row"><h2>{run.phase === 'crash' ? `Into ${name}` : run.phase === 'veered' ? 'Veering off' : `Brace for ${name}`}</h2><span className="heat" role="img" aria-label={`${engines.length} engines`}>{engines.map((b) => <i key={b.id} style={{ '--hot': state.burn.heat[b.id] ?? 0 } as React.CSSProperties} />)}</span></div>
        <div className="row"><p>We keep about <b className={ours >= 50 ? 'green' : 'amber'}>{ours}%</b></p><p>They keep <b className={breaks ? 'green' : 'red'}>{breaks ? 'no command' : `about ${theirs}%`}</b></p></div>
      </div>
      {session.speed === 0 ? <button type="button" className="go whole" data-testid="go-on" onClick={() => { session.setSpeed(1); }}>Carry on</button> : <div className="row">
        <button type="button" className={`go hot ${run.overburn ? 'held' : ''}`} disabled={!flying || engines.length === 0} data-testid="overburn"
          onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); start.current = { x: event.clientX, aim: run.aim / WAY.side }; hold(true); }}
          onPointerMove={(event) => { if (run.overburn) steer(session, start.current.aim, event.clientX - start.current.x); }}
          onPointerUp={() => { hold(false); }} onPointerCancel={() => { hold(false); }}>Hold to overburn</button>
        <button type="button" className="go dim" disabled={!canVeer(run)} data-testid="veer" onClick={() => { session.send({ type: 'veer' }); }}>{flying && secondsLeft(run) <= 4 ? 'Too late' : 'Veer off'}</button>
      </div>}
    </div>
  );
}

function BurnTop({ session }: { readonly session: Session }): ReactElement | null {
  const { run } = session.state.burn;
  if (run === null) return null;
  return <header className="metal ram-top"><span className="led blue">Anvil, under way</span><span className="led red">{run.phase === 'flying' ? `Impact ${Math.ceil(secondsLeft(run))} s` : run.phase === 'crash' ? 'Impact' : 'Missed them'}</span></header>;
}

export const burnView: View<'burn'> = {
  id: 'burn',
  scene: 'burn',
  Top: BurnTop,
  Panel: BurnPanel,
  grab: (scene) => Math.round(scene.aim * 1000),
  drag(session, _scene, { from, to, held, phase }) { if (phase === 'move') steer(session, (held ?? 0) / 1000, to.x - from.x); return null; },
};
