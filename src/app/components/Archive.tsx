/** Everything found so far, in every charter. What has not been found is only counted, and never named. */
import { useState, type ReactElement } from 'react';
import { CONTRACTS, type ContractId } from '@game/contracts';
import { SEEN } from '@game/finds';
import { urlOf } from '@render/pictures';
import { ENDINGS, type EndingId } from '../../story/endings';
import { FINDS } from '../../story/finds';
import type { Plate } from '../../story/plates';
import { TRUTHS } from '../../story/truths';
import type { Game } from '../Game';
import { plateOf } from '../story';
import { Deck, Tabs } from './Deck';

const SHELVES = { plates: 'Plates', endings: 'Endings', finds: 'Finds' } as const;
type Shelf = keyof typeof SHELVES;
const EVERY_ENDING = Object.keys(ENDINGS) as EndingId[];

/** The plates from 5 on read differently in each truth, so each truth that is known has its own. */
function platesFound({ profile }: Game): readonly { readonly key: string; readonly number: number; readonly plate: Plate }[] {
  // Plates are of the old story, whichever is being played.
  const contracts = Object.keys(CONTRACTS) as ContractId[];
  return [...profile.plates].sort((a, b) => a - b).flatMap((number) => {
    const contract = contracts.find((id) => CONTRACTS[id].plate === number);
    if (contract === undefined) return [];
    if (number < 5) return [{ key: String(number), number, plate: plateOf(contract, profile.truth) }];
    const now = profile.tale === null && profile.path.some((id) => CONTRACTS[id].plate === number) ? [profile.truth] : [];
    return [...new Set([...profile.truthsSeen, ...now])].map((truth) => ({ key: `${number} ${truth}`, number, plate: plateOf(contract, truth) }));
  });
}

function Plates({ game }: { readonly game: Game }): ReactElement {
  const found = platesFound(game), [open, setOpen] = useState(0), shown = found[Math.min(open, found.length - 1)];
  return (
    <>
      <div className="slots" role="group" aria-label="Plates">
        {found.map(({ key, number }, n) => <button type="button" key={key} className={n === open ? 'on' : ''} aria-pressed={n === open} aria-label={`Plate ${number}`} onClick={() => { setOpen(n); }}>{number}</button>)}
        {Array.from({ length: 7 }, (_, n) => n + 1).filter((number) => !found.some((plate) => plate.number === number)).map((number) => <span key={number} aria-hidden="true">?</span>)}
      </div>
      {shown === undefined ? <p className="aside">Every contract you win turns up a piece of a very old recorder. You have none yet.</p> : (
        <article className="plate"><h2>{shown.plate.title}</h2>{shown.plate.lines.map((line) => <p key={line}>{line}</p>)}<p className="faint">{shown.plate.after}</p></article>
      )}
    </>
  );
}

function Endings({ game }: { readonly game: Game }): ReactElement {
  const { endings, truthsSeen } = game.profile;
  return (
    <>
      <table className="endings">
        <thead><tr><th scope="col">What really happened</th>{EVERY_ENDING.map((id) => <th scope="col" key={id}>{ENDINGS[id].name}</th>)}</tr></thead>
        <tbody>
          {TRUTHS.map(({ id, name }) => (
            <tr key={id} className={truthsSeen.includes(id) ? '' : 'unknown'}>
              <th scope="row">{truthsSeen.includes(id) ? name : 'Not known yet'}</th>
              {EVERY_ENDING.map((ending) => { const seen = endings.some((e) => e.truth === id && e.ending === ending); return <td key={ending}><span className={seen ? 'lit' : ''} role="img" aria-label={seen ? 'Seen' : 'Not seen'} /></td>; })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="aside">{endings.length} of {TRUTHS.length * EVERY_ENDING.length}. No truth comes twice until all six are known.</p>
    </>
  );
}

function Finds({ game }: { readonly game: Game }): ReactElement {
  const seen = FINDS.filter(({ id }) => game.profile.unlocks.includes(SEEN + id)), [open, setOpen] = useState<string | null>(null), shown = seen.find(({ id }) => id === open);
  return (
    <>
      <p className="aside">{seen.length} of {FINDS.length} strange things found. {seen.length === 0 ? 'The crew are keeping a list, and it is empty.' : 'The open belt has more.'}</p>
      {shown !== undefined && <article className="led about"><h2>{shown.title}</h2>{shown.lines.map((line) => <p key={line}>{line}</p>)}</article>}
      <div className="finds">
        {seen.map(({ id, title, art }) => <button type="button" key={id} className={id === open ? 'on' : ''} aria-pressed={id === open} onClick={() => { setOpen(id === open ? null : id); }}><img src={urlOf(art)} alt="" loading="lazy" />{title}</button>)}
      </div>
    </>
  );
}

export function ArchiveScreen({ game }: { readonly game: Game }): ReactElement {
  const [shelf, setShelf] = useState<Shelf>('plates');
  return (
    <Deck game={game} label="Archive">
      <div className="led center"><h2>The archive</h2></div>
      <Tabs names={SHELVES} open={shelf} choose={setShelf} />
      <div className="shelf" key={shelf}>{shelf === 'plates' ? <Plates game={game} /> : shelf === 'endings' ? <Endings game={game} /> : <Finds game={game} />}</div>
      <button type="button" className="go whole" onClick={() => { game.title(); }}>Back</button>
    </Deck>
  );
}
