/** The fork in the road: two contracts, and only one of them for this charter. */
import { useState, type ReactElement } from 'react';
import type { Kind } from '@game/content';
import { CONTRACTS, type ContractId, type NavView } from '@game/contracts';
import { goalLine } from '@game/goal';
import { choicesOf, conditionOf } from '@progress/profile';
import { urlOf } from '@render/pictures';
import { CONTRACT_STORY, FORKS } from '../../story/contracts';
import type { Game } from '../Game';
import { CONDITIONS, NEW_THINGS } from '../names';
import { SPEAKERS } from '../story';
import { Deck } from './Deck';

/** What this contract has that none of those already won had. */
function newIn(id: ContractId, path: readonly ContractId[]): readonly (NavView | Kind)[] {
  const has = (contract: ContractId): readonly (NavView | Kind)[] => [...CONTRACTS[contract].views, ...CONTRACTS[contract].buildings];
  const known = new Set(path.flatMap(has));
  return has(id).filter((thing) => !known.has(thing));
}

export function ChoiceScreen({ game }: { readonly game: Game }): ReactElement {
  const { profile } = game, choices = choicesOf(profile), [chosen, setChosen] = useState<ContractId | null>(null);
  const fork = Object.values(FORKS).find(({ paths }) => paths.every(({ to }) => choices.includes(to)));
  return (
    <Deck game={game} label="Choose the next contract">
      {fork !== undefined && <div className="led speech"><p className="amber">{SPEAKERS[fork.talk.who].name}</p>{fork.talk.lines.map((line) => <p key={line}>{line}</p>)}</div>}
      <div className="routes">
        {choices.map((id) => {
          const sky = conditionOf({ ...profile, contract: id }), things = newIn(id, profile.path), { goal, deadline } = CONTRACTS[id];
          return (
            <button type="button" key={id} className={`option route ${id === chosen ? 'on' : ''}`} aria-pressed={id === chosen} onClick={() => { setChosen(id); }}>
              <b>{CONTRACTS[id].name}</b>
              <span className="new">{things.map((thing) => { const it = NEW_THINGS[thing]; return it === undefined ? null : <span key={thing}><img src={urlOf(it.art)} alt="" />{it.name}</span>; })}</span>
              {/* Marlow names the contract first. Its name is already above. */}
              <span>{fork?.paths.find(({ to }) => to === id)?.line.replace(`${CONTRACTS[id].name}. `, '')}</span>
              <span className="green">{goalLine(goal)} by day {deadline}.</span>
              <i>{CONTRACT_STORY[id].brief[1]}</i>
              {sky !== null && <em>{CONDITIONS[sky].name}. {CONDITIONS[sky].line}</em>}
            </button>
          );
        })}
      </div>
      <button type="button" className="go whole" data-testid="route" disabled={chosen === null} onClick={() => { if (chosen !== null) game.choose(chosen); }}>{chosen === null ? 'Choose one. The other will not wait' : `Take ${CONTRACTS[chosen].name}`}</button>
    </Deck>
  );
}
