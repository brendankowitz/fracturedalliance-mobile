/** What the engines can do from the map: fly Anvil somewhere else, or into somebody. */
import type { ReactElement } from 'react';
import { beltRock, daysTo, drifted, SETTLERS } from '@game/belt';
import { distance, type Point } from '@game/board';
import { DAY } from '@game/content';
import { isAtHarbour } from '@game/harbour';
import { landsIn } from '@game/plans';
import { burnsADay, enginesOn, flightLeft, flightPlan, type FlightPlan } from '@game/move';
import { forecast, ramCosts, runLacks } from '@game/ram';
import { bondOf, RIVALS } from '@game/relations';
import { colonyAt, type Colony, type GameState } from '@game/state';
import { useSure } from '../components/useSure';
import { rockName } from '../rockName';
import type { Session } from '../Session';
import { atStart } from '../story/people';
import { shortOf } from '../story/who';
import { nameOf } from '../tells/belt';
import { days } from '../tells/words';
import { Card } from './Card';

/** Whether it is worth talking of moving the rock at all. */
export const canMove = (state: GameState): boolean => enginesOn(state) > 0 && state.burn.flight === null && !isAtHarbour(state);
/** Opens the card for a flight to a place, or beside a rock. */
export function planMove(session: Session, to: Point, beside: number | null): void {
  session.looks.map = { rock: beside, from: 0, pull: null, spot: { x: to.x, y: to.y, beside } };
  session.changed();
}
export const MoveButton = ({ session, beside, name, main = false }: { readonly session: Session; readonly beside: number; readonly name: string; /** Whether it is what the card is for. */ readonly main?: boolean }): ReactElement =>
  <button type="button" className={`go ${main ? '' : 'dim'}`} data-testid="move" onClick={() => { planMove(session, { x: 0, y: 0 }, beside); }}>{name}</button>;

const haulers = (n: number): string => (n === 1 ? 'the next hauler' : `the next ${n} haulers`);
/** The two rocks that would be nearest, with the days that people and freight take to each, then and now. */
function reach(state: GameState, { ends, flown }: FlightPlan, beside: number | null): string {
  const inDays = (steps: number): number => Math.max(1, Math.ceil(steps / SETTLERS.speed));
  const near = state.belt.map.filter(({ id, seen, look }) => id !== 0 && seen && look !== 'map-helion').map((rock) => ({ rock, then: inDays(distance(drifted(state, rock, flown), ends)), now: inDays(daysTo(state, 0, rock.id, 1)) }))
    .sort((a, b) => Number(b.rock.id === beside) - Number(a.rock.id === beside) || a.then - b.then).slice(0, 2);
  return `From there: ${near.map(({ rock, then, now }) => `${rock.name} ${days(then * DAY)}${then === now ? '' : `, not ${now}`}`).join('; ')}.`;
}

/** Everything that a flight costs and brings, before anything is burned. */
export function MoveCard({ session, spot, back, gone }: { readonly session: Session; readonly spot: Point & { readonly beside: number | null }; readonly back: () => void; readonly gone: () => void }): ReactElement {
  const { state } = session, plan = flightPlan(state, spot, spot.beside), { ember } = state.rocks[0].stores, short = plan.lasts < plan.days, { asked, ask } = useSure<'fly'>(`${spot.x} ${spot.y} ${spot.beside} ${plan.ember} ${short}`);
  const late = plan.missed > 0 && state.plans.coming.some(({ kind }) => landsIn(state, kind) <= plan.flown);
  const cost = plan.ember === 0 ? 'no ember' : `${plan.ember} ember`, has = `we have ${ember}`;
  return (
    <Card tall look="icon-engine" title={spot.beside === null ? 'Move the rock here' : `Move beside ${nameOf(state, spot.beside)}`} actions={
      <>
        <button type="button" className="go dim" onClick={back}>Back</button>
        <button type="button" className={`go wide ${asked === null ? '' : 'hot'}`} data-testid="fly" disabled={plan.trouble !== null} onClick={() => { ask('fly', () => { session.send({ type: 'fly', x: spot.x, y: spot.y, beside: spot.beside }); gone(); }); }}>
          {asked === null ? 'Light the engines' : short ? `Really go ${plan.lasts} of ${plan.days} days?` : `Really burn ${cost}?`}
        </button>
      </>
    }>
      {plan.trouble !== null ? <p className="red">{plan.trouble}.</p> : [
        short ? <p key="cost" className="amber">Needs {cost}, {has}. After {days(plan.lasts * DAY)} of {plan.days} we stop on the way.</p> : <p key="cost"><b>{days(plan.days * DAY)}, {cost}</b>{plan.ember === 0 ? '.' : `, ${has}.`}</p>,
        <p key="reach">{reach(state, plan, spot.beside)}</p>,
        plan.attack === null ? <p key="hauler" className={plan.missed > 0 ? 'amber' : ''}>{plan.missed > 0 ? (late ? `We miss ${haulers(plan.missed)}, and the plans. The one after brings them.` : `We miss ${haulers(plan.missed)}. The one after finds us.`) : 'The hauler finds us, but cannot land while we burn.'}</p>
          : <p key="raid" className={plan.attack.finds ? 'red' : 'green'}>{plan.attack.finds ? `Not far enough: the ${plan.attack.what} still ${plan.attack.what === 'missiles' ? 'find' : 'finds'} us.` : `The ${plan.attack.what} will find nobody.`}{plan.missed > 0 ? ` We miss ${haulers(plan.missed)}${late ? ', and the plans' : ''}.` : ''}</p>,
      ]}
    </Card>
  );
}

