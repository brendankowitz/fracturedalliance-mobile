/** Naming who did it, before the last contract, and what there is to see and say after it. */
import { useState, type ReactElement } from 'react';
import { urlOf } from '@render/pictures';
import { ACCUSATIONS, OPENING, SAY_NOTHING } from '../../story/accusation';
import { CONTRACT_STORY } from '../../story/contracts';
import { ENDINGS } from '../../story/endings';
import { EVIDENCE, PLATES, type Plate } from '../../story/plates';
import { TRUTHS } from '../../story/truths';
import type { Speaker, TruthId } from '../../story/types';
import type { Game } from '../Game';
import { ANVIL, called, LONGEST, rockName } from '../rockName';
import { oddThings } from '../story/clues';
import { SPEAKERS } from '../story';
import { Badge, RIVAL } from './Calling';
import { Deck, Tabs } from './Deck';
import { Pages, talks } from './Pages';
import { Portrait } from './Portrait';
import { useSure } from './useSure';
import './ending.css';

const SHELVES = { name: 'Names', plates: 'Plates', heard: 'Odd things' } as const;
const SUSPECTS = TRUTHS.map(({ id }) => id);
const FACE: Readonly<Partial<Record<TruthId, Speaker>>> = { engineer: 'marlow', clerk: 'vex', seller: 'odo', vote: 'elder' };
function Face({ of }: { readonly of: TruthId }): ReactElement {
  const who = FACE[of], rival = who === undefined ? undefined : RIVAL[who];
  return rival !== undefined ? <Portrait who={rival} close /> : who !== undefined ? <Badge /> : <img src={urlOf(of === 'family' ? 'map-concord' : 'map-helion')} alt="" />;
}

function Table({ game }: { readonly game: Game }): ReactElement {
  const { truth, heard } = game.profile, plates: readonly Plate[] = [PLATES[1], PLATES[2], PLATES[3], PLATES[4], EVIDENCE[truth][5], EVIDENCE[truth][6]], clears = [...EVIDENCE[truth][5].clears, ...EVIDENCE[truth][6].clears];
  const [shelf, setShelf] = useState<keyof typeof SHELVES>('plates'), [open, setOpen] = useState(4), [who, setWho] = useState<TruthId | null>(null), { asked, ask, forget } = useSure<TruthId>(), plate = plates[open], odd = oddThings(heard);
  return (
    <div className="metal sheet table">
      <div className="led center"><h2>Who broke Concord?</h2><p>{who === null || shelf !== 'name' ? 'Think how they talk, and not who looks bad.' : ACCUSATIONS[who].likely}</p></div>
      <Tabs names={SHELVES} open={shelf} choose={(to) => { forget(); setShelf(to); }} />
      <div className="tabled" key={shelf}>
        {shelf === 'plates' ? <>
          <div className="slots" role="group" aria-label="Plates">{plates.map((_, n) => <button type="button" key={n} className={n === open ? 'on' : ''} aria-pressed={n === open} aria-label={`Plate ${n + 1}`} onClick={() => { setOpen(n); }}>{n + 1}</button>)}</div>
          {plate !== undefined && <article className="plate"><h2>{plate.title}</h2>{plate.lines.map((line) => <p key={line}>{line}</p>)}<p className="faint">{plate.after}</p></article>}
        </> : shelf === 'heard' ? <>
          <p className="aside">{odd.length === 0 ? 'The crew kept a list of odd things people said on the radio. It is empty. They were busy.' : 'The crew wrote down whatever sounded odd on the radio.'}</p>
          {odd.map(({ id, who: from, lines }) => <div className="led quote" key={id}><b className="blue">{SPEAKERS[from].name}</b>{lines.map((line) => <p key={line}>{line}</p>)}</div>)}
        </> : SUSPECTS.map((id) => {
          const cleared = clears.find(({ suspect }) => suspect === id);
          return <button type="button" key={id} className={`option suspect ${cleared === undefined ? '' : 'cleared'} ${id === who ? 'on' : ''}`} aria-pressed={id === who} data-testid={`name-${id}`} onClick={() => { forget(); setWho(id); }}><Face of={id} /><span><b>{ACCUSATIONS[id].name}</b>{cleared?.because}</span></button>;
        })}
      </div>
      {shelf !== 'name' ? <button type="button" className="go whole" data-testid="to-names" onClick={() => { setShelf('name'); }}>I am ready to say a name</button> : (
        <button type="button" className={`go whole ${asked === null ? '' : 'hot'}`} data-testid="accuse" disabled={who === null} onClick={() => { if (who !== null) ask(who, () => { game.accuse(who); }); }}>{who === null ? 'Tap a name' : asked === null ? 'Say it' : 'Really say it?'}</button>
      )}
      <button type="button" className="go dim whole" data-testid="say-nothing" onClick={() => { game.accuse('nobody'); }}>{SAY_NOTHING.name}<small>{SAY_NOTHING.likely}</small></button>
    </div>
  );
}

