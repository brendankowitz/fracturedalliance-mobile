/** The rock: picking a building and the ground for it, and looking after what stands there. */
import { useEffect, useRef, type ReactElement } from 'react';
import { loadedNow, silos, siloRoom } from '@game/barrage';
import type { Point } from '@game/board';
import { beltRock, homes } from '@game/belt';
import { canBuild, costOf, costToBuild, daysLeft, digging, digs, effectHere, fits, housesHere, isNoisy, lacking, openTo, oreUnder, refundOf, ruleOf, supply } from '@game/colony';
import { BUILDINGS, DAY, DRILL, ORE, type Kind } from '@game/content';
import { comesLate, talkedTo, talkers, talkTicks } from '@game/care';
import { isAllOut, markOn, stuck } from '@game/glue';
import { besideHarbour } from '@game/harbour';
import { crewOf, isClosed, isOwned } from '@game/owned';
import { pieceOf, placeOf, wayBetween } from '@game/pieces';
import { canUpgrade, copyCost, isComing, landsIn, sellsCopy, upgradeCost, upgradeLacks } from '@game/plans';
import { canDeepen, drillCost } from '@game/quick';
import { hasAgents } from '@game/relations';
import { wallsOf } from '@game/sides';
import { at, colonyAt, contractOf, finished, underAttack, type Building, type Colony, type GameState } from '@game/state';
import { hasPlans, isTurret, plansCost } from '@game/turrets';
import type { Board } from '@render/Board';
import { mapArt, urlOf } from '@render/pictures';
import type { CueName } from '../audio/cues';
import { useSure } from '../components/useSure';
import { called, rockName } from '../rockName';
import type { Session } from '../Session';
import { shortOf } from '../story/who';
import { nameOf, titleOf } from '../tells/belt';
import { areComing, isBeside, sendersTo, wantsPeople } from '../tells/colony';
import { thisOne } from '../tells/owned';
import { days, guns } from '../tells/words';
import type { Drag, View } from './view';

const NOTHING = { kind: null, cell: null } as const;
/** The view of everything that lies together. */
const ALL = { ...NOTHING, all: true } as const;
function putDown(session: Session): void { session.looks.board = NOTHING; session.changed(); }

/** Back until all that lies together is on the screen. */
function stepBack(session: Session): void { session.looks.board = ALL; session.say('Tap a rock to go down to it.'); session.changed(); }

function choose(session: Session, kind: Kind): void {
  const { state, colony, looks } = session, { cell } = looks.board, keep = cell !== null && openTo(state, colony, kind).includes(cell);
  // One that has stayed in hand is picked again, as the advice may just have asked for it.
  looks.board = looks.board.kind === kind && looks.board.again !== true ? NOTHING : { kind, cell: keep ? cell : null };
  session.hush();
  session.changed();
}

/** A tap on the ground. Either half of "what" and "where" may come first. Returns false when it was refused. */
function pick(session: Session, cell: number): boolean {
  // Ground is no use to what has no plans yet, so a tap there lets go of it.
  const { state, colony, looks } = session, held = looks.board.kind, kind = held !== null && hasPlans(state, held) ? held : null, standing = at(colony, cell);
  let fine = true;
  if (standing !== undefined && markOn(state, standing) !== null) session.send({ type: 'sendTo', cell });
  if (standing !== undefined) looks.board = kind === null && looks.board.cell === cell ? NOTHING : { kind: null, cell };
  else if (kind !== null && fits(state, colony, kind, cell)) looks.board = { kind, cell };
  else if (kind !== null) {
    session.say(kind === 'mine' ? 'A mine needs an ore seam.' : kind === 'water' ? 'Waterworks need ice.' : 'That ground is taken.');
    fine = false;
  } else {
    const seam = colony.site.seams[cell];
    if (colony.site.craters.includes(cell)) { session.say('A crater. Nothing can stand here.'); fine = false; }
    else if (seam === 'ice') looks.board = { kind: 'water', cell };
    else if (seam !== null && seam !== undefined) { looks.board = { kind: 'mine', cell }; session.say(`${ORE[seam].name}, about ${ORE[seam].price} credits a crate.`); }
    else looks.board = { kind: null, cell };
  }
  session.changed();
  return fine;
}

