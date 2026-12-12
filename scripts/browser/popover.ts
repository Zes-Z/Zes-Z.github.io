interface PopoverOptions {
  signal: AbortSignal;
  items: HTMLElement[];
  openDuration?: number;
  closeDuration?: number;
}

/** Soft menu scale/fade with staggered items; rapid toggles continue from the current frame. */
export function createPopover(menu: HTMLElement, { signal, items, openDuration = 440, closeDuration = 260 }: PopoverOptions) {
  let expanded = false;
  let animations: Animation[] = [];
  let revision = 0;
  const cancel = () => {
    animations.forEach(animation => animation.cancel());
    animations = [];
  };
  const setOpen = (open: boolean, immediate = false) => {
    if ((signal.aborted && open) || (expanded === open && !immediate)) return;
    expanded = open;
    const current = ++revision;
    const continuing = !menu.hidden && animations.some(animation => animation.playState === 'running');
    const elements = [menu, ...items];
    const frames = elements.map(element => {
      const style = getComputedStyle(element);
      return { opacity: style.opacity, transform: style.transform };
    });
    cancel();
    menu.inert = !open;
    menu.setAttribute('aria-hidden', String(!open));
    menu.style.pointerEvents = open ? 'auto' : 'none';
    menu.style.opacity = open ? '1' : '0';
    menu.style.visibility = open ? 'visible' : 'hidden';
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (immediate || reduced || typeof menu.animate !== 'function') {
      menu.hidden = !open;
      return;
    }
    menu.hidden = false;
    menu.style.visibility = 'visible';
    menu.style.transformOrigin = '50% 0%';
    animations = elements.map((element, index) => {
      const container = index === 0;
      const from = continuing || !open ? frames[index] : {
        opacity: '0', transform: container ? 'translateY(-8px) scale(.9)' : 'translateY(-8px)',
      };
      const to = open ? { opacity: '1', transform: container ? 'translateY(0) scale(1)' : 'translateY(0)' } : {
        opacity: '0', transform: container ? 'translateY(-5px) scale(.94)' : 'translateY(-5px)',
      };
      return element.animate([from, to], {
        duration: container ? (open ? openDuration : closeDuration) : (open ? 460 : closeDuration * .7),
        delay: container ? 0 : open ? 50 + (index - 1) * 45 : (index - 1) * 20,
        easing: open ? 'cubic-bezier(.22, 1, .36, 1)' : 'cubic-bezier(.55, .055, .675, .19)',
        fill: 'both',
      });
    });
    void Promise.all(animations.map(animation => animation.finished)).then(() => {
      if (revision !== current) return;
      menu.hidden = !expanded;
      menu.style.visibility = expanded ? 'visible' : 'hidden';
      cancel();
    }).catch(() => { /* A newer state or page swap cancelled this transition. */ });
  };
  signal.addEventListener('abort', () => setOpen(false, true), { once: true });
  setOpen(false, true);
  return setOpen;
}
