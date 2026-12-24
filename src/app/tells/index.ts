/** What every system has to say, the most pressing first. Trade is last, because it always has something. */
import { barrageTells } from './barrage';
import { beltTells } from './belt';
import { burnTells } from './burn';
import { colonyTells } from './colony';
import { crisisTells } from './crisis';
import { findsTells } from './finds';
import { fleetTells } from './fleet';
import { ordersTells } from './orders';
import { quickTells } from './quick';
import { raidTells } from './raid';
import { relationsTells } from './relations';
import { tradeTells } from './trade';
import type { Tells } from './tells';

export const TELLS: readonly Tells[] = [
  raidTells, crisisTells, burnTells, barrageTells, fleetTells, relationsTells, ordersTells, beltTells, findsTells, quickTells, colonyTells, tradeTells,
];
