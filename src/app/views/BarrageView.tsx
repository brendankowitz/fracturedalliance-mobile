/** Silos and strikes: loading them, drawing the line that they fall along, and watching it land. */
import { useEffect, useState, type ReactElement } from 'react';
import { canUse, fallOf, firesOn, greatShield, grounded, LAUNCH, loadCost, loadedNow, siloRoom, WARHEAD, warheadDoes, WARHEADS, type Salvo, type Warhead } from '@game/barrage';
import { inPieces } from '@game/belt';
import { distance, ground, SIZE } from '@game/board';
import { onOurSide } from '@game/sides';
import type { Colony, GameState } from '@game/state';
import { courtBars, isCourt, isDone, misdrawn, posts } from '@game/storm';
import { forecast } from '@render/forecast';
import { urlOf } from '@render/pictures';
import { useSure } from '../components/useSure';
import type { Session } from '../Session';
import './barrage.css';
import type { View } from './view';

const NO_LINE = { from: null, to: null } as const;
const missiles = (n: number): string => `${n} ${n === 1 ? 'missile' : 'missiles'}`;
const buildings = (n: number): string => `${n} ${n === 1 ? 'building' : 'buildings'}`;

/** Our barrage in the air, if there is one, and whether it is still climbing out of the silos. */
function airborne(state: GameState): { readonly salvo: Salvo; readonly climbing: boolean; readonly due: number } | null {
  const salvo = state.barrage.salvos.find(({ side }) => side === 'us'), journey = state.belt.journeys.find(({ id }) => id === salvo?.id);
  if (salvo === undefined) return null;
  return { salvo, climbing: journey !== undefined && state.tick - journey.left < LAUNCH.climb + LAUNCH.apart * salvo.size, due: journey === undefined ? 0 : journey.due - state.tick };
}
/** The court is one of them only while storming is offered. */
const targetsOf = (state: GameState): Colony[] => state.rocks.filter(({ rock, owner }) => owner !== 'us' && (isCourt(state, rock) ? state.storm.phase === 'choice' || state.storm.phase === 'guard' : !isDone(state, rock, owner)) && !inPieces(state, rock) && !onOurSide(state, rock));
const inUse = (session: Session): Warhead[] => WARHEADS.filter((kind) => !session.looks.barrage.kept.includes(kind));

const result = ({ size, down, soaked, hurt }: Salvo): string => [hurt.length > 0 ? `${hurt.length} more left smoking.` : '', soaked > 0 ? `Their great shield took ${soaked}.` : '', down > 0 ? `${down} of ${size} shot down.` : soaked === 0 ? 'All got through.' : ''].filter((text) => text !== '').join(' ');

function Load({ session, aim }: { readonly session: Session; readonly aim: () => void }): ReactElement {
  const { state } = session, { asked, ask, forget } = useSure<'load'>(), [order, setOrder] = useState<readonly Warhead[]>([]);
  const room = siloRoom(state) - loadedNow(state) - order.length, cost = loadCost(order);
  return (
    <>
      <div className="warheads" role="group" aria-label="Warheads to load">
        {WARHEADS.map((kind) => {
          const wanted = order.filter((other) => other === kind).length, banned = !canUse(state, kind);
          return (
            <button type="button" key={kind} className={`card ${wanted > 0 ? 'on' : ''}`} disabled={banned} aria-label={`${WARHEAD[kind].name}, ${WARHEAD[kind].cost} cr. ${warheadDoes(state, kind)}`}
              onClick={() => { forget(); session.say(room > 0 ? warheadDoes(state, kind) : 'The silos are full.'); if (room > 0) setOrder([...order, kind]); session.changed(); }}>
              <img src={urlOf(`icon-${kind}`)} alt="" draggable={false} /><b>{WARHEAD[kind].name}</b>
              <span className={wanted > 0 ? 'green' : 'amber'}>{wanted > 0 ? `+${wanted}` : `${WARHEAD[kind].cost} cr`}</span>
              {state.barrage.stock[kind] > 0 && <em>{state.barrage.stock[kind]}</em>}
            </button>
          );
        })}
      </div>
      <div className="actions">
        {order.length > 0 ? (
          <>
            <button type="button" className="go dim" onClick={() => { forget(); setOrder(order.slice(0, -1)); }}>Take one off</button>
            <button type="button" className={`go ${asked === null ? '' : 'hot'}`} data-testid="load" disabled={cost > state.credits} onClick={() => { ask('load', () => { session.send({ type: 'loadSilo', add: order }); setOrder([]); }); }}>
              {asked === null ? `Load ${order.length}` : 'Sure?'}<small>{cost > state.credits ? `Short ${Math.ceil(cost - state.credits)} cr` : `${cost} cr`}</small>
            </button>
          </>
        ) : (
          <>
            <button type="button" className="go dim" onClick={() => { session.open('rock'); }}>Back</button>
            <button type="button" className="go" data-testid="aim" disabled={loadedNow(state) === 0 || targetsOf(state).length === 0} onClick={aim}>Aim<small>{loadedNow(state)} of {siloRoom(state)} loaded</small></button>
          </>
        )}
      </div>
    </>
  );
}

