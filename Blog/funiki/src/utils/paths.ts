import { assetUrl } from './assetUrl';
import { isLang, type Lang } from '../types';

export const homePath = (lang: Lang) => assetUrl(`/${lang}/`);

/** Change only the leading language segment, including under a deployment base. */
export function localizePath(pathname: string, lang: Lang): string {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
  const relative = base && (pathname === base || pathname.startsWith(base + '/')) ? pathname.slice(base.length) : pathname;
  const parts = relative.split('/').filter(Boolean);
  if (isLang(parts[0])) parts.shift();
  return assetUrl('/' + [lang, ...parts].join('/') + '/');
}
