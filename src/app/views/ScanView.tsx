/** The belt map: pull a line from a rock of ours to send something down it, or tap a rock to see what it is. */
import { useState, type ReactElement } from 'react';
import { firesOn } from '@game/barrage';
import { courtRock, guardsRecord, isLast } from '@game/court';
import { beltRock, daysTo, homes, isWreck, lateFee, minesBetween, moveTrip, scoutTrip, settleTrip, type BeltCommand, type Trip } from '@game/belt';
import { supply } from '@game/colony';
import { bondOf, canVisit, homeOf, isSpared, MOST_TRUST, raidsBy, truceLeft } from '@game/relations';
import { DAY, ORE, ORES } from '@game/content';
import { breaksTruce, fleetDays, hasDock, isFlagship, isHome, sailors, stuck, type FleetCommand } from '@game/fleet';
import { FREIGHTER, flightOf, freightTrip, resale, waitsFor, type Cargo, type Route } from '@game/freight';
import { harbourRock } from '@game/harbour';
import { barred } from '@game/joining';
import { enginesOn, flightPlan } from '@game/move';
import { RUN_UP, runLacks } from '@game/ram';
import { onOurSide, refusedBy, wallsOf } from '@game/sides';
import { colonyAt, contractOf, dayOf, finished, underAttack, type GameState, type Owner, type Rival } from '@game/state';
import { shootsShips } from '@game/turrets';
import type { BeltMap } from '@render/Map';
import { mapArt, seamArt, urlOf } from '@render/pictures';
import type { CueName } from '../audio/cues';
import { BONDS } from '../components/Trust';
import { useSure } from '../components/useSure';
import type { Session } from '../Session';
import { hasWhat, nameOf, titleOf } from '../tells/belt';
import { askThem } from '../tells/joining';
import { atStart } from '../story/people';
import { ownerOf, shortOf } from '../story/who';
import { days as inDays, guns } from '../tells/words';
import { Card } from './Card';
import { BuyerCard, CourtCard } from './court';
import { WinCard } from './joining';
import { stormTells } from '../tells/storm';
import { StormCard } from './storm';
import { HarbourCard, isTheHarbour } from './harbour';
import { MoveButton, MoveCard, RamButton, RamWords, UnderWay, canMove, planMove } from './moving';
import type { Drag, View } from './view';
import './scan.css';

const livesIn = (state: GameState, owner: Owner): string => (owner === 'us' ? 'Ours' : `${ownerOf(owner, state)} lives here.`);
/** Who that is, and whether we stand with them. */
function lives(state: GameState, owner: Owner): string {
  if (owner === 'us') return livesIn(state, owner);
  const bond = bondOf(state, owner);
  if (bond !== null) return `${bond === 'gone' ? `${ownerOf(owner, state)} lived here.` : livesIn(state, owner)} ${BONDS[bond]}.`;
  return `${livesIn(state, owner)}${state.sides.ally === owner ? ' We stand with them.' : ''}`;
}
const away = (days: number): string => `${days} ${days === 1 ? 'day' : 'days'}`;
const price = (credits: number): string => (credits === 0 ? 'free' : `${credits} cr`);

/** What would go from one rock to another, if it were sent now. */
interface Offer { readonly says: string; readonly trip: Trip; readonly send: BeltCommand | FleetCommand | null }
/** Everybody who is ready, from one rock to another. At somebody else's that is an attack. */
function fleetTrip(state: GameState, from: number, to: number): Trip {
  const going = sailors(state, from);
  return { days: going.length === 0 ? 0 : Math.ceil(fleetDays(state, from, to, going)), credits: 0, people: 0, trouble: stuck(state, from, to), risk: null };
}
/** What is known to wait there for whoever comes to fight. Nobody can count turrets on a rock that no one has seen. The card has room for one line of it on a small phone. */
function waits(state: GameState, to: number, owner: Owner, known: boolean): string {
  const { contempt } = state.fleet, colony = colonyAt(state, to), turrets = colony === undefined ? 'no turrets' : guns(colony), walls = wallsOf(state, owner);
  if (contempt === null || contempt.lair !== to || contempt.hp <= 0) return known ? `${lives(state, owner)} It has ${turrets}${walls === 0 ? '' : `, and ${walls} walls round the command`}.` : lives(state, owner);
  if (!isHome(state, to)) return known ? `The gunship is out. It left ${turrets}.` : 'The gunship is out hunting.';
  if (known && colony?.buildings.some(shootsShips) === true && isSpared(state, owner)) return 'The gunship is here. Their turrets hold fire.';
  return known ? `The gunship is here, behind ${turrets}.` : 'The gunship sleeps here.';
}

