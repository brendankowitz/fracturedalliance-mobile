import { Component, type ReactElement, type ReactNode } from 'react';
import { useSure } from './useSure';

/** The last resort. Clearing asks twice, because it cannot be undone. */
function Broken({ clear }: { readonly clear: () => void }): ReactElement {
  const { asked, ask } = useSure<'clear'>(), sure = asked !== null;
  return (
    <main className="fa">
      <div className="over solid" role="alert"><div className="metal sheet">
        <div className="led center"><h2 className="red">Something broke</h2><p>Try again first. The game picks up from your last save.</p></div>
        <button type="button" className="go whole" onClick={() => { location.reload(); }}>Try again</button>
        <p className="aside">If that keeps failing, the save itself may be damaged. Clearing it starts a new game, without your plates, best days and licences.</p>
        <button type="button" className={`go whole ${sure ? 'hot' : 'dim'}`} onClick={() => { ask('clear', () => { clear(); location.reload(); }); }}>{sure ? 'Really lose everything?' : 'Clear the save'}</button>
      </div></div>
    </main>
  );
}

interface Props { readonly children: ReactNode; readonly broke: () => void; readonly clear: () => void }
/** Catches whatever goes wrong while drawing the interface, which would otherwise leave the page blank. */
export class Boundary extends Component<Props, { readonly broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError(): { broken: boolean } { return { broken: true }; }
  override componentDidCatch(): void { this.props.broke(); }
  override render(): ReactNode { return this.state.broken ? <Broken clear={this.props.clear} /> : this.props.children; }
}
