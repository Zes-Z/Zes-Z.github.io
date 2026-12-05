import { listen, onPageCleanup, pageObserver, pageSignal } from './page';
import { getMotion } from './motion';

/**
 * Frame 2 — auto-playing project marquee (helloabdullah) fused with a
 * draggable, momentum-driven rail (justinschueler).
 *
 * - loops seamlessly by translating exactly one measured "set" width
 * - slows to a stop on hover / keyboard focus, resumes when you leave
 * - pointer drag with inertia; horizontal wheel / trackpad supported
 * - hover plays the project's short preview video when it has one
 */
export function initProjectRail() {
  const signal = pageSignal();
  const marquee = document.querySelector<HTMLElement>('[data-work-marquee]');
  const track = document.querySelector<HTMLElement>('[data-work-track]');
  if (!marquee || !track) return;

  const sets = Array.from(track.querySelectorAll<HTMLElement>('.work-set'));
  if (sets.length < 2) return;

  const { gsap, reduced } = getMotion();
  const AUTO_SPEED = reduced ? 0 : 44; // px per second
  const HOVER_EASE = 260;

  let x = 0;
  let seam = 0;
  let factor = reduced ? 0 : 1;
  let targetFactor = reduced ? 0 : 1;

  let dragging = false;
  let pointerId: number | null = null;
  let suppressClickUntil = 0;
  let dragStartX = 0;
  let dragStartPos = 0;
  let lastPointerX = 0;
  let lastPointerTime = 0;
  let velocity = 0; // px per ms
  let travel = 0;
  let visible = false;

  const measure = () => {
    const first = sets[0];
    const second = sets[1];
    if (!first || !second) return;
    seam = second.offsetLeft - first.offsetLeft;
    if (seam <= 0) seam = second.offsetWidth;
  };

  const wrap = () => {
    if (!seam) return;
    while (x <= -seam) x += seam;
    while (x > 0) x -= seam;
  };

  gsap.set(track, { x: 0, force3D: true });
  const setX = gsap.quickSetter(track, 'x', 'px');
  const apply = () => setX(x);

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

  /* ------------------------------ loop ------------------------------ */

  const tick = (_time: number, deltaTime: number) => {
    // GSAP's ticker hands us deltaTime in milliseconds; clamp it so a tab that
    // was asleep cannot teleport the marquee.
    if (!visible || document.hidden || document.documentElement.classList.contains('is-sheet-open')) return;
    const dt = Math.min(64, Math.max(0, deltaTime || 16));

    factor += (targetFactor - factor) * (1 - Math.exp(-dt / HOVER_EASE));

    if (!dragging && pointerId === null) {
      // decaying drag momentum
      if (Math.abs(velocity) > 0.001) {
        x += velocity * dt;
        velocity *= Math.exp(-dt / 240);
      }
      // the marquee itself (negative = moving left)
      if (visible) x -= (AUTO_SPEED * factor * dt) / 1000;
      wrap();
      apply();
    }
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

  // The intersection observer owns visibility; tab changes must not activate an offscreen rail.

  /* ---------------------------- hover pause ---------------------------- */

  const pause = () => {
    
    targetFactor = 0;
  };
  const resume = () => {
    if (dragging) return;
    
    targetFactor = reduced ? 0 : 1;
  };

  listen(marquee, 'pointerenter', (event) => {
    if (event.pointerType === 'mouse') pause();
  });
  listen(marquee, 'pointerleave', () => {
    if (!dragging) resume();
  });
  listen(marquee, 'focusin', () => pause());
  listen(marquee, 'focusout', () => {
    if (!marquee.contains(document.activeElement)) resume();
  });

  /* ------------------------------- drag ------------------------------- */

  listen(marquee, 'pointerdown', (event) => {
    if (event.button !== 0) return;
    pointerId = event.pointerId;
    dragging = false;
    factor = 0;
    travel = 0;
    dragStartX = event.clientX;
    dragStartPos = x;
    lastPointerX = event.clientX;
    lastPointerTime = event.timeStamp || performance.now();
    velocity = 0;
    targetFactor = 0;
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
      const dt = Math.max(1, now - lastPointerTime);
      const instant = (event.clientX - lastPointerX) / dt;
      velocity = velocity * 0.65 + instant * 0.35;
      lastPointerX = event.clientX;
      lastPointerTime = now;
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
      suppressClickUntil = performance.now() + 200;
    } else {
      velocity = 0;
    }

    if (event.pointerType !== 'mouse' || !marquee.matches(':hover')) {
      
      targetFactor = reduced ? 0 : 1;
    } else {
      
      targetFactor = 0;
    }
  };

  listen(marquee, 'click', (event) => {
    if (performance.now() >= suppressClickUntil) return;
    event.preventDefault();
    event.stopPropagation();
  }, true);

  listen(window, 'pointerup', endDrag);
  listen(window, 'pointercancel', endDrag);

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

  /* --------------------------- hover videos --------------------------- */

  marquee.querySelectorAll<HTMLElement>('[data-work-card]').forEach((card) => {
    const video = card.querySelector<HTMLVideoElement>('[data-work-video]');
    if (!video) return;

    const start = () => {
      if (!video.getAttribute('src')) {
        const src = video.dataset.src;
        if (!src) return;
        video.src = src;
        video.load();
      }
      const playing = video.play();
      if (playing) playing.then(() => video.classList.add('is-playing')).catch(() => {});
    };

    const stop = () => {
      video.pause();
      video.classList.remove('is-playing');
    };

    listen(card, 'pointerenter', start);
    listen(card, 'pointerleave', stop);
    listen(card, 'focus', start);
    listen(card, 'blur', stop);
  });

}
