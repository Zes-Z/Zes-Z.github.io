let controller = new AbortController();
let cleanups: Array<() => void> = [];
const timers = new Set<number>();

export const pageSignal = () => controller.signal;
export const onPageCleanup = (cleanup: () => void) => { cleanups.push(cleanup); };

export function disposePage(): void {
  controller.abort();
  for (const timer of timers) window.clearTimeout(timer);
  timers.clear();
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
}

export function beginPage(): void {
  disposePage();
  controller = new AbortController();
}

type PageEvents = WindowEventMap & DocumentEventMap & HTMLElementEventMap & {
  'funiki:sheet-open': CustomEvent;
  'funiki:intro-done': CustomEvent;
};

/** Page listeners expire together before Astro replaces the document body. */
export function listen<Key extends keyof PageEvents>(target: EventTarget | null | undefined,
  type: Key, listener: (event: PageEvents[Key]) => void, options: boolean | AddEventListenerOptions = {}): void {
  target?.addEventListener(type, listener as EventListener,
    { ...(typeof options === 'boolean' ? { capture: options } : options), signal: controller.signal });
}

export function pageObserver<Observer extends { disconnect(): void }>(observer: Observer): Observer {
  onPageCleanup(() => observer.disconnect());
  return observer;
}

export function pageTimeout(callback: () => void, delay: number): number {
  const signal = controller.signal;
  const timer = window.setTimeout(() => {
    timers.delete(timer);
    if (!signal.aborted) callback();
  }, delay);
  timers.add(timer);
  return timer;
}
