import { navigate } from 'astro:transitions/client';
import { bindPress } from '@tools/browser/press.ts';

let cleanup: (() => void) | null = null;
let changingLanguage = false;

export function initAvatarDock() {
  const dock = document.querySelector<HTMLElement>('[data-avatar-dock]');
  const trigger = dock?.querySelector<HTMLButtonElement>('[data-avatar-fixed]');
  const menu = dock?.querySelector<HTMLElement>('[data-avatar-actions]');
  if (!dock || !trigger || !menu) return;
  if (trigger.dataset.bound === 'true') return;
  cleanup?.();
  cleanup = null;

  const controller = new AbortController();
  const options = { signal: controller.signal };
  const links = Array.from(menu.querySelectorAll<HTMLAnchorElement>('[data-avatar-action]'));
  function setOpen(open: boolean, focusFirst = false) {
    dock!.dataset.open = String(open);
    trigger!.setAttribute('aria-expanded', String(open));
    menu!.setAttribute('aria-hidden', String(!open));
    menu!.inert = !open;
    if (open && focusFirst) links[0]?.focus();
  }

  const changeLanguage = () => {
    const href = trigger.dataset.languageHref;
    if (!href || changingLanguage || document.documentElement.classList.contains('is-switching')) return;
    setOpen(false);
    const destination = new URL(href, location.href);
    destination.search = location.search;
    destination.hash = location.hash;
    changingLanguage = true;
    void navigate(destination.href, { sourceElement: trigger }).finally(() => { changingLanguage = false; });
  };
  const cancelPress = bindPress(trigger, {
    signal: controller.signal,
    onHold: changeLanguage,
    onClick: event => {
      event.preventDefault();
      event.stopPropagation();
      if (!changingLanguage && !document.documentElement.classList.contains('is-transitioning')) setOpen(dock.dataset.open !== 'true');
    },
  });
  trigger.addEventListener('keydown', event => {
    if (event.altKey && event.key.toLowerCase() === 'l') {
      event.preventDefault();
      if (!event.repeat) changeLanguage();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      cancelPress();
      setOpen(true, true);
    }
  }, options);

  menu.addEventListener('keydown', (event) => {
    const index = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      event.preventDefault();
      links[(index + 1) % links.length]?.focus();
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      event.preventDefault();
      links[(index - 1 + links.length) % links.length]?.focus();
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      links[event.key === 'Home' ? 0 : links.length - 1]?.focus();
    }
  }, options);
  links.forEach((link) => link.addEventListener('click', () => { setOpen(false); }, options));

  document.addEventListener('pointerdown', (event) => {
    if (!dock.contains(event.target as Node)) setOpen(false);
  }, options);
  document.addEventListener('focusin', (event) => {
    if (!dock.contains(event.target as Node)) setOpen(false);
  }, options);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && dock.dataset.open === 'true') {
      event.preventDefault();
      setOpen(false);
      trigger.focus();
    }
  }, options);
  document.addEventListener('astro:before-preparation', () => {
    cancelPress();
    setOpen(false);
  }, options);
  document.addEventListener('astro:before-swap', () => { cleanup?.(); }, options);
  window.addEventListener('blur', () => {
    cancelPress();
    setOpen(false);
  }, options);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelPress();
      setOpen(false);
    }
  }, options);

  setOpen(false);
  trigger.dataset.bound = 'true';
  cleanup = () => {
    cancelPress();
    setOpen(false);
    delete trigger.dataset.bound;
    controller.abort();
  };
}
