import '@fontsource/chakra-petch/latin-600.css';
import '@fontsource/chakra-petch/latin-700.css';
import { createRoot } from 'react-dom/client';
import { onward, storeFor } from '@progress/address';
import { App } from './app/App';
import { Boundary } from './app/components/Boundary';
import { freshSeed, Game } from './app/Game';
import { offline } from './app/offline';
import './app/app.css';

const root = document.getElementById('root');
if (root === null) throw new Error('The page has no #root');
// Only for whoever knows the address: a trial that is no part of the game, and keeps nothing.
const trial = new URLSearchParams(window.location.search).get('join');
if (trial !== null) void import('./app/join/JoinTrial').then(({ JoinTrial }) => { createRoot(root).render(<JoinTrial asked={trial} />); });
else begin(root);

function begin(host: HTMLElement): void {
  const game = new Game(storeFor(location.search, freshSeed())), stays = onward(location.search);
  if (stays !== null) history.replaceState(null, '', stays);
  // Everything a phone needs to start without a net is fetched once the title is up. `vite dev` has no worker.
  if (import.meta.env.PROD) {
    const quiet = game.watch(() => { if (game.screen === 'title') { quiet(); void offline.start(); } });
  }
  createRoot(host).render(<Boundary broke={() => { game.broke(); }} clear={() => { game.clear(); }}><App game={game} /></Boundary>);
}
