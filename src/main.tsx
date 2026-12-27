import '@fontsource/chakra-petch/latin-600.css';
import '@fontsource/chakra-petch/latin-700.css';
import { createRoot } from 'react-dom/client';
import { onward, storeFor } from '@progress/address';
import type { ProfileStore } from '@progress/profile';
import { App } from './app/App';
import { Boundary } from './app/components/Boundary';
import { freshSeed, Game } from './app/Game';
import { offline } from './app/offline';
import './app/app.css';

const root = document.getElementById('root');
if (root === null) throw new Error('The page has no #root');
// Only for whoever knows the address: a trial that is no part of the game, and keeps nothing.
const trial = new URLSearchParams(window.location.search).get('join');
if (trial !== null) void import('./app/join/place').then(({ trialStore }) => trialStore(trial)).then((store) => { begin(root, store); });
else begin(root, storeFor(location.search, freshSeed()));

function begin(host: HTMLElement, store: ProfileStore): void {
  const game = new Game(store), stays = onward(location.search);
  if (stays !== null) history.replaceState(null, '', stays);
  // Everything a phone needs to start without a net is fetched once the title is up. `vite dev` has no worker.
  if (import.meta.env.PROD) {
    const quiet = game.watch(() => { if (game.screen === 'title') { quiet(); void offline.start(); } });
  }
  if (trial !== null) { const quiet = game.watch(() => { if (game.screen === 'title') { quiet(); game.play(); } }); }
  // And one flight by itself, before there is a story that leads to it.
  if (new URLSearchParams(window.location.search).has('rescue')) void import('./app/story/tale/rescue').then(({ tryRescue }) => { tryRescue(game); }).catch((error: unknown) => { console.error(error); });
  createRoot(host).render(<Boundary broke={() => { game.broke(); }} clear={() => { game.clear(); }}><App game={game} /></Boundary>);
}
