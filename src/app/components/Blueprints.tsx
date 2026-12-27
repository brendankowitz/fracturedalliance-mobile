/** What may be chosen between contracts, and between haulers in the open belt. */
import { useState, type ReactElement } from 'react';
import type { BlueprintId } from '@game/rules';
import { blueprintsFor, type Friend } from '@progress/profile';
import type { Game } from '../Game';
import { blueprintOf, giftCard } from '../names';
import type { Session } from '../Session';
import { Deck, Option, Tabs } from './Deck';

const FRIENDS: Readonly<Record<Friend, string>> = { hollum: 'Uncle Odo', grund: 'The Elder' };

export function BlueprintScreen({ game }: { readonly game: Game }): ReactElement {
  const { picks, tale } = game.profile, three = blueprintsFor(game.profile), [chosen, setChosen] = useState<BlueprintId | null>(null), [friend, setFriend] = useState<Friend>('hollum');
  return (
    <Deck game={game} label="Choose a blueprint">
      <div className="led"><h2>Keep one blueprint</h2><p>{picks > 1 ? 'It lasts this whole charter. Then choose one more.' : 'It lasts for the rest of this charter.'}</p></div>
      {three.map((id) => <Option key={id} card={blueprintOf(id, tale)} on={id === chosen} choose={() => { setChosen(id); }} />)}
      {chosen === 'friends' && <Tabs names={tale === null ? FRIENDS : { ...FRIENDS, hollum: 'The harbour' }} open={friend} choose={setFriend} />}
      <button type="button" className="go whole" data-testid="keep" disabled={chosen === null} onClick={() => { if (chosen !== null) { game.pick(chosen, chosen === 'friends' ? friend : null); setChosen(null); } }}>
        {chosen === null ? 'Choose one' : `Keep ${blueprintOf(chosen, tale).name}`}
      </button>
    </Deck>
  );
}

/** Lies over the open belt, whose clock waits for it. */
export function GiftSheet({ session }: { readonly session: Session }): ReactElement {
  const { state } = session, { gifts, hauler } = state.quick, [chosen, setChosen] = useState<number | null>(null), gift = gifts[chosen ?? -1], card = gift === undefined ? undefined : giftCard(state, gift);
  return (
    <div className="over" role="dialog" aria-modal="true" aria-label="Choose a gift">
      <div className="metal sheet call">
        <div className="led center"><h2>Two haulers on</h2><p>Helion sends a present. Hauler {hauler} will want more.</p></div>
        {gifts.map((one, n) => { const each = giftCard(state, one); return <Option key={each.name} card={each} on={n === chosen} choose={() => { setChosen(n); }} />; })}
        <button type="button" className="go whole" data-testid="gift" disabled={card === undefined} onClick={() => { if (chosen !== null) session.send({ type: 'gift', choice: chosen }); }}>{card === undefined ? 'Choose one' : `Take ${card.name.charAt(0).toLowerCase()}${card.name.slice(1)}`}</button>
      </div>
    </div>
  );
}
