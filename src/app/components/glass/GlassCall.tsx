/**
 * The new story's calls: a pane of clear glass on a brass foot, which comes up over the rock. An ordinary caller is put
 * through by themselves after a moment, and a tap anywhere is quicker still. One that `rings` waits for an answer.
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactElement } from 'react';
import { urlOf } from '@render/pictures';
import type { CueName } from '../../audio/cues';
import { speech } from '../../audio/speech';
import { useLeaving } from '../../audio/useSpeech';
import { called } from '../../rockName';
import type { Session } from '../../Session';
import type { Call, GlassLook, Reply } from '../../story';
import { voicesInCall } from '../../story/call';
import { hides, rivalOf } from '../../story/who';
import { Replies } from '../Calling';
import { Figure } from '../Figure';
import { moodOf, Trust } from '../Trust';
import { fromTop } from '../useSheet';
import { Emblem } from './Emblem';
import { LOOKS, lookFor } from './looks';
import { Snow } from './Snow';
import '../calling.css';
import './glass.css';

/** Until an ordinary call is put through, in ms. */
export const PUT_THROUGH = 700;
/** From one ring to the next, in ms. */
const RINGS = 2600;
/** For how long buttons do not listen once they can be read, so that the tap before them can never be the answer, in ms. */
export const DEAF = 300;
/** A little longer than it takes to read a letter aloud, in ms. */
const LETTER = 45;

/** Little lights that go up and down while somebody speaks. */
const Meter = (): ReactElement => <span className="meter" aria-hidden="true">{Array.from({ length: 5 }, (_, n) => <i key={n} />)}</span>;

function Voice({ look }: { readonly look: GlassLook }): ReactElement {
  const { badge } = LOOKS[look];
  return (
    <div className="voice" aria-hidden="true">
      {Array.from({ length: 36 }, (_, n) => <i key={n} style={{ rotate: `${String(n * 10)}deg`, animationDelay: `${String(-((n * 7) % 12) * 83)}ms` }}><b /></i>)}
      {/* Marlow works late. There is always a moth. */}
      {(look === 'marlow' || look === 'advisor') && <i className="moth"><svg viewBox="-10 -10 20 20"><path d="M0-1C-3-9-10-7-8-1c1 3 5 3 8 2z" /><path d="M0-1C3-9 10-7 8-1 7 2 3 2 0 1z" /><path d="M0-3v7" /></svg></i>}
      {badge !== undefined ? <img src={urlOf(badge)} alt="" /> : <Emblem look={look} />}
    </div>
  );
}
/** What was on the news is a picture that does not move, and has no colour. */
function News({ call }: { readonly call: Call }): ReactElement {
  const { headline = '', under = '' } = call.news ?? {};
  return (
    <div className="news">
      {call.news !== undefined && <div className="photo calm"><Figure who={call.news.of} habit={false} /></div>}
      <h2>{headline}</h2><p>{under}</p>
    </div>
  );
}
function Picture({ look, call, talks, still, odd, sour }: {
  readonly look: GlassLook; readonly call: Call; readonly talks: boolean; readonly still: boolean;
  /** They are hiding something, or are about to break with us: they stare. */
  readonly odd: boolean;
  /** With no trust at all, they narrow their eyes. */
  readonly sour: boolean;
}): ReactElement {
  const { shows, face, room } = LOOKS[look];
  if (call.scene !== undefined) return <img className="scene" src={urlOf(call.scene.art)} alt="" />;
  if (shows === 'voice') return <Voice look={look} />;
  if (shows === 'news') return <News call={call} />;
  if (shows === 'recording') return <Snow of="somebody" still={still} />;
  if (face === undefined) return <></>;
  const wreck = shows === 'wreck', wall = { className: `portrait room-${room ?? ''} ${odd ? 'odd' : ''} ${sour ? 'sour' : ''}`, ...(wreck ? { style: { backgroundImage: `url(${urlOf('glass-wreck')})` } } : {}) };
  return (
    <>
      <div {...wall}><Figure who={face} stares={odd} talks={talks} />{wreck && <i className="breath" />}</div>
      {/* Where the picture tears, a strip of it is out of place for a moment. */}
      {wreck && !still && ['high', 'low'].map((where) => <div key={where} className={`torn ${where} calm`}><div {...wall}><Figure who={face} habit={false} /></div></div>)}
      {wreck && <Snow of="crackle" still={still} />}
    </>
  );
}

