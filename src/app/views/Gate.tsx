/** At the gate of the harbour: what we kept is played to them, they say what they think of it, and then we choose how this ends. */
import { useState, type ReactElement } from 'react';
import { friendsOf, shutBecause, type End } from '@game/harbour';
import { LINE_DAYS } from '@game/line';
import { FERRIES } from '@game/push';
import type { GameState } from '@game/state';
import { lastingNames } from '@progress/profile';
import type { Step } from '../../story/tale/court';
import type { TaleTalk } from '../../story/tale/types';
import { urlOf } from '@render/pictures';
import { useSpeech, useVoicesOf } from '../audio/useSpeech';
import { Says } from '../components/Says';
import type { Session } from '../Session';
import { taleWords } from '../story/told';
import '../components/ending.css';

const WAYS = ['choice', 'force'] as const;
type Said = Step & (TaleTalk | { readonly recording: 5 | 6 | 7 });
/** Those of the steps that are for this charter. */
function mine({ state, heard }: Session, steps: readonly Step[]): readonly Said[] {
  const { tale } = state, { isFor } = taleWords();
  return steps.flatMap((step) => (!('page' in step) && tale !== null && isFor(step.only, { path: [], guest: true, vex: tale.vex, elder: tale.elder, kept: tale.kept.length, heard: lastingNames(heard) }) ? [step] : []));
}
/** So much of a recording is on one page, so that none of it is ever below the edge. */
const PAGE = 3;
/** What can be heard on one of them, from its first noise to its last, one page after another. Each voice sounds on its own page. */
function Recording({ n, from, on, go }: { readonly n: 5 | 6 | 7; /** The page that comes first. */ readonly from: number; readonly on: (page: number) => void; readonly go: () => void }): ReactElement {
  const { RECORDINGS, voicesOn } = taleWords(), { title, heard, after } = RECORDINGS[n], [page, turn] = useState(from), pages = Math.ceil(heard.length / PAGE), last = page === pages - 1, shown = heard.slice(page * PAGE, (page + 1) * PAGE);
  useSpeech(voicesOn({ heard: shown }));
  return (
    <>
      <div className="led heard" role="status" data-testid="recording">
        <h2>{title}<small>{page + 1} of {pages}</small></h2>
        {shown.map((each) => ('noise' in each ? <p key={each.noise} className="noise">({each.noise})</p> : <p key={each.id}>{each.text}</p>))}
        {last && <p className="amber">{after}</p>}
      </div>
      <button type="button" className="go whole" data-testid="answer" onClick={() => { if (last) go(); else { on(page + 1); turn(page + 1); } }}>Go on</button>
    </>
  );
}
/** What is seen over the panel while somebody says this: the chairs of the court of four peoples, which are the chairs of the supper too, or the one chair that is left. */
const SEEN: Readonly<Record<string, 'last-four' | 'last-one'>> = { 'choice-bench': 'last-four', 'choice-no-judge': 'last-four', 'choice-supper': 'last-four', 'force-majesty': 'last-one' };
/** One after another, and what is said to an answer in between. It begins where `from` says, and `on` hears how many are behind us, not counting one whose answer is still being talked about, and how many pages of a recording. */
function Told({ session, steps, from = { steps: 0, pages: 0 }, on, done }: { readonly session: Session; readonly steps: readonly Step[]; readonly from?: Session['told']; readonly on?: (steps: number, pages?: number) => void; readonly done: () => void }): ReactElement | null {
  const [all] = useState(() => mine(session, steps)), [left, setLeft] = useState(() => all.slice(from.steps)), [now, ...later] = left;
  useVoicesOf(left);
  if (now === undefined) return null;
  const go = (after: readonly TaleTalk[]): void => { const next = [...mine(session, after), ...later], [first] = next; if (first === undefined) { done(); return; } if (all.includes(first)) on?.(all.indexOf(first)); setLeft(next); };
  if ('recording' in now) return <div className="join" key={`recording ${String(now.recording)}`}><Recording n={now.recording} from={now === all[from.steps] ? from.pages : 0} on={(page) => { on?.(all.indexOf(now), page); }} go={() => { go([]); }} /></div>;
  const seen = now.voiced?.flatMap((id) => SEEN[id] ?? [])[0];
  return <div className="join" key={`${String(left.length)} ${now.lines.join('')}`}>{seen !== undefined && <img className="last-picture" src={urlOf(seen)} alt="" data-testid={seen} />}<Says talk={now} at={session.state} answer={go} /></div>;
}

const believed = (heard: number): string => (heard < 0.25 ? 'Hardly anybody' : heard < 0.45 ? 'Some of them' : heard < 0.7 ? 'Most of them' : 'Nearly all of them');
function Belief({ heard }: { readonly heard: number }): ReactElement {
  return <div className="led gauge"><small>Who believes us</small><div className="bar believed"><i style={{ width: `${String(heard * 100)}%` }} /></div><b>{believed(heard)}</b></div>;
}
/** Each recording that is still there, and then the two that nobody could take away. */
function Evidence({ session, done }: { readonly session: Session; readonly done: () => void }): ReactElement {
  const { IF_KEPT, ALWAYS_PLAYED, RECORDINGS } = taleWords(), { tale, harbour: { heard } } = session.state, kept = tale?.kept ?? [], [at, turn] = useState(0);
  const all = [...([1, 2, 3, 4] as const).filter((n) => kept.includes(n)).map((n) => ({ n, line: IF_KEPT[n] })), ...([5, 6] as const).map((n) => ({ n, line: ALWAYS_PLAYED[n] }))], now = all[at], lost = tale?.burned.length ?? 0, last = at === all.length - 1;
  return (
    <div className="join">
      <div className="led" role="status" data-testid="evidence">
        <h2>{now === undefined ? '' : RECORDINGS[now.n].title}</h2><p>{now?.line}</p>
        {last && lost > 0 && <p className="amber">{lost === 1 ? 'One recording is' : `${String(lost)} recordings are`} missing. We burned {lost === 1 ? 'it' : 'them'}.</p>}
      </div>
      <Belief heard={(heard * (at + 1)) / all.length} />
      <button type="button" className="go whole" data-testid="next" onClick={() => { if (last) done(); else turn(at + 1); }}>{last ? 'What do they say?' : 'Play the next one'}</button>
    </div>
  );
}

