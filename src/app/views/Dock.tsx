/** The space dock: a hull on the drawing board, and parts that are dragged onto it. */
import { useRef, useState, type CSSProperties, type PointerEvent, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { daysTo } from '@game/belt';
import { FLAGSHIP, fitCost, fleetDays, isFlagship, isReady, MEDALS_FOR, mendCost, MOST_SHIPS, sailors, shipCost, stuck, type Craft } from '@game/fleet';
import { CRAFT_HULLS, CRAFTS, fitted, GUN_ADDS, hullOf, OVERDRIVE, PART_NAMES, PARTS, SHIELD_PART, WAR, type CraftHull, type Part } from '@game/hulls';
import type { GameState } from '@game/state';
import { urlOf } from '@render/pictures';
import { useSure } from '../components/useSure';
import type { Session } from '../Session';
import { days } from '../tells/words';

/** What each part looks like on the drawing board. */
const PICTURE: Readonly<Record<Part, string>> = { gun: 'icon-turret', rack: 'icon-scatter', shield: 'icon-shield', overdrive: 'icon-reactor', ram: 'icon-mine' };
/** Where the mounts are on each hull's picture, as shares of it, the left one of each pair first, and how wide that picture is for its height. */
const MOUNTS: Readonly<Record<CraftHull, { readonly wide: number; readonly at: readonly (readonly [number, number])[] }>> = {
  scout: { wide: 280 / 280, at: [[0.38, 0.5]] },
  fighter: { wide: 360 / 400, at: [[0.2, 0.62], [0.8, 0.62]] },
  bastion: { wide: 440 / 680, at: [[0.4, 0.25], [0.6, 0.25], [0.2, 0.74], [0.8, 0.74]] },
};
/** A finger that moves less than this wanted to tap. */
const SLIP = 8;

const share = (n: number, most: number): number => Math.max(1, Math.min(5, Math.round((n / most) * 5)));
function Pips({ name, n }: { readonly name: string; readonly n: number }): ReactElement {
  return <span className="pips" role="img" aria-label={`${name} ${n} of 5`}>{name}<i>{Array.from({ length: 5 }, (_, k) => <b key={k} className={k < n ? 'lit' : ''} />)}</i></span>;
}
function Worth({ state, hull, parts }: { readonly state: GameState; readonly hull: CraftHull; readonly parts: readonly Part[] }): ReactElement {
  const stats = WAR[hull];
  return (
    <div className="worth">
      <Pips name="Hull" n={share(hullOf(state, { hull, side: 'us' }) + fitted(parts, 'shield') * SHIELD_PART.takes * 2, 90)} />
      <Pips name="Guns" n={share((stats.damage / stats.every) * (1 + GUN_ADDS * fitted(parts, 'gun')) + fitted(parts, 'rack') * 0.08 + fitted(parts, 'ram') * 0.06, 0.42)} />
      <Pips name="Speed" n={share(stats.speed * (fitted(parts, 'overdrive') > 0 ? OVERDRIVE.speed : 1), 150)} />
    </div>
  );
}

/** What is on the drawing board: one of our ships, or a new one. */
export interface Plan { readonly craft: number | null; readonly hull: CraftHull; readonly parts: readonly Part[] }
const FRESH: Plan = { craft: null, hull: 'fighter', parts: ['gun'] };
const planFor = ({ id, hull, parts }: Craft): Plan => ({ craft: id, hull, parts });

function Berth({ state, craft, on, pick }: { readonly state: GameState; readonly craft: Craft; readonly on: boolean; readonly pick: () => void }): ReactElement {
  const ready = isReady(state, craft), away = craft.at === null;
  return (
    <button type="button" className={`berth ${on ? 'on' : ''}`} aria-pressed={on} aria-label={`${craft.name}${ready ? '' : ', being built'}${away ? ', away' : ''}`} onClick={pick}>
      <img src={urlOf(`icon-${craft.hull}`)} alt="" className={ready && !away ? '' : 'dull'} />
      {ready ? <i style={{ width: `${Math.max(6, craft.whole * 100)}%` }} className={craft.whole < 0.5 ? 'low' : ''} /> : <small>{days(craft.ready - state.tick)}</small>}
      {craft.stays && ready && <em>Guard</em>}
      {away && <em>Away</em>}
    </button>
  );
}

/** The hull itself, as large as there is room for. A part shows where it is bolted on, and what it does shows too. */
function Hull({ plan, take, over }: { readonly plan: Plan; readonly take: (mount: number) => void; readonly over: boolean }): ReactElement {
  const { hull, parts } = plan, { wide, at } = MOUNTS[hull], boosted = fitted(parts, 'overdrive') > 0;
  return (
    <div className={`plan ${over ? 'over' : ''}`} style={{ '--wide': wide } as CSSProperties}>
      <div className="hull">
        {boosted && <span className="boost" />}
        <img src={urlOf(hull)} alt={CRAFTS[hull].name} draggable={false} />
        {fitted(parts, 'shield') > 0 && <span className="bubble" />}
      </div>
      {at.map(([x, y], n) => {
        const part = parts[n], style = { '--in': Math.abs(x - 0.5) * wide, top: `${y * 100}%` } as CSSProperties;
        return (
          <div key={n} className={`mount ${x < 0.5 ? 'left' : 'right'} ${part === undefined ? '' : 'full'}`} style={style}>
            {part === undefined ? <span aria-hidden="true">+</span> : <button type="button" aria-label={`Take off ${PARTS[part].name}`} onClick={() => { take(n); }}><img src={urlOf(PICTURE[part])} alt="" draggable={false} /></button>}
          </div>
        );
      })}
    </div>
  );
}

/** Where the fleet can go, and what waits there. */
function Orders({ session, done }: { readonly session: Session; readonly done: () => void }): ReactElement {
  const { state } = session, { asked, ask } = useSure<string>(), going = sailors(state, 0);
  const targets = state.rocks.filter(({ owner }) => owner !== 'us').map((colony) => {
    const place = state.belt.map.find(({ id }) => id === colony.rock), hunted = state.fleet.contempt?.lair === colony.rock && state.fleet.contempt.hp > 0, turrets = colony.buildings.filter(({ kind }) => kind === 'turret').length;
    return { rock: colony.rock, name: place?.name ?? '', waits: hunted ? 'The gunship sleeps here.' : `${turrets} ${turrets === 1 ? 'turret' : 'turrets'}.`, near: daysTo(state, 0, colony.rock, 1) };
  }).sort((a, b) => a.near - b.near);
  return (
    <div className="orders">
      {targets.slice(0, 2).map(({ rock, name, waits }) => {
        const why = stuck(state, 0, rock), sure = asked === name;
        return (
          <button type="button" key={rock} className={`go ${sure ? 'hot' : ''}`} disabled={why !== null} onClick={() => { ask(name, () => { session.send({ type: 'sendFleet', from: 0, to: rock }); done(); }); }}>
            {sure ? `Attack ${name}?` : name}<small>{why ?? `${waits} ${Math.ceil(fleetDays(state, 0, rock, going))} days. ${going.length} go.`}</small>
          </button>
        );
      })}
      <button type="button" className="go dim" onClick={done}>Stay here</button>
    </div>
  );
}

export function Dock({ session }: { readonly session: Session }): ReactElement {
  const { state } = session, { fleet: { ships, flagship } } = state, first = ships[0];
  const [plan, setPlan] = useState<Plan>(() => (first === undefined ? FRESH : planFor(first))), [sending, setSending] = useState(false);
  const [drag, setDrag] = useState<{ readonly part: Part; readonly x: number; readonly y: number; readonly over: boolean } | null>(null);
  const { asked, ask, forget } = useSure<'build' | 'fit' | 'mend' | 'refit'>(), stage = useRef<HTMLDivElement>(null), down = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const craft = ships.find(({ id }) => id === plan.craft), room = CRAFTS[plan.hull].mounts, spacer = document.querySelector('.play > .spacer');
  // A ship can be lost while it is on the drawing board.
  const now: Plan = plan.craft !== null && craft === undefined ? FRESH : plan, home = craft === undefined || craft.at === 0;
  const change = (next: Plan): void => { forget(); setPlan(next); };
  const add = (part: Part): void => {
    if (!home) { session.say('That ship is away. It has to come home first.'); session.changed(); return; }
    if (now.parts.length >= room) { session.say('Every mount is taken. Tap a part to take it off.'); session.changed(); return; }
    change({ ...now, parts: [...now.parts, part] });
  };
  const inside = (event: PointerEvent): boolean => {
    const box = stage.current?.getBoundingClientRect();
    return box !== undefined && event.clientX > box.left && event.clientX < box.right && event.clientY > box.top && event.clientY < box.bottom;
  };

  const hulls = CRAFT_HULLS.map((hull) => (
    <button type="button" key={hull} className={`berth pick ${now.hull === hull ? 'on' : ''}`} aria-pressed={now.hull === hull} aria-label={CRAFTS[hull].name}
      onClick={() => { change({ craft: null, hull, parts: now.parts.slice(0, CRAFTS[hull].mounts) }); }}><img src={urlOf(`icon-${hull}`)} alt="" /></button>
  ));
  const cost = shipCost(now.hull, now.parts), full = ships.length >= MOST_SHIPS;
  const refit = craft !== undefined && isFlagship(craft) && home ? CRAFT_HULLS.filter((hull) => CRAFT_HULLS.indexOf(hull) > CRAFT_HULLS.indexOf(craft.hull) && flagship.medals >= MEDALS_FOR[hull]).at(-1) : undefined;
  const fit = craft === undefined ? 0 : fitCost(craft, now.parts), changed = craft !== undefined && [...craft.parts].sort().join() !== [...now.parts].sort().join(), mend = craft === undefined ? 0 : mendCost(craft);
  const spend = (what: 'build' | 'fit' | 'mend' | 'refit', words: string, price: number, yes: () => void, off = false): ReactElement => (
    <button type="button" className={`go ${asked === what ? 'hot' : ''}`} data-testid={what} disabled={off || price > state.credits} onClick={() => { ask(what, yes); }}>
      {asked === what ? 'Sure?' : words}<small>{price > state.credits ? `Short ${Math.ceil(price - state.credits)} cr` : price < 0 ? `Pays back ${-price}` : price === 0 ? 'Free' : `${price} cr`}</small>
    </button>
  );
  const actions = craft === undefined ? (
    <>{hulls}{spend('build', 'Build', cost, () => { session.send({ type: 'buildShip', rock: 0, hull: now.hull, parts: now.parts }); const built = state.fleet.ships.at(-1); if (built !== undefined) setPlan(planFor(built)); }, full)}</>
  ) : (
    <>
      {changed ? spend('fit', 'Fit it', fit, () => { session.send({ type: 'fitShip', ship: craft.id, parts: now.parts }); }, !home || craft.flown)
        : craft.whole < 1 && home ? spend('mend', 'Repair', mend, () => { session.send({ type: 'mendShip', ship: craft.id }); }, craft.flown)
          : refit !== undefined ? spend('refit', `Refit as ${CRAFTS[refit].name.toLowerCase()}`, 0, () => { session.send({ type: 'refitFlagship', hull: refit }); setPlan({ ...now, hull: refit }); })
            : <button type="button" className="go dim" disabled={!home} aria-pressed={craft.stays} onClick={() => { session.send({ type: 'stay', ship: craft.id }); }}>{craft.stays ? 'On guard' : 'Goes out'}<small>{craft.stays ? 'Tap to let it go' : 'Tap to keep it home'}</small></button>}
      <button type="button" className="go hot" disabled={sailors(state, 0).length === 0} onClick={() => { setSending(true); }}>Send fleet<small>{sailors(state, 0).length} ready</small></button>
    </>
  );

  const name = craft?.name ?? `New ${CRAFTS[now.hull].name.toLowerCase()}`, medals = craft !== undefined && isFlagship(craft) ? flagship.medals : 0;
  const board = (
    <div className="dock" ref={stage}>
      <div className="berths" role="group" aria-label="Your ships">
        {ships.map((own) => <Berth key={own.id} state={state} craft={own} on={own.id === now.craft} pick={() => { change(planFor(own)); setSending(false); }} />)}
        {!full && <button type="button" className={`berth new ${now.craft === null ? 'on' : ''}`} aria-label="New ship" aria-pressed={now.craft === null} onClick={() => { change(FRESH); setSending(false); }}>+</button>}
      </div>
      <Hull plan={now} over={drag?.over === true} take={(mount) => { if (home) change({ ...now, parts: now.parts.filter((_, n) => n !== mount) }); }} />
      <div className="plate-name">
        <h2>{name}{name === FLAGSHIP && <span className="amber">{'★'.repeat(Math.min(5, medals))}</span>}</h2>
        <p>{craft === undefined ? `${CRAFTS[now.hull].job} ${CRAFTS[now.hull].days} days to build.` : craft.at === null ? 'On its way.' : !isReady(state, craft) ? `Ready in ${days(craft.ready - state.tick)}.` : craft.flown ? 'Back from this raid. The yard opens when it is over.' : name === FLAGSHIP && flagship.scars > 0 ? `${flagship.scars} ${flagship.scars === 1 ? 'scar' : 'scars'}, and proud of it.` : CRAFTS[now.hull].job}</p>
      </div>
      <Worth state={state} hull={now.hull} parts={now.parts} />
      {drag !== null && <img className="held" src={urlOf(PICTURE[drag.part])} alt="" style={{ left: drag.x, top: drag.y }} />}
    </div>
  );
  return (
    <>
      {spacer !== null && createPortal(board, spacer)}
      {sending ? <Orders session={session} done={() => { setSending(false); }} /> : (
        <>
          <div className="parts" role="group" aria-label="Parts">
            {PART_NAMES.map((part) => (
              <button type="button" key={part} className="card part" aria-label={`${PARTS[part].name}, ${PARTS[part].cost} cr. ${PARTS[part].does}`}
                onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); down.current = { x: event.clientX, y: event.clientY, moved: false }; }}
                onPointerMove={(event) => {
                  const from = down.current;
                  if (from === null) return;
                  from.moved ||= Math.abs(event.clientX - from.x) + Math.abs(event.clientY - from.y) > SLIP;
                  const box = stage.current?.getBoundingClientRect();
                  if (from.moved && box !== undefined) setDrag({ part, x: event.clientX - box.left, y: event.clientY - box.top, over: inside(event) });
                }}
                onPointerUp={(event) => { if (down.current?.moved === true && inside(event)) add(part); setDrag(null); }}
                onPointerCancel={() => { down.current = null; setDrag(null); }}
                onClick={() => { const slid = down.current?.moved === true; down.current = null; if (!slid) { session.say(PARTS[part].does); add(part); session.changed(); } }}>
                <img src={urlOf(PICTURE[part])} alt="" draggable={false} /><b>{PARTS[part].name}</b><span className="amber">{PARTS[part].cost}</span>
              </button>
            ))}
          </div>
          <div className="actions">{actions}</div>
        </>
      )}
    </>
  );
}
