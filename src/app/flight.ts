/** The way to each new place: where the beacons hang, who goes by, and what is said before Anvil gets there. */
import { contractsOf } from '@game/contracts';
import { goalLine } from '@game/goal';
import { placeFor } from '@game/joining';
import { mixSeed } from '@game/rng';
import { conditionOf, type Profile } from '@progress/profile';
import type { Flight, Passer, Way } from '@render/Flight';
import { CONDITIONS, QUIET } from './names';

/** The very first flight is slow, so that there is time to find out how to steer. Its beacons always hang in the same places. */
const FIRST = { start: 7, step: 5.5, lands: 4, across: [-56, 56, 0] } as const;
const LATER = { start: 4.2, step: 3.6, lands: 3.4 } as const;
/** How far to one side each beacon hangs. One flight can turn these round, so that left is right. */
const WAYS = [[56, -40, 30], [0, 62, -10], [-60, 8, 60], [44, 60, -34], [-20, -64, 26], [62, 0, -62]] as const;

/** Who goes by, and what the crew say of them. The first charter meets them in this order, and each one after it begins one further on. */
const PASSERS = [
  { ship: 'hauler', many: 1, said: 'There goes the hauler. It never waves.' },
  { ship: 'raider', many: 2, said: 'Two Chelk ships. They slowed down to count us.' },
  { ship: 'odo', many: 1, said: 'Uncle Odo, going the same way. He says that he is not.' },
  { ship: 'helion', many: 1, said: 'A ship from head office. Everybody look busy.' },
  { ship: 'raider', many: 3, said: 'Three Chelk ships, in a line. Even their engines are neat.' },
  { ship: 'grund', many: 1, said: 'A Grund ship. It has been overtaking us since breakfast.' },
  { ship: 'gunship', many: 1, said: 'That was a gunship. It has right of way, because it is a gunship.' },
  { ship: 'freighter', many: 2, said: 'Two freighters, and nobody aboard. They fly better than we do.' },
] as const satisfies readonly (Passer & { readonly said: string })[];

/** How long a word about a beacon stays before the rest goes on. */
const PRAISE_SECONDS = 1.5;
const PRAISE = ['Lined up.', 'Lovely.', 'Perfect. Hold it there.'] as const;

/** One flight, as the player hears of it. */
export class Voyage {
  readonly way: Way;
  readonly contract: number;
  readonly place: string;
  said: string;
  /** Whether each beacon reached so far was lit. */
  readonly beacons: boolean[] = [];
  steered = false;
  /** What is said, and from how many seconds after the start. */
  readonly #says: readonly { readonly from: number; readonly text: string }[];
  #praise = 0;

  constructor(profile: Profile) {
    const { tale, contract, charter, seed, joined, path } = profile, { name, goal, deadline } = contractsOf(tale)[contract], number = Number.parseInt(contract), first = charter === 1 && contract === '1';
    const roll = mixSeed(mixSeed(seed, number), 31), side = (roll & 8) === 0 ? 1 : -1, condition = conditionOf(profile), sky = condition === null ? QUIET : CONDITIONS[condition];
    const { start, step, lands } = first ? FIRST : LATER, across = first ? FIRST.across : (WAYS[(roll >>> 4) % WAYS.length] ?? WAYS[0]).map((x) => x * side);
    // In the new story nobody meets Odo out there once his ship is lost, nor the gunship once we have stopped it.
    const passes = tale !== null && number >= 3 ? PASSERS.filter(({ ship }) => ship !== 'odo' && !(ship === 'gunship' && path.includes('5a'))) : PASSERS;
    // Only one more fits through the hoops.
    const [beside] = joined ?? [], at = start + step * 1.15, passer = passes[(number + charter - 2) % passes.length] ?? PASSERS[0];
    this.way = { war: contract === '1', condition, beside: beside === undefined ? null : { who: beside.who, how: beside.how, at: placeFor(beside) }, gates: across.map((x, n) => ({ x, at: start + n * step })), over: start + 2 * step + lands, passer: { ship: passer.ship, many: passer.many, at, side } };
    this.contract = number;
    this.place = name;
    this.said = `${goalLine(goal)} by day ${deadline}.`;
    this.#says = [{ from: start * 0.75, text: `${sky.name}. ${sky.line}` }, { from: at + 0.5, text: passer.said }];
  }

  /** A word about each beacon, and then on with what there is to say of the place. Returns whether anything is new. */
  hear({ age, lit, passed, missed }: Omit<ReturnType<Flight['update']>, 'roar'>, dt: number): boolean {
    const { said } = this, reached = passed || missed;
    this.#praise = reached ? PRAISE_SECONDS : this.#praise - dt;
    if (reached) { this.beacons.push(passed); this.said = passed ? PRAISE[lit - 1] ?? '' : 'Missed one. Nobody saw.'; }
    else if (this.#praise <= 0) this.said = this.#says.filter(({ from }) => from <= age).at(-1)?.text ?? said;
    return reached || this.said !== said;
  }
}