/** Whether they are with us for good, or gone for good, so that there is nobody left to fight on their rock. Nor does anybody attack Vex while we wait to be heard, or before we have read the record. The court is one of its own: it is stormed on its own card. */
const isDone = (state: GameState, rock: number, owner: Owner): boolean => owner !== 'us' && rock !== state.storm.rock && (bondOf(state, owner) !== null || (owner === 'kryll' && state.storm.how !== null));
/** All that could go there, what is most use first. A pulled line sends the first, and the card shows them all. Between two rocks of ours that is a freighter, unless the player has come here to send the `fleet`. */
function offersOf(state: GameState, from: number, to: number, fleet = false): Offer[] {
  const rock = beltRock(state, to), name = nameOf(state, to);
  if (rock === undefined) return [];
  if (rock.broken) return [];
  if (rock.owner !== null && rock.owner !== 'us') return hasDock(state) && !isDone(state, to, rock.owner) && !onOurSide(state, to) && !guardsRecord(state, to) && barred(state, to) === null ? [{ says: `Attack ${name}`, trip: fleetTrip(state, from, to), send: { type: 'sendFleet', from, to } }] : [];
  if (rock.owner === 'us' && fleet) return [{ says: `The fleet to ${name}`, trip: fleetTrip(state, from, to), send: { type: 'sendFleet', from, to } }];
  if (rock.owner === 'us') return [{ says: `A freighter to ${name}`, trip: { ...freightTrip(state, from, to, 'ore'), trouble: null }, send: null }];
  const scout: Offer = { says: rock.seen ? `Late Fee to ${name}` : 'Late Fee into the dark', trip: scoutTrip(state, from, to), send: { type: 'scout', rock: from, to } }, offers: Offer[] = [];
  if (rock.seen && !isWreck(rock)) { const trip = settleTrip(state, from, to); offers.push({ says: `${trip.people} settlers to ${name}`, trip, send: { type: 'settle', rock: from, to } }); }
  if (!rock.seen || rock.find || rock.salvage > 0 || minesBetween(state, from, to).length > 0) offers.push(scout);
  return offers.sort((a, b) => Number(a.trip.trouble !== null) - Number(b.trip.trouble !== null));
}
const offerOf = (state: GameState, from: number, to: number, fleet = false): Offer | null => offersOf(state, from, to, fleet)[0] ?? null;

/** The rock of ours to send from, when the player has not said: the nearest that can, or else the nearest. */
function bestFrom(state: GameState, to: number): number {
  const able = homes(state).filter(({ rock }) => rock !== to).map(({ rock }) => ({ rock, trip: offerOf(state, rock, to)?.trip })).sort((a, b) => Number(a.trip?.trouble != null) - Number(b.trip?.trouble != null) || (a.trip?.days ?? 0) - (b.trip?.days ?? 0));
  return able[0]?.rock ?? 0;
}

const hold = (session: Session, rock: number | null, from: number | null = null): void => { session.looks.map = { ...session.looks.map, rock, from, pull: null, spot: null }; session.changed(); };
/** The same, and lines between our rocks are for freighters again. */
const notFleet = (session: Session, rock: number | null, from: number | null = null): void => { session.looks.map = { rock, from, pull: null, spot: null }; session.changed(); };

