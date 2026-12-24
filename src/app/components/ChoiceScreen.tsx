/** The choice between two contracts. Only the plainest one is here: no two that can be chosen between are built yet. */
import type { ReactElement } from 'react';
import { CONTRACTS } from '@game/contracts';
import { goalLine } from '@game/goal';
import { choicesOf } from '@progress/profile';
import type { Game } from '../Game';

export function ChoiceScreen({ game }: { readonly game: Game }): ReactElement {
  return (
    <div className="over solid">
      <div className="metal sheet">
        <div className="led center"><h2>Choose the next contract</h2></div>
        {choicesOf(game.profile).map((id) => (
          <button type="button" key={id} className="go whole" onClick={() => { game.choose(id); }}>{CONTRACTS[id].name}<small>{goalLine(CONTRACTS[id].goal)}</small></button>
        ))}
      </div>
    </div>
  );
}
