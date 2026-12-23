/** The shape of everything written for the game. Data only: what it does is decided by whoever reads it. */

export type Speaker = 'marlow' | 'vex' | 'odo' | 'elder' | 'crew' | 'helion';
export type Rival = 'kryll' | 'hollum' | 'grund';
export type Ore = 'greyline' | 'ember' | 'verdite' | 'nightglass';
export type TruthId = 'engineer' | 'clerk' | 'seller' | 'vote' | 'prospectus' | 'family';

/** A minus number is a cost. Every cost is named in the `likely` text beside it. */
export type Effect =
  | { readonly credits: number }
  | { readonly crates: { readonly ore: Ore; readonly n: number } }
  | { readonly people: number }
  | { readonly trust: { readonly who: Rival; readonly n: number } }
  | { readonly tank: 'air' | 'water' }
  | { readonly ship: 'scout' | 'fighter' | 'bastion' }
  /** How many rocks light up on the map. */
  | { readonly scan: number }
  /** This rock's mines dig double. */
  | { readonly rich: true }
  /** How many of our buildings are damaged. */
  | { readonly hurt: number }
  | { readonly raid: { readonly who: Rival; readonly ships: number } }
  /** Shows one of the current truth's `hints`. */
  | { readonly plateHint: true }
  | { readonly unlock: 'archive' };

/** Something said once, with nothing to decide. */
export interface Talk {
  readonly who: Speaker;
  readonly lines: readonly string[];
}

/** What a reply sets in motion that is not a simple gain or loss. */
export type Deed = 'truce' | 'deal' | 'side-elder' | 'side-odo' | 'side-nobody' | 'ram' | 'tell' | 'sell';

export interface Reply {
  readonly text: string;
  /** What it will probably cost or bring, in plain words. Always there when there is a cost. */
  readonly likely?: string;
  readonly effects?: readonly Effect[];
  readonly deed?: Deed;
}

/** A call waits until it is answered. */
export interface Call extends Talk {
  readonly id: string;
  /** When it comes, in plain English, for whoever wires it up. */
  readonly when: string;
  readonly replies: readonly Reply[];
}
