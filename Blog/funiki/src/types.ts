export const LANGS = ['zh', 'en', 'ja'] as const;
export type Lang = (typeof LANGS)[number];
export type L10n = Record<Lang, string>;

export const locales: Record<Lang, string> = { zh: 'zh-CN', en: 'en-US', ja: 'ja-JP' };

export function isLang(value: string | undefined): value is Lang {
  return !!value && (LANGS as readonly string[]).includes(value);
}
