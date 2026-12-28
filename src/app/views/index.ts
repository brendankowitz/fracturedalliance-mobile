import { barrageView } from './BarrageView';
import { burnView } from './BurnView';
import { commsView } from './CommsView';
import { dockView } from './DockView';
import { fleetView } from './FleetView';
import { joiningView } from './JoiningView';
import { lineView } from './LineView';
import { rockView } from './RockView';
import { scanView } from './ScanView';
import { tradeView } from './TradeView';
import type { View, ViewId } from './view';

/** In the order of their buttons. */
export const VIEWS: Readonly<Record<ViewId, View>> = {
  scan: scanView, rock: rockView, fleet: fleetView, trade: tradeView, comms: commsView, barrage: barrageView, burn: burnView, joining: joiningView, dock: dockView, line: lineView,
};
