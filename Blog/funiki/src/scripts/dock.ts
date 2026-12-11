import { listen, pageSignal, pageTimeout } from './page';
import { getMotion, scrollToTarget } from './motion';
import siteConfig from '../../SiteConfig';
import { switchLanguage } from './language';

/**
 * Hero avatar → fixed top-left dock morph, plus the soft pop-over menu.
 */
export function initDock() {
  const signal = pageSignal();
  const hero = document.querySelector<HTMLElement>('[data-hero]');
  const heroAvatar = document.querySelector<HTMLElement>('[data-hero-avatar]');
  const morph = document.querySelector<HTMLElement>('[data-morph]');
  const dockRoot = document.querySelector<HTMLElement>('[data-dock]');
  const button = document.querySelector<HTMLButtonElement>('[data-dock-button]');
  const menu = document.querySelector<HTMLElement>('[data-dock-menu]');

  if (!hero || !heroAvatar || !morph || !dockRoot || !button || !menu) return;

  const { gsap, ScrollTrigger, reduced } = getMotion();
  const menuItems = Array.from(menu.querySelectorAll<HTMLElement>('[data-dock-item]'));

  /* -------------------------------------------------------------- */
  /* 1. scroll-linked morph                                          */
  /* -------------------------------------------------------------- */

  const START = () => Math.min(window.innerHeight * 0.06, 64);
  const END = () => window.innerHeight * 0.62;

  const measure = () => {
    const avatarRect = heroAvatar.getBoundingClientRect();
    const avatarDocTop = avatarRect.top + window.scrollY;
    const avatarDocLeft = avatarRect.left + window.scrollX;
    const size = avatarRect.width || heroAvatar.offsetWidth;
    const buttonRect = button.getBoundingClientRect();
    const dockSize = buttonRect.width || siteConfig.dock.size;
    const dx = buttonRect.left || siteConfig.dock.offset.x;
    const dy = buttonRect.top || siteConfig.dock.offset.y;

    return {
      startX: avatarDocLeft,
      avatarDocTop,
      startY: avatarDocTop - START(),
      size,
      endX: dx,
      endY: dy,
      endScale: dockSize / Math.max(1, size),
    };
  };

  let geometry = measure();
  const refreshGeometry = () => {
    geometry = measure();
    gsap.set(morph, { width: geometry.size, height: geometry.size });
  };
  refreshGeometry();

  let dockShown = false;
  let morphShown = false;

  const showMorph = () => {
    if (!morphShown) {
      morphShown = true;
      gsap.set(morph, { autoAlpha: 1 });
    }
  };

  const hideMorph = () => {
    if (morphShown) {
      morphShown = false;
      gsap.set(morph, { autoAlpha: 0 });
    }
  };

  const showHeroAvatar = () => {
    // During the curtain intro the hero choreography owns this element.
    if (!document.documentElement.classList.contains('is-intro-done')) return;
    gsap.set(heroAvatar, { autoAlpha: 1 });
  };

  const hideHeroAvatar = () => gsap.set(heroAvatar, { autoAlpha: 0 });

  const showDock = () => {
    if (dockShown) return;
    dockShown = true;
    dockRoot.removeAttribute('inert');
    dockRoot.setAttribute('aria-hidden', 'false');
    document.documentElement.classList.add('is-docked');
    gsap.set(dockRoot, { autoAlpha: 1 });
  };

  const hideDock = () => {
    if (!dockShown) return;
    dockShown = false;
    dockRoot.setAttribute('inert', '');
    dockRoot.setAttribute('aria-hidden', 'true');
    document.documentElement.classList.remove('is-docked');
    gsap.set(dockRoot, { autoAlpha: 0 });
    closeMenu();
  };

  const applyState = (progress: number) => {
    const p = Math.max(0, Math.min(1, progress));
    // Match the hero's upward velocity at the start, then arrive at the dock
    // with zero velocity. A direct blend from the scrolling hero position can
    // overshoot the dock and reverse direction just before the handoff.
    const blend = p * p * (3 - 2 * p);
    const { startX, startY, endX, endY, endScale } = geometry;
    const travel = END() - START();
    const y =
      (2 * p ** 3 - 3 * p ** 2 + 1) * startY +
      (-2 * p ** 3 + 3 * p ** 2) * endY -
      (p ** 3 - 2 * p ** 2 + p) * travel;
    gsap.set(morph, {
      x: startX + (endX - startX) * blend,
      y,
      scale: 1 + (endScale - 1) * blend,
    });
    if (p >= 1) {
      hideMorph();
      hideHeroAvatar();
      showDock();
      return;
    }
    if (p > 0) {
      hideDock();
      showMorph();
      hideHeroAvatar();
      return;
    }
    hideDock();
    hideMorph();
    showHeroAvatar();
  };

  if (!reduced) ScrollTrigger.create({
    trigger: hero,
    start: () => START(),
    end: () => END(),
    onRefreshInit: refreshGeometry,
    invalidateOnRefresh: true,
    onRefresh: (self) => applyState(self.progress),
    onUpdate: (self) => applyState(self.progress),
    onEnter: (self) => applyState(self.progress),
    onEnterBack: (self) => applyState(self.progress),
    onLeave: () => applyState(1),
    onLeaveBack: () => applyState(0),
  });

  if (reduced) {
    hideMorph();
    showHeroAvatar();
    showDock();
  }

  /* -------------------------------------------------------------- */
  /* 2. pop-over menu                                               */
  /* -------------------------------------------------------------- */

  let open = false;
  let lastScrollY = window.scrollY;

  function openMenu() {
    if (open) return;
    const dockRootEl = dockRoot!;
    const buttonEl = button!;
    const menuEl = menu!;
    open = true;
    dockRootEl.classList.add('is-open');
    buttonEl.setAttribute('aria-expanded', 'true');
    menuEl.removeAttribute('inert');
    menuEl.setAttribute('aria-hidden', 'false');
    menuEl.style.pointerEvents = 'auto';

    gsap.killTweensOf([menuEl, menuItems]);
    if (reduced) {
      gsap.set(menuEl, { autoAlpha: 1, scale: 1, y: 0 });
      gsap.set(menuItems, { autoAlpha: 1, y: 0 });
      return;
    }
    gsap.fromTo(
      menuEl,
      { autoAlpha: 0, scale: 0.9, y: -8, transformOrigin: '50% 0%' },
      {
        autoAlpha: 1,
        scale: 1,
        y: 0,
        duration: siteConfig.dock.openDuration,
        ease: 'power3.out',
        overwrite: true,
      }
    );
    gsap.fromTo(
      menuItems,
      { autoAlpha: 0, y: -8 },
      {
        autoAlpha: 1,
        y: 0,
        duration: 0.46,
        ease: 'power3.out',
        stagger: 0.045,
        delay: 0.05,
        overwrite: true,
      }
    );
  }

  function closeMenu() {
    const dockRootEl = dockRoot!;
    const buttonEl = button!;
    const menuEl = menu!;
    if (!open) {
      menuEl.style.pointerEvents = 'none';
      menuEl.setAttribute('inert', '');
      menuEl.setAttribute('aria-hidden', 'true');
      return;
    }
    open = false;
    dockRootEl.classList.remove('is-open');
    buttonEl.setAttribute('aria-expanded', 'false');
    menuEl.style.pointerEvents = 'none';
    menuEl.setAttribute('inert', '');
    menuEl.setAttribute('aria-hidden', 'true');

    gsap.killTweensOf([menuEl, menuItems]);
    gsap.to(menuEl, {
      autoAlpha: 0,
      scale: 0.94,
      y: -5,
      duration: siteConfig.dock.closeDuration,
      ease: 'power2.in',
      overwrite: true,
    });
    gsap.to(menuItems, {
      autoAlpha: 0,
      y: -5,
      duration: siteConfig.dock.closeDuration * 0.7,
      ease: 'power2.in',
      stagger: 0.02,
      overwrite: true,
    });
  }

  closeMenu();
  if (!reduced) hideDock();

  let holdTimer = 0;
  let held = false;
  let pressed: { id: number; x: number; y: number } | null = null;
  const cancelHold = () => {
    window.clearTimeout(holdTimer);
    pressed = null;
  };
  const changeLanguage = () => {
    cancelHold();
    closeMenu();
    void switchLanguage();
  };
  listen(button, 'pointerdown', event => {
    if (!event.isPrimary) return;
    if (event.button === 2) { held = false; cancelHold(); return; }
    if (event.button !== 0) return;
    held = false;
    pressed = { id: event.pointerId, x: event.clientX, y: event.clientY };
    holdTimer = pageTimeout(() => {
      held = true;
      closeMenu();
      scrollToTarget(0);
    }, 460);
  });
  listen(window, 'pointermove', event => {
    if (pressed?.id === event.pointerId && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > 8) cancelHold();
  }, { passive: true });
  listen(window, 'pointerup', cancelHold);
  listen(window, 'pointercancel', cancelHold);
  listen(window, 'blur', cancelHold);
  listen(button, 'contextmenu', event => {
    event.preventDefault();
    if (!held) changeLanguage();
  });
  listen(button, 'keydown', event => {
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      event.preventDefault();
      changeLanguage();
    } else if (event.key === 'Home') {
      event.preventDefault();
      closeMenu();
      scrollToTarget(0);
    }
  });

  listen(button, 'click', (event) => {
    event.stopPropagation();
    if (held) { held = false; return; }
    if (open) closeMenu();
    else openMenu();
  });

  listen(document, 'pointerdown', (event) => {
    if (!open) return;
    const target = event.target as Node | null;
    if (target && (dockRoot.contains(target) || menu.contains(target))) return;
    closeMenu();
  });

  listen(document, 'keydown', (event) => {
    if (event.key === 'Escape' && open) {
      closeMenu();
      button.focus({ preventScroll: true });
    }
  });

  listen(window, 
    'scroll',
    () => {
      const next = window.scrollY;
      if (open && Math.abs(next - lastScrollY) > 6) closeMenu();
      lastScrollY = next;
    },
    { passive: true }
  );

  menu.querySelectorAll('a').forEach((link) => {
    listen(link, 'click', () => closeMenu());
  });

  listen(window, 'funiki:sheet-open', closeMenu);

  // Keep dock state correct once fonts are ready (hero height can shift).
  if (document.fonts?.ready) {
    document.fonts.ready.then(() => {
      if (signal.aborted) return;
      ScrollTrigger.refresh();
    });
  }
}
