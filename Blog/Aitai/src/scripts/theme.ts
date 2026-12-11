import { siteConfig } from '../../SiteConfig';
import type { ThemeId } from '../types';
import { themeBg, themeColor, isTheme } from '../theme/palettes';

const STORAGE_KEY = 'aitai-theme';
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let timers: number[] = [];
let switching = false;
let docBound = false;
let pendingTheme: ThemeId | null = null;

function applyTheme(theme: ThemeId) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.codeScheme = theme === 'dawn' ? 'light' : 'dark';
  root.style.colorScheme = theme === 'dawn' ? 'light' : 'dark';
  try { localStorage.setItem(STORAGE_KEY, theme); } catch {}
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = themeColor[theme];
}

function updateOrb(theme: ThemeId, announce = false) {
  const orb = document.querySelector<HTMLElement>('[data-theme-orb]');
  const trigger = orb?.querySelector<HTMLButtonElement>('[data-theme-trigger]');
  if (!trigger) return;
  const name = trigger.getAttribute('data-theme-name-' + theme) || theme;
  trigger.setAttribute('aria-label', trigger.dataset.label + ' · ' + name);
  const status = orb?.querySelector<HTMLElement>('[data-theme-status]');
  if (status && announce) status.textContent = name;
}

function commitTheme(theme: ThemeId) {
  applyTheme(theme);
  updateOrb(theme, true);
  window.dispatchEvent(new CustomEvent('aitai:theme', { detail: { theme } }));
}

function clearTransition() {
  timers.forEach((timer) => window.clearTimeout(timer));
  timers = [];
  document.querySelector('[data-theme-transition]')?.classList.remove('is-active', 'is-fading');
  document.documentElement.classList.remove('is-switching');
  switching = false;
  pendingTheme = null;
}

function finishTransition() {
  if (pendingTheme && pendingTheme !== getTheme()) commitTheme(pendingTheme);
  clearTransition();
}

function cycleTheme(trigger: HTMLButtonElement) {
  if (switching) return;
  const order = siteConfig.theme.order;
  const next = order[(order.indexOf(getTheme()) + 1) % order.length];
  switchTheme(next, trigger);
}

export function getTheme(): ThemeId {
  const value = document.documentElement.dataset.theme;
  return isTheme(value) ? value : siteConfig.theme.default;
}

export function switchTheme(next: ThemeId, origin?: HTMLElement) {
  if (next === getTheme() || switching) return;

  const overlay = document.querySelector<HTMLElement>('[data-theme-transition]');
  if (reduced() || !overlay) {
    commitTheme(next);
    return;
  }

  switching = true;
  pendingTheme = next;
  const rect = (origin || document.querySelector<HTMLElement>('[data-theme-trigger]'))?.getBoundingClientRect();
  const tx = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
  const ty = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
  overlay.style.setProperty('--tx', tx + 'px');
  overlay.style.setProperty('--ty', ty + 'px');
  overlay.style.setProperty('--to-bg', themeBg[next]);
  overlay.classList.remove('is-fading');
  overlay.classList.add('is-active');
  document.documentElement.classList.add('is-switching');

  timers.push(window.setTimeout(() => { commitTheme(next); }, 340));
  timers.push(window.setTimeout(() => {
    overlay.classList.add('is-fading');
    document.documentElement.classList.remove('is-switching');
  }, 760));
  timers.push(window.setTimeout(clearTransition, 1240));
}

function bindTrigger(trigger: HTMLButtonElement) {
  trigger.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    cycleTheme(trigger);
  });
}

export function initTheme() {
  const theme = getTheme();
  applyTheme(theme);
  updateOrb(theme);

  const trigger = document.querySelector<HTMLButtonElement>('[data-theme-trigger]');
  if (trigger && !trigger.dataset.bound) {
    trigger.dataset.bound = 'true';
    bindTrigger(trigger);
  }

  if (!docBound) {
    docBound = true;
    document.addEventListener('astro:before-preparation', () => {
      finishTransition();
    });
    document.addEventListener('astro:before-swap', (event) => {
      finishTransition();
      const nextDocument = (event as unknown as { newDocument?: Document }).newDocument;
      if (!nextDocument?.documentElement) return;
      const theme = getTheme();
      nextDocument.documentElement.dataset.theme = theme;
      nextDocument.documentElement.style.colorScheme = theme === 'dawn' ? 'light' : 'dark';
    });
    window.addEventListener('blur', finishTransition);
    document.addEventListener('visibilitychange', () => {
      document.documentElement.classList.toggle('orb-paused', document.hidden);
      if (document.hidden) {
        finishTransition();
      }
    });
  }
}
