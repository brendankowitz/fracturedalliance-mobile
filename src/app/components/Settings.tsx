import { useState, type ReactElement } from 'react';
import type { Game } from '../Game';
import { isIphone } from '../install';
import { HomeScreen } from './Phone';
import { useSure } from './useSure';

function Switch({ name, line, on, flip }: { readonly name: string; readonly line: string; readonly on: boolean; readonly flip: () => void }): ReactElement {
  return <button type="button" role="switch" aria-checked={on} className="switch" onClick={flip}><span><b>{name}</b><small>{line}</small></span><i aria-hidden="true" /></button>;
}
export function Switches({ game }: { readonly game: Game }): ReactElement {
  const { sound, leftHanded } = game.profile.settings;
  return (
    <>
      <Switch name="Sound" line={isIphone() ? 'Nothing to hear? Turn off silent mode' : 'Everything you hear can also be seen'} on={sound} flip={() => { game.set({ sound: !sound }); }} />
      <Switch name="Music" line="A tune now and then" on={game.music} flip={() => { game.set({ music: !game.music }); }} />
      <Switch name="Voices" line="Every word can also be read" on={game.voices} flip={() => { game.set({ voices: !game.voices }); }} />
      <Switch name="Left-handed" line="Buttons swap sides" on={leftHanded} flip={() => { game.set({ leftHanded: !leftHanded }); }} />
      <Switch name="Less movement" line="No shaking, and calmer lights" on={game.calm} flip={() => { game.set({ calm: !game.calm }); }} />
    </>
  );
}

export function SettingsScreen({ game }: { readonly game: Game }): ReactElement {
  const { asked, ask } = useSure<'clear'>(), [cleared, setCleared] = useState(false);
  return (
    <div className="over solid" role="dialog" aria-modal="true" aria-label="Settings">
      <div className="metal sheet">
        <div className="led center"><h2>Settings</h2></div>
        <Switches game={game} />
        <HomeScreen />
        <button type="button" className={`go whole ${asked === null ? 'dim' : 'hot'}`} disabled={cleared} onClick={() => { ask('clear', () => { game.clear(); setCleared(true); }); }}>
          {cleared ? 'All forgotten' : asked === null ? 'Clear the save' : <>Forget everything?<small>Your charter, finds, endings and bests</small></>}
        </button>
        <button type="button" className="go whole" onClick={() => { game.title(); }}>Done</button>
      </div>
    </div>
  );
}