function Aim({ session, target, back }: { readonly session: Session; readonly target: Colony; readonly back: () => void }): ReactElement {
  const { state } = session, look = session.looks.barrage, { from, to } = look, use = inUse(session), many = use.reduce((sum, kind) => sum + state.barrage.stock[kind], 0);
  const { asked, ask } = useSure<'launch'>(JSON.stringify([target.rock, from, to, use, many]));
  const shots = from === null || to === null ? [] : fallOf(state.barrage.stock, use, from, to), { flat, hurt, soaked } = forecast(state, target.rock, shots), why = grounded(state, target.rock) ?? (from === null || to === null ? null : misdrawn(state, target.rock, from, to));
  return (
    <>
      {/* A line drawn with a finger can go anywhere. These are for keys and screen readers. */}
      <nav className="rocks" aria-label="Lines to strike">
        {Array.from({ length: SIZE }, (_, row) => <button type="button" key={row} onClick={() => { session.looks.barrage = { ...look, from: ground(row * SIZE), to: ground(row * SIZE + SIZE - 1) }; session.changed(); }}>Row {row + 1}</button>)}
      </nav>
      <div className="warheads" role="group" aria-label="Warheads to fire">
        {WARHEADS.map((kind) => {
          const n = state.barrage.stock[kind], on = n > 0 && use.includes(kind);
          return (
            <button type="button" key={kind} className={`card ${on ? 'on' : 'off'}`} disabled={n === 0} aria-pressed={on} aria-label={`${WARHEAD[kind].name}, ${n} loaded`}
              onClick={() => { session.looks.barrage = { ...look, kept: on ? [...look.kept, kind] : look.kept.filter((other) => other !== kind) }; session.say(on ? `${WARHEAD[kind].name} stays in the silo.` : warheadDoes(state, kind)); session.changed(); }}>
              <img src={urlOf(`icon-${kind}`)} alt="" draggable={false} /><b>{WARHEAD[kind].name}</b><span className={on ? 'green' : ''}>{n === 0 ? 'None' : on ? `${n} go` : `${n} stay`}</span>
            </button>
          );
        })}
      </div>
      <div className="actions">
        <button type="button" className="go dim short" onClick={back}>Load</button>
        <button type="button" className={`go ${shots.length > 0 ? 'hot' : ''}`} data-testid="launch" disabled={why !== null || shots.length === 0} onClick={() => {
          ask('launch', () => { if (from !== null && to !== null) { session.send({ type: 'barrage', rock: target.rock, from, to, use }); session.looks.barrage = { ...session.looks.barrage, ...NO_LINE }; } });
        }}>
          {asked === null ? `Launch ${missiles(many)}` : `Sure? Launch ${many}`}
          <small>{why ?? (shots.length === 0 ? 'Draw a line first' : soaked === shots.length ? target.rock === state.storm.rock ? 'All stopped by the shield' : 'All stopped by the great shield' : `Flattens up to ${flat.length}${hurt.length > 0 ? `, hits ${hurt.length} more` : ''}`)}</small>
        </button>
      </div>
    </>
  );
}