/** A tap on the sky, for a view with a panel of its own: one ship for everybody to go for, or over another rock one building. */
export function tapSky(session: Session, board: Board, { x, y }: Point): CueName | null {
  const { colony, rock } = session, what = board.tap(x, y, colony, session.state.crisis.closer);
  if (what.type === 'ship') { session.send({ type: 'focus', rock, ship: what.ship }); return 'tap'; }
  const building = what.type === 'cell' && colony.owner !== 'us' ? at(colony, what.cell) : undefined;
  if (building === undefined) return null;
  session.send({ type: 'focus', rock, ship: building.id });
  return 'tap';
}

/** What a tap does wherever the rock is in sight. Tapping the ground always leads back to the rock's own panel. */
export function tapRock(session: Session, board: Board, { x, y }: Point): CueName | null {
  if (session.colony.owner !== 'us') return null;
  if (session.looks.board.all === true) { session.visit(board.rockAt(x, y)); return 'tap'; }
  const { state, colony, rock, looks } = session, { kind } = looks.board;
  const what = board.tap(x, y, colony, state.crisis.closer, kind === null ? [] : openTo(state, colony, kind));
  if (what.type === 'ship') { session.send({ type: 'focus', rock, ship: what.ship }); return 'tap'; }
  if (what.type === 'cell') { session.view = 'rock'; return pick(session, what.cell) ? 'tap' : 'refuse'; }
  if (looks.board.cell !== null || looks.board.kind !== null) putDown(session);
  return null;
}

function build(session: Session): void {
  const { state, colony, rock, looks } = session, { kind, cell } = looks.board;
  if (kind === null || cell === null || !canBuild(state, colony, kind, cell)) return;
  session.send({ type: 'build', rock, kind, cell });
  // It stays in hand while there is ground and money for another, so that several can go up in a row.
  const more = openTo(state, colony, kind).some((spot) => canBuild(state, colony, kind, spot));
  looks.board = more ? { kind, cell: null, again: true } : NOTHING;
  session.changed();
}

const picture = (kind: Kind): string => urlOf(kind === 'command' ? 'command' : `icon-${kind}`);

const drying = (state: GameState, colony: Colony, cell: number): string => { const left = daysLeft(state, colony, cell); return left === null ? '' : `, for ${days(left * DAY)} more`; };

/** What the caretakers have done to it, and how long until our people have talked it loose. */
function tidying(state: GameState, b: Building): string | null {
  const { marks } = state.crisis, mark = marks.find(({ id }) => id === b.id);
  if (mark === undefined) return null;
  const many = talkers(state), wait = talkTicks(mark.left, many), late = !mark.glued && comesLate(state, mark, wait);
  const talk = talkedTo(state) !== mark ? 'Others come first: tap it again to change that.' : late ? `${many} talk to them, but will not be in time.` : `${many} talk to them: ${mark.glued ? 'free' : 'safe'} in ${days(wait)}.`;
  return `${mark.glued ? 'Glued by the caretakers.' : `Flagged: glued in ${days(mark.due - state.tick)}.`} ${talk}`;
}

