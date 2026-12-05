import siteConfig from '../../siteconfig';
import { messages, type MessageKey } from './messages';
import { isLang, type Lang } from '../types';

type Localized<T> = T extends Record<Lang, infer Value> ? Value
  : T extends readonly (infer Item)[] ? Localized<Item>[]
  : T extends object ? { [Key in keyof T]: Localized<T[Key]> } : T;

/** Resolve language records while preserving the rest of the site configuration. */
function localize<T>(value: T, lang: Lang): Localized<T> {
  if (Array.isArray(value)) return value.map(item => localize(item, lang)) as Localized<T>;
  if (value && typeof value === 'object') {
    if ('zh' in value && 'en' in value && 'ja' in value) return value[lang] as Localized<T>;
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, localize(item, lang)])) as Localized<T>;
  }
  return value as Localized<T>;
}

export const getSiteConfig = (lang: Lang) => localize(siteConfig, lang);

export function t(key: MessageKey, lang: Lang, values: Record<string, string | number> = {}): string {
  return messages[key][lang].replace(/\{(\w+)\}/g, (match, name) => String(values[name] ?? match));
}

export function documentLang(): Lang {
  const lang = document.documentElement.lang.split('-')[0];
  return isLang(lang) ? lang : siteConfig.site.defaultLang;
}