function BarragePanel({ session }: { readonly session: Session }): ReactElement {
  const { state } = session, [aiming, setAiming] = useState(loadedNow(state) > 0), [chosen, choose] = useState<number | null>(null), [shown, setShown] = useState<number | null>(null);
  const targets = targetsOf(state), target = targets.find(({ rock }) => rock === chosen) ?? targets.find(({ rock }) => rock === state.barrage.annex) ?? targets[0], air = airborne(state);
  // From the silos to the target, with the missiles. The answer stays up until it has been read.
  const { last } = state.barrage, landed = air === null && last !== null && shown === last.id && session.looks.barrage.from === null ? last : null, aloft = air?.salvo.id;
  if (aloft !== undefined && aloft !== shown) setShown(aloft);
  const rock = air !== null ? (air.climbing ? 0 : air.salvo.rock) : landed !== null ? landed.rock : aiming ? target?.rock ?? 0 : 0;
  useEffect(() => { session.turnTo(rock); }, [session, rock]);
  useEffect(() => () => { session.looks.barrage = { ...session.looks.barrage, ...NO_LINE }; session.turnTo(0); }, [session]);
  const name = state.belt.map.find(({ id }) => id === target?.rock)?.name ?? '';
  return (
    <div className="slot strike">
      {air !== null ? (
        <div className="led flight-note">
          <h2>{air.climbing ? 'Away they go' : air.due > 0 ? `${missiles(air.salvo.size)} on the way` : 'Coming down'}</h2>
          <p>{air.due > 0 ? `Landing in ${Math.max(1, Math.ceil(air.due / 30))} seconds.` : `${air.salvo.flat.length} flattened so far.`}</p>
        </div>
      ) : landed !== null ? (
        <>
          <div className="led flight-note"><h2 className={landed.flat.length > 0 ? 'green' : 'amber'}>{landed.flat.length === 0 ? 'Not a dent' : `${buildings(landed.flat.length)} flattened`}</h2><p>{result(landed)}</p></div>
          <div className="actions"><button type="button" className="go dim" onClick={() => { session.open('rock'); }}>Home</button><button type="button" className="go" onClick={() => { setShown(null); setAiming(false); }}>Load again</button></div>
        </>
      ) : aiming && target !== undefined ? (
        <Aim session={session} target={target} back={() => { setAiming(false); }} />
      ) : <Load session={session} aim={() => { setAiming(true); }} />}
      {aiming && air === null && landed === null && targets.length > 1 && <button type="button" className="go dim other" onClick={() => { choose(targets[(targets.findIndex((colony) => colony === target) + 1) % targets.length]?.rock ?? null); }}>{name} ›</button>}
    </div>
  );
}

export const barrageView: View<'barrage'> = {
  id: 'barrage',
  scene: 'barrage',
  Panel: BarragePanel,
  hint(session) {
    const { state, colony, looks: { barrage: { from, to } } } = session;
    const stopped = session.speed === 0;
    if (airborne(state) !== null) return stopped ? 'The clock is stopped. Tap Go to let them fly.' : 'Hold on to something.';
    if (colony.owner === 'us' && targetsOf(state).length === 0) {
      const { storm: { rock } } = state, why = rock === null ? null : courtBars(state, rock, 'missiles');
      return `Nothing to aim at.${why === null ? '' : ` ${why}.`}`;
    }
    if (colony.owner === 'us') return loadedNow(state) >= siloRoom(state) ? 'The silos are full. Time to aim.' : 'Tap a warhead to load it.';
    if (loadedNow(state) === 0) return 'The silos are empty now.';
    const stops = greatShield(state, colony.rock);
    if (colony.rock === state.barrage.annex && colony.buildings.length < 6) return `Only ${colony.buildings.length} left standing. Wait, and they will build more.`;
    if (stops === Infinity) return `Their shield stops everything until they fire, on day ${firesOn(state)}. Each launch weakens it.`;
    if (from !== null && to !== null && misdrawn(state, colony.rock, from, to) !== null) return 'That line hits the courthouse. Draw round it.';
    if (from === null || to === null) return colony.rock === state.storm.rock ? `Drag round the courthouse. ${posts(state)} posts have to go.` : `Drag across their rock to draw the strike.${stopped ? ' The clock is stopped.' : ''}`;
    if (stops > 0) return `${colony.rock === state.storm.rock ? 'Their shield posts stop' : 'Their great shield stops'} the first ${stops}. Decoys go first.`;
    return distance(from, to) < 110 ? 'A short line. It hits hard.' : 'A long line. It hits wide.';
  },
  drag(session, scene, { from, to, phase }) {
    if (session.colony.owner === 'us' || airborne(session.state) !== null) return null;
    // Half a line is no line. The finger never got to say where it ends.
    const line = phase === 'cancel' ? NO_LINE : { from: scene.aim(from), to: scene.aim(to) };
    session.looks.barrage = { ...session.looks.barrage, ...line };
    session.changed();
    return null;
  },
};