function describe(state: GameState, colony: Colony, b: Building): string {
  if (!finished(b)) return 'Being built.';
  const tidied = tidying(state, b);
  if (tidied !== null) return tidied;
  if (b.hurt) return 'Damaged. Another hit will destroy it.';
  if (isClosed(state, b)) return 'Closed for good. Scrap it if you want the ground.';
  if (crewOf(state) === b && state.owned.answer === null) return `Its crew has had enough, and leaves with ${thisOne(state).toLowerCase()}. Open Trade to keep them, or to close it for good.`;
  if (b.shut === true) return 'Shut. It needs nobody, and costs nothing.';
  if (b.kind === 'mine' && oreUnder(colony, b.cell) === null) return 'The seam has run dry. Scrap it, and dig somewhere else.';
  if (!b.on) return 'Stopped: not enough power or workers.';
  const ore = oreUnder(colony, b.cell);
  if (b.kind === 'mine' && ore !== null) return isAllOut(state) ? 'Stopped: everybody is talking to the caretakers.' : digging(state, colony) === 0 ? 'Stopped by the red alert.' : `Digs ${digs(state, colony, b)} ${ORE[ore].name.toLowerCase()} a day${drying(state, colony, b.cell)}.`;
  if (b.kind === 'habitat') return `Houses ${housesHere(state, colony, b.cell)}.${isNoisy(colony, b.cell) ? ' The machines next door are loud.' : ''}`;
  if (b.kind === 'shield') return b.restUntil > state.tick ? 'Resting after three hits.' : `Ready for ${3 - b.hits} more ${b.hits === 2 ? 'hit' : 'hits'}.`;
  return ruleOf(state, b.kind);
}

function Standing({ session, building: b }: { readonly session: Session; readonly building: Building }): ReactElement {
  const { asked: sure, ask } = useSure<'scrap' | 'drill' | 'upgrade'>(), { state, colony, rock } = session, back = refundOf(state, b), { repairCost } = state.rules, drill = drillCost(state), deepens = canDeepen(state, colony, b), twin = canUpgrade(state, b), trouble = twin ? upgradeLacks(state, colony, b) : null, held = stuck(state, b);
  return (
    <section className="detail" aria-label={BUILDINGS[b.kind].name}>
      <img src={picture(b.kind)} alt="" />
      <div className="words"><h2>{BUILDINGS[b.kind].name}</h2><p>{describe(state, colony, b)}</p></div>
      <div className={`actions ${deepens || twin || isOwned(state) || (b.kind === 'popgun' && isComing(state, 'turret')) ? 'snug' : ''}`}>
        <button type="button" className="go dim" onClick={() => { putDown(session); }}>Close</button>
        {b.kind !== 'command' && (
          <button type="button" className={`go ${sure === 'scrap' ? 'hot' : 'dim'}`} disabled={held !== null} onClick={() => { ask('scrap', () => { session.send({ type: 'scrap', rock, cell: b.cell }); putDown(session); }); }}>
            {sure === 'scrap' ? 'Really scrap it?' : back === 0 ? 'Scrap for nothing' : `Scrap for ${back}`}{held !== null ? <small>{held}</small> : state.quick.deep.includes(b.id) && <small>The drill is lost</small>}
          </button>
        )}
        {deepens && (
          <button type="button" className={`go ${sure === 'drill' ? 'hot' : ''}`} data-testid="drill" disabled={state.credits < drill} onClick={() => { ask('drill', () => { session.send({ type: 'drill', rock, cell: b.cell }); }); }}>
            {sure !== 'drill' ? 'Deep drill' : drill === 0 ? 'Drill here?' : `Pay ${drill}?`}<small>{sure === 'drill' ? 'For good' : `${drill === 0 ? 'Free' : drill}, +${DRILL.crates} a day`}</small>
          </button>
        )}
        {b.kind === 'popgun' && isComing(state, 'turret') && <button type="button" className="go" data-testid="upgrade" disabled>Make it a twin turret<small>Plans in {days(landsIn(state, 'turret'))}</small></button>}
        {twin && (
          <button type="button" className={`go ${sure === 'upgrade' ? 'hot' : ''}`} data-testid="upgrade" disabled={trouble !== null} onClick={() => { ask('upgrade', () => { session.send({ type: 'upgrade', rock, cell: b.cell }); putDown(session); }); }}>
            {sure === 'upgrade' ? `Pay ${upgradeCost(state)}?` : 'Make it a twin turret'}<small>{trouble ?? (sure === 'upgrade' ? 'No shooting for a day' : `${upgradeCost(state)} cr`)}</small>
          </button>
        )}
        {isOwned(state) && b.kind !== 'command' && finished(b) && !isClosed(state, b) && <button type="button" className="go" data-testid="shut" onClick={() => { session.send({ type: 'shut', rock, cell: b.cell }); }}>{b.shut === true ? 'Open it' : 'Shut it'}<small>Free</small></button>}
        {b.kind === 'silo' && b.on && <button type="button" className="go" onClick={() => { session.open('barrage'); }}>Missiles</button>}
        {b.hurt && <button type="button" className="go" disabled={state.credits < repairCost} onClick={() => { session.send({ type: 'repair', rock, cell: b.cell }); }}>Repair, {repairCost}</button>}
      </div>
    </section>
  );
}

