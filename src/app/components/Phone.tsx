/** What has to do with the phone the game is on, and not with the game. */
import { useState, useSyncExternalStore, type ReactElement } from 'react';
import { install } from '../install';
import { offline } from '../offline';

const HOW = {
  iphone: 'Tap Share, then Add to Home Screen',
  android: 'Open the menu of the browser, then tap Add to Home screen',
} as const;

/** One line in the settings, for as long as the game is only a page. */
export function HomeScreen(): ReactElement | null {
  const way = useSyncExternalStore(install.watch, install.way), [told, setTold] = useState(false);
  if (way === null) return null;
  return (
    <button type="button" className="switch" aria-expanded={told} onClick={() => { if (way === 'ask') install.ask(); else setTold(!told); }}>
      <span><b>Add to your home screen</b><small>{told && way !== 'ask' ? HOW[way] : 'Fills the screen, and plays without a net'}</small></span>
    </button>
  );
}

/** Only on the title, where nothing is being played. */
export function NewVersion(): ReactElement | null {
  const ready = useSyncExternalStore(offline.watch, () => offline.ready), leaving = useSyncExternalStore(offline.watch, () => offline.leaving);
  if (leaving) return <div className="over cover" role="status"><div className="loading"><p>Starting the new version</p></div></div>;
  if (!ready) return null;
  return <button type="button" className="go dim fresh" data-testid="fresh" onClick={() => { offline.takeOver(); }}>A new version is ready<small>Tap to start it. Your game is saved</small></button>;
}
