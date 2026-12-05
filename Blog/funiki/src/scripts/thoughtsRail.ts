import { listen, onPageCleanup, pageObserver, pageSignal } from './page';
import { getMotion } from './motion';

/**
 * 随想区：自动平移 + 鼠标拖拽平移的横向相框列表，首尾无缝循环。
 * 悬停/聚焦暂停，拖动结束后带一点惯性，拖拽不会误触打开详情。
 */
export function initThoughtsRail() {
  const signal = pageSignal();
  const marquee = document.querySelector<HTMLElement>('[data-thoughts-marquee]');
  const track = document.querySelector<HTMLElement>('[data-thoughts-track]');
  if (!marquee || !track) return;

  const sets = Array.from(track.querySelectorAll<HTMLElement>('.thoughts-set'));
  if (sets.length < 2) return;

  const { gsap, reduced } = getMotion();

  if (reduced) {
    marquee.classList.add('is-static');
    return;
  }

  const AUTO_SPEED = 26; // px per second
  const EASE_MS = 200;

  let x = 0;
  let seam = 0;
  let factor = 1;
  let target = 1;

  let dragging = false;
  let pointerId: number | null = null;
  let suppressClick = false;
  let dragStartX = 0;
  let dragStartPos = 0;
  let lastX = 0;
  let lastTime = 0;
  let velocity = 0; // px per ms
  let travel = 0;
  let visible = false;

  const measure = () => {
    const first = sets[0];
    const second = sets[1];
    if (!first || !second) return;
    const next = second.offsetLeft - first.offsetLeft;
    seam = next > 0 ? next : second.offsetWidth;
  };

  const wrap = () => {
    if (!seam) return;
    while (x <= -seam) x += seam;
    while (x > 0) x -= seam;
  };

  const apply = () => {
    track.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
  };

  measure();
  apply();

  if ('ResizeObserver' in window) {
    const ro = pageObserver(new ResizeObserver(() => {
      measure();
      wrap();
      apply();
    }));
    ro.observe(track);
  }
  listen(window, 'resize', measure);
  if (document.fonts?.ready) {
    document.fonts.ready.then(() => {
      if (signal.aborted) return;
      measure();
      wrap();
      apply();
    });
  }

  const tick = (_time: number, deltaTime: number) => {
    const dt = Math.min(64, Math.max(0, deltaTime || 16));
    factor += (target - factor) * (1 - Math.exp(-dt / EASE_MS));

    if (!visible || document.hidden || document.documentElement.classList.contains('is-sheet-open') || pointerId !== null) return;

    if (Math.abs(velocity) > 0.001) {
      x += velocity * dt;
      velocity *= Math.exp(-dt / 240);
    }
    if (visible) x -= (AUTO_SPEED * factor * dt) / 1000;
    wrap();
    apply();
  };

  gsap.ticker.add(tick);
  onPageCleanup(() => gsap.ticker.remove(tick));

  if (!('IntersectionObserver' in window)) {
    visible = true;
  } else {
    const io = pageObserver(new IntersectionObserver(
      ([entry]) => {
        visible = !!entry?.isIntersecting;
      },
      { rootMargin: '120px 0px' }
    ));
    io.observe(marquee);
  }

  const pause = () => {
    target = 0;
  };
  const resume = () => {
    if (dragging) return;
    target = 1;
  };

  listen(marquee, 'pointerenter', (event) => {
    if (event.pointerType === 'mouse') pause();
  });
  listen(marquee, 'pointerleave', () => {
    if (!dragging) resume();
  });
  listen(marquee, 'focusin', pause);
  listen(marquee, 'focusout', () => {
    if (!marquee.contains(document.activeElement)) resume();
  });

  listen(marquee, 'dragstart', (event) => {
    event.preventDefault();
  });

  listen(marquee, 'pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || pointerId !== null) return;
    pointerId = event.pointerId;
    suppressClick = false;
    dragging = false;
    travel = 0;
    dragStartX = event.clientX;
    dragStartPos = x;
    lastX = event.clientX;
    lastTime = event.timeStamp || performance.now();
    velocity = 0;
    factor = 0;
    target = 0;
  });

  listen(window, 
    'pointermove',
    (event) => {
      if (pointerId !== event.pointerId) return;
      const dx = event.clientX - dragStartX;
      travel = Math.max(travel, Math.abs(dx));
      if (!dragging && travel <= 7) return;
      dragging = true;
      marquee.classList.add('is-dragging');
      x = dragStartPos + dx;
      const now = event.timeStamp || performance.now();
      const dt = Math.max(1, now - lastTime);
      velocity = velocity * 0.65 + ((event.clientX - lastX) / dt) * 0.35;
      lastX = event.clientX;
      lastTime = now;
      wrap();
      apply();
    },
    { passive: true }
  );

  const endDrag = (event: PointerEvent) => {
    if (pointerId !== event.pointerId) return;
    pointerId = null;
    dragging = false;
    marquee.classList.remove('is-dragging');

    if (travel > 7) {
      velocity = Math.max(-3, Math.min(3, velocity));
      suppressClick = true;
    } else {
      velocity = 0;
    }

    if (event.pointerType === 'mouse' && marquee.matches(':hover')) {
      target = 0;
    } else {
      target = 1;
    }
  };

  listen(window, 'pointerup', endDrag);
  listen(window, 'pointercancel', endDrag);
  listen(window, 'blur', () => {
    pointerId = null;
    dragging = false;
    velocity = 0;
    marquee.classList.remove('is-dragging');
  });
  listen(marquee, 'click', event => {
    if (!suppressClick || event.detail === 0) return;
    suppressClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  listen(marquee, 
    'wheel',
    (event) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      event.preventDefault();
      x -= event.deltaX;
      wrap();
      apply();
    },
    { passive: false }
  );
}
