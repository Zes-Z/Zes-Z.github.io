import type { Language } from '@theme-root/SiteConfig';
import { themeLabels } from '@theme/i18n';

const root = document.documentElement;
const initialLang = root.lang;
const languages = [...document.querySelectorAll<HTMLAnchorElement>('.languages a')];
const themeButton = document.querySelector<HTMLButtonElement>('.theme-toggle')!;
const system = matchMedia('(prefers-color-scheme: dark)');

function updateThemeButton() {
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : system.matches;
  const target = dark ? 'light' : 'dark';
  themeButton.value = target;
  themeButton.title = themeLabels[root.lang as Language][target];
  themeButton.setAttribute('aria-label', themeButton.title);
}

themeButton.addEventListener('click', () => {
  root.dataset.theme = themeButton.value;
  try { localStorage.setItem('kuma-theme', themeButton.value); } catch {}
  updateThemeButton();
});
system.addEventListener('change', updateThemeButton);
updateThemeButton();
themeButton.hidden = false;

function bindProfile(main: HTMLElement) {
  const bar = main.querySelector<HTMLElement>('[role="tablist"]')!;
  const tabs = [...bar.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const panels = [...main.querySelectorAll<HTMLElement>('[role="tabpanel"]')];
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
      const next = {
        ArrowRight: (index + 1) % tabs.length,
        ArrowLeft: (index + tabs.length - 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      select(next, true);
      tabs[next].focus({ preventScroll: true });
    });
  });

  return {
    main,
    restore() {
      const key = location.hash.slice(1);
      const index = key ? tabs.findIndex(tab => tab.dataset.key === key) : 0;
      if (index >= 0 || !bar.querySelector('[aria-selected]')) select(Math.max(index, 0));
    },
  };
}

// All translations are rendered at build time. Only the active one lives in the document.
let current = bindProfile(document.querySelector('main')!);
const profiles = new Map([[initialLang, current]]);
for (const template of document.querySelectorAll<HTMLTemplateElement>('template[data-language]')) {
  profiles.set(template.dataset.language!, bindProfile(template.content.querySelector('main')!));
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
  root.lang = lang;
  updateThemeButton();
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

for (const link of languages) {
  link.search = location.search;
  link.addEventListener('click', event => {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (link.lang === root.lang) return;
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
