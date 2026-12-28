import { HALLS } from './Halls';
import { ODO } from './Odo';
import { OPENING } from './Opening';
import type { SceneId, Telling } from './tell';

export const TELLINGS: Readonly<Record<SceneId, Telling>> = { opening: OPENING, halls: HALLS, odo: ODO };
