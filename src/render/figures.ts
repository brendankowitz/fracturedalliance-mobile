/** The faces in the pieces they were baked in. Laid over each other they are one picture, and that is how they look at rest. */
import table from '../../design/art/figures.json';

export type FigureId = keyof typeof table;
export type Place = readonly [x: number, y: number, wide: number, high: number, sheetX: number, sheetY: number];
export interface Baked { readonly size: readonly [wide: number, high: number]; readonly frame: readonly [wide: number, high: number]; readonly parts: Readonly<Record<string, Place>> }
export const FIGURES = table as unknown as Readonly<Record<FigureId, Baked>>;

/** What stays with the shoulders. Everything else goes with the head. Each list is from the back to the front. */
export const CHEST = ['body', 'coat', 'hand', 'collar', 'scarf', 'leaves', 'sprout', 'lock', 'lit'], HEAD = ['head', 'left', 'right', 'peek', 'down', 'say1', 'say2', 'focus1', 'focus2', 'flash1', 'flash2', 'twitch1', 'twitch2', 'glow', 'sweep1', 'sweep2', 'glint', 'wink', 'half', 'shut', 'monocle', 'hat', 'lamp', 'tag', 'feeler1', 'feeler2'];
/** What is only seen while something happens. */
export const PASSING: ReadonlySet<string> = new Set(['left', 'right', 'peek', 'down', 'say1', 'say2', 'focus1', 'focus2', 'flash1', 'flash2', 'twitch1', 'twitch2', 'glow', 'sweep1', 'sweep2', 'glint', 'wink', 'half', 'shut', 'sprout', 'lit']);
