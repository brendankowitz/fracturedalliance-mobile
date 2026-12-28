/** The music, as it lies in design/music. It is fetched when it is due, and is not kept with the rest of the game. */
const FILES = import.meta.glob<string>('../../../design/music/*.mp3', { eager: true, query: '?url', import: 'default' });
export type Piece = 'title' | 'calm-1' | 'calm-2' | 'battle';
export const tuneUrl = (piece: Piece): string | undefined => FILES[`../../../design/music/${piece}.mp3`];
