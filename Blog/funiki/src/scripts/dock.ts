import { bindPress } from '@tools/browser/press.ts';
import { createPopover } from '@tools/browser/popover.ts';
import { listen, pageSignal, pageTimeout } from './page';
import { getMotion } from './motion';
import siteConfig from '../../SiteConfig';
import { switchLanguage } from './language';

const avatarHintKey = 'funiki:avatar-hint-seen';
let avatarHintSeen = false;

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
  const animateMenu = createPopover(menu, {
    signal, items: menuItems,
    openDuration: siteConfig.dock.openDuration * 1000,
    closeDuration: siteConfig.dock.closeDuration * 1000,
  });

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

  // Show the language hint once per tab, after the avatar reaches the corner.
  try { avatarHintSeen ||= sessionStorage.getItem(avatarHintKey) === '1'; } catch { /* use in-memory state */ }
  let hintPending = false;
  const dismissHint = () => {
    avatarHintSeen = true;
    dockRoot.classList.remove('is-inviting');
    try { sessionStorage.setItem(avatarHintKey, '1'); } catch { /* use in-memory state */ }
  };
  const inviteToExplore = () => {
    if (avatarHintSeen || hintPending) return;
    hintPending = true;
    pageTimeout(() => {
      hintPending = false;
      if (avatarHintSeen || !dockShown || document.hidden
        || !document.documentElement.classList.contains('is-intro-done')
        || document.documentElement.classList.contains('is-sheet-open')) return;
      dismissHint();
      dockRoot.classList.add('is-inviting');
      pageTimeout(() => dockRoot.classList.remove('is-inviting'), 4200);
    }, 450);
  };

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
    inviteToExplore();
  };

  const hideDock = () => {
    if (!dockShown) return;
    dockShown = false;
    dockRoot.classList.remove('is-inviting');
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
    open = true;
    dockRootEl.classList.add('is-open');
    buttonEl.setAttribute('aria-expanded', 'true');
    animateMenu(true);
  }

  function closeMenu() {
    const dockRootEl = dockRoot!;
    const buttonEl = button!;
    if (!open) {
      return;
    }
    open = false;
    dockRootEl.classList.remove('is-open');
    buttonEl.setAttribute('aria-expanded', 'false');
    animateMenu(false);
  }

  closeMenu();
  if (!reduced) hideDock();

  const changeLanguage = () => {
    closeMenu();
    void switchLanguage();
  };
  listen(button, 'pointerenter', dismissHint);
  listen(button, 'pointerdown', dismissHint);
  listen(button, 'focus', dismissHint);
  listen(window, 'funiki:intro-done', () => { if (dockShown) inviteToExplore(); });
  listen(document, 'visibilitychange', () => { if (dockShown && !document.hidden) inviteToExplore(); });
  bindPress(button, {
    signal,
    onHold: () => { if (open) closeMenu(); else openMenu(); },
    onClick: event => {
      event.preventDefault();
      event.stopPropagation();
      changeLanguage();
    },
  });
  listen(button, 'keydown', event => {
    if (event.altKey && event.key.toLowerCase() === 'l') {
      event.preventDefault();
      if (!event.repeat) changeLanguage();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      openMenu();
      menuItems[0]?.focus();
    }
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

  listen(window, 'funiki:sheet-open', () => {
    closeMenu();
    dockRoot.classList.remove('is-inviting');
  });

  // Keep dock state correct once fonts are ready (hero height can shift).
  if (document.fonts?.ready) {
    document.fonts.ready.then(() => {
      if (signal.aborted) return;
      ScrollTrigger.refresh();
    });
  }
}