export function NameScreen({ game }: { readonly game: Game }): ReactElement {
  const { named, truth } = game.profile, [seated, sit] = useState(false), right = named === truth, reveal = TRUTHS.find(({ id }) => id === truth)?.reveal ?? [];
  const said = named === null ? OPENING : named === 'nobody' ? SAY_NOTHING.talk : right ? [...ACCUSATIONS[named].right, ...reveal] : ACCUSATIONS[named].wrong;
  if (named === null && seated) return <div className="over solid"><Table game={game} /></div>;
  return (
    <div className="over solid" data-testid={named === null ? 'opening' : 'answered'}>
      <div className="metal sheet">
        <div className="led center"><h2 className={named === null || named === 'nobody' ? '' : right ? 'green' : 'red'}>{named === null ? 'Six plates, one table' : named === 'nobody' ? 'Nothing said' : right ? 'You are right' : 'You are wrong'}</h2></div>
        <Pages key={named} pages={talks(said)} then={named === null ? { name: 'Sit down', go: () => { sit(true); } } : { name: 'On to Tribunal', go: () => { game.play(); } }} />
      </div>
    </div>
  );
}

/** The picture is on the canvas. What is said goes under it, and the last page stays. */
export function FinaleScreen({ game }: { readonly game: Game }): ReactElement | null {
  const { ending, endings, truth } = game.profile, [closed, close] = useState(false), [name, setName] = useState(rockName.is);
  if (ending === null) return null;
  const { after, won = CONTRACT_STORY['7'].won, lastCall, last, next, name: title } = ENDINGS[ending], known = TRUTHS.find(({ id }) => id === truth), go = (): void => { game.callRock(ending === 'ram' ? name : rockName.is); game.offerCharter(); };
  return (
    <Deck game={game} label={title}>
      {!closed ? <div className="finale"><Pages pages={talks([...after, won, lastCall])} then={{ name: 'Put out the light', go: () => { close(true); } }} /></div> : (
        <div className="finale" data-testid="the-end">
          <div className="led center last"><h2>{last}</h2><p>{known?.claim}</p><p className="green">{endings.length} of {TRUTHS.length * Object.keys(ENDINGS).length} endings seen</p></div>
          {ending === 'ram' ? <label className="led naming"><span>Helion has found you another rock. What is it called?</span><input value={name} maxLength={LONGEST} placeholder={ANVIL} autoComplete="off" spellCheck={false} onChange={(event) => { setName(event.target.value); }} /></label> : <p className="aside">The belt will remember. {called(next.note)}</p>}
          <button type="button" className="go whole" data-testid="new-charter" onClick={go}>A new charter</button>
          <button type="button" className="go dim whole" onClick={() => { game.title(); }}>Title</button>
        </div>
      )}
    </Deck>
  );
}