function pull(session: Session, map: BeltMap, { held: from, to: finger, phase }: Drag): CueName | null {
  const { state } = session, ours = from !== null && colonyAt(state, from)?.owner === 'us';
  if (!ours || phase === 'cancel') {
    if (phase === 'drop') session.say('Lines start at a rock of ours.');
    const { map: look } = session.looks;
    if (look.rock !== null || look.pull !== null) hold(session, null);
    return null;
  }
  // Whatever the line last said is what goes, even if the map has moved since.
  const flies = from === 0 && canMove(state), last = session.looks.map.pull, near = phase === 'drop' ? last?.to ?? null : map.rockAt(finger, flies ? 36 : 60), to = near === from ? null : near, offer = to === null ? null : offerOf(state, from, to, session.looks.map.fleet);
  // Between the rocks there is room for ours, when it can fly.
  const open = !flies || near !== null ? null : phase === 'drop' ? last?.open ?? null : map.placeAt(finger), flight = open === null ? null : flightPlan(state, open, null);
  if (phase === 'move') {
    const more = flight !== null ? flight.trouble ?? `${away(flight.days)}, ${flight.ember === 0 ? 'no' : flight.ember} ember${flight.lasts < flight.days ? ', which we have not' : ''}` : offer === null ? (to === null ? 'Pull it to a rock' : beltRock(state, to)?.broken === true ? 'Broken. Nobody is there' : lives(state, beltRock(state, to)?.owner ?? 'us')) : offer.trip.trouble ?? `${away(offer.trip.days)}${offer.send?.type === 'sendFleet' ? '' : `, ${price(offer.trip.credits)}`}${offer.trip.risk === null ? '' : state.belt.shape === 'orbit' ? ', maybe mines' : ', mines'}`;
    // While it is pulled, no card covers the map.
    const before = session.looks.map.pull, now = { from, to, finger, open, says: flight !== null ? 'Move the rock here' : offer?.says ?? titleOf(state, to ?? from), more: to !== null && offer === null && beltRock(state, to)?.owner === null ? 'Nothing left to do there' : more, able: flight !== null ? flight.trouble === null : offer !== null && offer.trip.trouble === null };
    session.looks.map = { ...session.looks.map, rock: null, from: null, pull: now, spot: null };
    // The picture follows the finger by itself. The rest is only told when the line says something else.
    if (before === null || before.from !== now.from || before.to !== now.to || before.says !== now.says || before.more !== now.more || before.able !== now.able) session.changed();
    return null;
  }
  hold(session, null);
  if (open !== null) { planMove(session, open, null); return 'tap'; }
  if (to === null || offer === null) { if (to !== null) hold(session, to); return to === null ? null : 'tap'; }
  // What costs nothing and hurts nobody goes at once. Everything else is asked about, and so is everything when the rock could go itself.
  if (!flies && offer.send !== null && offer.send.type !== 'sendFleet' && offer.trip.trouble === null && offer.trip.credits === 0 && offer.trip.people === 0) { session.send(offer.send); session.say(`${offer.says}: there in ${away(offer.trip.days)}.${offer.send.type === 'scout' ? ' It cannot fight meanwhile.' : ''}`); return 'tap'; }
  if (!flies && offer.send?.type === 'scout' && offer.trip.trouble !== null) { session.say(`${offer.trip.trouble}.`); return 'refuse'; }
  hold(session, to, from);
  return 'tap';
}

function tap(session: Session, map: BeltMap, at: { readonly x: number; readonly y: number }): CueName | null {
  const rock = map.rockAt(at), { rock: held } = session.looks.map;
  if (rock === null && held === null) return null;
  // A rock that is not ours shows where it would be reached from.
  if (rock === null || rock === held) hold(session, null);
  else hold(session, rock, colonyAt(session.state, rock)?.owner === 'us' ? null : bestFrom(session.state, rock));
  return 'tap';
}

const Close = ({ session }: { readonly session: Session }): ReactElement => <button type="button" className="go dim" onClick={() => { hold(session, null); }}>Close</button>;

function Seams({ state, rock: id }: { readonly state: GameState; readonly rock: number }): ReactElement {
  const rock = beltRock(state, id), has = rock === undefined ? [] : [...rock.rich, ...(rock.ice ? ['ice' as const] : [])], says = hasWhat(state, id);
  return <p className="seams"><span className="icons">{has.map((seam) => <img key={seam} src={urlOf(`icon-${seamArt(seam)}`)} alt="" />)}</span>{says.charAt(0).toUpperCase() + says.slice(1)}</p>;
}

/** A rock that nobody lives on: send Late Fee, or people. */
function Free({ session, rock }: { readonly session: Session; readonly rock: number }): ReactElement {
  const { state } = session, { asked, ask } = useSure<'scout' | 'settle'>(), from = session.looks.map.from ?? bestFrom(state, rock), spot = beltRock(state, rock), offers = offersOf(state, from, rock), [offer = null] = offers, mined = minesBetween(state, from, rock).length > 0;
  if (spot === undefined) return <div />;
  const actions = (
    <>
      <Close session={session} />
      {offers.map(({ trip, send }, n) => {
        if (send === null) return null;
        const scout = send.type === 'scout', what = scout ? 'scout' : 'settle', sure = asked === what, clears = scout && spot.seen && mined;
        return (
          <button type="button" key={what} className={`go wide ${sure ? 'hot' : n > 0 ? 'dim' : ''}`} data-testid={n === 0 ? 'send' : 'send-other'} disabled={trip.trouble !== null} onClick={() => {
            const go = (): void => { session.send(send); hold(session, null); };
            if (trip.credits === 0) go(); else ask(what, go);
          }}>
            {sure ? `Really spend ${trip.credits} cr?` : clears ? 'Clear the mines' : scout ? 'Send Late Fee' : offers.length > 1 ? `Settle, ${trip.credits} cr` : `Settle it for ${trip.credits} cr`}
            <small>{scout ? `${away(trip.days)}, ${price(trip.credits)}` : offers.length > 1 ? `${trip.people} people, ${away(trip.days)}` : `${trip.people} people from ${nameOf(state, from)}, ${away(trip.days)}`}</small>
          </button>
        );
      })}
      {canMove(state) && <MoveButton session={session} beside={rock} name="Move the rock" />}
    </>
  );
  return (
    <Card look={spot.seen ? mapArt(spot) : 'icon-scout'} title={spot.seen ? spot.name : 'Something in the dark'} actions={actions}>
      {[
        spot.seen ? <Seams key="seams" state={state} rock={rock} /> : <p key="dark">Nobody has looked. It could be anything. It is probably a rock.</p>,
        offers.some(({ send, trip }) => send?.type === 'scout' && trip.trouble === null) ? <p key="away">Late Fee cannot fight while it is away.</p> : null,
        offer === null || offer.trip.trouble === null ? offer?.trip.risk == null ? null : <p key="risk" className="amber">{offer.trip.risk}.</p> : <p key="trouble" className="red">{offer.trip.trouble}.</p>,
      ]}
    </Card>
  );
}

