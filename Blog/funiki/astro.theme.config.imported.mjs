import { contentDirectory } from "../../scripts/content/content-location.mjs";
// Standalone Astro configuration. Edit this project without a parent workspace.
import theme from './astro.theme.config.mjs';
import { astroCache } from './scripts/_workspace/workspace-cache.mjs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = dirname(fileURLToPath(import.meta.url));
const cache = astroCache(directory, 'standalone', directory);
const aliases = value => Array.isArray(value) ? value : Object.entries(value || {}).map(([find, replacement]) => ({ find, replacement }));
const deployment = process.env.ASTRO_SITE ? new URL(process.env.ASTRO_SITE) : undefined;
const site = deployment?.origin ?? "https://zes-z.github.io";
const base = process.env.ASTRO_BASE ?? (deployment ? deployment.pathname.replace(/\/+$/, '') || '/' : "/funiki");
export default {
  ...theme,
  site,
  base,
  outDir: './dist',
  cacheDir: resolve(cache, 'cache'),
  server: { ...theme.server, port: 4327 },
  vite: { ...theme.vite, cacheDir: resolve(cache, 'vite'), server: { ...theme.vite?.server, fs: { ...theme.vite?.server?.fs, allow: [directory, cache, ...(theme.vite?.server?.fs?.allow || [])] } }, define: { ...theme.vite?.define, __BLOG_CONTENT_RELATIVE__: JSON.stringify(contentDirectory("")), __BLOG_CONTENT_ABSOLUTE__: JSON.stringify(resolve(directory, contentDirectory(""))) }, resolve: { ...theme.vite?.resolve, alias: [
    { find: /^@components\//, replacement: resolve(directory, "src/components") + '/' },
    { find: /^@content\//, replacement: resolve(directory, contentDirectory("")) + '/' },
    { find: /^@theme\//, replacement: resolve(directory, 'src') + '/' },
    { find: /^@theme-root\//, replacement: directory + '/' },
    ...aliases(theme.vite?.resolve?.alias),
  ] } },
};