/** What each way asks of us, before anybody has chosen. */
function asks(state: GameState, end: End): string {
  if (end === 'force') return `Guard our edge while ${String(FERRIES.reduce<number>((sum, n) => sum + n, 0))} ferries get away. It cannot be undone.`;
  const friends = friendsOf(state).length;
  return `${String(LINE_DAYS)} days under raids. ${friends === 2 ? 'Vex and the Elder make the call with us.' : friends === 0 ? '' : `${state.tale?.vex === 'asked' ? 'Vex makes' : 'The Elder makes'} the call with us.`}`;
}
function Choice({ session }: { readonly session: Session }): ReactElement {
  const { TALE_ENDINGS } = taleWords(), { state } = session, [chosen, choose] = useState<End | null>(null), [sure, setSure] = useState(false), [told, setTold] = useState(false);
  const begin = (end: End): void => { session.send({ type: 'chooseEnd', end }); if (session.speed === 0) session.setSpeed(1); };
  if (chosen !== null && sure && !told) return <Told key={chosen} session={session} steps={TALE_ENDINGS[chosen].before} done={() => { setTold(true); }} />;
  if (chosen !== null && sure) return (
    <div className="join">
      <div className="led center"><h2>{TALE_ENDINGS[chosen].name}</h2><p>{TALE_ENDINGS[chosen].means}</p></div>
      <button type="button" className="go hot whole" data-testid="really" onClick={() => { begin(chosen); }}>Yes. {TALE_ENDINGS[chosen].name}</button>
      <button type="button" className="go dim whole" data-testid="wait" onClick={() => { setSure(false); setTold(false); choose(null); }}>No, wait</button>
    </div>
  );
  return (
    <div className="join">
      <div className="ways">
        {WAYS.map((end) => {
          const { name, means } = TALE_ENDINGS[end], shut = shutBecause(state, end);
          return <button type="button" key={end} className={`option way ${end === chosen ? 'on' : ''} ${shut === null ? '' : 'shut'}`} aria-pressed={end === chosen} disabled={shut !== null} data-testid={`way-${end}`} onClick={() => { choose(end); }}><b>{name}</b><span>{means}</span><small className={shut === null ? 'amber' : 'red'}>{shut === null ? asks(state, end) : `Shut. ${shut}.`}</small></button>;
        })}
      </div>
      <button type="button" className="go whole" data-testid="decide" disabled={chosen === null} onClick={() => { setSure(true); }}>{chosen === null ? 'Choose how it ends' : TALE_ENDINGS[chosen].name}</button>
      <button type="button" className="go dim whole" data-testid="not-yet" onClick={() => { session.open('rock'); }}>Not yet<small>Nobody counts the days now. We can build first</small></button>
    </div>
  );
}

/** What has been played and heard is not played again, whoever comes back here, and however. */
export function Gate({ session }: { readonly session: Session }): ReactElement {
  const { state } = session, { AT_THE_GATE, WHAT_THEY_THINK, THE_CHOICE } = taleWords(), [heard, setHeard] = useState(false);
  if (!state.harbour.played) return <Told key="gate" session={session} steps={[AT_THE_GATE]} done={() => { session.send({ type: 'playEvidence' }); }} />;
  if (session.hasRead) return <Choice session={session} />;
  if (!heard) return <Evidence session={session} done={() => { setHeard(true); }} />;
  return <Told key="think" session={session} steps={[...WHAT_THEY_THINK, THE_CHOICE[shutBecause(state, 'choice') === null ? 'both' : 'force']]} done={() => { session.read(); }} />;
}
/** What everybody says when it is over, the last call, and then the last word of all. The picture behind it is all of Concord. The first tap on the last button stays to be seen until the next screen is there, and any after it do nothing. */
export function Afterwards({ session }: { readonly session: Session }): ReactElement | null {
  const { end, phase } = session.state.harbour, over = phase === 'over';
  if (end === null) return null;
  const { after, lastCall, last } = taleWords().TALE_ENDINGS[end], steps = [...after, lastCall], all = mine(session, steps).length;
  if (session.told.steps < all) return <Told session={session} steps={steps} from={session.told} on={(heard, pages) => { session.toldOn(heard, pages); }} done={() => { session.toldOn(all); }} />;
  return <div className="join"><div className="led center" role="status" data-testid="last"><h2>{last}</h2></div><button type="button" className={`go whole ${over ? 'pressed' : ''}`} data-testid="close-story" autoFocus aria-disabled={over} onClick={() => { session.send({ type: 'closeStory' }); }}>{end === 'choice' ? 'Leave the light on' : 'Put out the light'}</button></div>;
}
/** The way back to it, for whoever wanted to build first. */
export const GateButton = ({ session }: { readonly session: Session }): ReactElement => <button type="button" className="go down" data-testid="gate" onClick={() => { session.open('dock'); }}>Back to the gate<small>Choose how this ends</small></button>;
