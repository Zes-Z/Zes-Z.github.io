interface PressOptions {
  signal: AbortSignal;
  onHold: () => void;
  onClick?: (event: MouseEvent) => void;
  holdMs?: number;
}

// Survives an Astro document swap while the held pointer is still down.
let suppressPointerClick = false;
let guardingRelease = false;

function guardReleaseClick(): void {
  if (guardingRelease) return;
  guardingRelease = true;
  // An expanding menu can move a link under the held finger. Its release click
  // must be consumed even when it targets that link or a newly swapped page.
  document.addEventListener('pointerdown', event => {
    if (event.isPrimary && event.button === 0) suppressPointerClick = false;
  }, { capture: true });
  document.addEventListener('click', event => {
    if (event.detail === 0 || !suppressPointerClick) return;
    suppressPointerClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, { capture: true });
}

/** A tap acts on click; a stationary hold acts once and consumes its release click. */
export function bindPress(element: HTMLElement, { signal, onHold, onClick, holdMs = 560 }: PressOptions): () => void {
  guardReleaseClick();
  const options = { signal };
  let pointer: { id: number; x: number; y: number } | undefined;
  let timer = 0;
  let held = false;

  const clear = () => {
    window.clearTimeout(timer);
    timer = 0;
    pointer = undefined;
    element.removeAttribute('data-pressing');
  };
  const cancel = () => {
    if (pointer) suppressPointerClick = true;
    clear();
  };

  element.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    clear();
    held = false;
    suppressPointerClick = false;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    element.setAttribute('data-pressing', '');
    timer = window.setTimeout(() => {
      if (!pointer || !element.isConnected || document.hidden) return;
      held = true;
      suppressPointerClick = true;
      onHold();
    }, holdMs);
  }, options);
  window.addEventListener('pointermove', event => {
    if (pointer?.id === event.pointerId && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) > 10) cancel();
  }, { ...options, passive: true });
  window.addEventListener('pointerup', event => {
    if (pointer?.id !== event.pointerId) return;
    if (held) event.preventDefault();
    clear();
  }, { ...options, capture: true });
  window.addEventListener('pointercancel', event => {
    if (pointer?.id === event.pointerId) cancel();
  }, options);
  window.addEventListener('blur', cancel, options);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); }, options);
  element.addEventListener('dragstart', event => { event.preventDefault(); cancel(); }, options);
  element.addEventListener('contextmenu', event => {
    // Prevent the mobile image callout while leaving desktop right-click available.
    if (pointer || held) event.preventDefault();
  }, options);
  element.addEventListener('click', event => {
    clear();
    suppressPointerClick = false;
    onClick?.(event);
  }, { ...options, capture: true });
  signal.addEventListener('abort', clear, { once: true });
  return cancel;
}
