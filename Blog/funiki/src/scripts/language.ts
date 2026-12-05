import { navigate } from 'astro:transitions/client';
import siteConfig from '../../siteconfig';
import { documentLang } from '../i18n';
import { localizePath } from '../utils/paths';
import { parseReaderHash, readerHash } from '../utils/reader-links';

let changing = false;

/** Cycle languages through Astro's client router, including nested reader links. */
export async function switchLanguage(): Promise<void> {
  if (changing) return;
  const languages = siteConfig.site.langs;
  const current = documentLang();
  const next = languages[(languages.indexOf(current) + 1) % languages.length];
  const destination = new URL(localizePath(location.pathname, next), location.href);
  destination.search = location.search;
  destination.hash = location.hash;
  const reader = parseReaderHash(location.hash);
  if (reader) {
    const split = reader.name.indexOf(':');
    const kind = reader.name.slice(0, split) as 'post' | 'project';
    const id = reader.name.slice(split + 1);
    const localized = kind === 'post' ? id.replace(/^(zh|en|ja)\//, next + '/') : id.replace(/\/(zh|en|ja)$/, '/' + next);
    const suffixIndex = location.hash.slice(1).search(/[?#]/);
    const suffix = suffixIndex < 0 ? '' : location.hash.slice(suffixIndex + 1);
    destination.hash = readerHash(kind, localized, suffix);
  }
  changing = true;
  try {
    await navigate(destination.href, { info: { funikiLanguage: true } });
  } finally {
    changing = false;
  }
}
