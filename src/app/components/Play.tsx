import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type ReactElement } from 'react';
import { stored } from '@game/colony';
import { areBehind } from '@game/care';
import { areTidying, isCare } from '@game/glue';
import { isComing, landsIn } from '@game/plans';
import { contractOf, underAttack } from '@game/state';
import { canLoad } from '@game/trade';
import { isFalling, isHigh, isTide } from '@game/tide';
import { hasPlans } from '@game/turrets';
import { advice } from '../advice';
import type { Game } from '../Game';
import { called } from '../rockName';
import type { Session } from '../Session';
import { days, lander } from '../tells/words';
import { VIEWS } from '../views';
import { GiftSheet } from './Blueprints';
import { Calling } from './Calling';
import { DoorButton, DoorSheet, Voices } from './Door';
import { GlassCall } from './glass/GlassCall';
import { Header } from './Header';
import { Icon } from './icons';
import { MoneySheet } from './Money';
import { GateButton } from '../views/Gate';
import { HopelessSheet, MenuSheet } from './Screens';
import { StormButton, StormSheet } from './Storm';

export function useSession(session: Session): void { useSyncExternalStore(session.watch, () => session.version); }

export function Play({ game, session }: { readonly game: Game; readonly session: Session }): ReactElement {
  useSession(session);
  const top = useRef<HTMLDivElement>(null), bottom = useRef<HTMLDivElement>(null), { state, home: colony } = session, view = VIEWS[session.view];
  useLayoutEffect(() => {
    const fit = (): void => { game.leave(top.current?.offsetHeight ?? 0, bottom.current?.offsetHeight ?? 0); };
    const watcher = new ResizeObserver(fit);
    if (top.current !== null) watcher.observe(top.current);
    if (bottom.current !== null) watcher.observe(bottom.current);
    fit();
    return () => { watcher.disconnect(); };
  }, [game]);
  const { entering } = session;
  // Only the new story goes in there, so only whoever plays that fetches it.
  useEffect(() => { if (entering) void import('../story/tale/hall').then(({ openHall }) => openHall(game)).catch((error: unknown) => { console.error(error); session.enter(false); }); }, [game, session, entering]);
  const { views, buildings } = contractOf(state), armed = buildings.includes('popgun'), danger = underAttack(colony), holding = session.looks.board, { covered } = session, tide = isTide(state), care = isCare(state);
  const loading = session.view === 'trade' && state.mode === 'contract' && canLoad(state, colony) && stored(colony) > 0 && !danger;
  // Whoever has just picked something is told where it goes. What only stayed in hand after building must not hide what matters now, nor may anything hide a raid.
  const inHand = holding.kind === null || holding.cell !== null || holding.again === true || danger ? null
    : hasPlans(state, holding.kind) ? 'Tap a lit spot.' : isComing(state, holding.kind) ? `The ${lander(state)} brings the plans in ${days(landsIn(state, holding.kind))}.` : 'First the plans, and then the ground.';
  // A pause is when people think, so it says what to think about as well.
  const next = loading ? 'Hold Load to keep the crates coming.' : advice(state, colony, session.looks.board.all === true && session.view === 'rock'), idle = session.speed !== 0 ? next : `Paused. ${next === '' ? 'You can still build and trade.' : next}`;
  const tell = called(session.note !== '' ? session.note : inHand ?? view.hint?.(session) ?? idle);
  // With only the rock and the trade sheet, everything fits one row. After that the clock gets a row of its own.
  const crowded = views.length > 2;
  const buttons = views.map((id) => {
    const { button, rings, wants } = VIEWS[id], calls = rings?.(session) === true, asks = session.view !== id && wants?.(state) === true;
    return button === undefined ? null : <button type="button" key={id} className={`key ${session.view === id ? 'on' : ''} ${calls ? 'rings' : ''} ${asks ? 'call-me' : ''}`} onClick={() => { session.open(id); }}><Icon name={button.icon} />{button.name}</button>;
  });
  const clock = (
    <>
      <button type="button" className={`key ${session.speed === 0 ? 'on' : ''}`} aria-pressed={session.speed === 0} onClick={() => { session.setSpeed(session.speed === 0 ? 1 : 0); }}><Icon name={session.speed === 0 ? 'play' : 'pause'} />{session.speed === 0 ? 'Go' : 'Pause'}</button>
      <button type="button" className={`key ${session.speed === 2 ? 'on' : ''}`} aria-pressed={session.speed === 2} onClick={() => { session.setSpeed(session.speed === 2 ? 1 : 2); }}><Icon name="fast" />Fast</button>
      {tide && <button type="button" className={`key burn ${state.crisis.hard ? 'on' : ''} ${isHigh(state) && !state.crisis.hard ? 'call-me' : ''}`} disabled={!isFalling(state)} aria-pressed={state.crisis.hard} onClick={() => { session.send({ type: 'giveAll' }); }}><Icon name="burn" />Burn</button>}
      {care && <button type="button" className={`key talk ${state.crisis.hard ? 'on' : ''} ${!state.crisis.hard && areBehind(state) ? 'call-me' : ''}`} disabled={!areTidying(state)} aria-pressed={state.crisis.hard} onClick={() => { session.send({ type: 'giveAll' }); }}><Icon name="everyone" />All out</button>}
      {armed && !tide && !care && <button type="button" className={`key alarm ${colony.alert ? 'on' : ''} ${danger && !colony.alert ? 'call-me' : ''}`} aria-pressed={colony.alert} onClick={() => { session.send({ type: 'alert', rock: colony.rock }); }}><Icon name="alert" />Alert</button>}
    </>
  );
  return (
    <div className={`play on-${session.view} ${crowded ? 'crowded' : ''}`} data-tick={state.tick} data-target={session.looks.map.pull?.to ?? undefined} data-testid="play">
      {colony.alert && <div className="alarm-glow" aria-hidden="true" />}
      <div ref={top} inert={covered}>{view.Top === undefined ? <Header session={session} /> : <view.Top session={session} />}</div>
      <div className="spacer" inert={covered}><Voices state={state} />{state.court.phase === 'door' && !session.deciding && session.call === null && <DoorButton session={session} />}<StormButton session={session} />{state.harbour.phase === 'gate' && session.view !== 'dock' && <GateButton session={session} />}{view.Over !== undefined && <view.Over session={session} />}</div>
      <div className={`metal bottom ${view.tall === true ? 'tall' : ''}`} inert={covered}>
        {view.Top === undefined && <p className={`led note ${danger ? 'red' : 'amber'}`} role="status" data-testid="note">{tell}</p>}
        <view.Panel session={session} />
        {crowded && view.Top === undefined && <div className="nav clock">{clock}</div>}
        {view.Top === undefined && <nav className={`nav ${!crowded && armed ? 'five' : ''}`} style={crowded ? { gridTemplateColumns: `repeat(${views.length}, 1fr)` } : undefined}>
          {buttons}
          {!crowded && clock}
        </nav>}
      </div>
      {/* What the rock is fitted around. The trade sheet covers more, and must not make the rock jump. */}
      <div ref={bottom} className="footprint" aria-hidden="true" />
      {session.call !== null && session.glass && <GlassCall session={session} call={session.call} cue={(name) => { game.cue(name); }} calm={game.calm} answer={(reply) => { game.cue('tap'); session.answer(reply); }} />}
      {session.call !== null && !session.glass && <Calling key={session.call.id} session={session} call={session.call} answer={(reply) => { game.cue('tap'); session.answer(reply); }} />}
      {session.choosing && session.call === null && <GiftSheet session={session} />}
      {session.deciding && !session.menu && <DoorSheet session={session} />}
      {session.weighing !== null && session.call === null && !session.menu && <StormSheet session={session} />}
      {session.hopeless !== null && session.call === null && !session.menu && <HopelessSheet game={game} session={session} why={session.hopeless} />}
      {session.menu && <MenuSheet game={game} session={session} />}
      {session.money && <MoneySheet session={session} />}
    </div>
  );
}
