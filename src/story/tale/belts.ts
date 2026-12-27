/** The two open belts after the new story. Each is there for whoever has seen the ending that it follows from. What is said in them comes with the endings. */
export interface TaleBelt {
  readonly name: string;
  /** What is different here, in one sentence. */
  readonly differs: string;
  /** For somebody who has never played it. */
  readonly tip: string;
  /** Under a best score, a new one, and a round in which nothing came of it. */
  readonly record: string;
  readonly nothing: string;
}
export const TALE_BELTS: Readonly<Record<'patches' | 'owned', TaleBelt>> = {
  patches: {
    name: 'In patches',
    differs: 'No hauler comes: two ships at a time each want an ore of their own, and whoever is left short twice stays at home.',
    tip: 'It ends when two peoples stay at home at once. Every fifth visit is supper, and everybody wants verdite.',
    record: 'Odo has put it on the wall, next to the soup.', nothing: 'The first ship is the hard one. Dig a little of everything.',
  },
  owned: {
    name: 'All yours',
    differs: 'You start rich, but nobody ever moves in, and every hauler takes some of your people away with it.',
    tip: 'Pay whoever has had enough, or close what they work in for good. It ends when nobody is left.',
    record: 'There is nobody to tell.', nothing: 'They were gone before the hauler was.',
  },
};
