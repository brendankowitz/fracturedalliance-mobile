import type { Page } from '@playwright/test';

export interface Finger { readonly id: number; readonly x: number; readonly y: number }
type Touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', fingers: readonly Finger[]) => Promise<void>;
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
      const held = ((window as unknown as { held?: Map<number, Element> }).held ??= new Map<number, Element>());
      for (const { id, x, y } of points) {
        if (name === 'pointerdown') held.set(id, document.elementFromPoint(x, y) ?? document.body);
        held.get(id)?.dispatchEvent(new PointerEvent(name, { pointerId: 100 + id, pointerType: 'touch', isPrimary: id === 1, clientX: x, clientY: y, bubbles: true, cancelable: true, composed: true }));
        if (name === 'pointerup') held.delete(id);
      }
    }, [({ touchStart: 'pointerdown', touchMove: 'pointermove', touchEnd: 'pointerup' } as const)[type], about] as const);
  };
}

export const between = (a: { x: number; y: number }, b: { x: number; y: number }, part: number): { x: number; y: number } => ({ x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part });
