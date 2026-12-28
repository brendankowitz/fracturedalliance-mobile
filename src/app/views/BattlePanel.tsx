/** What we can call to our ships in a battle: focus is a tap on the sky, the alert is on the clock's row, and these are the other two. */
import { useState, type ReactElement } from 'react';
import { BUILDINGS } from '@game/content';
import { CONTEMPT } from '@game/contempt';
import { isEnemy, type Colony, type Ship } from '@game/state';
import { isTurret } from '@game/turrets';
import { useSure } from '../components/useSure';
import type { Session } from '../Session';

const NAMES: Readonly<Record<string, string>> = { kryll: 'Chelk', hollum: 'Hollum', grund: 'Grund', helion: 'Helion' };
const strength = (ships: readonly Ship[]): number => ships.reduce((sum, ship) => sum + Math.max(0, ship.hp) + ship.shield, 0);

/** One side's hull, all its ships together, in blocks that go out one by one. */
function Side({ name, ships, most, blocks, tint }: { readonly name: string; readonly ships: readonly Ship[]; readonly most: number; readonly blocks: number; readonly tint: string }): ReactElement {
  // Whoever is lost leaves a gap: it is measured against the most there has been.
  const [peak, setPeak] = useState(most), lit = Math.min(blocks, Math.ceil((strength(ships) / Math.max(1, peak)) * blocks));
  if (most > peak) setPeak(most);
  return <div className={`force ${tint}`}><b>{name}</b><i role="img" aria-label={`${lit} of ${blocks}`}>{Array.from({ length: blocks }, (_, n) => <span key={n} className={n < lit ? 'lit' : ''} />)}</i></div>;
}

export function BattlePanel({ session, colony }: { readonly session: Session; readonly colony: Colony }): ReactElement {
  const { rock } = colony, enemies = colony.ships.filter((ship) => (colony.owner === 'us' ? isEnemy(colony, ship) : ship.side !== 'us')), { asked, ask } = useSure<'withdraw'>(`${rock} ${enemies.length > 0}`), ours = colony.ships.filter((ship) => ship.side === 'us');
  const whole = (ships: readonly Ship[]): number => ships.reduce((sum, ship) => sum + ship.most, 0), boss = enemies.find((ship) => ship.hull === 'contempt'), loaded = ours.filter((ship) => ship.racks > 0 && ship.mode !== 'leave'), racks = loaded.length, twice = loaded.some((ship) => ship.racks > 1);
  const going = ours.length > 0 && ours.every((ship) => ship.mode === 'leave');
  // A tap on the sky does the same. This is for keys and screen readers.
  const marks = [
    ...enemies.filter(({ mode }) => mode !== 'dying').map(({ id, hull }, n) => ({ id, name: hull === 'contempt' ? CONTEMPT : `Ship ${n + 1}` })),
    ...(colony.owner === 'us' ? [] : colony.buildings.filter((b) => isTurret(b) || b.kind === 'shield' || b.kind === 'command').map(({ id, kind }) => ({ id, name: `${BUILDINGS[kind].name} ${id}` }))),
  ];
  return (
    <div className="battle">
      <nav className="rocks" aria-label="Focus on">
        {marks.map(({ id, name }) => <button type="button" key={id} aria-pressed={colony.focus === id} onClick={() => { session.send({ type: 'focus', rock, ship: id }); }}>{name}</button>)}
      </nav>
      <div className="led sides">
        <Side name="Our fleet" ships={ours} most={whole(ours)} blocks={6} tint="green" />
        {boss === undefined ? <Side key="ships" name={NAMES[enemies[0]?.side ?? ''] ?? 'Clear'} ships={enemies} most={whole(enemies)} blocks={6} tint="red" /> : <Side key="boss" name={CONTEMPT} ships={[boss]} most={boss.most} blocks={9} tint="red thirds" />}
      </div>
      <div className="actions">
        <button type="button" className={`go ${boss !== undefined && boss.vent > 0 && racks > 0 ? 'call-me' : ''}`} data-testid="racks" disabled={racks === 0 || enemies.length === 0} onClick={() => { session.send({ type: 'fireRacks', rock }); }}>
          Fire racks<small>{racks === 0 ? 'None left' : `${racks} ${racks === 1 ? 'ship' : 'ships'}, ${twice ? 'twice' : 'once'}`}</small>
        </button>
        <button type="button" className={`go ${asked === null ? 'dim' : 'hot'}`} disabled={ours.length === 0 || going} onClick={() => { ask('withdraw', () => { session.send({ type: 'withdraw', rock }); }); }}>
          {going ? 'Going home' : asked === null ? 'Withdraw' : 'Really go?'}<small>{colony.owner === 'us' ? 'Leaves it to the turrets' : 'Everyone comes home'}</small>
        </button>
      </div>
    </div>
  );
}
