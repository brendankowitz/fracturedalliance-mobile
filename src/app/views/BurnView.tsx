/** Flying the rock into another: steer, overburn, veer off, and brace. One thumb does all of it. */
import { useEffect, useRef, type CSSProperties, type KeyboardEvent as ReactKeys, type ReactElement } from 'react';
import { canVeer, CRASH_TICKS, likelyNow, secondsLeft, WAY, type Run } from '@game/ram';
import { urlOf } from '@render/pictures';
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

const burnHard = (session: Session, on: boolean): void => { if ((session.state.burn.run?.overburn ?? on) !== on) session.send({ type: 'overburn', on }); };
/** Flies with keys: left and right steer for as long as they are down, and up burns too hard. */
function useKeys(session: Session): void {
  const stopped = session.speed === 0;
  useEffect(() => {
    // Nothing is held any more once the game has been left, whatever was held then.
    if (stopped) { burnHard(session, false); return undefined; }
    const down = new Set<string>();
    const fly = (event: KeyboardEvent): void => {
      const { run } = session.state.burn, { key } = event, held = event.type === 'keydown';
      if (run === null || !['ArrowLeft', 'ArrowRight', 'ArrowUp'].includes(key)) return;
      event.preventDefault();
      if (held === down.has(key)) return;
      if (held) down.add(key); else down.delete(key);
      if (key === 'ArrowUp') { burnHard(session, held); return; }
      const way = Number(down.has('ArrowRight')) - Number(down.has('ArrowLeft'));
      session.send({ type: 'steer', across: way === 0 ? run.x / WAY.side : way });
    };
    const letGo = (): void => { down.clear(); burnHard(session, false); };
    window.addEventListener('keydown', fly);
    window.addEventListener('keyup', fly);
    window.addEventListener('blur', letGo);
    return () => { window.removeEventListener('keydown', fly); window.removeEventListener('keyup', fly); window.removeEventListener('blur', letGo); };
  }, [session, stopped]);
}

/** Each engine with its heat rising in it. */
function Engines({ session: { state } }: { readonly session: Session }): ReactElement {
  const engines = state.rocks[0].buildings.filter((b) => b.kind === 'engine' && b.on), hottest = Math.max(0, ...engines.map(({ id }) => state.burn.heat[id] ?? 0));
  return (
    <span className="heat" role="img" aria-label={`${engines.length} ${engines.length === 1 ? 'engine' : 'engines'}${hottest > 0.6 ? ', about to break' : ''}`}>
      {engines.map(({ id }) => { const hot = state.burn.heat[id] ?? 0; return <i key={id} className={hot > 0.6 ? 'glowing' : ''} style={{ '--hot': hot } as CSSProperties}><img src={urlOf('icon-engine')} alt="" /></i>; })}
      {engines.length === 0 && <b className="red">No engine works</b>}
    </span>
  );
}

const count = (n: number, of: string): string => (n === 0 ? `no ${of}s` : `${n} ${of}${n === 1 ? '' : 's'}`);
/** What became of both, once the dust has settled. */
function After({ session, run }: { readonly session: Session; readonly run: Run }): ReactElement {
  const { state } = session, [anvil] = state.rocks, name = nameOf(state, run.target), kept = run.kept ?? { ours: 0, theirs: 0, breaks: false }, dead = !anvil.buildings.some((b) => b.kind === 'command');
  return (
    <div className="ram">
      <div className="led" role="status" data-testid="after">
        <h2>{dead ? 'Our command is gone' : kept.breaks ? `${name} is broken` : `${name} held`}</h2>
        <p>{dead ? 'We were too slow, or had too little left to hit them with.' : kept.breaks ? 'Their command centre is gone.' : 'We needed more speed, or more of Anvil left.'}</p>
        <p>We have <b className="amber">{count(anvil.buildings.length, 'building')}</b> and <b className="amber">{count(anvil.buildings.filter((b) => b.kind === 'engine').length, 'engine')}</b>.</p>
      </div>
      <button type="button" className="go whole" data-testid="home" onClick={() => { session.send({ type: 'home' }); }}>Go on</button>
    </div>
  );
}

function BurnPanel({ session }: { readonly session: Session }): ReactElement | null {
  const { state } = session, { run } = state.burn, start = useRef({ x: 0, aim: 0 });
  useKeys(session);
  if (run === null) return null;
  if (run.phase === 'crash' && run.since >= CRASH_TICKS) return <After session={session} run={run} />;
  const { ours, breaks, deadly } = run.kept === null ? likelyNow(state, run) : { ...run.kept, deadly: false };
  const flying = run.phase === 'flying', name = nameOf(state, run.target), engines = state.rocks[0].buildings.some((b) => b.kind === 'engine' && b.on);
  const hold = (on: boolean): void => { burnHard(session, on); }, key = (event: ReactKeys, on: boolean): void => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); hold(on); } };
  return (
    <div className="ram">
      <div className="led">
        <div className="row"><h2>{run.phase === 'crash' ? `Into ${name}` : run.phase === 'veered' ? 'Veering off' : `Brace for ${name}`}</h2><Engines session={session} /></div>
        {deadly && flying && (canVeer(run) || run.told) ? <p className="red" role="alert">Too slow. Our command centre would not live through it.{canVeer(run) ? ' Speed up, or veer off.' : ''}</p>
          : <div className="row"><p>We keep about <b className={ours >= 50 ? 'green' : 'amber'}>{ours}%</b></p><p>Their command <b className={breaks ? 'green' : 'red'}>{breaks ? 'breaks' : 'holds'}</b></p></div>}
      </div>
      {session.speed === 0 ? <button type="button" className="go whole" data-testid="go-on" onClick={() => { session.setSpeed(1); }}>Carry on</button> : (
        <div className="row">
          <button type="button" className={`go hot ${run.overburn ? 'held' : ''}`} disabled={!flying || !engines} data-testid="overburn"
            onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); start.current = { x: event.clientX, aim: run.aim / WAY.side }; hold(true); }}
            onPointerMove={(event) => { if (run.overburn) steer(session, start.current.aim, event.clientX - start.current.x); }}
            onKeyDown={(event) => { key(event, true); }} onKeyUp={(event) => { key(event, false); }} onBlur={() => { hold(false); }}
            onPointerUp={() => { hold(false); }} onPointerCancel={() => { hold(false); }}>Hold to overburn</button>
          <button type="button" className="go dim" disabled={!canVeer(run)} data-testid="veer" onClick={() => { session.send({ type: 'veer' }); }}>{flying && !canVeer(run) ? 'Too late' : 'Veer off'}</button>
        </div>
      )}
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
  // Whoever has seen enough of the crash can hurry it on.
  tap(session) { session.send({ type: 'hurry' }); return null; },
  grab: (scene) => Math.round(scene.aim * 1000),
  drag(session, _scene, { from, to, held, phase }) { if (phase === 'move') steer(session, (held ?? 0) / 1000, to.x - from.x); return null; },
};