const CARGO: Readonly<Record<Cargo, string>> = { ore: 'Ore', water: 'Water', air: 'Air' };
/** Choosing what goes between two rocks of ours. */
function Between({ session, from, to, back }: { readonly session: Session; readonly from: number; readonly to: number; readonly back: () => void }): ReactElement {
  const { state } = session, { asked, ask } = useSure<Cargo | 'people' | 'fleet' | 'clear'>(), [anyway, setAnyway] = useState(false), movers = moveTrip(state, from, to), sweep = scoutTrip(state, from, to), fleet = fleetTrip(state, from, to);
  if (!anyway && minesBetween(state, from, to).length > 0) return (
    <Card look="icon-freighter" title={`${titleOf(state, from)} to ${nameOf(state, to)}`} actions={
      <>
        <button type="button" className="go dim" onClick={back}>Back</button>
        {from === 0 && canMove(state) && <MoveButton session={session} beside={to} name="Move the rock" />}
        <button type="button" className={`go wide ${asked === 'clear' ? 'hot' : ''}`} data-testid="clear" disabled={sweep.trouble !== null} onClick={() => {
          const go = (): void => { session.send({ type: 'scout', rock: from, to }); hold(session, null); };
          if (sweep.credits === 0) go(); else ask('clear', go);
        }}>{asked === 'clear' ? `Really spend ${sweep.credits} cr?` : 'Clear the mines'}<small>Late Fee, {away(sweep.days)}, {price(sweep.credits)}</small></button>
        <button type="button" className="go dim" data-testid="anyway" onClick={() => { setAnyway(true); }}>Go anyway</button>
      </>
    }>
      {sweep.trouble === null ? <p>Old mines lie on the way. A ship that meets them loses something. Late Fee cannot fight while it is away.</p> : <p className="red">{sweep.trouble}. Old mines lie on the way.</p>}
    </Card>
  );
  const trip = asked === 'fleet' ? fleet : asked === 'people' ? movers : freightTrip(state, from, to, asked === null || asked === 'clear' ? 'ore' : asked);
  const says = asked === null ? `A freighter costs ${FREIGHTER.cost} cr once, then goes by itself, ${away(trip.days)} each way.`
    : trip.trouble !== null ? `${trip.trouble}.` : asked === 'fleet' ? `${sailors(state, from).length} ships fly there and guard it, ${away(trip.days)}.` : asked === 'people' ? `Moves ${trip.people} people, ${away(trip.days)}, ${price(trip.credits)}.` : asked === 'ore' ? `Up to ${FREIGHTER.crates} crates a trip, the best ore first.` : `A tank of ${asked} whenever they run low there.`;
  const button = (what: Cargo | 'people' | 'fleet', name: string): ReactElement => (
    <button type="button" key={what} data-testid={`send-${what}`} className={`go ${asked === what ? 'hot' : 'dim'}`} onClick={() => {
      ask(what, () => {
        const able = what === 'fleet' ? fleet : what === 'people' ? movers : freightTrip(state, from, to, what);
        if (able.trouble !== null) return;
        session.send(what === 'fleet' ? { type: 'sendFleet', from, to } : what === 'people' ? { type: 'move', rock: from, to } : { type: 'freight', rock: from, to, cargo: what });
        back();
      });
    }}>{asked === what && trip.trouble === null ? (what === 'fleet' ? 'Sure?' : `${price(trip.credits)}?`) : name}</button>
  );
  return (
    <Card look="icon-freighter" title={`${titleOf(state, from)} to ${nameOf(state, to)}`} actions={<>{from === 0 && canMove(state) ? <MoveButton session={session} beside={to} name={hasDock(state) ? 'Move' : 'Move the rock'} /> : <button type="button" className="go dim" onClick={back}>Back</button>}{(['ore', 'water', 'air'] as const).map((cargo) => button(cargo, CARGO[cargo]))}{button('people', 'People')}{hasDock(state) && button('fleet', 'Fleet')}</>}>
      {asked !== null && trip.trouble === null && trip.risk !== null ? <p className="amber">{trip.risk}.</p> : <p className={asked !== null && trip.trouble !== null ? 'red' : ''}>{says}</p>}
    </Card>
  );
}

