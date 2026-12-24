/** Choosing warheads, and drawing the line they fall along. Not built yet: no contract that opens it can be played. */
import type { ReactElement } from 'react';
import type { View } from './view';

function BarragePanel(): ReactElement { return <div className="slot" />; }

export const barrageView: View<'barrage'> = {
  id: 'barrage',
  scene: 'barrage',
  Panel: BarragePanel,
};
