/** What every system has to say, the most pressing first. Trade is last, because it always has something. */
import { barrageTells } from './barrage';
import { beltTells } from './belt';
import { burnTells } from './burn';
import { colonyTells } from './colony';
import { courtTells } from './court';
import { crisisTells } from './crisis';
import { findsTells } from './finds';
import { fleetTells } from './fleet';
import { harbourTells } from './harbour';
import { joiningTells } from './joining';
import { ordersTells } from './orders';
import { ownedTells } from './owned';
import { patchesTells } from './patches';
import { quickTells } from './quick';
import { raidTells } from './raid';
import { relationsTells } from './relations';
import { lineTells } from './line';
import { sidesTells } from './sides';
import { stormTells } from './storm';
import { tradeTells } from './trade';
import type { Tells } from './tells';

export const TELLS: readonly Tells[] = [
  crisisTells, raidTells, burnTells, joiningTells, sidesTells, barrageTells, fleetTells, relationsTells, ordersTells, courtTells, stormTells, harbourTells, lineTells, beltTells, findsTells, quickTells, patchesTells, ownedTells, colonyTells, tradeTells,
];