/** Anvil on its way: how long it has to go, and a way to stop it. */
export function UnderWay({ session, close }: { readonly session: Session; readonly close: () => void }): ReactElement {
  const { state } = session, { flight } = state.burn, { asked, ask } = useSure<'halt'>(), a = burnsADay(state), engines = enginesOn(state), to = flight?.beside ?? null;
  return (
    <Card look="icon-engine" title={to === null ? 'Under way' : `On our way to ${nameOf(state, to)}`} actions={
      <>
        <button type="button" className="go dim" onClick={close}>Close</button>
        <button type="button" className={`go ${asked === null ? 'dim' : 'hot'}`} data-testid="halt" onClick={() => { ask('halt', () => { session.send({ type: 'halt' }); }); }}>{asked === null ? 'Stop here' : 'Really stop here?'}</button>
        <button type="button" className="go" onClick={() => { session.visit(0); }}>Go there</button>
      </>
    }>
      {engines === 0 ? <p className="red">No engine runs. If none starts within {days(flightLeft(state))}, we stop here.</p> : <p>{days(flightLeft(state))} to go. {a === 0 ? 'It burns no ember.' : `It burns ${a} ember a day, and we have ${state.rocks[0].stores.ember}.`}</p>}
    </Card>
  );
}

/** What it does to us in the eyes of all three, whether their command breaks or not. */
function grief(state: GameState, { rock, owner }: Colony): string {
  const { lost, truce, blamed } = ramCosts(state, rock), others = RIVALS.filter((who) => who !== owner && lost[who] > 0 && bondOf(state, who) === null).map((who) => `, ${shortOf(who, state)} −${lost[who]}`);
  if (blamed !== null) return `${atStart(shortOf(blamed, state))} gets the blame, so it costs no trust.`;
  return `${truce ? 'Truce over. ' : ''}Trust: ${owner === 'us' ? '' : shortOf(owner, state)} 0 and a grudge${others.join('')}.`;
}

/** Flying into somebody. The first tap says what it will cost, and what is likely to be left. */
export function RamButton({ session, rock, short, asked, ask }: { readonly session: Session; readonly rock: number; readonly short: boolean; readonly asked: boolean; readonly ask: (yes: () => void) => void }): ReactElement {
  return <button type="button" className={`go ${asked ? 'hot' : ''}`} data-testid="ram" disabled={runLacks(session.state, rock) !== null} onClick={() => { ask(() => { session.send({ type: 'ram', rock }); }); }}>{asked ? (short ? 'Sure?' : 'Really ram them?') : short ? 'Ram' : 'Ram it'}</button>;
}
export function RamWords({ state, rock }: { readonly state: GameState; readonly rock: number }): readonly ReactElement[] | null {
  const target = colonyAt(state, rock), a = burnsADay(state);
  if (target === undefined || beltRock(state, rock) === undefined) return null;
  const { least, most, breaks } = forecast(state, target);
  return [
    <p key="cost" className="amber">{a === 0 ? '' : `Costs ${a} ember. `}We keep {least === most ? most : `${least} to ${most}`}% of {rockName.is}. Their command {breaks === 'easily' ? 'breaks' : breaks === 'overburning' ? 'breaks if we overburn' : 'is too strong for us'}.</p>,
    <p key="trust" className={ramCosts(state, rock).blamed === null ? 'red' : 'green'}>{grief(state, target)}</p>,
  ];
}