/** Sending the fleet to stay at another rock of ours. It costs nothing and it can come back, so one tap will do. */
function Guard({ session, from, to }: { readonly session: Session; readonly from: number; readonly to: number }): ReactElement {
  const { state } = session, trip = fleetTrip(state, from, to), many = sailors(state, from).length;
  return (
    <Card look="icon-fighter" title={`${titleOf(state, from)} to ${nameOf(state, to)}`} actions={
      <>
        <Close session={session} />
        <button type="button" className="go dim" data-testid="freight" onClick={() => { notFleet(session, to, from); }}>Freight</button>
        <button type="button" className="go wide" data-testid="guard" disabled={trip.trouble !== null} onClick={() => { session.send({ type: 'sendFleet', from, to }); notFleet(session, null); }}>Send the fleet<small>{many} {many === 1 ? 'goes' : 'go'}, {away(trip.days)}</small></button>
      </>
    }>
      {trip.trouble === null ? <p>They stay there and guard it, until you send them on.</p> : <p className="red">{trip.trouble}.</p>}
    </Card>
  );
}

function doing(state: GameState, route: Route): string {
  const flight = flightOf(state, route);
  const gone = route.lent ? 'Going back' : 'Sold';
  if (route.sold) return flight === undefined ? `${gone}. ${waitsFor(state, route) ?? ''}.` : `${gone}. It delivers what it has aboard, and is gone.`;
  if (flight === undefined) return `${waitsFor(state, route) ?? 'About to leave'}.`;
  const crates = ORES.filter((ore) => flight.load.crates[ore] > 0).map((ore) => `${flight.load.crates[ore]} ${ORE[ore].name.toLowerCase()}`).join(', ');
  return `${flight.to === route.from ? 'On its way back' : crates === '' ? `Carrying ${flight.load.tank ?? 'nothing'}` : `Carrying ${crates}`}, ${away(Math.max(1, Math.ceil((flight.due - state.tick) / DAY)))} to go.`;
}
/** The same in a few words, for beside a warning. */
function whereabouts(state: GameState, route: Route): string {
  const flight = flightOf(state, route);
  if (route.aboard !== null) return `It waits to unload at ${nameOf(state, route.aboard.rock)}.`;
  if (flight === undefined) return route.held ? 'It stays at home until you let it go.' : 'It has not left yet.';
  return route.held ? 'It stays at home after this trip.' : flight.to === route.from ? 'It is on its way back.' : 'It is on its way.';
}
/** The freighters that call at a rock, one at a time. */
function Freighters({ session, routes, back, more }: { readonly session: Session; readonly routes: readonly Route[]; readonly back: () => void; readonly more: () => void }): ReactElement {
  const { state } = session, [n, setN] = useState(0), { asked, ask, forget } = useSure<'sell'>(), route = routes[n % routes.length], hunted = route !== undefined && state.belt.ambush?.route === route.id;
  if (route === undefined) return <div />;
  return (
    <Card look="icon-freighter" title={`${CARGO[route.cargo]}, ${nameOf(state, route.from)} to ${nameOf(state, route.to)}`} actions={
      <>
        <button type="button" className="go dim" onClick={back}>Back</button>
        {routes.length > 1 && <button type="button" className="go dim" onClick={() => { forget(); setN(n + 1); }}>Next</button>}
        <button type="button" className="go dim" onClick={more}>Add</button>
        <button type="button" className={`go ${hunted && !route.held ? '' : 'dim'}`} data-testid="hold" disabled={route.sold} onClick={() => { session.send({ type: 'hold', route: route.id }); }}>{route.held ? 'Let go' : 'Hold'}</button>
        <button type="button" className={`go ${asked === null ? 'dim' : 'hot'}`} disabled={route.sold} onClick={() => { ask('sell', () => { session.send({ type: 'sell', route: route.id }); }); }}>{route.lent ? (asked === null ? 'Return' : 'Really?') : asked === null ? 'Sell' : `For ${resale(route)}?`}</button>
      </>
    }>
      {hunted ? <p className="red">Raiders are after it. {whereabouts(state, route)}</p> : <p>{doing(state, route)}</p>}
    </Card>
  );
}

