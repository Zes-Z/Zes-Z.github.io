import { isTransitionBeforeSwapEvent } from 'astro:transitions/client';
import { beginPage, disposePage, listen, onPageCleanup, pageSignal, pageTimeout } from './page';
import { initMotion, disposeMotion, ScrollTrigger, scrollToTarget } from './motion';
import { initReveal } from './reveal';
import { initCursor } from './cursor';
import { initIntro } from './intro';
import { initClock } from './clock';
import { initTypewriter } from './typewriter';
import { initHero } from './hero';
import { initDock } from './dock';
import { initSheets } from './sheet';
import { initProjectRail } from './rail';
import { initLifeWall } from './lifeWall';
import { initDepthField } from './depthField';
import { initThoughtsGallery } from './thoughtsGallery';
import { initTail } from './tail';
import { initMarkdown } from './markdown';

declare global {
  interface Window {
    funiki?: {
      scrollToTarget: typeof scrollToTarget;
      lenis: ReturnType<typeof initMotion>['lenis'];
      refresh: () => void;
    };
  }
}

let activeBody: HTMLElement | null = null;
let restoreScroll: number | undefined;

function cleanup(): void {
  disposePage();
  document.querySelectorAll('video').forEach(video => video.pause());
  disposeMotion();
  delete window.funiki;
  activeBody = null;
}

function initPage(): void {
  if (activeBody === document.body) return;
  beginPage();
  activeBody = document.body;
  const signal = pageSignal();
  const motion = initMotion();
  const switching = document.documentElement.classList.contains('is-language-switch');
  window.funiki = { scrollToTarget, lenis: motion.lenis, refresh: () => ScrollTrigger.refresh() };

  initCursor();
  initReveal();
  initClock();
  initTypewriter();
  if (!switching) initHero();
  initDock();
  initSheets();
  initMarkdown();
  initProjectRail();
  initLifeWall();
  initDepthField();
  initThoughtsGallery();
  initTail();
  // Restore after rebuilding the depth track, whose height affects later sections.
  motion.lenis?.resize();
  if (restoreScroll !== undefined) {
    window.scrollTo({ top: restoreScroll, behavior: 'instant' });
    motion.lenis?.scrollTo(restoreScroll, { immediate: true, force: true });
    restoreScroll = undefined;
  }

  void initIntro().then(() => {
    if (signal.aborted) return;
    window.dispatchEvent(new CustomEvent('funiki:intro-done'));
    ScrollTrigger.refresh();
  });
  listen(window, 'load', () => ScrollTrigger.refresh());
  void document.fonts?.ready.then(() => { if (!signal.aborted) ScrollTrigger.refresh(); });

  let resizeTimer = 0;
  listen(window, 'resize', () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = pageTimeout(() => ScrollTrigger.refresh(), 200);
  });
  onPageCleanup(() => document.documentElement.classList.remove('is-locked', 'is-sheet-open', 'is-lightbox-open'));
}

document.addEventListener('astro:before-swap', event => {
  if (isTransitionBeforeSwapEvent(event)) {
    const languageChanged = event.from.pathname.split('/').filter(Boolean).find(part => ['zh', 'en', 'ja'].includes(part))
      !== event.to.pathname.split('/').filter(Boolean).find(part => ['zh', 'en', 'ja'].includes(part));
    if (event.info?.funikiLanguage || languageChanged) {
      const previousScroll = event.navigationType === 'traverse' ? history.state?.scrollY : window.scrollY;
      restoreScroll = typeof previousScroll === 'number' ? previousScroll : 0;
      event.newDocument.documentElement.classList.add('js', 'no-intro', 'is-intro-done', 'is-language-switch');
      event.newDocument.querySelectorAll('[data-reveal]').forEach(element => element.classList.add('is-in'));
    }
  }
  cleanup();
});
document.addEventListener('astro:page-load', initPage);
initPage();
