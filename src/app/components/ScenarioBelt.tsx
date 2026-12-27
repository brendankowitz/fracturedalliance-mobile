/** The two open belts after the new story, before and after a round. Neither has a captain, a sky or a code of its own. */
import type { ReactElement } from 'react';
import { codeOf } from '@game/code';
import { ALONE, PEOPLES, staysHome } from '@game/patches';
import { kindOf, scoreOf, SUPPER_SCORE } from '@game/quick';
import type { Scenario } from '@game/rules';
import type { GameState } from '@game/state';
import { LEFT_BY } from '@progress/profile';
import { urlOf } from '@render/pictures';
import type { Game } from '../Game';
import { taleWords } from '../story/told';
import { PEOPLE_HERE } from '../tells/patches';
import { Deck } from './Deck';
import { Sign } from './Sign';
import { useSure } from './useSure';

const many = (n: number, one: string, more = `${one}s`): string => `${n} ${n === 1 ? one : more}`;
/** A score in words. The one where peoples come to trade counts two things. */
export function scoreSaid(scenario: Scenario, score: number): string {
  return scenario === 'owned' ? `${many(score, 'hauler')} seen off` : `${many(Math.floor(score / SUPPER_SCORE), 'supper')}, ${many(score % SUPPER_SCORE, 'ship')} filled`;
}

/** Concord, as the ending has left it: in pieces with a light on each, or whole and dark but for one. */
export function Concord({ scenario }: { readonly scenario: Scenario }): ReactElement {
  return (
    <div className={`concord ${scenario}`} aria-hidden="true">
      {PEOPLES.map((who, n) => <div key={who} className={`patch p${n}`}><img src={urlOf(who === 'us' ? 'map-anvil' : `map-rock-${n + 2}`)} alt="" />{scenario === 'patches' ? <Sign who={who} /> : null}</div>)}
    </div>
  );
}

export function ScenarioLobby({ game, scenario }: { readonly game: Game; readonly scenario: Scenario }): ReactElement {
  const { TALE_BELTS, TALE_ENDINGS } = taleWords(), { name, differs, tip } = TALE_BELTS[scenario], { asked, ask } = useSure<Scenario>(), { quickRun, quickBest } = game.profile, best = quickBest[scenario];
  const mine = quickRun !== null && quickRun.quick.scenario === scenario, sure = asked === scenario;
  const start = (): void => { if (quickRun === null) game.startBelt(); else ask(scenario, () => { game.startBelt(); }); };
  return (
    <>
      <div className="led about" data-testid={`belt-${scenario}`}>
        <h2>{name}</h2>
        <p className="blue">{TALE_ENDINGS[LEFT_BY[scenario]].belt.note}</p>
        <p>{differs}</p>
        <p className="faint">{tip}</p>
        {best !== undefined && <p className="amber">Best: {scoreSaid(scenario, best)}</p>}
      </div>
      {mine
        ? <button type="button" className="go whole" data-testid="belt-on" onClick={() => { game.carryOnBelt(); }}>Carry on<small>{scoreSaid(scenario, scoreOf(quickRun))} so far</small></button>
        : <button type="button" className={`go whole ${sure ? 'hot' : ''}`} data-testid="belt-start" onClick={start}>{sure ? 'Throw the other belt away?' : 'Start'}{quickRun !== null && <small>{sure ? `${quickRun.quick.scenario === null ? codeOf(quickRun.seed) ?? 'It' : TALE_BELTS[quickRun.quick.scenario].name} ends here` : 'You have another belt half played'}</small>}</button>}
    </>
  );
}

function whyOver(state: GameState, scenario: Scenario): string {
  if (!state.rocks[0].buildings.some(({ kind }) => kind === 'command')) return 'Raiders destroyed the command building.';
  if (scenario === 'owned') return state.rocks[0].people > 0 ? 'You closed this belt yourself.' : 'Nobody is left to work here.';
  const home = PEOPLES.filter((who) => staysHome(state, who));
  return home.length < ALONE ? 'You closed this belt yourself.' : `The ${home.map((who) => PEOPLE_HERE[who]).join(' and the ')} stay at home.`;
}
export function ScenarioOver({ game, state, scenario, before }: { readonly game: Game; readonly state: GameState; readonly scenario: Scenario; /** The best until now. */ readonly before: number }): ReactElement {
  const words = taleWords().TALE_BELTS[scenario], score = scoreOf(state), record = score > before;
  return (
    <Deck game={game} label="The belt is closed" hero={<Concord scenario={scenario} />}>
      <div className="led center" data-testid={`over-${kindOf(state)}`}>
        <h2 className={record ? 'green' : ''}>{record ? 'A new best' : words.name}</h2>
        <p className="amber">{scoreSaid(scenario, score)}</p>
        <p className="blue">{whyOver(state, scenario)}</p>
        <p>{record ? words.record : score === 0 ? words.nothing : score === before ? 'That equals your best.' : `Your best: ${scoreSaid(scenario, before)}.`}</p>
      </div>
      <button type="button" className="go whole" data-testid="another" onClick={() => { game.offerBelt(); game.offerScenario(scenario); }}>Once more</button>
      <button type="button" className="go dim whole" onClick={() => { game.title(); }}>Title</button>
    </Deck>
  );
}
