import { useLayoutEffect, useRef, useSyncExternalStore, type ReactElement } from 'react';
import { stored } from '@game/colony';
import { contractOf, underAttack } from '@game/state';
import { canLoad } from '@game/trade';
import { urlOf } from '@render/pictures';
import { advice } from '../advice';
import type { Game } from '../Game';
import type { Session } from '../Session';
import { SPEAKERS, type Call, type Reply } from '../story';
import { VIEWS } from '../views';
import { GiftSheet } from './Blueprints';
import { Header } from './Header';
import { Icon } from './icons';
import { MenuSheet } from './Screens';
import { useSure } from './useSure';

export function useSession(session: Session): void { useSyncExternalStore(session.watch, () => session.version); }

/** The company's badge, for somebody who only ever sends a voice. */
function Badge(): ReactElement {
  return (
    <svg className="face" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="44" fill="#1a1f2e" stroke="#ffb347" strokeWidth="4" />
      {Array.from({ length: 12 }, (_, n) => <path key={n} d="M50 14v11" stroke="#ffb347" strokeWidth="5" strokeLinecap="round" transform={`rotate(${n * 30} 50 50)`} />)}
      <circle cx="50" cy="50" r="17" fill="#ffc877" /><path d="M42 40v20M58 40v20M42 50h16" stroke="#1a1f2e" strokeWidth="5" />
    </svg>
  );
}

/** What there is to say. A reply that costs something asks first, and one that cannot be paid for is greyed out. */
function Replies({ session, call, answer }: { readonly session: Session; readonly call: Call; readonly answer: (reply: Reply) => void }): ReactElement {
  const { asked, ask } = useSure<string>();
  return (
    <>
      {call.replies.map((reply, n) => {
        const sure = asked === reply.text, give = (): void => { answer(reply); };
        return (
          <button type="button" key={reply.text} className={`go whole ${sure ? 'hot' : n > 0 ? 'dim' : ''}`} data-testid="answer" autoFocus={n === 0} disabled={!session.canGive(reply)}
            onClick={() => { if (reply.cost === undefined) give(); else ask(reply.text, give); }}>
            {sure ? `Really? ${reply.text}` : reply.text}{reply.likely !== undefined && <small>{reply.likely}</small>}
          </button>
        );
      })}
    </>
  );
}

function Calling({ session, call, answer }: { readonly session: Session; readonly call: Call; readonly answer: (reply: Reply) => void }): ReactElement {
  const who = SPEAKERS[call.who], { scene } = call;
  return (
    <div className="over" role="dialog" aria-modal="true" aria-label={call.scene?.title ?? `Call from ${who.name}`}>
      <div className="metal sheet call">
        {scene === undefined ? (
          <div className="led caller">
            {who.art === null ? <Badge /> : <img className="face" src={urlOf(who.art)} alt="" />}
            <div><h2>{who.name}</h2><p className="blue">{who.from}</p></div>
          </div>
        ) : <figure className="found"><img src={urlOf(scene.art)} alt="" /><figcaption><h2>{scene.title}</h2><p className="blue">{scene.where}</p></figcaption></figure>}
        <div className="led speech">{call.lines.map((line) => <p key={line}>{line}</p>)}</div>
        <Replies key={call.id} session={session} call={call} answer={answer} />
      </div>
    </div>
  );
}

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
  const { views, buildings } = contractOf(state), armed = buildings.includes('turret'), danger = underAttack(colony), holding = session.looks.board;
  const loading = session.view === 'trade' && state.mode === 'contract' && canLoad(state, colony) && stored(colony) > 0 && !danger;
  // What to do next on the map is worth more than being told of the pause, which the lit button shows as well.
  const hint = view.hint?.(state) ?? null, tell = session.note !== '' ? session.note : holding.kind !== null && holding.cell === null ? 'Tap a lit spot.' : session.speed === 0 && (hint === null || session.view !== 'scan') ? 'Paused. You can still build and trade.' : loading ? 'Hold Load to keep the crates coming.' : hint ?? advice(state, colony);
  // With only the rock and the trade sheet, everything fits one row. After that the clock gets a row of its own.
  const crowded = views.length > 2;
  const buttons = views.map((id) => {
    const { button } = VIEWS[id];
    return button === undefined ? null : <button type="button" key={id} className={`key ${session.view === id ? 'on' : ''}`} onClick={() => { session.open(id); }}><Icon name={button.icon} />{button.name}</button>;
  });
  const clock = (
    <>
      <button type="button" className={`key ${session.speed === 0 ? 'on' : ''}`} aria-pressed={session.speed === 0} onClick={() => { session.setSpeed(session.speed === 0 ? 1 : 0); }}><Icon name={session.speed === 0 ? 'play' : 'pause'} />{session.speed === 0 ? 'Go' : 'Pause'}</button>
      <button type="button" className={`key ${session.speed === 2 ? 'on' : ''}`} aria-pressed={session.speed === 2} onClick={() => { session.setSpeed(session.speed === 2 ? 1 : 2); }}><Icon name="fast" />Fast</button>
      {armed && <button type="button" className={`key alarm ${colony.alert ? 'on' : ''} ${danger && !colony.alert ? 'call-me' : ''}`} aria-pressed={colony.alert} onClick={() => { session.send({ type: 'alert', rock: colony.rock }); }}><Icon name="alert" />Alert</button>}
    </>
  );
  return (
    <div className={`play on-${session.view} ${crowded ? 'crowded' : ''}`} data-tick={state.tick} data-target={session.looks.map.pull?.to ?? undefined} data-testid="play">
      {colony.alert && <div className="alarm-glow" aria-hidden="true" />}
      <div ref={top}>{view.Top === undefined ? <Header session={session} /> : <view.Top session={session} />}</div>
      <div className="spacer">{view.Over !== undefined && <view.Over session={session} />}</div>
      <div className={`metal bottom ${view.tall === true ? 'tall' : ''}`}>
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
      {session.call !== null && <Calling key={session.call.id} session={session} call={session.call} answer={(reply) => { game.cue('tap'); session.answer(reply); }} />}
      {session.choosing && session.call === null && <GiftSheet session={session} />}
      {session.menu && <MenuSheet game={game} session={session} />}
    </div>
  );
}
