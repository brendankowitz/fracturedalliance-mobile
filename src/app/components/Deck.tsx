/** What the screens around a contract are made of: a picture above, a panel below, and things to choose between. */
import { useLayoutEffect, useRef, type ReactElement, type ReactNode } from 'react';
import type { ContractId } from '@game/contracts';
import { urlOf } from '@render/pictures';
import { CAPTAINS, type CaptainId } from '../../story/captains';
import type { Game } from '../Game';
import { FLAWS_HERE, HARMLESS, MATTERS_FROM, type Card } from '../names';
import './deck.css';

/** A picture that takes whatever room the panel under it leaves. Without one the rock itself is seen. */
export function Deck({ game, label, hero, children }: { readonly game: Game; readonly label: string; readonly hero?: ReactNode; readonly children: ReactNode }): ReactElement {
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const fit = (): void => { game.leave(0, panel.current?.offsetHeight ?? 0); }, watcher = new ResizeObserver(fit);
    if (panel.current !== null) watcher.observe(panel.current);
    fit();
    return () => { watcher.disconnect(); game.leave(0, 0); };
  }, [game]);
  return (
    <section className={`deck ${hero === undefined ? '' : 'solid'}`} aria-label={label}>
      <div className="hero">{hero}</div>
      <div ref={panel} className="metal bottom">{children}</div>
    </section>
  );
}

/** One thing to choose, with what it gives in one colour and what it takes in another. */
export function Option({ card, on, choose, children }: { readonly card: Card; readonly on: boolean; readonly choose: () => void; readonly children?: ReactNode }): ReactElement {
  return (
    <button type="button" className={`option ${on ? 'on' : ''}`} aria-pressed={on} onClick={choose}>
      <img src={urlOf(card.art)} alt="" />
      <span><b>{card.name}</b>{card.gain}{card.price !== undefined && <i>{card.price}</i>}{children}</span>
    </button>
  );
}

/** What is wrong with a captain, in red only where it matters. In the open belt some flaws mean something else. */
export function Flaw({ captain, quick = false, contract = '1' }: { readonly captain: CaptainId; readonly quick?: boolean; readonly contract?: ContractId }): ReactElement {
  const { flaw } = CAPTAINS[captain], from = MATTERS_FROM[captain] ?? 1, now = quick ? FLAWS_HERE[captain] !== HARMLESS : Number.parseInt(contract) >= from;
  return <span className={now ? 'red' : 'faint'}>{quick ? FLAWS_HERE[captain] ?? flaw : now ? flaw : `From contract ${from}: ${flaw}`}</span>;
}

/** A row of buttons of which one is down. */
export function Tabs<Id extends string>({ names, open, choose }: { readonly names: Readonly<Partial<Record<Id, string>>>; readonly open: Id; readonly choose: (id: Id) => void }): ReactElement {
  return (
    <div className="tabs" role="group">
      {(Object.keys(names) as Id[]).map((id) => <button type="button" key={id} aria-pressed={id === open} onClick={() => { choose(id); }}>{names[id]}</button>)}
    </div>
  );
}
