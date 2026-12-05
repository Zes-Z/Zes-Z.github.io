import { listen, onPageCleanup, pageObserver } from './page';
import { getMotion } from './motion';
import siteConfig from '../../siteconfig';

/**
 * Keyboard typewriter for the motto list.
 * Type the sentence → hold 3s → delete with the caret → 1s → next sentence.
 */
export function initTypewriter() {
  const el = document.querySelector<HTMLElement>('[data-typewriter-text]');
  if (!el) return;

  const { reduced } = getMotion();
  const { typeSpeed, deleteSpeed, hold, gap } = siteConfig.hero.motto;
  const lines: string[] = JSON.parse(el.closest<HTMLElement>('[data-motto-lines]')?.dataset.mottoLines || '[]');
  if (!lines.length) return;

  if (reduced) {
    el.textContent = lines[0] ?? '';
    return;
  }

  let index = 0;
  let cancelled = false;
  let paused = false;
  let timer = 0;
  let wake: (() => void) | undefined;
  onPageCleanup(() => {
    cancelled = true;
    paused = false;
    window.clearTimeout(timer);
    wake?.();
  });

  const sleep = (ms: number) =>
    new Promise<void>((resolve) => {
      wake = resolve;
      const started = performance.now();
      const tick = () => {
        if (cancelled) return resolve();
        if (paused) {
          const waited = performance.now() - started;
          timer = window.setTimeout(tick, Math.max(60, ms - waited));
          return;
        }
        resolve();
      };
      timer = window.setTimeout(tick, ms);
    });

  const writeChars = async (chars: string[]) => {
    for (const char of chars) {
      if (cancelled) return;
      while (paused && !cancelled) await sleep(120);
      if (cancelled) return;
      el.textContent = (el.textContent ?? '') + char;
      await sleep(typeSpeed + Math.random() * 45);
    }
  };

  const removeChars = async (chars: string[]) => {
    for (let i = chars.length; i > 0; i -= 1) {
      if (cancelled) return;
      while (paused && !cancelled) await sleep(120);
      if (cancelled) return;
      el.textContent = chars.slice(0, i - 1).join('');
      await sleep(deleteSpeed);
    }
  };

  const run = async () => {
    while (!cancelled) {
      const line = lines[index % lines.length] ?? '';
      const chars = Array.from(line);
      el.textContent = '';
      await writeChars(chars);
      if (cancelled) return;
      await sleep(hold);
      if (cancelled) return;
      await removeChars(chars);
      if (cancelled) return;
      await sleep(gap);
      index += 1;
    }
  };

  if ('IntersectionObserver' in window) {
    const io = pageObserver(new IntersectionObserver(
      ([entry]) => {
        paused = !entry?.isIntersecting;
      },
      { threshold: 0.15 }
    ));
    io.observe(el);
  }

  listen(document, 'visibilitychange', () => {
    paused = document.hidden;
  });

  listen(window, 'pagehide', () => {
    cancelled = true;
  });

  const start = () => void run();

  if (document.documentElement.classList.contains('is-intro-done')) {
    start();
  } else {
    listen(window, 'funiki:intro-done', start, { once: true });
  }
}
