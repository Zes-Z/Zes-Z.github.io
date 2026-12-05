import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
  site: 'https://zes-z.github.io',
  base: '/funiki',

  compressHTML: true,
  devToolbar: { enabled: false },
  trailingSlash: 'always',
  i18n: {
    defaultLocale: 'zh',
    locales: ['zh', 'en', 'ja'],
    routing: { prefixDefaultLocale: true, redirectToDefaultLocale: false },
  },

  build: {
    inlineStylesheets: 'auto',
  },
});
