import { listen, onPageCleanup, pageObserver, pageSignal } from './page';
import { getMotion } from './motion';
import { createDisintegratingImages } from './disintegrating-images';

export function initThoughtsGallery() {
  const gallery = document.querySelector<HTMLElement>('[data-thoughts-gallery]');
  const track = gallery?.querySelector<HTMLElement>('[data-gallery-track]');
  const canvas = gallery?.querySelector<HTMLCanvasElement>('canvas');
  if (!gallery || !track || !canvas) return;
  const sets = [...track.querySelectorAll<HTMLElement>('.thoughts-set')];
  if (sets.length < 2) return;
  const { gsap, reduced } = getMotion();
  if (reduced) { gallery.classList.add('is-static'); return; }
  const signal = pageSignal();
  let renderer = createDisintegratingImages(canvas, Number(gallery.dataset.tileSize) || 18, Number(gallery.dataset.edgeWidth) || 180);
  const speed = Math.max(0, Number(gallery.dataset.speed ?? 26));
  const cards = [...track.querySelectorAll<HTMLElement>('.thought-item')].map(item => ({
    item, image: item.querySelector<HTMLImageElement>('img')!, frame: item.querySelector<HTMLElement>('[data-sheet-source]')!,
    left: 0, top: 0, width: 0, height: 0,
  }));
  let x = 0, seam = 0, width = 0, height = 0, velocity = 0;
  let visible = false, hovered = false, focused = false, dirty = true;
  let pointer: { id: number; x: number; y: number; origin: number; lastX: number; lastTime: number; dragging: boolean } | undefined;
  let suppressClick = false;
  const fallback = () => {
    renderer?.destroy(); renderer = undefined;
    canvas.hidden = true;
    cards.forEach(card => card.image.style.removeProperty('opacity'));
  };
  const wrap = () => { if (seam) { x %= seam; if (x > 0) x -= seam; } };
  const paint = () => {
    track.style.transform = `translate3d(${x}px, 0, 0)`;
    if (!renderer) return;
    try {
      const drawn = renderer.draw(cards.map(card => ({ image: card.image, x: card.left + x, y: card.top, width: card.width, height: card.height })), width, height, velocity);
      for (const card of cards) if (drawn.has(card.image)) card.image.style.opacity = '0';
    } catch { fallback(); }
  };
  const measure = () => {
    const bounds = gallery.getBoundingClientRect();
    width = gallery.clientWidth;
    seam = sets[1].offsetLeft - sets[0].offsetLeft;
    for (const card of cards) {
      card.left = card.item.offsetLeft;
      card.top = card.frame.getBoundingClientRect().top - bounds.top;
      card.width = card.frame.offsetWidth; card.height = card.frame.offsetHeight;
    }
    height = Math.max(1, ...cards.map(card => card.top + card.height + 72));
    canvas.style.height = `${height}px`;
    wrap(); dirty = true;
    paint();
  };
  const observer = pageObserver(new ResizeObserver(measure));
  observer.observe(gallery); observer.observe(sets[0]);
  const intersection = pageObserver(new IntersectionObserver(([entry]) => { visible = !!entry?.isIntersecting; dirty = true; }, { rootMargin: '120px' }));
  intersection.observe(gallery);
  for (const card of cards) listen(card.image, 'load', () => { dirty = true; });
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); fallback(); }, { signal });
  const tick = (_time: number, delta: number) => {
    if (!visible || document.hidden || document.documentElement.classList.contains('is-sheet-open')) return;
    const dt = Math.min(48, Math.max(0, delta || 16));
    let moved = false;
    if (!pointer) {
      if (Math.abs(velocity) > .01) { x += velocity * dt; velocity *= Math.exp(-dt / 220); moved = true; }
      else velocity = 0;
      if (!hovered && !focused) { x -= speed * dt / 1000; moved = true; }
    }
    if (moved || dirty) { wrap(); paint(); dirty = false; }
  };
  gsap.ticker.add(tick);
  onPageCleanup(() => { gsap.ticker.remove(tick); renderer?.destroy(); });
  listen(gallery, 'pointerenter', event => { if (event.pointerType === 'mouse') hovered = true; });
  listen(gallery, 'pointerleave', () => { hovered = false; });
  listen(gallery, 'focusin', event => {
    focused = event.target instanceof HTMLElement && event.target.matches(':focus-visible');
    if (!focused) return;
    const card = cards.find(card => card.item.contains(event.target as Node));
    if (!card) return;
    const left = card.left + x;
    if (left < 24) x += 24 - left;
    else if (left + card.width > width - 24) x -= left + card.width - width + 24;
    dirty = true;
  });
  listen(gallery, 'focusout', event => {
    focused = event.relatedTarget instanceof HTMLElement && gallery.contains(event.relatedTarget) && event.relatedTarget.matches(':focus-visible');
  });
  listen(gallery, 'dragstart', event => event.preventDefault());
  listen(gallery, 'pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || pointer) return;
    suppressClick = false; velocity = 0; focused = false;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, origin: x, lastX: event.clientX, lastTime: event.timeStamp, dragging: false };
  });
  listen(window, 'pointermove', event => {
    if (pointer?.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
    if (!pointer.dragging && Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) { pointer = undefined; return; }
    if (!pointer.dragging && Math.abs(dx) <= 7) return;
    if (!pointer.dragging) { pointer.dragging = true; gallery.setPointerCapture(event.pointerId); gallery.classList.add('is-dragging'); }
    const dt = Math.max(8, event.timeStamp - pointer.lastTime);
    velocity = velocity * .5 + ((event.clientX - pointer.lastX) / dt) * .5;
    pointer.lastX = event.clientX; pointer.lastTime = event.timeStamp;
    x = pointer.origin + dx; wrap(); paint();
  }, { passive: true });
  const end = (event?: PointerEvent) => {
    if (!pointer || event && pointer.id !== event.pointerId) return;
    suppressClick = pointer.dragging;
    // 松手后继续自动流动；下一次重新悬停才恢复悬停暂停。
    if (pointer.dragging) { hovered = false; focused = false; }
    if (gallery.hasPointerCapture(pointer.id)) gallery.releasePointerCapture(pointer.id);
    if (!pointer.dragging || event?.type === 'pointercancel') velocity = 0;
    velocity = Math.max(-2.5, Math.min(2.5, velocity));
    pointer = undefined; gallery.classList.remove('is-dragging'); dirty = true;
  };
  listen(window, 'pointerup', end);
  listen(window, 'pointercancel', end);
  listen(window, 'blur', () => { end(); velocity = 0; hovered = false; });
  listen(gallery, 'click', event => {
    if (!suppressClick || event.detail === 0) return;
    event.preventDefault(); event.stopImmediatePropagation();
  }, true);
  listen(gallery, 'wheel', event => {
    if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
    event.preventDefault();
    x -= event.deltaX * (event.deltaMode === 1 ? 16 : 1); velocity = 0; dirty = true;
  }, { passive: false });
  listen(gallery, 'keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    x += (event.key === 'ArrowLeft' ? 1 : -1) * Math.min(width * .6, 460); dirty = true;
  });
  measure();
  void document.fonts?.ready.then(() => { if (!signal.aborted) measure(); });
}
