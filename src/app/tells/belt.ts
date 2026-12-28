import { beltRock, homes, isWreck } from '@game/belt';
import { flightOf, waitsFor } from '@game/freight';
import { supply } from '@game/colony';
import { standsAlone } from '@game/seeker';
import { ORE } from '@game/content';
import { colonyAt, underAttack, type GameState } from '@game/state';
import type { Tells } from './tells';
import { ownerOf } from '../story/who';
import { atStart } from '../story/people';
import { days } from './words';

export const nameOf = (state: GameState, rock: number): string => beltRock(state, rock)?.name ?? 'somewhere';
/** The same where it stands alone or comes first: "the Hold" is only written small inside a sentence. */
export const titleOf = (state: GameState, rock: number): string => atStart(nameOf(state, rock));
/** What a rock has, in as few words as will do. */
export function hasWhat(state: GameState, id: number): string {
  const rock = beltRock(state, id);
  if (rock === undefined) return '';
  if (isWreck(rock)) return 'a wreck. Nobody can live there.';
  const ores = rock.rich.map((ore) => ORE[ore].name.toLowerCase());
  return `${ores.length > 2 ? 'every ore there is' : ores.length === 0 ? 'nothing special' : `plenty of ${ores.join(' and ')}`}, ${rock.ice ? 'and ice.' : 'but no ice.'}`;
}

export const beltTells: Tells = {
  notes: {
    lit: ({ rock }, state) => `${titleOf(state, rock)}: ${hasWhat(state, rock)}`,
    salvage: ({ rock, credits }, state) => `Scrap on ${nameOf(state, rock)}: ${credits} credits.`,
    settled: ({ rock }, state) => `We have landed on ${nameOf(state, rock)}. It needs air, water and power.`,
    lent: ({ rock }, state) => `${titleOf(state, rock)} is ours for now, and so is its freighter.`,
    swept: ({ rock }, state) => `Late Fee has cleared the mines on the way to ${nameOf(state, rock)}.`,
    mined: ({ people, crates, tank }) => `An old mine went off. ${tank ? 'Half the tank leaked out.' : people > 0 ? 'One settler will not arrive.' : crates > 0 ? `${crates} crates are now stars.` : 'Nobody was hurt.'}`,
    toll: ({ rock, credits }, state) => (credits < 0 ? `${titleOf(state, rock)} took a toll of ${-credits} credits.` : `Somebody paid us a toll of ${credits} credits at ${nameOf(state, rock)}.`),
    claimed: ({ rock, who }, state) => `${ownerOf(who, state)} has settled ${nameOf(state, rock)}.`,
    late: ({ rock }, state) => `Somebody got to ${nameOf(state, rock)} first. Our people are coming home.`,
    'given up': ({ rock }, state) => `${titleOf(state, rock)} is lost. Whoever is left is coming home.`,
    robbed: () => 'Raiders have emptied a freighter. The crew are fine, and cross.',
    ambush: () => 'Raiders are after a freighter. Hold it in Scan until they give up.',
    setOff({ journey }, state) {
      const { kind, side, to } = journey, there = colonyAt(state, to);
      if (kind !== 'raid' || side === 'us' || there?.owner !== 'us') return null;
      if (journey.load.contempt === true) return `The gunship is on its way to ${nameOf(state, to)}!`;
      return `Raiders are on their way to ${nameOf(state, to)}!${to !== 0 && standsAlone(there) ? ' Build something on it, or it stands alone.' : ''}`;
    },
  },
  cues: {
    lit: { name: 'gate' }, salvage: { name: 'sell' }, settled: { name: 'built', pitch: -3 }, lent: { name: 'built', pitch: -3 }, swept: { name: 'boom', pitch: 5 }, mined: { name: 'boom', pitch: 1 }, toll: { name: 'sell', pitch: -6 }, claimed: { name: 'call', pitch: -4 }, late: { name: 'refuse' },
    'given up': { name: 'boom', pitch: -6 }, robbed: { name: 'boom', pitch: 2 }, ambush: { name: 'siren', pitch: -2 }, delivered: { name: 'sell', pitch: 2 }, freighter: { name: 'dock', pitch: 2 },
  },
  urgent(state, colony) {
    const others = homes(state).filter((home) => home !== colony), hit = others.find(underAttack);
    if (hit !== undefined) return `${titleOf(state, hit.rock)} is under attack!`;
    const { ambush, routes } = state.belt, prey = routes.find(({ id }) => id === ambush?.route);
    if (ambush !== null && prey !== undefined && !prey.held && flightOf(state, prey) === undefined) return `Raiders wait for the ${nameOf(state, prey.from)} freighter for ${days(ambush.until - state.tick)}. Hold it in Scan.`;
    const lone = others.find((home) => standsAlone(home) && state.belt.journeys.some(({ kind, side, to }) => kind === 'raid' && side !== 'us' && to === home.rock));
    if (lone !== undefined) return `Build something on ${nameOf(state, lone.rock)}, or it stands alone when the raiders come.`;
    const full = routes.find(({ aboard }) => aboard !== null);
    if (full !== undefined) return `A freighter waits. ${(waitsFor(state, full) ?? '').replace('Waiting to unload: the', 'The')}.`;
    const dry = others.find((home) => { const s = supply(state, home); return home.people > Math.min(s.air, s.water); });
    if (dry === undefined) return null;
    const s = supply(state, dry);
    return `${titleOf(state, dry.rock)} is short of ${s.air < s.water ? 'air' : 'water'}.`;
  },
};
