import { defineConfig } from 'astro/config';
import { readFileSync } from 'node:fs';
import { deploymentSite } from '../../scripts/astro-workspace.mjs';
import { remarkPostLinks } from '../../scripts/content/paths.ts';

const workspace = JSON.parse(readFileSync(new URL('../../blog.config.json', import.meta.url), 'utf8'));
const { base } = deploymentSite(workspace.site, process.env.BLOG_PAGES_URL);

// https://astro.build/config
export default defineConfig({
  site: 'https://zes-z.github.io',
  base: '/kimura',

  compressHTML: true,
  markdown: {
    remarkPlugins: [[remarkPostLinks, { href: id => `/post/${id}/`, base }]],
  },
  devToolbar: { enabled: false },

  build: {
    inlineStylesheets: 'auto',
  },
});
