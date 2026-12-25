import { broadcastDay } from '@game/court';
import { distance } from '@game/board';
import { DAY } from '@game/content';
import { WAY } from '@game/ram';
import { dayOf, type GameState, type Rival } from '@game/state';
import { ENDINGS } from '../../story/endings';
import { TRUTHS } from '../../story/truths';
import type { Talk } from '../../story/types';
import { toCall, type Call, type ContractCalls, type When } from './call';
import { isSilent } from './people';

const beside = (who: Rival): When => ({ court }) => court.phase === 'guard' && court.beside.includes(who);
const against = (who: Rival): When => ({ court }) => court.phase === 'guard' && court.against.includes(who);
const onTheWay = (day: number): When => (s) => s.court.phase === 'way' && !s.court.reached && dayOf(s) >= day;

/** Tribunal. Everybody we have dealt with comes to the door, on one side or the other. */
export const contract7: ContractCalls = {
  when: {
    '7-hello': () => true,
    '7-vex': () => true,
    '7-friend-elder': beside('grund'), '7-friend-odo': beside('hollum'), '7-friend-vex': beside('kryll'),
    '7-enemy-elder': against('grund'), '7-enemy-odo': against('hollum'), '7-enemy-vex': against('kryll'),
    '7-crew': onTheWay(30),
    '7-helion': onTheWay(45),
    '7-late': onTheWay(90),
    '7-steps': ({ court }) => court.phase === 'door',
  },
};

/** Whoever did it, coming to put a little of it right. */
export function helpCall(state: GameState, heard: readonly string[]): Call | null {
  const { court } = state, truth = TRUTHS.find(({ id }) => id === court.truth), id = `${court.truth}-help`;
  if (truth === undefined || court.phase !== 'guard' || !court.rang || heard.includes(id)) return null;
  const { call, note, replies = [{ text: 'Thank you', likely: note }] } = truth.tribunal;
  return toCall(state, { id, ...call, replies }, { deeds: { hire: [{ type: 'hire' }] } });
}

/** The days on which somebody says something while the record is read out. The crew count along with them. */
const ON_AIR = [2, 10, 12, 15, 18] as const;
/** The days after the record was taken aboard. The last word on that is said when the ship can be seen. */
const ON_THE_ROAD = [1, 5, 9] as const, IN_SIGHT = 34;
/** How far the last act has come, in lines, or -1 before the first. */
function line(state: GameState): number {
  const { court: { phase, since, buyer }, burn: { run }, belt: { map } } = state, days = (state.tick - since) / DAY + 1;
  switch (phase) {
    case 'way': case 'guard': case 'door': return -1;
    case 'ram': return run === null || run.phase !== 'flying' ? -1 : Math.min(4, Math.floor((1 - run.far / WAY.long) * 5.4));
    case 'tell': return ON_AIR.filter((day) => day <= broadcastDay(state)).length - 1;
    case 'sell': {
      const [anvil] = map, ship = map.find(({ id }) => id === buyer);
      return anvil !== undefined && ship !== undefined && distance(anvil, ship) < IN_SIGHT ? 3 : ON_THE_ROAD.filter((day) => day <= days).length - 1;
    }
  }
}
/** What is being said to us during the last act, over whatever else is going on. */
export function voice(state: GameState): Talk | null {
  const { phase } = state.court;
  if (phase === 'way' || phase === 'guard' || phase === 'door') return null;
  const said = ENDINGS[phase].during.slice(0, line(state) + 1).filter(({ who }) => !isSilent(state, who));
  return said.at(-1) ?? null;
}