/** One of our own rocks. */
function Ours({ session, rock }: { readonly session: Session; readonly rock: number }): ReactElement {
  const { state } = session, { from } = session.looks.map, [page, setPage] = useState<'rock' | 'freight' | 'where'>('rock'), colony = colonyAt(state, rock), spot = beltRock(state, rock), others = homes(state).filter((home) => home.rock !== rock), routes = state.belt.routes.filter((route) => route.from === rock || route.to === rock), [next, ...rest] = others;
  if (colony === undefined || spot === undefined) return <div />;
  if (rock === 0 && state.burn.flight !== null) return <UnderWay session={session} close={() => { hold(session, null); }} />;
  if (from !== null && session.looks.map.fleet === true) return <Guard session={session} from={from} to={rock} />;
  if (from !== null) return <Between session={session} from={from} to={rock} back={() => { hold(session, from); }} />;
  const back = (): void => { setPage('rock'); }, more = (): void => { if (rest.length > 0) setPage('where'); else if (next !== undefined) hold(session, next.rock, rock); };
  if (page === 'freight' && routes.length > 0) return <Freighters session={session} routes={routes} back={back} more={more} />;
  if (page === 'where') return (
    <Card look="icon-freighter" title={`From ${spot.name} to where?`} actions={<><button type="button" className="go dim" onClick={back}>Back</button>{others.map((home) => <button type="button" key={home.rock} className="go dim" data-testid={`to-${home.rock}`} onClick={() => { hold(session, home.rock, rock); }}>{titleOf(state, home.rock)}</button>)}</>}>
      <p>Pick a rock. A line pulled on the map does the same.</p>
    </Card>
  );
  const s = supply(state, colony), dry = colony.people > Math.min(s.air, s.water);
  return (
    <Card look={mapArt(spot)} title={atStart(spot.name)} actions={
      <>
        <Close session={session} />
        {next !== undefined && <button type="button" className="go dim" data-testid="freight" onClick={() => { if (routes.length > 0) setPage('freight'); else more(); }}>{routes.length > 0 ? 'Freighters' : 'Send freight'}</button>}
        <button type="button" className="go" onClick={() => { session.visit(rock); }}>Go there</button>
      </>
    }>
      {[
        <p key="people">{colony.people} people, {ORES.reduce((sum, ore) => sum + colony.stores[ore], 0)} crates in store.</p>,
        dry ? <p key="dry" className="red">Short of {s.air < s.water ? 'air' : 'water'}.</p> : next === undefined ? <p key="how">Pull a line from here to send something{canMove(state) ? ', or to move the rock' : ''}.</p> : null,
      ]}
    </Card>
  );
}

/** What there is between us and them, in one line. What an attack would do to it comes first. */
function Standing({ state, owner, rock, trouble, attack, known }: { readonly state: GameState; readonly owner: Rival; readonly rock: number; readonly trouble: string | null; readonly attack: boolean; readonly known: boolean }): ReactElement | null {
  const raid = Math.min(...raidsBy(state, owner)), truce = truceLeft(state, owner);
  if (trouble !== null) return <p className="red">{trouble}.</p>;
  if (raid < Infinity) return <p className="red">Their raid lands in {inDays(raid - state.tick)}.</p>;
  if (truce !== null && attack) return breaksTruce(state, rock) ? <p className="red">Attacking now breaks our truce.</p> : <p className="amber">We can fight it and keep the truce.</p>;
  if (rock === state.barrage.annex && state.storm.phase === 'shut') return <p className="red">It fires on day {firesOn(state)}, truce or not.</p>;
  if (truce !== null) return <p className="amber">Truce holds for {inDays(truce)}.</p>;
  return known ? null : <p>An agent could tell us more.</p>;
}

