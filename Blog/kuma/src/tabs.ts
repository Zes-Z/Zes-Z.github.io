const languages = [...document.querySelectorAll<HTMLAnchorElement>('.languages a')];

function bindProfile(main: HTMLElement) {
  const bar = main.querySelector<HTMLElement>('[role="tablist"]')!;
  const tabs = [...bar.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const panels = tabs.map(tab => main.querySelector<HTMLElement>('#' + tab.getAttribute('aria-controls'))!);
  bar.hidden = false;

  function select(index: number, interactive = false) {
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      panels[i].hidden = i !== index;
      panels[i].classList.toggle('entering', interactive && i === index);
    });
    // Use a fragment distinct from the panel id so switching never scrolls the page.
    const hash = index ? '#' + tabs[index].dataset.key : '';
    languages.forEach(link => { link.hash = hash; });
    if (interactive && location.hash !== hash) {
      history.replaceState(history.state, '', location.pathname + location.search + hash);
    }
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(index, true));
    tab.addEventListener('keydown', event => {
      let next: number;
      switch (event.key) {
        case 'ArrowRight': next = (index + 1) % tabs.length; break;
        case 'ArrowLeft': next = (index + tabs.length - 1) % tabs.length; break;
        case 'Home': next = 0; break;
        case 'End': next = tabs.length - 1; break;
        default: return;
      }
      event.preventDefault();
      select(next, true);
      tabs[next].focus({ preventScroll: true });
    });
  });

  function restore() {
    const index = tabs.findIndex(tab => tab.dataset.key === location.hash.slice(1));
    if (index >= 0 || !location.hash || !bar.querySelector('[aria-selected]')) select(Math.max(index, 0));
  }
  return { main, restore };
}

// All translations are rendered at build time. Only the active one lives in the document.
let current = bindProfile(document.querySelector('main')!);
const profiles = new Map([[current.main.lang, current]]);
for (const template of document.querySelectorAll<HTMLTemplateElement>('template[data-language]')) {
  const main = template.content.querySelector('main')!;
  profiles.set(main.lang, bindProfile(main));
}

function showLanguage(lang: string) {
  const next = profiles.get(lang);
  if (!next) return;
  next.restore();
  if (next === current) return;

  const open = new Set([...current.main.querySelectorAll<HTMLDetailsElement>('details[data-project][open]')]
    .map(item => item.dataset.project));
  for (const project of next.main.querySelectorAll<HTMLDetailsElement>('details[data-project]')) {
    project.open = open.has(project.dataset.project);
  }
  const y = window.scrollY;
  current.main.replaceWith(next.main);
  current = next;
  document.documentElement.lang = lang;
  document.title = next.main.dataset.title!;
  document.querySelector<HTMLMetaElement>('meta[name="description"]')!.content =
    next.main.querySelector('.bio')!.textContent;
  document.querySelector<HTMLLinkElement>('link[rel="canonical"]')!.href =
    document.querySelector<HTMLLinkElement>(`link[hreflang="${lang}"]`)!.href;
  for (const link of languages) {
    if (link.lang === lang) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  window.scrollTo({ top: y, behavior: 'instant' });
}

const initialLang = current.main.lang;
for (const link of languages) {
  link.search = location.search;
  link.addEventListener('click', event => {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (link.lang === current.main.lang) return;
    history.pushState(null, '', link.href);
    showLanguage(link.lang);
  });
}

current.restore();
window.addEventListener('popstate', () => {
  const link = languages.find(item => item.pathname === location.pathname);
  showLanguage(link?.lang ?? initialLang);
});
window.addEventListener('hashchange', () => current.restore());
