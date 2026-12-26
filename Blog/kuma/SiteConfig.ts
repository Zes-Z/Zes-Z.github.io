export const siteConfig = {
  author: 'Zes',
  languages: ['zh', 'en', 'ja'],
  defaultLang: 'zh',
  github: 'https://github.com/Zes-Z',
  about: 'https://zes-z.github.io/SimpleMe/',
  email: 'zzs234@yeah.net',
} as const;

export type Language = typeof siteConfig.languages[number];
