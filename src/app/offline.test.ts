import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Offline } from './offline';

class Worker extends EventTarget {
  state = 'installing';
  constructor(readonly version: string) { super(); }
  postMessage = vi.fn((asked: string, [port]: MessagePort[] = []) => { if (asked === 'which') port?.postMessage(this.version); });
  become(state: string): void { this.state = state; this.dispatchEvent(new Event('statechange')); }
}
class Registration extends EventTarget {
  active: Worker | null = null; waiting: Worker | null = null; installing: Worker | null = null;
  update = vi.fn(() => Promise.resolve());
  /** A new worker is found, and has fetched everything. */
  arrive(version = 'two'): Worker {
    const worker = this.installing = new Worker(version);
    this.dispatchEvent(new Event('updatefound'));
    if (this.active === null) this.active = worker; else this.waiting = worker;
    worker.become('installed');
    return worker;
  }
}
let registration: Registration, register: ReturnType<typeof vi.fn>;
beforeEach(() => {
  registration = new Registration();
  register = vi.fn(() => Promise.resolve(registration));
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  document.head.innerHTML = '<meta name="release" content="one">';
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: Object.assign(new EventTarget(), { register }) });
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); Reflect.deleteProperty(navigator, 'serviceWorker'); });

it('asks for the worker once', async () => {
  const offline = new Offline();
  await offline.start();
  await offline.start();
  expect(register).toHaveBeenCalledOnce();
});
it('does without one where there is none, where it is forbidden, and in a wrapped app', async () => {
  vi.stubGlobal('Capacitor', {});
  await new Offline().start();
  expect(register).not.toHaveBeenCalled();
  Reflect.deleteProperty(window, 'Capacitor');
  register.mockRejectedValue(new Error('Not in a private window'));
  await expect(new Offline().start()).resolves.toBeUndefined();
  Reflect.deleteProperty(navigator, 'serviceWorker');
  await expect(new Offline().start()).resolves.toBeUndefined();
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, get: () => { throw new DOMException('Forbidden', 'SecurityError'); } });
  await expect(new Offline().start()).resolves.toBeUndefined();
});
it('tries again when the net comes back before everything had arrived', async () => {
  await new Offline().start();
  window.dispatchEvent(new Event('online'));
  expect(register).toHaveBeenCalledTimes(2);
  registration.arrive();
  window.dispatchEvent(new Event('online'));
  expect(register).toHaveBeenCalledTimes(2);
});

describe('a new version', () => {
  it('is not what the first one is', async () => {
    const offline = new Offline();
    await offline.start();
    registration.arrive();
    expect(offline.ready).toBe(false);
  });
  it('is told of once it is all there, and waits until the player says so', async () => {
    const offline = new Offline(), told = vi.fn();
    registration.arrive();
    await offline.start();
    offline.watch(told);
    const worker = registration.arrive();
    await vi.waitFor(() => { expect(offline.ready).toBe(true); });
    expect(told).toHaveBeenCalledOnce();
    expect(worker.postMessage).not.toHaveBeenCalledWith('take over');
    offline.takeOver();
    expect(worker.postMessage).toHaveBeenCalledWith('take over');
  });
  it('is none when what waits is the release that the page is from', async () => {
    const offline = new Offline();
    registration.arrive();
    await offline.start();
    registration.arrive();
    await vi.waitFor(() => { expect(offline.ready).toBe(true); });
    registration.arrive('one');
    await vi.waitFor(() => { expect(offline.ready).toBe(false); });
  });
  it('covers the screen while it takes over, and comes from the net when the old one does not let go', async () => {
    const reload = vi.fn(), again = vi.fn();
    vi.stubGlobal('location', { reload });
    vi.stubGlobal('again', again);
    const offline = new Offline();
    registration.arrive();
    await offline.start();
    registration.arrive();
    await vi.waitFor(() => { expect(offline.ready).toBe(true); });
    navigator.serviceWorker.dispatchEvent(new Event('controllerchange'));
    expect(reload).not.toHaveBeenCalled();
    vi.useFakeTimers();
    offline.takeOver();
    expect(offline.leaving).toBe(true);
    navigator.serviceWorker.dispatchEvent(new Event('controllerchange'));
    expect(reload).toHaveBeenCalledOnce();
    expect(again).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10_000);
    // Nothing broke, so nothing is to be blamed on the save later.
    expect(again).toHaveBeenCalledExactlyOnceWith(false);
    expect(offline.leaving).toBe(true);
  });
  it('is told of when it was already on its way', async () => {
    registration.arrive();
    const worker = registration.installing = new Worker('two'), offline = new Offline();
    await offline.start();
    registration.waiting = worker;
    worker.become('installed');
    await vi.waitFor(() => { expect(offline.ready).toBe(true); });
  });
  it('is told of when it was already waiting', async () => {
    registration.arrive();
    registration.arrive();
    const offline = new Offline();
    await offline.start();
    await vi.waitFor(() => { expect(offline.ready).toBe(true); });
  });
  it('is looked for at every start and when the game is taken up again after hours, and not each time', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    registration.arrive();
    await new Offline().start();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(registration.update).toHaveBeenCalledOnce();
    vi.setSystemTime(Date.now() + 2 * 3_600_000);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(registration.update).toHaveBeenCalledTimes(2);
    vi.restoreAllMocks();
  });
});