function Confirm({ session, kind, cell }: { readonly session: Session; readonly kind: Kind; readonly cell: number }): ReactElement {
  const { state, colony } = session, trouble = lacking(state, colony, kind), ore = oreUnder(colony, cell);
  return (
    <section className="detail" aria-label={`Build ${BUILDINGS[kind].name}`}>
      <img src={picture(kind)} alt="" />
      <div className="words">
        <h2>{kind === 'mine' && ore !== null ? `${ORE[ore].name} mine` : BUILDINGS[kind].name}</h2>
        <p>{effectHere(state, colony, kind, cell)}</p>
        {trouble !== null && <p className="red">{trouble}</p>}
      </div>
      <div className="actions">
        <button type="button" className="go dim" onClick={() => { putDown(session); }}>Cancel</button>
        <button type="button" className="go" data-testid="build" disabled={trouble !== null} onClick={() => { build(session); }}>{costToBuild(state, kind) === 0 ? 'Build it free' : `Build for ${costToBuild(state, kind)}`}</button>
      </div>
    </section>
  );
}

/** What is so good about them, in one line: the price of the turret itself has to stand below it. */
const BETTER: Readonly<Partial<Record<Kind, string>>> = { turret: 'Twice as fast as a pop gun.', catcher: 'Very fast, but only at missiles.' };
/**
 * The plans for a better turret, until they are here. This panel opens under the finger that tapped the card. So the
 * answer that pays is where Cancel was, and never where the question was asked: drumming on one place buys nothing.
 */
function Plans({ session, kind }: { readonly session: Session; readonly kind: Kind }): ReactElement {
  const { asked, ask, forget } = useSure<'buyPlans' | 'copyPlans'>(), { state } = session, coming = isComing(state, kind), lands = `Lands in ${days(landsIn(state, kind))}`, copy = sellsCopy(state, kind);
  const costs = { buyPlans: plansCost(kind), copyPlans: copyCost(kind) }, pay = (type: 'buyPlans' | 'copyPlans'): void => { ask(type, () => { session.send({ type, kind }); }); };
  const way = (id: string, name: string, type: 'buyPlans' | 'copyPlans', then: string): ReactElement => {
    const short = Math.ceil(costs[type] - state.credits);
    return <button type="button" className="go" data-testid={id} disabled={short > 0} onClick={() => { pay(type); }}>{name}, {costs[type]}<small>{short > 0 ? `Short ${short} cr` : then}</small></button>;
  };
  return (
    <section className="detail" aria-label={`Plans for the ${BUILDINGS[kind].name.toLowerCase()}`}>
      <img src={picture(kind)} alt="" />
      <div className="words"><h2>{BUILDINGS[kind].name}</h2><p>{BETTER[kind]}</p><p className="amber">{`Then ${costOf(state, kind)} each${kind === 'turret' ? `, or ${upgradeCost(state)} on a pop gun` : ''}`}</p></div>
      {asked !== null ? (
        <div className={`actions plans ${copy ? 'two' : ''}`}>
          <button type="button" className="go hot" data-testid="pay" onClick={() => { pay(asked); }}>Pay {costs[asked]}?</button>
          <button type="button" className="go dim rest" onClick={forget}>Not yet</button>
        </div>
      ) : (
        <div className={`actions plans ${copy ? 'two' : ''}`}>
          <button type="button" className="go dim" onClick={() => { putDown(session); }}>{coming ? 'Close' : 'Cancel'}</button>
          {coming ? <button type="button" className="go" data-testid="plans" disabled>Plans ordered<small>{lands}</small></button> : way('plans', copy ? 'Order' : 'Order the plans', 'buyPlans', lands)}
          {copy && way('copy', `${shortOf('hollum', state)}’s copy`, 'copyPlans', 'Now')}
        </div>
      )}
    </section>
  );
}

