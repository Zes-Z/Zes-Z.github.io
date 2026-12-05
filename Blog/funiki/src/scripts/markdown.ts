import { listen, onPageCleanup, pageTimeout } from './page';
import { documentLang, t } from '../i18n';
import { openSheet } from './sheet';
import { parseReaderHash } from '../utils/reader-links';
import { scrollReaderToAnchor } from './reader-toc';

export function initMarkdown() {
  const lang = documentLang();
  const viewer = document.createElement('dialog');
  viewer.className = 'markdown-image-viewer';
  viewer.dataset.markdownImage = '';
  viewer.setAttribute('aria-label', t('original', lang));
  const imageArea = document.createElement('div');
  imageArea.className = 'markdown-image-viewer__image';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'markdown-image-viewer__close';
  close.setAttribute('aria-label', t('closeOriginal', lang));
  close.textContent = '×';
  viewer.append(imageArea, close);
  document.body.append(viewer);
  let trigger: HTMLElement | null = null;
  let version = 0;
  onPageCleanup(() => {
    version++;
    viewer.close();
    viewer.remove();
  });
  listen(close, 'click', () => viewer.close());
  listen(viewer, 'click', event => { if (event.target === viewer || event.target === imageArea) viewer.close(); });
  listen(viewer, 'close', () => {
    version++;
    imageArea.replaceChildren();
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  });

  const showImage = (image: HTMLImageElement) => {
    const original = image.dataset.postOriginal;
    if (!original) return;
    trigger = image;
    const request = ++version;
    const preview = new Image();
    preview.src = image.currentSrc || image.src;
    preview.alt = image.alt;
    imageArea.replaceChildren(preview);
    viewer.showModal();
    const full = new Image();
    full.alt = image.alt;
    full.src = original;
    void full.decode().then(() => {
      if (viewer.open && version === request) imageArea.replaceChildren(full);
    }).catch(() => {});
  };

  listen(document, 'click', async event => {
    const target = event.target instanceof Element ? event.target : null;
    const codeButton = target?.closest<HTMLButtonElement>('.zes-prose [data-copy-code]');
    if (codeButton) {
      const code = codeButton.closest('.code-block')?.querySelector('pre code')?.textContent;
      if (code == null) return;
      event.preventDefault();
      try {
        await navigator.clipboard.writeText(code);
        const label = codeButton.textContent;
        codeButton.textContent = '✓';
        pageTimeout(() => { if (codeButton.isConnected) codeButton.textContent = label; }, 1400);
      } catch { codeButton.title = t('copyFailed', lang); }
      return;
    }
    const image = target?.closest<HTMLImageElement>('.zes-prose img[data-post-original]');
    if (image) { event.preventDefault(); showImage(image); return; }
    const link = target?.closest<HTMLAnchorElement>('.zes-prose a[href^="#post:"], .zes-prose a[href^="#project:"]');
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const reference = parseReaderHash(link.getAttribute('href')!);
    if (!reference || !document.querySelector(`template[data-sheet-template="${CSS.escape(reference.name)}"]`)) return;
    event.preventDefault();
    openSheet(reference.name, link);
    const scope = document.querySelector<HTMLElement>('[data-sheet-content]');
    const scroller = document.querySelector<HTMLElement>('[data-sheet-scroll]');
    if (reference.anchor && scope && scroller) {
      scrollReaderToAnchor(scope, scroller, reference.anchor, 'instant');
    }
  });
  listen(document, 'keydown', event => {
    if (!['Enter', ' '].includes(event.key)) return;
    const image = event.target instanceof HTMLImageElement && event.target.matches('.zes-prose img[data-post-original]') ? event.target : null;
    if (image) { event.preventDefault(); showImage(image); }
  });
}
