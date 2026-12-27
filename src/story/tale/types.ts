/** What the new story needs beyond the shapes in ../types.ts. Data only, like everything here. */
import type { Call, Deed, Reply, Speaker, Talk } from '../types';
import type { ContractStory, StoryContractId } from '../contracts';

/** `somebody` is a voice from far away, that nobody here has ever heard. */
export type TaleSpeaker = Speaker | 'somebody';
/** Who or what is on the glass, when it is not simply whoever is speaking. */
export type TaleLook = 'hiding' | 'sos' | 'news' | 'recording' | 'advisor';
/** What the big choices set in motion: the flight to fetch Odo, and the two ways into the court. */
export type TaleDeed = Deed | 'rescue' | 'ask-vex' | 'storm-vex';

/** For whom something is said. What is not named here makes no difference to it. */
export interface Only {
  readonly path?: StoryContractId;
  /** Only once Odo has been fetched. */
  readonly guest?: true;
  readonly vex?: 'asked' | 'stormed';
  readonly elder?: 'asked' | 'pushed';
  /** How many of the first four recordings are still there, from and to. */
  readonly kept?: readonly [number, number];
  /** Only for whoever has heard this in the same charter, or has not: the id of a call that comes `once`, or what a reply `leaves`. */
  readonly heard?: string;
  readonly unheard?: string;
}

export interface TaleTalk extends Omit<Talk, 'who'> {
  readonly who: TaleSpeaker;
  readonly only?: Only;
  readonly look?: TaleLook;
  /** In a key scene, a lasting name for each line, by which its recorded voice will be found. Never change one. */
  readonly voiced?: readonly string[];
  /** What can be seen, or what the game itself says. It is always true. */
  readonly plain?: string;
}
/** Something said once, by anybody there is. */
export type Said = Pick<TaleTalk, 'who' | 'lines'>;
export interface TaleReply extends Omit<Reply, 'deed'> {
  readonly deed?: TaleDeed;
  /** Shown between the two taps, for what cannot be taken back. */
  readonly sure?: string;
  /** Kept until the charter ends, under this name, so that somebody can come back to it. */
  readonly leaves?: string;
  /** What is said to that, at once, one after another. */
  readonly after?: readonly TaleTalk[];
}
export interface TaleCall extends Omit<Call, 'who' | 'replies'>, TaleTalk {
  readonly replies: readonly TaleReply[];
  /** What Odo has to say about it, from the store room. He is wrong about Vex, and only he ever says so. */
  readonly odo?: string;
  /** Not again in the same charter, also when its contract has to be begun again. */
  readonly once?: true;
  /** It rings until somebody answers. */
  readonly rings?: true;
  /** `of` is the name of a picture in design/art/figures.json. */
  readonly news?: { readonly of: 'motkaj' | 'wren'; readonly headline: string; readonly under: string };
}

/** The first one that is `only` for this charter is the one that is said. */
export type OneOf = readonly TaleTalk[];
export interface TaleContract extends Omit<ContractStory, 'opening' | 'mid' | 'won' | 'forced' | 'lost' | 'war'> {
  readonly opening: readonly TaleCall[];
  readonly mid: readonly TaleCall[];
  readonly won: OneOf;
  /** Instead of that, for whoever took the harbour by force. */
  readonly forced?: TaleTalk;
  readonly lost: { readonly deadline: OneOf; readonly command: OneOf };
}

/** Something said in a key scene: each line under the lasting name of its recorded voice. */
export const spoken = (who: TaleSpeaker, words: Readonly<Record<string, string>>): Pick<TaleTalk, 'who' | 'lines' | 'voiced'> & { readonly voiced: readonly string[] } => ({ who, lines: Object.values(words), voiced: Object.keys(words) });

/** What a charter has settled so far, as far as the words need to know. */
export interface SoFar { readonly path: readonly string[]; readonly guest: boolean; readonly vex: 'asked' | 'stormed' | null; readonly elder: 'asked' | 'pushed' | null; readonly kept: number; /** What lasts for a charter, by the names in `Only`. */ readonly heard: readonly string[] }
export const isFor = (only: Only | undefined, { path, guest, vex, elder, kept, heard }: SoFar): boolean => only === undefined
  || (only.path === undefined || path.includes(only.path)) && (only.guest === undefined || guest) && (only.vex === undefined || only.vex === vex) && (only.elder === undefined || only.elder === elder)
  && (only.kept === undefined || kept >= only.kept[0] && kept <= only.kept[1])
  && (only.heard === undefined || heard.includes(only.heard)) && (only.unheard === undefined || !heard.includes(only.unheard));