export function GlassCall({ session, call, answer, cue, calm }: { readonly session: Session; readonly call: Call; readonly answer: (reply: Reply) => void; readonly cue: (name: CueName) => void; readonly calm: boolean }): ReactElement {
  const { state } = session, look = lookFor(call, state), { name, from, light, shows } = LOOKS[look], rings = call.rings === true, sos = look === 'sos';
  // Whoever goes on speaking is still on the line.
  const [line, setLine] = useState<GlassLook | null>(null), open = line === look, pane = useRef<HTMLDivElement>(null), stood = useRef<number | null>(null), [awake, setAwake] = useState<string | null>(null), offered = `${call.id} ${open ? 'open' : 'rings'}`, deaf = awake !== offered || !(open || rings), [silent, setSilent] = useState<string | null>(null), talks = open && silent !== call.id;
  // Whether the finger went down before the buttons listened. Then it was not meant for them, however late it lifts.
  const early = useRef(session.touched);
  const connect = (): void => { stood.current = pane.current?.getBoundingClientRect().top ?? null; cue('answer'); setLine(look); };

  useLeaving();
  useEffect(() => {
    if (open) return undefined;
    // The face and the voice are fetched while it rings.
    const { face } = LOOKS[look];
    if (face !== undefined) new Image().src = urlOf(`figure-${face}`);
    if (call.voiced !== undefined) speech.ready(call.voiced);
    const ring = (): void => { cue(sos ? 'sos' : rings ? 'ring' : 'chime'); };
    ring();
    const clock = rings ? setInterval(ring, RINGS) : setTimeout(connect, PUT_THROUGH);
    return () => { clearInterval(clock); };
    // Only a new caller rings anew.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, look]);
  useEffect(() => {
    const listens = setTimeout(() => { setAwake(offered); }, DEAF);
    return () => { clearTimeout(listens); };
  }, [offered]);
  useEffect(() => {
    const pressed = (): void => { early.current = deaf; };
    window.addEventListener('pointerdown', pressed, true);
    return () => { window.removeEventListener('pointerdown', pressed, true); };
  }, [deaf]);
  /** Keys and screen readers click without a press of a finger, which `detail` tells, and always count. */
  const meant = (event: MouseEvent): void => { if (early.current && event.detail > 0) event.stopPropagation(); early.current = false; };
  useEffect(() => {
    if (!open) return undefined;
    // All of it, whatever we reply, so that the next page can speak as soon as it is tapped.
    speech.ready(voicesInCall(call));
    // Their own voice, or else, also when that does not come, the one short sound by which they are known.
    const voice = speech.say(call.voiced ?? []), { own } = LOOKS[look];
    let gone = false;
    const known = (): void => { if (!gone && own !== undefined) cue(own); };
    if (voice === null) known(); else void voice.then((heard) => { if (!heard) known(); });
    const quiet = (): void => { if (!gone) setSilent(call.id); }, clock = setTimeout(() => { if (voice === null) quiet(); else void voice.then(quiet); }, call.lines.join('').length * LETTER);
    return () => { gone = true; clearTimeout(clock); speech.hush(); };
    // What is said is the same for as long as its name is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, call.id]);
  // There is more to read once they are here, so the pane goes up. It is seen to go.
  useLayoutEffect(() => {
    const from = stood.current, to = pane.current?.getBoundingClientRect().top;
    stood.current = null;
    if (from === null || to === undefined || calm || Math.abs(from - to) < 2) return;
    pane.current?.parentElement?.animate([{ transform: `translateY(${String(from - to)}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2, .8, .25, 1)' });
  }, [open, calm]);

  const { relations } = state, rival = rivalOf(call.who, state), level = rival === null ? null : relations.trust[rival], odd = call.odd === true || (rival !== null && relations.breaking[rival] !== null);
  // A find has a name and a place of its own.
  const { title, where } = open && call.scene !== undefined ? call.scene : { title: name, where: from };
  return (
    <div className={`over glassy of-${shows} ${open ? 'open' : 'ringing'} ${talks ? 'talking' : ''}`} style={{ '--light': light } as CSSProperties} ref={fromTop} role="dialog" aria-modal="true" aria-label={call.scene?.title ?? `Call from ${name}`} onClick={open || rings ? undefined : connect}>
      <div className="standing">
        <div className="pane" ref={pane}>
          <div className="picture">{open ? <Picture look={look} call={call} talks={talks} still={calm} odd={odd} sour={level === 0} /> : sos && <Snow of="crackle" still={calm} />}</div>
          <div className="shine" aria-hidden="true" />
          {!open && <div className="rings" aria-hidden="true"><i /><i /><i /><Emblem look={look} /></div>}
          {!open && <div className="who"><small>Incoming call</small><h2>{sos ? from : name}</h2>{!sos && <p>{from}</p>}</div>}
          {open && <div className="status"><span className="lamp" />{sos ? 'SOS' : shows === 'recording' ? 'Line open' : call.scene !== undefined ? 'Found' : shows === 'news' ? 'Belt News' : 'On the line'}<Meter /></div>}
          {open && sos && <div className="plaque weak"><p>Signal weak</p><b>Air 2%<i /></b></div>}
          {open && !sos && shows !== 'news' && <div className="plaque"><div><h2>{title}</h2><p>{where}</p></div>{level !== null && <div className="mood"><Trust trust={level} /><small>{moodOf(level)}</small></div>}</div>}
        </div>
        <div className="brass" style={{ backgroundImage: `url(${urlOf('glass-foot')})` }} aria-hidden="true"><i /><i /><i /></div>
      </div>
      <div className="metal sheet call" onClickCapture={open || rings ? meant : undefined}>
        {open || !rings ? <div className="says" key={call.id} inert={deaf}>
          <div className="led speech">{call.lines.map((said) => <p key={said}>{called(said)}</p>)}{call.plain !== undefined && <p className="amber until">{call.plain}</p>}{call.until !== undefined && <p className="amber until">{call.until}</p>}{call.odo !== undefined && <p className="aside"><b>{hides(state) ? 'Odo, from the store room' : 'Uncle Odo'}</b>{called(call.odo)}</p>}</div>
          <Replies key={String(deaf)} session={session} call={call} answer={answer} />
          {call.until !== undefined && <button type="button" className="go dim whole" onClick={() => { session.putOff(); }}>Let me think about it</button>}
        </div>
          : <div className="pick" key={String(deaf)} inert={deaf}>{call.insists !== true && <button type="button" className="go dim" onClick={() => { cue('tap'); session.ignore(); }}>Ignore</button>}<button type="button" className="go take" autoFocus onClick={connect}>Answer</button></div>}
      </div>
    </div>
  );
}
