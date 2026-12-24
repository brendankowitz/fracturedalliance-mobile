/** Silos and strikes: loading them, drawing the line that they fall along, and watching it land. */
import { useEffect, useState, type ReactElement } from 'react';
import { canUse, fallOf, foresee, grounded, LAUNCH, loadCost, loadedNow, siloRoom, WARHEAD, WARHEADS, type Salvo, type Warhead } from '@game/barrage';
import { distance } from '@game/board';
import type { Colony, GameState } from '@game/state';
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
const targetsOf = (state: GameState): Colony[] => state.rocks.filter(({ owner }) => owner !== 'us');
const inUse = (session: Session): Warhead[] => WARHEADS.filter((kind) => !session.looks.barrage.kept.includes(kind));

function result({ size, down, flattened, damaged }: Salvo): string {
  const shot = down === 0 ? 'Every one got through.' : `${down} of ${size} shot down.`;
  return `${flattened === 0 ? 'Nothing flattened' : `${buildings(flattened)} flattened`}${damaged > 0 ? `, ${damaged} hit` : ''}. ${shot}`;
}

function Load({ session, aim }: { readonly session: Session; readonly aim: () => void }): ReactElement {
  const { state } = session, { asked, ask, forget } = useSure<'load'>(), [order, setOrder] = useState<readonly Warhead[]>([]);
  const room = siloRoom(state) - loadedNow(state) - order.length, cost = loadCost(order);
  return (
    <>
      <div className="warheads" role="group" aria-label="Warheads to load">
        {WARHEADS.map((kind) => {
          const wanted = order.filter((other) => other === kind).length, banned = !canUse(state, kind);
          return (
            <button type="button" key={kind} className={`card ${wanted > 0 ? 'on' : ''}`} disabled={banned} aria-label={`${WARHEAD[kind].name}, ${WARHEAD[kind].cost} cr. ${WARHEAD[kind].does}`}
              onClick={() => { forget(); session.say(room > 0 ? WARHEAD[kind].does : 'The silos are full.'); if (room > 0) setOrder([...order, kind]); session.changed(); }}>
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
            <button type="button" className="go" data-testid="aim" disabled={loadedNow(state) === 0} onClick={aim}>Aim<small>{loadedNow(state)} of {siloRoom(state)} loaded</small></button>
          </>
        )}
      </div>
    </>
  );
}

function Aim({ session, target, back }: { readonly session: Session; readonly target: Colony; readonly back: () => void }): ReactElement {
  const { state } = session, look = session.looks.barrage, { from, to } = look, use = inUse(session), { asked, ask } = useSure<'launch'>();
  const shots = from === null || to === null ? [] : fallOf(state.barrage.stock, use, from, to), { flat, hurt } = foresee(state, target, shots), many = use.reduce((sum, kind) => sum + state.barrage.stock[kind], 0), why = grounded(state, target.rock);
  return (
    <>
      <div className="warheads" role="group" aria-label="Warheads to fire">
        {WARHEADS.map((kind) => {
          const n = state.barrage.stock[kind], on = n > 0 && use.includes(kind);
          return (
            <button type="button" key={kind} className={`card ${on ? 'on' : 'off'}`} disabled={n === 0} aria-pressed={on} aria-label={`${WARHEAD[kind].name}, ${n} loaded`}
              onClick={() => { session.looks.barrage = { ...look, kept: on ? [...look.kept, kind] : look.kept.filter((other) => other !== kind) }; session.say(on ? `${WARHEAD[kind].name} stays in the silo.` : WARHEAD[kind].does); session.changed(); }}>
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
          {asked === null ? `Launch ${missiles(many)}` : 'Sure? They do not come back.'}
          <small>{why ?? (shots.length === 0 ? 'Draw a line first' : `Flattens up to ${flat.length}${hurt.length > 0 ? `, hits ${hurt.length} more` : ''}`)}</small>
        </button>
      </div>
    </>
  );
}

function BarragePanel({ session }: { readonly session: Session }): ReactElement {
  const { state } = session, [aiming, setAiming] = useState(loadedNow(state) > 0), [chosen, choose] = useState<number | null>(null), [shown, setShown] = useState<number | null>(null);
  const targets = targetsOf(state), target = targets.find(({ rock }) => rock === chosen) ?? targets.find(({ rock }) => rock === state.barrage.annex) ?? targets[0], air = airborne(state);
  // From the silos to the target, with the missiles. The answer stays up until it has been read.
  const { last } = state.barrage, landed = air === null && last !== null && shown === last.id ? last : null, aloft = air?.salvo.id;
  if (aloft !== undefined && aloft !== shown) setShown(aloft);
  const rock = air !== null ? (air.climbing ? 0 : air.salvo.rock) : landed !== null ? landed.rock : aiming ? target?.rock ?? 0 : 0;
  useEffect(() => { session.visit(rock); }, [session, rock]);
  useEffect(() => () => { session.looks.barrage = { ...session.looks.barrage, ...NO_LINE }; session.visit(0); }, [session]);
  const name = state.belt.map.find(({ id }) => id === target?.rock)?.name ?? '';
  const left = air === null ? 0 : air.salvo.left - (target?.missiles.length ?? 0);
  return (
    <div className="slot strike">
      {air !== null ? (
        <div className="led flight-note">
          <h2>{air.climbing ? 'Away they go' : air.due > 0 ? `${missiles(air.salvo.size)} on the way` : 'Coming down'}</h2>
          <p>{air.due > 0 ? `Landing in ${Math.max(1, Math.ceil(air.due / 30))} seconds.` : `${air.salvo.flattened} flattened so far${left > 0 ? '' : ''}.`}</p>
        </div>
      ) : landed !== null ? (
        <>
          <div className="led flight-note"><h2 className={landed.flattened > 0 ? 'green' : 'amber'}>{landed.flattened === 0 ? 'Not a dent' : `${buildings(landed.flattened)} flattened`}</h2><p>{result(landed).split('. ').at(-1)}{landed.damaged > 0 ? ` ${landed.damaged} hits, and some are smoking.` : ''}</p></div>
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
  tell(session) {
    const { state, colony, looks: { barrage: { from, to } } } = session;
    if (airborne(state) !== null) return 'Hold on to something.';
    if (colony.owner === 'us') return loadedNow(state) >= siloRoom(state) ? 'The silos are full. Time to aim.' : 'Tap a warhead to load it.';
    if (from === null || to === null) return 'Drag across their rock to draw the strike.';
    return distance(from, to) < 110 ? 'A short line. It hits hard.' : 'A long line. It hits wide.';
  },
  drag(session, scene, { from, to, phase }) {
    if (session.colony.owner === 'us' || phase === 'cancel' || airborne(session.state) !== null) return;
    session.looks.barrage = { ...session.looks.barrage, from: scene.aim(from), to: scene.aim(to) };
    session.changed();
  },
};
