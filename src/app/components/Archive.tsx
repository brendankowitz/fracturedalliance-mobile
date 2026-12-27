/** Everything found so far, in every charter. What has not been found is only counted, and never named. */
import { useState, type ReactElement } from 'react';
import { CONTRACTS, contractsOf, type ContractId } from '@game/contracts';
import { SEEN } from '@game/finds';
import { FURNACE_PAYS, type Tale } from '@game/tale';
import { ENDS, hasSeen, wasOpen, type Profile } from '@progress/profile';
import { urlOf } from '@render/pictures';
import { ENDINGS, type EndingId } from '../../story/endings';
import { FINDS } from '../../story/finds';
import type { Plate } from '../../story/plates';
import { TRUTHS } from '../../story/truths';
import type { Game } from '../Game';
import { plateOf } from '../story';
import { taleWords } from '../story/told';
import { Deck, Tabs } from './Deck';
import { LastPicture } from './LastPicture';

const SHELVES = { plates: 'Plates', endings: 'Endings', finds: 'Finds' } as const;
/** In the new story. Whoever has never been in the old one has nothing from it. */
const NOW = { evidence: 'Evidence', endings: 'Endings', finds: 'Finds', before: 'Old talk' } as const;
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

/** The new story calls them something that nobody has to ask about. */
function Plates({ game, called = 'Plate' }: { readonly game: Game; readonly called?: string }): ReactElement {
  const found = platesFound(game), [open, setOpen] = useState(0), shown = found[Math.min(open, found.length - 1)];
  return (
    <>
      <div className="slots" role="group" aria-label="Plates">
        {found.map(({ key, number }, n) => <button type="button" key={key} className={n === open ? 'on' : ''} aria-pressed={n === open} aria-label={`${called} ${number}`} onClick={() => { setOpen(n); }}>{number}</button>)}
        {Array.from({ length: 7 }, (_, n) => n + 1).filter((number) => !found.some((plate) => plate.number === number)).map((number) => <span key={number} aria-hidden="true">?</span>)}
      </div>
      {shown === undefined ? <p className="aside">Every contract you win turns up a piece of a very old recorder. You have none yet.</p> : (
        <article className="plate"><h2>{shown.plate.title.replace('Plate', called)}</h2>{shown.plate.lines.map((line) => <p key={line}>{line}</p>)}<p className="faint">{shown.plate.after}</p></article>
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
      <p className="aside">{endings.length} of {TRUTHS.length * EVERY_ENDING.length}.{game.profile.tale === null && ' No truth comes twice until all six are known.'}</p>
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

/** The recordings of this charter. One that was burned leaves its place empty for good. */
function Evidence({ profile, tale }: { readonly profile: Profile; readonly tale: Tale }): ReactElement {
  const { RECORDINGS, written } = taleWords(), burned = (n: number): boolean => tale.burned.some((each) => each === n), kept = (n: number): boolean => tale.kept.some((each) => each === n) || (n >= 5 && profile.path.some((id) => contractsOf(tale)[id].plate === n));
  const have = ([1, 2, 3, 4, 5, 6, 7] as const).flatMap((n) => { const plate = RECORDINGS[n]; return kept(n) || burned(n) ? [{ n, plate }] : []; });
  const [open, setOpen] = useState<number | null>((have.filter(({ n }) => !burned(n)).at(-1) ?? have[0])?.n ?? null), shown = have.find(({ n }) => n === open), count = have.filter(({ n }) => !burned(n)).length;
  return (
    <>
      <div className="slots" role="group" aria-label="Recordings">
        {([1, 2, 3, 4, 5, 6, 7] as const).map((n) => (have.some((each) => each.n === n)
          ? <button type="button" key={n} className={`${n === open ? 'on' : ''} ${burned(n) ? 'burned' : ''}`} aria-pressed={n === open} aria-label={`Recording ${n}${burned(n) ? ', burned' : ''}`} onClick={() => { setOpen(n); }}>{n}</button>
          : <span key={n} aria-hidden="true">?</span>))}
      </div>
      {shown === undefined ? <p className="aside">Every contract you win turns up a piece of a very old recorder. You have none yet.</p>
        : burned(shown.n) ? <article className="plate ash"><h2>{shown.plate.title}</h2><p>Burned. Helion paid {FURNACE_PAYS} credits for it, and nobody will ever hear it again.</p></article>
          : <article className="plate"><h2>{shown.plate.title}</h2>{written(shown.plate).map((line) => <p key={line}>{line}</p>)}<p className="faint">{shown.plate.after}</p></article>}
      {have.length > 0 && <p className="aside">{count === 0 ? 'You have no evidence of what happened that night.' : `You have ${count === 1 ? 'one recording' : `${count} recordings`} to show as evidence.`}</p>}
    </>
  );
}

const hasOldTalk = ({ plates, truthsSeen, endings }: Profile): boolean => plates.length + truthsSeen.length + endings.length > 0;
/** What charters of the old story found out. It was a different answer every time. */
function OldTalk({ game }: { readonly game: Game }): ReactElement {
  const [part, setPart] = useState<'plates' | 'endings'>('plates');
  return (
    <>
      <p className="aside"><b>What people used to say.</b> It is from your charters before this one, and they cannot all have been right.</p>
      <Tabs names={{ plates: 'Recordings', endings: 'Endings' }} open={part} choose={setPart} />
      {part === 'plates' ? <Plates game={game} called="Recording" /> : <Endings game={game} />}
    </>
  );
}

/** The shelves of a story, with one of them open. */
function Shelves<Id extends string>({ names, first, show }: { readonly names: Readonly<Partial<Record<Id, string>>>; readonly first: Id; readonly show: (id: Id) => ReactElement }): ReactElement {
  const [shelf, setShelf] = useState(first);
  return <><Tabs names={names} open={shelf} choose={setShelf} /><div className="shelf" key={shelf}>{show(shelf)}</div></>;
}

/** Both ends of the new story. Nobody hears of them here before having got to one, nor what the other is. */
function Ends({ profile }: { readonly profile: Profile }): ReactElement {
  const { AFTER, ANOTHER_WAY, SOMETHING_ELSE, TALE_ENDINGS } = taleWords();
  return (
    <>
      {ENDS.map((end) => (hasSeen(profile, end)
        ? <article className="led about ended" key={end}><LastPicture end={end} /><div><h2>{AFTER[end].name}</h2><p>{AFTER[end].said}</p><p className="faint">{TALE_ENDINGS[end].last}</p></div></article>
        : <article className="led about" key={end}><h2 className="faint">Not seen yet</h2><p>{wasOpen(profile, end) ? SOMETHING_ELSE : ANOTHER_WAY}</p></article>))}
    </>
  );
}
/** Only the shelves with something on them. */
function shelvesOf(profile: Profile): Readonly<Partial<typeof NOW>> {
  const { evidence, endings, finds, before } = NOW;
  return { evidence, ...(ENDS.some((end) => hasSeen(profile, end)) ? { endings } : {}), finds, ...(hasOldTalk(profile) ? { before } : {}) };
}

export function ArchiveScreen({ game }: { readonly game: Game }): ReactElement {
  const { profile } = game, { tale } = profile;
  return (
    <Deck game={game} label="Archive">
      <div className="led center"><h2>The archive</h2></div>
      {tale === null ? <Shelves<keyof typeof SHELVES> names={SHELVES} first="plates" show={(shelf) => (shelf === 'plates' ? <Plates game={game} /> : shelf === 'endings' ? <Endings game={game} /> : <Finds game={game} />)} />
        : <Shelves<keyof typeof NOW> names={shelvesOf(profile)} first="evidence" show={(shelf) => (shelf === 'evidence' ? <Evidence profile={profile} tale={tale} /> : shelf === 'endings' ? <Ends profile={profile} /> : shelf === 'finds' ? <Finds game={game} /> : <OldTalk game={game} />)} />}
      <button type="button" className="go whole" onClick={() => { game.title(); }}>Back</button>
    </Deck>
  );
}
