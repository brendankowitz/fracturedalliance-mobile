import { useLayoutEffect, useRef, useSyncExternalStore, type ReactElement } from 'react';
import { hauler, stored } from '@game/colony';
import { contractOf } from '@game/state';
import type { Game } from '../Game';
import type { Session } from '../Session';
import { advice, SPEAKERS, type Call } from '../story';
import { urlOf } from '@render/pictures';
import { Header } from './Header';
import { Icon } from './icons';
import { MenuSheet } from './Screens';
import { RockPanel } from './RockPanel';
import { TradePanel } from './TradePanel';

export function useSession(session: Session): void { useSyncExternalStore(session.watch, () => session.version); }

/** The company's badge, for somebody who only ever sends his voice. */
function Badge(): ReactElement {
  return (
    <svg className="face" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="44" fill="#1a1f2e" stroke="#ffb347" strokeWidth="4" />
      {Array.from({ length: 12 }, (_, n) => <path key={n} d="M50 14v11" stroke="#ffb347" strokeWidth="5" strokeLinecap="round" transform={`rotate(${n * 30} 50 50)`} />)}
      <circle cx="50" cy="50" r="17" fill="#ffc877" /><path d="M42 40v20M58 40v20M42 50h16" stroke="#1a1f2e" strokeWidth="5" />
    </svg>
  );
}

function Calling({ call, answer }: { readonly call: Call; readonly answer: () => void }): ReactElement {
  const who = SPEAKERS[call.who];
  return (
    <div className="over" role="dialog" aria-modal="true" aria-label={`Call from ${who.name}`}>
      <div className="metal sheet call">
        <div className="led caller">
          {who.art === null ? <Badge /> : <img className="face" src={urlOf(who.art)} alt="" />}
          <div><h2>{who.name}</h2><p className="blue">{who.from}</p></div>
        </div>
        <div className="led speech">{call.lines.map((line) => <p key={line}>{line}</p>)}</div>
        <button type="button" className="go whole" data-testid="answer" autoFocus onClick={answer}>{call.reply}</button>
      </div>
    </div>
  );
}

export function Play({ game, session }: { readonly game: Game; readonly session: Session }): ReactElement {
  useSession(session);
  const top = useRef<HTMLDivElement>(null), bottom = useRef<HTMLDivElement>(null), { state } = session;
  useLayoutEffect(() => {
    const fit = (): void => { game.leave(top.current?.offsetHeight ?? 0, bottom.current?.offsetHeight ?? 0); };
    const watcher = new ResizeObserver(fit);
    if (top.current !== null) watcher.observe(top.current);
    if (bottom.current !== null) watcher.observe(bottom.current);
    fit();
    return () => { watcher.disconnect(); };
  }, [game]);
  const armed = contractOf(state).raids.length > 0, danger = state.ships.some((s) => s.side === 'kryll');
  const loading = session.view === 'trade' && hauler(state).docked && stored(state) > 0 && !danger;
  const tell = session.note !== '' ? session.note : session.look.kind !== null && session.look.cell === null ? 'Tap a lit spot.' : session.speed === 0 ? 'Paused. You can still build and trade.' : loading ? 'Hold Load to keep the crates coming.' : advice(state);
  return (
    <div className="play" data-tick={state.tick} data-testid="play">
      {state.alert && <div className="alarm-glow" aria-hidden="true" />}
      <div ref={top}><Header session={session} /></div>
      <div className="spacer" />
      <div className={`metal bottom ${session.view === 'trade' ? 'tall' : ''}`}>
        <p className={`led note ${danger ? 'red' : 'amber'}`} role="status" data-testid="note">{tell}</p>
        {session.view === 'rock' ? <div className="slot"><RockPanel session={session} /></div> : <TradePanel session={session} />}
        <nav className={armed ? 'nav five' : 'nav'}>
          <button type="button" className={`key ${session.view === 'rock' ? 'on' : ''}`} onClick={() => { session.open('rock'); }}><Icon name="rock" />Rock</button>
          <button type="button" className={`key ${session.view === 'trade' ? 'on' : ''}`} onClick={() => { session.open('trade'); }}><Icon name="trade" />Trade</button>
          <button type="button" className={`key ${session.speed === 0 ? 'on' : ''}`} aria-pressed={session.speed === 0} onClick={() => { session.setSpeed(session.speed === 0 ? 1 : 0); }}><Icon name={session.speed === 0 ? 'play' : 'pause'} />{session.speed === 0 ? 'Go' : 'Pause'}</button>
          <button type="button" className={`key ${session.speed === 2 ? 'on' : ''}`} aria-pressed={session.speed === 2} onClick={() => { session.setSpeed(session.speed === 2 ? 1 : 2); }}><Icon name="fast" />Fast</button>
          {armed && <button type="button" className={`key alarm ${state.alert ? 'on' : ''} ${danger && !state.alert ? 'call-me' : ''}`} aria-pressed={state.alert} onClick={() => { session.send({ type: 'alert' }); }}><Icon name="alert" />Alert</button>}
        </nav>
      </div>
      {/* What the rock is fitted around. The trade sheet covers more, and must not make the rock jump. */}
      <div ref={bottom} className="footprint" aria-hidden="true" />
      {session.call !== null && <Calling key={session.call.id} call={session.call} answer={() => { game.cue('tap'); session.answer(); }} />}
      {session.menu && <MenuSheet game={game} session={session} />}
    </div>
  );
}
