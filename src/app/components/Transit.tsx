import type { ReactElement } from 'react';
import { CONTRACTS } from '@game/contracts';
import { goalLine } from '@game/goal';
import { conditionOf } from '@progress/profile';
import { CONTRACT_STORY } from '../../story/contracts';
import type { Game } from '../Game';
import { CONDITIONS, QUIET } from '../names';
import { Deck } from './Deck';

/** Anvil on its way, and what waits where it lands. */
export function Transit({ game }: { readonly game: Game }): ReactElement {
  const { contract } = game.profile, sky = conditionOf(game.profile), { name, line } = sky === null ? QUIET : CONDITIONS[sky], { goal, deadline } = CONTRACTS[contract];
  return (
    <Deck game={game} label="The next site">
      <div className="led about">
        <p className="amber">Contract {Number.parseInt(contract)}</p><h2>{CONTRACTS[contract].name}</h2>
        <p>{goalLine(goal)} by day {deadline}.</p>
        <p>{CONTRACT_STORY[contract].brief[1]}</p>
      </div>
      <div className="led about"><p className={sky === null ? 'green' : 'amber'}>{name}</p><p>{line}</p></div>
      <button type="button" className="go whole" data-testid="land" onClick={(event) => { event.currentTarget.disabled = true; game.land(); }}>Land</button>
    </Deck>
  );
}
