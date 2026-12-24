/** Fingers for the tests of every engine. */
import type { Page } from '@playwright/test';

export interface Finger { readonly id: number; readonly x: number; readonly y: number }
export type Touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', fingers: readonly Finger[]) => Promise<void>;
/**
 * Fingers on the screen. Without any, `touchEnd` lifts them all. Chromium can be given real ones. Other engines hear
 * the pointer events that a finger makes, sent as a browser does: to whatever the finger came down on.
 */
export async function touching(page: Page): Promise<Touch> {
  if (page.context().browser()?.browserType().name() === 'chromium' && process.env['MADE_FINGERS'] === undefined) {
    const wire = await page.context().newCDPSession(page);
    return async (type, fingers) => { await wire.send('Input.dispatchTouchEvent', { type, touchPoints: [...fingers] }); };
  }
  const down = new Map<number, Finger>();
  return async (type, fingers) => {
    const about = type === 'touchEnd' && fingers.length === 0 ? [...down.values()] : type === 'touchStart' ? fingers.filter(({ id }) => !down.has(id)) : fingers;
    for (const finger of about) { if (type === 'touchEnd') down.delete(finger.id); else down.set(finger.id, finger); }
    await page.evaluate(([name, points]) => {
      // What each finger came down on, and whether that has let go of it. Until it does, a touch never leaves.
      const held = ((window as unknown as { held?: Map<number, { on: Element; free: boolean }> }).held ??= new Map());
      for (const { id, x, y } of points) {
        const pointerId = 100 + id, under = document.elementFromPoint(x, y);
        const tell = (on: Element, what: string): void => { on.dispatchEvent(new PointerEvent(what, { pointerId, pointerType: 'touch', isPrimary: id === 1, clientX: x, clientY: y, bubbles: true, cancelable: true, composed: true, relatedTarget: what === 'pointerout' ? under : null })); };
        if (name === 'pointerdown') {
          const on = under ?? document.body, finger = { on, free: false };
          held.set(id, finger);
          on.hasPointerCapture = () => !finger.free;
          // It has it from the start, and a browser would refuse, because no such finger exists. A button may be asked for it as well as the picture in it.
          const take = Object.getOwnPropertyDescriptor(Element.prototype, 'setPointerCapture');
          Element.prototype.setPointerCapture = () => { finger.free = false; };
          on.releasePointerCapture = () => { finger.free = true; };
          tell(on, name);
          if (take !== undefined) Object.defineProperty(Element.prototype, 'setPointerCapture', take);
          Reflect.deleteProperty(on, 'hasPointerCapture');
          Reflect.deleteProperty(on, 'releasePointerCapture');
          continue;
        }
        const finger = held.get(id);
        if (finger === undefined) continue;
        if (name === 'pointermove' && finger.free && !finger.on.contains(under)) { tell(finger.on, 'pointerout'); held.delete(id); continue; }
        tell(finger.on, name);
        if (name === 'pointerup') held.delete(id);
      }
    }, [({ touchStart: 'pointerdown', touchMove: 'pointermove', touchEnd: 'pointerup' } as const)[type], about] as const);
  };
}
