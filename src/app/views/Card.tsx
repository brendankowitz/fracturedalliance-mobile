import type { ReactElement } from 'react';
import { urlOf } from '@render/pictures';

/** The picture, the name and a line or two, as in the card of a building. */
export function Card({ look, title, children, actions, tall = false }: { readonly look: string; readonly title: string; readonly children: ReactElement | readonly (ReactElement | null)[]; readonly actions: ReactElement; readonly tall?: boolean }): ReactElement {
  return (
    <section className={`detail ${tall ? 'tall' : ''}`} aria-label={title} data-testid="card">
      <img src={urlOf(look)} alt="" />
      <div className="words"><h2>{title}</h2>{children}</div>
      <div className="actions">{actions}</div>
    </section>
  );
}
