/** Flying the rock into another: steer, overburn, veer off, and brace. One thumb does all of it. */
import { useEffect, useRef, type CSSProperties, type KeyboardEvent as ReactKeys, type PointerEvent as ReactPointer, type ReactElement } from 'react';
import { ENGINE_CELLS } from '@game/board';
import { TICKS_PER_SECOND } from '@game/content';
import { canVeer, CRASH_TICKS, likelyNow, secondsLeft, WAY, type Failing, type Run } from '@game/ram';
import { urlOf } from '@render/pictures';
import { Icon } from '../components/icons';
import { rockName } from '../rockName';
import type { Session } from '../Session';
import { nameOf } from '../tells/belt';
import './burn.css';
import type { View } from './view';

/** How far across the screen a thumb goes for the whole way, in pixels. */
const THUMB = 120;
type By = 'button' | 'picture';
/** Which finger has the wheel, and where the finger and the rock were when it took it. `waiting` is another one that wanted it meanwhile. */
interface Wheel { held: { readonly by: By; readonly x: number; readonly aim: number } | null; waiting: By | null }
const wheels = new WeakMap<Run, Wheel>();
/**
 * Steers from wherever the thumb came down, so that it never has to be in a certain place. Another finger waits until
 * that one has been lifted, and then goes on from where it is by then, without a jump.
 */
function steer(session: Session, by: By, from: number, x: number): void {
  const { run } = session.state.burn;
  if (run === null) return;
  const wheel = wheels.get(run) ?? { held: null, waiting: null };
  wheels.set(run, wheel);
  if (wheel.held === null) {
    wheel.held = { by, x: wheel.waiting === by ? x : from, aim: run.aim / WAY.side };
    wheel.waiting = null;
  }
  if (wheel.held.by !== by) { wheel.waiting = by; return; }
  const across = Math.max(-1, Math.min(1, wheel.held.aim + (x - wheel.held.x) / THUMB));
  if (Math.abs(run.aim / WAY.side - across) > 0.004) session.send({ type: 'steer', across });
}
const steers = (run: Run, by: By): boolean => wheels.get(run)?.held?.by === by;
function release({ state: { burn: { run } } }: Session, by: By): void {
  const wheel = run === null ? undefined : wheels.get(run);
  if (wheel?.held?.by === by) wheel.held = null;
  if (wheel?.waiting === by) wheel.waiting = null;
}

