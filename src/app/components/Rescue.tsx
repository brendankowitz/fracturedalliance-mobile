/** What lies over the flight in which we fetch Odo: his window, which grows darker, what he says, and what to do. The whole picture is for the thumb. */
import { useEffect, useRef, type CSSProperties, type PointerEvent, type ReactElement } from 'react';
import type { Game } from '../Game';
import type { Fetching } from '../story/tale/rescue';
import { Figure } from './Figure';
import './rescue.css';

const ARROWS: Readonly<Record<string, readonly [number, number]>> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
/** Flies with the arrow keys, for as long as they are down. */
function useKeys(rescue: Fetching): void {
  useEffect(() => {
    const down = new Set<string>(), fly = (event: KeyboardEvent): void => {
      const { key } = event;
      if (!(key in ARROWS)) return;
      event.preventDefault();
      if (event.repeat) return;
      if (event.type === 'keydown') down.add(key); else down.delete(key);
      const ways = [...down].flatMap((one) => { const way = ARROWS[one]; return way === undefined ? [] : [way]; });
      rescue.steer(ways.reduce((sum, [x]) => sum + x, 0), ways.reduce((sum, [, y]) => sum + y, 0));
    }, letGo = (): void => { down.clear(); rescue.steer(0, 0); };
    window.addEventListener('keydown', fly);
    window.addEventListener('keyup', fly);
    window.addEventListener('blur', letGo);
    return () => { window.removeEventListener('keydown', fly); window.removeEventListener('keyup', fly); window.removeEventListener('blur', letGo); letGo(); };
  }, [rescue]);
}

export function RescueOver({ game, rescue }: { readonly game: Game; readonly rescue: Fetching }): ReactElement {
  const { flight: { air, phase }, said, hint, seen } = rescue, safe = phase === 'aboard' || phase === 'away' || phase === 'done';
  useKeys(rescue);
  const panel = useRef<HTMLDivElement>(null);
  // The picture keeps clear of the panel.
  useEffect(() => { const box = panel.current; if (box !== null) game.leave(box.offsetTop + box.offsetHeight, 0); }, [game, said]);
  const at = (event: PointerEvent): { x: number; y: number } => { const box = event.currentTarget.getBoundingClientRect(); return { x: event.clientX - box.left, y: event.clientY - box.top }; };
  return (
    <div className="rescue" data-testid="rescue" data-phase={phase} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); rescue.press(e.pointerId, at(e)); }} onPointerMove={(e) => { rescue.move(e.pointerId, at(e)); }}
      onPointerUp={(e) => { rescue.lift(e.pointerId); }} onPointerCancel={(e) => { rescue.lift(e.pointerId); }}>
      <div ref={panel} className="led">
        <div className="porthole" role="img" aria-label={safe ? 'Odo is safe' : `Odo's air: ${Math.ceil(air * 10) * 10} percent`} style={{ '--air': safe ? 1 : air } as CSSProperties}>
          <div><Figure who="odo_blanket" /></div>
        </div>
        <div><b className="blue">Odo</b><p role="status" data-testid="odo-says">{said}</p></div>
      </div>
      <div className="spacer" />
      {hint !== null && <p className="aside" data-testid="rescue-hint">{hint}{rescue.waits && window.matchMedia('(any-hover: hover) and (any-pointer: fine)').matches && <><br />Or hold down the arrow keys</>}</p>}
      {seen && <button type="button" className="go dim" data-testid="skip" onPointerDown={(e) => { e.stopPropagation(); }} onClick={() => { rescue.skip(); }}>Skip</button>}
    </div>
  );
}