/** What there is to count there. */
function strengthOf(colony: Colony, tick: number, walls: number): string {
  const shields = colony.buildings.filter(({ kind }) => kind === 'shield').length, asleep = Math.max(0, ...colony.buildings.filter(isTurret).map(({ restUntil }) => restUntil - tick));
  return `${colony.buildings.length} buildings, ${guns(colony)}, ${shields === 0 ? 'no shield' : `${shields} ${shields === 1 ? 'shield' : 'shields'}`}.${walls > 0 ? ` ${walls} ${walls === 1 ? 'wall stands' : 'walls stand'} round the command.` : ''}${asleep > 0 ? ` The turrets sleep for ${days(asleep)}.` : ''}`;
}
/** A rock of somebody else's: only to be looked at. */
function Visit({ session }: { readonly session: Session }): ReactElement {
  const spot = beltRock(session.state, session.rock);
  return (
    <section className="detail" aria-label="Somebody else's rock">
      <img src={urlOf(spot === undefined ? 'map-rock-1' : mapArt(spot))} alt="" />
      <div className="words"><h2>{spot?.name ?? 'Not ours'}</h2><p>{spot?.broken === true ? 'Broken in four. Nobody is left here to mind that we look.' : hasAgents(session.state) ? strengthOf(session.colony, session.state.tick, wallsOf(session.state, session.colony.owner)) : 'Not our rock. We may look, and they know that we are looking.'}</p></div>
      <div className="actions"><button type="button" className="go dim" onClick={() => { session.visit(0); }}>Home to {rockName.is}</button><button type="button" className="go" onClick={() => { session.open('scan'); }}>Back to the map</button></div>
    </section>
  );
}

const inTrouble = (state: GameState, colony: Colony): boolean => { const s = supply(state, colony); return underAttack(colony) || colony.people > Math.min(s.air, s.water) || colony.buildings.some((b) => b.hurt); };
/** The rock of ours before or after the one on the screen, or null without one. Those that lie together are in the order in which they lie, and their buttons point to where they are. The others go round in a ring. */
function neighbour({ state, rock }: Session, step: 1 | -1): Colony | null {
  const where = (home: Colony): number => placeOf(state, home.rock)?.x ?? Infinity, ours = homes(state).sort((a, b) => (where(a) === where(b) ? 0 : where(a) - where(b))), n = ours.findIndex((home) => home.rock === rock);
  const next = ours.length < 2 || n < 0 ? undefined : ours[(n + step + ours.length) % ours.length];
  return next === undefined || (ours[n + step] === undefined && wayBetween(state, rock, next.rock) !== null) ? null : next;
}
const SWIPE = 70;
/** The rock that a pull so far sideways turns to. */
const turned = (session: Session, x: number): Colony | null => (Math.abs(x) > SWIPE ? neighbour(session, x < 0 ? 1 : -1) : null);
/** Buttons to our other rocks, with a mark on any that needs somebody. They are in the upper corners, where a rock never reaches. */
function Hop({ session }: { readonly session: Session }): ReactElement | null {
  const before = neighbour(session, -1), after = neighbour(session, 1), start = useRef<{ readonly id: number; readonly x: number } | null>(null), swiped = useRef(false), covered = session.call !== null || session.menu;
  // A call or the menu ends a swipe, as it ends any other drag.
  useEffect(() => { if (covered) start.current = null; }, [covered]);
  if (before === null && after === null && !besideHarbour(session.state)) return null;
  const to = (colony: Colony, back: boolean): ReactElement => {
    const trouble = inTrouble(session.state, colony), name = nameOf(session.state, colony.rock);
    return <button type="button" className={`${back ? '' : 'ahead'} ${trouble ? 'trouble' : ''}`} aria-label={`Go to ${name}${trouble ? ', which needs help' : ''}`} onClick={() => { session.visit(colony.rock); }}>{back && '‹ '}{trouble && '! '}{titleOf(session.state, colony.rock)}{!back && ' ›'}</button>;
  };
  const all = session.looks.board.all === true;
  if (all) return <div className="hop"><h2>One place</h2></div>;
  // With two rocks both ways lead to the same one, so one button will do.
  return (
    // A swipe that begins on a button is still a swipe, and not a press.
    <div className="hop" onPointerDown={(event) => { if (start.current !== null) return; start.current = { id: event.pointerId, x: event.clientX }; swiped.current = false; (event.target as Element).closest('button')?.setPointerCapture(event.pointerId); }}
      onPointerUp={(event) => { const from = start.current; if (from?.id !== event.pointerId) return; start.current = null; const next = turned(session, event.clientX - from.x); swiped.current = next !== null; if (next !== null) session.visit(next.rock); }}
      onPointerCancel={(event) => { if (start.current?.id === event.pointerId) start.current = null; }}
      onClickCapture={(event) => { if (event.detail > 0 && swiped.current) event.stopPropagation(); }}>
      {before !== null && before !== after && to(before, true)}<h2>{titleOf(session.state, session.rock)}</h2>{(placeOf(session.state, session.rock) !== null || (session.rock === 0 && besideHarbour(session.state))) && <button type="button" className={after === null ? 'ahead' : 'both'} data-testid="all" onClick={() => { stepBack(session); }}>See all</button>}{after !== null && to(after, false)}
    </div>
  );
}