function Theirs({ session, rock, owner }: { readonly session: Session; readonly rock: number; readonly owner: Owner }): ReactElement {
  const { state } = session, { contempt } = state.fleet, spot = beltRock(state, rock), { asked, ask } = useSure<'attack' | 'ram'>(), from = session.looks.map.from ?? bestFrom(state, rock), offer = offerOf(state, from, rock);
  if (spot === undefined) return <div />;
  const engines = enginesOn(state) > 0, done = isDone(state, rock, owner), rams = engines && !spot.broken && !done && !onOurSide(state, rock), lacks = rams ? runLacks(state, rock) : null, comms = owner !== 'us' && !spot.broken && contractOf(state).views.includes('comms');
  const known = owner === 'us' || spot.broken || canVisit(state, owner), fleet = comms ? offer?.send ?? null : null, trouble = fleet === null ? null : offer?.trip.trouble ?? null, bond = owner === 'us' ? null : bondOf(state, owner);
  // With a fleet and engines there are five buttons, and only a word fits on each.
  const short = engines && fleet !== null;
  return (
    <Card tall={asked === 'ram' || (comms && lacks !== null)} look={mapArt(spot)} title={atStart(spot.name)} actions={
      <>
        <Close session={session} />
        {known && <button type="button" className="go dim" onClick={() => { session.visit(rock); }}>{short ? 'Look' : 'Have a look'}</button>}
        {/* Comms is always under the thumb, so where the fleet or the rock itself can go, that takes its place. */}
        {comms && !engines && fleet === null && <button type="button" className="go" onClick={() => { session.open('comms'); }}>Comms</button>}
        {canMove(state) && (spot.broken || done || lacks !== null) && <MoveButton session={session} beside={rock} name={short ? 'Move' : 'Move the rock'} />}
        {fleet !== null && offer !== null && (
          <button type="button" className={`go wide ${asked === 'attack' ? 'hot' : ''}`} data-testid="attack" disabled={trouble !== null} onClick={() => { ask('attack', () => { session.send(fleet); hold(session, null); }); }}>
            {asked !== 'attack' ? 'Attack' : short ? 'Sure?' : 'Really attack?'}<small>{sailors(state, from).length} go, {away(offer.trip.days)}</small>
          </button>
        )}
        {rams && <RamButton session={session} rock={rock} short={short} asked={asked === 'ram'} ask={(yes) => { ask('ram', yes); }} />}
      </>
    }>
      {asked === 'ram' ? <RamWords state={state} rock={rock} /> : spot.broken ? <p>Broken. {contempt?.lair === rock && contempt.hp > 0 ? 'The gunship was out. It has no home now, and cannot mend.' : 'Nobody answers, and nobody waves.'}</p> : [
        <p key="who">{fleet !== null ? waits(state, rock, owner, known) : `${lives(state, owner)} ${comms ? bond !== null ? '' : `Trust ${state.relations.trust[owner]} of ${MOST_TRUST}.` : lacks !== null ? '' : 'They wave when we go by.'}`}</p>,
        lacks !== null ? <p key="lacks">{lacks}.</p> : null,
        comms ? <Standing key="now" state={state} owner={owner} rock={rock} trouble={trouble} attack={fleet !== null} known={known} /> : null,
      ]}
    </Card>
  );
}

function ScanPanel({ session }: { readonly session: Session }): ReactElement | null {
  const { rock, spot } = session.looks.map, { owner = null, look = null } = (rock === null ? undefined : beltRock(session.state, rock)) ?? {}, isCourt = look === 'map-tribunal', close = (): void => { hold(session, null); };
  // The map is a picture. Whoever plays with keys or a screen reader picks a rock from this list, which shows itself when it is reached.
  const list = (
    <nav className="rocks" aria-label="Rocks">
      {session.state.belt.map.map(({ id, seen, owner: who, name }) => (
        <button type="button" key={id} aria-pressed={rock === id} onClick={() => { hold(session, id, who === 'us' ? null : bestFrom(session.state, id)); }}>{seen || who !== null ? name : `Dark rock ${id}`}</button>
      ))}
    </nav>
  );
  if (spot !== null) return <>{list}<div className="slot" key="move"><MoveCard session={session} spot={spot} back={() => { hold(session, spot.beside, spot.beside === null ? null : 0); }} gone={() => { hold(session, null); }} /></div></>;
  if (rock === null) return list;
  return <>{list}<div className="slot" key={rock}>{isTheHarbour(session, rock) ? <HarbourCard session={session} rock={rock} close={close} /> : rock === session.state.storm.rock ? <StormCard session={session} rock={rock} close={close} /> : isCourt ? <CourtCard session={session} rock={rock} close={close} /> : look === 'map-helion' ? <BuyerCard session={session} rock={rock} close={close} /> : owner === 'us' ? <Ours session={session} rock={rock} /> : owner === null ? <Free session={session} rock={rock} /> : owner === contractOf(session.state).joins?.who ? <WinCard session={session} rock={rock} who={owner} /> : <Theirs session={session} rock={rock} owner={owner} />}</div></>;
}