/** How far a thumb on the button has to go before it steers. One that only holds it is never quite still. */
const WOBBLE = 8;
const burnHard = (session: Session, on: boolean): void => { if (!on) release(session, 'button'); if ((session.state.burn.run?.overburn ?? on) !== on) session.send({ type: 'overburn', on }); };
/** Flies with keys: left and right steer for as long as they are down, and up burns too hard. */
function useKeys(session: Session): void {
  const { stopped } = session;
  useEffect(() => {
    // Nothing is held any more once the game has stopped, whatever was held then.
    if (stopped) { burnHard(session, false); release(session, 'picture'); return undefined; }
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

/** For how long it says that an engine has broken. */
const NEWS = 3 * TICKS_PER_SECOND;
const SIDES = ['left', 'middle', 'right'];
/** Each engine with its heat rising in it, and those that have burned out, dark. */
function Engines({ session: { state } }: { readonly session: Session }): ReactElement {
  const engines = state.rocks[0].buildings.filter((b) => b.kind === 'engine' && b.on), hottest = Math.max(0, ...engines.map(({ id }) => state.burn.heat[id] ?? 0)), broken = Object.entries(state.burn.heat).filter(([, hot]) => hot >= 1);
  return (
    <span className="heat" role="img" aria-label={`${engines.length} ${engines.length === 1 ? 'engine' : 'engines'}${broken.length > 0 ? `, ${broken.length} burned out` : ''}${hottest > 0.6 ? ', about to break' : ''}`}>
      {engines.map(({ id }) => { const hot = state.burn.heat[id] ?? 0; return <i key={id} className={hot > 0.6 ? 'glowing' : ''} style={{ '--hot': hot } as CSSProperties}><img src={urlOf('icon-engine')} alt="" /></i>; })}
      {broken.map(([id]) => <i key={id} className="dead"><img src={urlOf('icon-engine')} alt="" /></i>)}
    </span>
  );
}

const WHY: Readonly<Record<Failing, { readonly what: string; readonly next: string }>> = {
  slow: { what: 'Too slow.', next: 'Next time, overburn in the last seconds, or bring another engine.' },
  side: { what: 'Off to one side.', next: 'Next time, come back to the middle before we hit.' },
  burned: { what: 'We burned out our engines.', next: 'Next time, let them cool between bursts, and save one for the end.' },
};
const count = (n: number, of: string): string => (n === 0 ? `no ${of}s` : `${n} ${of}${n === 1 ? '' : 's'}`);
/** What became of both, once the dust has settled. */
function After({ session, run }: { readonly session: Session; readonly run: Run }): ReactElement {
  const { state } = session, [anvil] = state.rocks, name = nameOf(state, run.target), { breaks = false, why = null } = run.kept ?? {}, dead = !anvil.buildings.some((b) => b.kind === 'command');
  return (
    <div className="ram">
      <div className="led" role="status" data-testid="after">
        <h2>{dead ? 'Our command is gone' : breaks ? `${name} is broken` : `${name} held`}</h2>
        {why === null ? <p>Their command centre is gone.</p> : <p><b className="red">{WHY[why].what}</b> {WHY[why].next}</p>}
        <p>We have <b className="amber">{count(anvil.buildings.length, 'building')}</b> and <b className="amber">{count(anvil.buildings.filter((b) => b.kind === 'engine').length, 'engine')}</b>.</p>
      </div>
      <button type="button" className="go whole" data-testid="home" onClick={() => { session.send({ type: 'home' }); }}>Go on</button>
    </div>
  );
}

function BurnPanel({ session }: { readonly session: Session }): ReactElement | null {
  const { state } = session, { run } = state.burn, thumb = useRef<{ readonly id: number; readonly x: number } | null>(null);
  useKeys(session);
  if (run === null) return null;
  if (run.phase === 'crash' && run.since >= CRASH_TICKS) return <After session={session} run={run} />;
  const { ours } = run.kept ?? likelyNow(state, run), breaks = run.kept?.breaks ?? run.says === 'breaks', out = run.lost !== null && run.age - run.lost.at < NEWS ? SIDES[ENGINE_CELLS.indexOf(run.lost.cell)] : undefined;
  const flying = run.phase === 'flying', name = nameOf(state, run.target), engines = state.rocks[0].buildings.some((b) => b.kind === 'engine' && b.on);
  const hold = (on: boolean): void => { burnHard(session, on); }, key = (event: ReactKeys, on: boolean): void => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); hold(on); } };
  const lift = (event: ReactPointer): void => { if (thumb.current?.id === event.pointerId) { thumb.current = null; hold(false); } };
  return (
    <div className="ram">
      <div className="led">
        <div className="row">{out !== undefined && flying ? <p className="amber" role="status">The {out} engine has burned out.</p> : <h2>{run.phase === 'crash' ? `Into ${name}` : run.phase === 'veered' ? 'Veering off' : `Brace for ${name}`}</h2>}<Engines session={session} /></div>
        {run.says === 'deadly' && flying ? <p className="red" role="alert">Too slow. Our command centre would not live through it.{canVeer(run) ? ' Speed up, or veer off.' : ''}</p>
          : state.court.phase === 'ram' ? <p>Everybody is off the rock. It is only us now.</p>
          : <div className="row"><p>We keep about <b className={ours >= 50 ? 'green' : 'amber'}>{ours}%</b></p><p>Their command <b className={breaks ? 'green' : 'red'}>{breaks ? 'breaks' : 'holds'}</b></p></div>}
      </div>
      {session.speed === 0 ? <button type="button" className="go whole" data-testid="go-on" onClick={() => { session.setSpeed(1); }}>Carry on</button> : (
        <div className="row">
          <button type="button" className={`go hot ${run.overburn ? 'pressed' : ''}`} disabled={!flying || !engines} data-testid="overburn"
            onPointerDown={(event) => { if (thumb.current !== null && run.overburn) return; event.currentTarget.setPointerCapture(event.pointerId); thumb.current = { id: event.pointerId, x: event.clientX }; hold(true); }}
            onPointerMove={(event) => { if (thumb.current?.id === event.pointerId && run.overburn && (steers(run, 'button') || Math.abs(event.clientX - thumb.current.x) > WOBBLE)) steer(session, 'button', thumb.current.x, event.clientX); }}
            onKeyDown={(event) => { key(event, true); }} onKeyUp={(event) => { key(event, false); }} onBlur={() => { hold(false); }}
            onPointerUp={lift} onPointerCancel={lift}>Hold to overburn</button>
          <button type="button" className="go dim" disabled={!canVeer(run)} data-testid="veer" onClick={() => { session.send({ type: 'veer' }); }}>{flying && !canVeer(run) ? 'Too late' : 'Veer off'}</button>
        </div>
      )}
    </div>
  );
}

function BurnTop({ session }: { readonly session: Session }): ReactElement | null {
  const { run } = session.state.burn;
  if (run === null) return null;
  return <header className="metal ram-top"><span className="led blue">{run.phase === 'crash' && run.since >= CRASH_TICKS ? `${rockName.is}, lying still` : `${rockName.is}, under way`}</span><span className="led red">{run.phase === 'flying' ? `Impact ${Math.ceil(secondsLeft(run))} s` : run.phase === 'crash' ? 'Impact' : 'Missed them'}</span>
    <button type="button" className="key small" aria-label="Menu" onClick={() => { session.setMenu(true); }}><Icon name="menu" /></button></header>;
}

export const burnView: View<'burn'> = {
  id: 'burn',
  scene: 'burn',
  Top: BurnTop,
  Panel: BurnPanel,
  // Whoever has seen enough of the crash can hurry it on.
  tap(session) { session.send({ type: 'hurry' }); return null; },
  drag(session, _scene, { from, to, phase }) { if (phase === 'move') steer(session, 'picture', from.x, to.x); else release(session, 'picture'); return null; },
};