/** A quick pull sideways turns to the next rock. Anything shorter was meant as a tap. */
function swipe(session: Session, board: Board, { from, to, phase }: Drag): CueName | null {
  const x = to.x - from.x, next = session.looks.board.all === true ? null : Math.abs(x) > Math.abs(to.y - from.y) * 1.5 ? turned(session, x) : null;
  if (phase !== 'drop') return null;
  if (next === null) return tapRock(session, board, to);
  session.visit(next.rock);
  return 'tap';
}

/** What the contract cannot be won without comes first. */
function tray(state: GameState): readonly Kind[] {
  const { buildings, goal } = contractOf(state), first = (kind: Kind): boolean => kind === 'silo' && (goal.kind === 'barrage' || state.sides.crated);
  return [...buildings.filter(first), ...buildings.filter((kind) => !first(kind))];
}

/** What has just become possible lights up once, so it has to be on the screen. It is the same function every time, so that it runs once and never fights the player's thumb. */
const intoSight = (card: HTMLElement | null): void => { card?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };

function RockPanel({ session }: { readonly session: Session }): ReactElement {
  const { state, colony } = session, look = session.looks.board, standing = look.cell === null ? undefined : at(colony, look.cell);
  if (look.all === true) return <AllPanel session={session} />;
  if (colony.owner !== 'us') return <Visit session={session} />;
  if (standing !== undefined) return <Standing key={standing.id} session={session} building={standing} />;
  if (look.kind !== null && !hasPlans(state, look.kind)) return <Plans session={session} kind={look.kind} />;
  if (look.kind !== null && look.cell !== null) return <Confirm session={session} kind={look.kind} cell={look.cell} />;
  return (
    <div className="tray" role="group" aria-label="Buildings">
      <Movers session={session} />
      {silos(colony) > 0 && (
        <button type="button" className="card" onClick={() => { session.open('barrage'); }}>
          <img src={urlOf('icon-blast')} alt="" draggable={false} /><b>Missiles</b><span className="green">{loadedNow(state)} of {siloRoom(state)}</span>
        </button>
      )}
      {tray(state).map((kind) => {
        const def = BUILDINGS[kind], locked = !hasPlans(state, kind), coming = locked && isComing(state, kind), without = locked ? (!coming && state.credits < plansCost(kind) ? '' : null) : lacking(state, colony, kind), wrong = look.cell !== null && !fits(state, colony, kind, look.cell);
        return (
          <button type="button" key={kind} className={`card ${locked ? 'locked' : ''} ${session.fresh.includes(kind) ? 'fresh' : ''} ${look.kind === kind ? 'on' : ''} ${without !== null || wrong ? 'off' : ''}`} aria-pressed={look.kind === kind} ref={session.fresh.includes(kind) ? intoSight : undefined} onAnimationEnd={() => { session.fresh = []; }} onClick={() => { choose(session, kind); }}>
            <img src={picture(kind)} alt="" draggable={false} />
            <b>{def.name}</b>
            <span className={without === null ? 'amber' : 'red'}>{coming ? <>Plans in<br />{days(landsIn(state, kind))}</> : locked ? <>Order plans<br />{plansCost(kind)} cr</> : without ?? (costToBuild(state, kind) === 0 ? 'Free' : `${costToBuild(state, kind)} cr`)}</span>
          </button>
        );
      })}
    </div>
  );
}

