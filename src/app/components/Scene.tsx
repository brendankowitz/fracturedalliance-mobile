import type { ReactElement } from 'react';
import type { Game } from '../Game';
import { SHOWS } from '../scenes';
import './scene.css';

/** What lies over a short scene of the story: a few words, and a way past it from the first moment. */
export function SceneOver({ game }: { readonly game: Game }): ReactElement | null {
  const { showing } = game;
  if (showing === null) return null;
  const { id, said } = showing;
  return (
    <div className="flight told" data-testid="scene" data-scene={id}>
      <div className="told-picture" role="img" aria-label={SHOWS[id]} />
      <p className="told-words" role="status">{said !== '' && <span key={said}>{said}</span>}</p>
      <div className="spacer" />
      <button type="button" className="go dim" data-testid="skip" onClick={() => { game.skip(); }}>Skip</button>
    </div>
  );
}
