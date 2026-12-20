const anchorTop = 96;
const tolerance = 2;

function offsetTop(element: HTMLElement, scroller: HTMLElement): number {
  let top = 0;
  let node: HTMLElement | null = element;
  while (node && node !== scroller) {
    top += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return top;
}

/** Scroll a document heading or footnote without moving the page behind the reader. */
export function scrollReaderToAnchor(scope: HTMLElement, scroller: HTMLElement, anchor: string, behavior: ScrollBehavior = 'smooth'): void {
  let id = anchor;
  try { id = decodeURIComponent(anchor); } catch {}
  const target = scope.querySelector<HTMLElement>('#' + CSS.escape(id));
  if (!target) return;
  scroller.scrollTo({ top: Math.max(0, offsetTop(target, scroller) - anchorTop),
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : behavior });
  target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
}

/** Mount Zs4u's heading navigation against the reader's own scroll area. */
export function mountReaderToc(scope: HTMLElement, scroller: HTMLElement): () => void {
  const layout = scope.querySelector<HTMLElement>('[data-reader-layout]');
  const article = layout?.querySelector<HTMLElement>('[data-markdown-article]');
  const nav = layout?.querySelector<HTMLElement>('[data-reader-toc]');
  const list = nav?.querySelector<HTMLOListElement>('[data-reader-toc-list]');
  if (!layout || !article || !nav || !list) return () => {};

  const headings = Array.from(article.querySelectorAll<HTMLElement>(
    '.reader-body h2, .reader-body h3, .reader-body h4',
  ));
  nav.hidden = headings.length === 0;
  layout.classList.toggle('has-toc', headings.length > 0);
  const controller = new AbortController();
  const { signal } = controller;
  // rehype-slug already assigns unique IDs within this one document.
  const entries = headings.map((heading, index) => {
    const id = heading.id ||= `reader-section-${index + 1}`;
    const depth = Number(heading.tagName.slice(1));
    const item = document.createElement('li');
    item.className = `reader-toc-item reader-toc-depth-${depth}`;
    const link = document.createElement('a');
    link.href = '#' + encodeURIComponent(id);
    link.dataset.readerTocLink = '';
    const label = heading.cloneNode(true) as HTMLElement;
    label.querySelectorAll('a').forEach(anchor => anchor.replaceWith(...Array.from(anchor.childNodes)));
    label.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
    link.innerHTML = label.innerHTML;
    item.append(link);
    return { target: heading, link, item, top: 0 };
  });
  list.replaceChildren(...entries.map(entry => entry.item));
  article.addEventListener('click', event => {
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('.reader-body a[href^="#"]') : null;
    const hash = link?.getAttribute('href');
    if (!hash || hash.length < 2 || /^#(?:post|project):/.test(hash)) return;
    event.preventDefault();
    scrollReaderToAnchor(article, scroller, hash.slice(1));
  }, { signal });
  if (!headings.length) return () => controller.abort();

  let frame = 0;
  let measureNeeded = true;
  let disposed = false;
  let active: HTMLAnchorElement | null = null;
  let requested: typeof entries[number] | undefined;
  let previousY = scroller.scrollTop;
  const update = () => {
    frame = 0;
    if (measureNeeded) {
      entries.forEach(entry => { entry.top = offsetTop(entry.target, scroller); });
      measureNeeded = false;
    }
    const y = scroller.scrollTop;
    if (y < previousY) requested = undefined;
    previousY = y;
    let current = entries[0];
    for (const entry of entries) {
      if (entry.top <= y + anchorTop + tolerance) current = entry;
    }
    // Several headings can share the same scroll position at the end of the reader.
    const limit = scroller.scrollHeight - scroller.clientHeight;
    if (y >= limit - tolerance) {
      if (requested && requested.top >= y + anchorTop - tolerance) current = requested;
      else if (limit > 0) current = entries[entries.length - 1];
    }
    if (active === current.link) return;
    active = current.link;
    for (const entry of entries) {
      const selected = entry.link === active;
      entry.link.classList.toggle('is-active', selected);
      if (selected) entry.link.setAttribute('aria-current', 'location');
      else entry.link.removeAttribute('aria-current');
    }
    if (nav.getClientRects().length) {
      const box = nav.getBoundingClientRect();
      const link = active.getBoundingClientRect();
      if (link.top < box.top) nav.scrollTop += link.top - box.top;
      else if (link.bottom > box.bottom) nav.scrollTop += link.bottom - box.bottom;
    }
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
  const measure = () => { measureNeeded = true; schedule(); };
  for (const entry of entries) {
    const { link } = entry;
    link.addEventListener('click', event => {
      event.preventDefault();
      requested = entry;
      scrollReaderToAnchor(article, scroller, link.getAttribute('href')!.slice(1));
      schedule();
    }, { signal });
  }
  scroller.addEventListener('scroll', schedule, { passive: true, signal });
  window.addEventListener('resize', measure, { signal });
  article.addEventListener('load', measure, { capture: true, signal });
  const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
  resize?.observe(article);
  resize?.observe(scroller);
  void document.fonts?.ready.then(() => { if (!disposed) measure(); });
  update();
  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    controller.abort();
    resize?.disconnect();
  };
}