/** People for a rock that is a part of our place, whenever the advice asks for them. */
function Movers({ session }: { readonly session: Session }): ReactElement | null {
  const { state, colony, rock } = session, best = sendersTo(state, rock), { asked, ask } = useSure<'move'>(`${rock} ${best?.from} ${best?.trip.credits}`);
  // Whoever would have to come from far away is sent in Scan, which shows the way.
  if (best === null || !wantsPeople(state, colony) || !isBeside(state, best.from, rock)) return null;
  const { from, trip, refused } = best, coming = areComing(state, rock) ? 'On their way' : refused;
  return (
    <button type="button" className={`card ${coming !== null ? 'off' : ''}`} data-testid="movers" disabled={coming !== null} onClick={() => {
      const go = (): void => { session.send({ type: 'move', rock: from, to: rock }); };
      if (trip.credits === 0) go(); else ask('move', go);
    }}>
      <img src={urlOf('icon-habitat')} alt="" draggable={false} /><b>{asked === null ? 'Send people' : `Pay ${trip.credits}?`}</b><span className={coming === null ? 'green' : 'amber'}>{coming !== null ? called(coming) : `${trip.people} from ${called(nameOf(state, from))}, ${trip.days}\u00a0${trip.days === 1 ? 'day' : 'days'}`}</span>
    </button>
  );
}

/** Whoever lives on a rock, or nobody. */
const living = (people: number): ReactElement => (people === 0 ? <span className="red">Nobody lives here</span> : <span>{people} {people === 1 ? 'person' : 'people'}</span>);
/** All the rocks that lie together, from left to right as they are on the screen, each a way down to it. */
function AllPanel({ session }: { readonly session: Session }): ReactElement {
  const { state } = session, rocks = [{ rock: 0, at: { x: 0, y: 0 } }, ...state.joining.pieces].sort((a, b) => a.at.x - b.at.x);
  return (
    <div className="together" role="group" aria-label="Rocks">
      {rocks.map(({ rock }) => {
        const colony = colonyAt(state, rock), who = pieceOf(state, rock)?.who;
        if (colony === undefined) return null;
        const trouble = inTrouble(state, colony);
        return (
          <button type="button" key={rock} className={`card ${trouble ? 'trouble' : ''} ${colony.people === 0 ? 'empty' : ''}`} data-testid={`to-${rock}`} onClick={() => { session.visit(rock); }}>
            <img src={urlOf(who === undefined ? 'map-anvil' : `map-${who}`)} alt="" draggable={false} /><b>{trouble && '! '}{titleOf(state, rock)}</b>{living(colony.people)}
          </button>
        );
      })}
    </div>
  );
}

/** Every state of this panel is as tall as the others, so that the rock never jumps. */
const RockSlot = ({ session }: { readonly session: Session }): ReactElement => <div className="slot"><RockPanel session={session} /></div>;

export const rockView: View<'board'> = { id: 'rock', button: { name: 'Rock', icon: 'rock' }, scene: 'board', Panel: RockSlot, Over: Hop, tap: tapRock, drag: swipe };