/** The day after which there is time for scouting in a contract that is about crates. */
const SCOUTS_FROM = 10;
/** The next thing to do on the map, while there is one. */
function hint({ state, looks }: Session): string | null {
  const hit = homes(state).find(underAttack);
  if (hit !== undefined) return `Raiders at ${nameOf(state, hit.rock)}! Tap it, and go there.`;
  // The gunship and the Annex are behind us.
  if (state.storm.phase !== 'shut') return stormTells.calm?.(state, state.rocks[0]) ?? null;
  if (looks.map.fleet === true) return 'Pull a line to where the fleet should go.';
  const dock = harbourRock(state);
  if (dock !== undefined && state.harbour.phase === 'away' && state.burn.flight === null) return canMove(state) ? 'Tap the harbour to take the whole rock there.' : 'The whole rock has to fly to the harbour. Build a rock engine under Rock.';
  if (isLast(state) && state.court.phase === 'way' && canMove(state)) return `Tap ${courtRock(state)?.name ?? 'Tribunal'} to take the whole rock there.`;
  if (state.court.phase === 'sell' && canMove(state)) return 'Tap Helion’s ship to take the record there.';
  const whom = contractOf(state).joins?.who, theirs = whom === undefined ? undefined : homeOf(state, whom);
  if (whom !== undefined && theirs !== undefined) return askThem(state, (name) => `Tap ${name}, and ask them.`) ?? `${atStart(shortOf(whom, state))} lives on ${nameOf(state, theirs.rock)}. Tap it to see what it takes.`;
  const foe = refusedBy(state), home = foe === null ? undefined : homeOf(state, foe);
  if (home !== undefined && canMove(state)) {
    const lacks = runLacks(state, home.rock), name = nameOf(state, home.rock);
    if (lacks === null) return `We lie beside ${name}. Tap it to ram it.`;
    if (daysTo(state, 0, home.rock, 1) > RUN_UP) return `Pull a line from Anvil to ${name}, and the whole rock flies there.`;
  }
  if (foe !== null && home !== undefined && hasDock(state) && sailors(state, 0).length > 0) return `Pull a line from Anvil to ${nameOf(state, home.rock)} to attack ${shortOf(foe, state)}.`;
  const { goal } = contractOf(state), { map, journeys, ambush } = state.belt, wanted = goal.kind === 'shipOre' ? map.filter(({ rich }) => rich.includes(goal.ore)) : [];
  // For the gunship and for the Annex, the first thing to do is not on the map at all.
  if (goal.kind === 'destroyShip' && state.fleet.ships.every(isFlagship)) return `Build fighters under Fleet, for the gunship.${map.some(({ id, seen }) => !seen && scoutTrip(state, 0, id).trouble === null) ? ' Late Fee can scout meanwhile.' : ''}`;
  const ourSilos = homes(state).flatMap(({ buildings }) => buildings.filter(({ kind }) => kind === 'silo'));
  if (goal.kind === 'barrage' && ourSilos.some(finished) && !ourSilos.some(({ on }) => on)) return 'Our silo is not running yet. Look under Rock what it needs.';
  if (goal.kind === 'barrage' && ourSilos.length === 0) return `Build a silo under Rock first. Only missiles reach ${state.barrage.annex === null ? 'them' : nameOf(state, state.barrage.annex)}.`;
  if (hasDock(state) && sailors(state, 0).length > 0) return 'Pull a line from Anvil to a rival to attack, or into the dark to scout.';
  if (ambush !== null || homes(state).length > 1) return null;
  const free = wanted.find(({ seen, owner }) => seen && owner === null), dark = map.some(({ seen }) => !seen);
  if (journeys.some(({ kind, side }) => kind === 'settlers' && side === 'us')) return 'Settlers are on their way. They are arguing about the name already.';
  if (free !== undefined) return settleTrip(state, 0, free.id).trouble === null ? `Pull a line from Anvil to ${free.name} to settle it.` : `${free.name} could be ours. ${settleTrip(state, 0, free.id).trouble ?? ''}.`;
  if (lateFee(state) !== undefined) return 'Late Fee is out looking.';
  if (!dark) return null;
  if (goal.kind === 'shipOre') return `We need a rock with ${ORE[goal.ore].name.toLowerCase()}. Pull a line from Anvil into the dark, and Late Fee will look.`;
  // Whoever has crates to ship has mines to dig first.
  return goal.kind === 'ship' && dayOf(state) <= SCOUTS_FROM ? null : 'Pull a line from Anvil into the dark. Late Fee will go and look.';
}

export const scanView: View<'map'> = { id: 'scan', button: { name: 'Scan', icon: 'scan' }, scene: 'map', Panel: ScanPanel, tap, grab: (map, at) => map.rockAt(at), drag: pull, hint };
