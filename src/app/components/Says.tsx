/** Somebody in the new story who speaks while a picture is on the screen, and what can be answered. */
import type { ReactElement } from 'react';
import { urlOf } from '@render/pictures';
import type { TaleReply, TaleTalk } from '../../story/tale/types';
import { called } from '../rockName';
import { faceOf, type Chapter } from '../story/who';
import { Emblem } from './glass/Emblem';
import { LOOKS, lookFor } from './glass/looks';
import { Portrait } from './Portrait';
import './calling.css';

export function Says({ talk, at, answer }: { readonly talk: TaleTalk & { readonly replies?: readonly TaleReply[] }; readonly at: Chapter; /** With what they say to it. */ readonly answer: (after: readonly TaleTalk[]) => void }): ReactElement {
  const who = talk.who === 'somebody' ? null : talk.who, face = who === null ? null : faceOf(who, at), look = who === null ? 'somebody' : lookFor({ who, ...(talk.look === undefined ? {} : { look: talk.look }) }, at), { name, badge } = LOOKS[look], replies = talk.replies ?? [];
  return (
    <>
      <div className="led said" role="status" data-testid="says">
        {/* The recordings called `talk.voiced` will play here, one after another, and here only. */}
        {face === null ? <span className="face sign">{badge === undefined ? <Emblem look={look} /> : <img src={urlOf(badge)} alt="" />}</span> : <Portrait who={face} close />}
        <div><b className="blue">{name}</b>{talk.lines.map((line) => <p key={line}>{called(line)}</p>)}{talk.plain !== undefined && <p className="amber">{talk.plain}</p>}</div>
      </div>
      {(replies.length > 0 ? replies : [{ text: 'Go on' }]).map(({ text, after = [] }: TaleReply, n) => <button type="button" className="go whole" key={text} data-testid="answer" autoFocus={n === 0} onClick={() => { answer(after); }}>{text}</button>)}
    </>
  );
}
