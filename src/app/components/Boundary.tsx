import { Component, useState, type ReactElement, type ReactNode } from 'react';
import { startAfresh, startedAfresh, worksAgain } from '../afresh';
import { useSure } from './useSure';

/** The last resort. A bad release is likelier than a bad save, so clearing is offered only once the newest release has broken too. It asks twice, because it cannot be undone. */
function Broken({ clear }: { readonly clear: () => void }): ReactElement {
  const { asked, ask } = useSure<'clear'>(), sure = asked !== null, [tried] = useState(startedAfresh), [going, setGoing] = useState(false);
  return (
    <main className="fa">
      <div className="over solid" role="alert"><div className="metal sheet">
        <div className="led center"><h2 className="red">Something broke</h2><p>{tried ? 'The newest version broke too.' : 'Try again while you have a connection. That fetches the newest version, and the game picks up from your last save.'}</p></div>
        <button type="button" className="go whole" disabled={going} onClick={() => { setGoing(true); startAfresh(true); }}>{going ? 'One moment' : 'Try again'}</button>
        {tried && <p className="aside">The save itself may be damaged. Clearing it starts a new game, without your plates, best days and licences.</p>}
        {tried && <button type="button" className={`go whole ${sure ? 'hot' : 'dim'}`} onClick={() => { ask('clear', () => { clear(); location.reload(); }); }}>{sure ? 'Really lose everything?' : 'Clear the save'}</button>}
      </div></div>
    </main>
  );
}

/** What breaks because of a bad save or a bad release breaks sooner than this. */
const WORKS_MS = 60_000;
interface Props { readonly children: ReactNode; readonly broke: () => void; readonly clear: () => void }
/** Catches whatever goes wrong while drawing the interface, which would otherwise leave the page blank. */
export class Boundary extends Component<Props, { readonly broken: boolean }> {
  override state = { broken: false };
  #works = 0;
  override componentDidMount(): void { this.#works = window.setTimeout(worksAgain, WORKS_MS); }
  override componentWillUnmount(): void { clearTimeout(this.#works); }
  static getDerivedStateFromError(): { broken: boolean } { return { broken: true }; }
  override componentDidCatch(): void { clearTimeout(this.#works); this.props.broke(); }
  override render(): ReactNode { return this.state.broken ? <Broken clear={this.props.clear} /> : this.props.children; }
}
