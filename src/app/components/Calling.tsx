/** Somebody on the line. Whoever has a face fills the screen with it. */
import type { ReactElement } from 'react';
import { ORE } from '@game/content';
import { colonyAt, type GameState } from '@game/state';
import { urlOf } from '@render/pictures';
import type { Said as Words } from '../../story/tale/types';
import type { Session } from '../Session';
import { called } from '../rockName';
import { useless, type Call, type Reply } from '../story';
import { faceOf, isOurs, OLD, rivalOf, speakerOf, type Chapter } from '../story/who';
import { Portrait } from './Portrait';
import { moodOf, Trust } from './Trust';
import { fromTop } from './useSheet';
import { useSure } from './useSure';
import './calling.css';

/** The company's badge, for somebody who only ever sends a voice. */
export function Badge(): ReactElement {
  return (
    <svg className="face" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="44" fill="#1a1f2e" stroke="#ffb347" strokeWidth="4" />
      {Array.from({ length: 12 }, (_, n) => <path key={n} d="M50 14v11" stroke="#ffb347" strokeWidth="5" strokeLinecap="round" transform={`rotate(${n * 30} 50 50)`} />)}
      <circle cx="50" cy="50" r="17" fill="#ffc877" /><path d="M42 40v20M58 40v20M42 50h16" stroke="#1a1f2e" strokeWidth="5" />
    </svg>
  );
}

/** Somebody's last word on a contract, under its result. */
export function Said({ talk, at = OLD }: { readonly talk: Words; readonly at?: Chapter }): ReactElement {
  const face = faceOf(talk.who, at), ours = isOurs(talk.who, at);
  return (
    <div className={`led said ${ours ? 'ours' : ''}`} data-testid="said">
      {ours ? <img className="face" src={urlOf('glass-ours')} alt="" /> : face === null ? <Badge /> : <Portrait who={face} close />}
      <div><b className="blue">{speakerOf(talk.who, at).name}</b>{talk.lines.map((line) => <p key={line}>{called(line)}</p>)}</div>
    </div>
  );
}

/** What a reply still needs before it can be given, or null. */
export function lackingFor(state: GameState, { cost = [] }: Reply, rock = 0): string | null {
  const { credits } = state, { stores } = colonyAt(state, rock) ?? state.rocks[0];
  for (const effect of cost) {
    if ('credits' in effect && credits + effect.credits < 0) return `Short ${Math.ceil(-effect.credits - credits)} cr`;
    if ('crates' in effect && stores[effect.crates.ore] + effect.crates.n < 0) return `Short ${-effect.crates.n - stores[effect.crates.ore]} ${ORE[effect.crates.ore].name.toLowerCase()}`;
  }
  return null;
}

/** What there is to say. A reply that costs something asks first, and one that cannot be paid for is greyed out. */
export function Replies({ session, call, answer }: { readonly session: Session; readonly call: Call; readonly answer: (reply: Reply) => void }): ReactElement {
  const { asked, ask } = useSure<string>();
  return (
    <>
      {call.replies.map((reply, n) => {
        const lacks = lackingFor(session.state, reply, call.rock), sure = asked === reply.text, once = reply.cost === undefined && reply.sure === undefined, give = (): void => { answer(reply); };
        return (
          <button type="button" key={reply.text} className={`go whole ${sure ? 'hot' : ''}`} data-testid="answer" autoFocus={n === 0} disabled={!session.canGive(reply)}
            onClick={() => { if (once) give(); else ask(reply.text, give); }}>
            {sure ? `Really? ${reply.text}` : reply.text}{lacks !== null && <b className="lacks">{lacks}</b>}{reply.likely !== undefined && <small>{useless(session.state, reply) ?? (sure ? reply.sure ?? reply.likely : reply.likely)}</small>}
          </button>
        );
      })}
    </>
  );
}

export function Calling({ session, call, answer }: { readonly session: Session; readonly call: Call; readonly answer: (reply: Reply) => void }): ReactElement {
  const { state } = session, who = speakerOf(call.who, state), face = faceOf(call.who, state), rival = rivalOf(call.who, state), { scene } = call;
  const speech = <div className="led speech">{call.lines.map((line) => <p key={line}>{called(line)}</p>)}{call.plain !== undefined && <p className="amber until">{call.plain}</p>}{call.until !== undefined && <p className="amber until">{call.until}</p>}</div>;
  const replies = (
    <>
      <Replies key={call.id} session={session} call={call} answer={answer} />
      {call.until !== undefined && <button type="button" className="go dim whole" onClick={() => { session.putOff(); }}>Let me think about it</button>}
    </>
  );
  if (face === null) return (
    <div className="over" ref={fromTop} role="dialog" aria-modal="true" aria-label={scene?.title ?? `Call from ${who.name}`}>
      <div className="metal sheet call">
        {scene === undefined ? <div className="led caller"><Badge /><div><h2>{who.name}</h2><p className="blue">{called(who.from)}</p></div></div>
          : <figure className="found"><img src={urlOf(scene.art)} alt="" /><figcaption><h2>{scene.title}</h2><p className="blue">{scene.where}</p></figcaption></figure>}
        {speech}{replies}
      </div>
    </div>
  );
  // Not everybody who has a face has a say in how far we are trusted.
  const trust = rival === null ? null : state.relations.trust[rival], breaking = rival !== null && state.relations.breaking[rival] !== null;
  return (
    <div className="over solid on-screen" ref={fromTop} role="dialog" aria-modal="true" aria-label={`Call from ${who.name}`}>
      <Portrait who={face} odd={call.odd === true || breaking} sour={trust === 0} />
      <div className="metal sheet call">
        <div className="led caller"><div><h2>{who.name}</h2><p className="blue">{who.from}</p></div>{trust !== null && <div className="mood"><Trust trust={trust} /><small>{moodOf(trust)}</small></div>}</div>
        {speech}{replies}
      </div>
    </div>
  );
}
