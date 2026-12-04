import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve, relative, sep, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { remarkPostLinks } from './content/resolve-content-paths.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const portable = path => path.split(sep).join('/');
const below = (parent, path) => path === parent || path.startsWith(parent + sep);
const aliasEntries = value => Array.isArray(value) ? value : Object.entries(value || {}).map(([find, replacement]) => ({ find, replacement }));
const workspaceAliases = ['@components', '@content', '@theme', '@theme-root', '@tools'];
const ownsAlias = find => workspaceAliases.some(name => typeof find === 'string' ? find === name || find.startsWith(name + '/') : find instanceof RegExp && new RegExp(find.source, find.flags.replace(/[gy]/g, '')).test(name + '/__probe__'));

export function deploymentSite(site, pagesURL) {
  if (!pagesURL) return { url: site.url, base: site.base };
  const url = new URL(pagesURL);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Pages 网址必须是 HTTP 或 HTTPS。');
  return { url: url.origin, base: url.pathname.replace(/\/+$/, '') || '/' };
}

function sharedComponents(config, project) {
  const themeRoot = resolve(root, project.path);
  const components = resolve(root, config.shared.components);
  const resolveComponent = name => {
    const map = project.componentMap || {};
    for (const candidate of [name, ...['.astro', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.json', '.css'].map(ext => name + ext), ...['.ts', '.tsx', '.astro', '.js'].map(ext => name + '/index' + ext)]) {
      const file = resolve(components, map[candidate] || candidate);
      if (below(components, file) && existsSync(file)) return file;
    }
  };
  return {
    name: 'zesblog-shared-components',
    enforce: 'pre',
    async resolveId(id, importer, options) {
      if (id.startsWith('@components/')) {
        const [name, query] = id.slice('@components/'.length).split('?');
        const file = resolveComponent(name);
        return file ? file + (query ? '?' + query : '') : null;
      }
      // Each selected theme keeps its own versions of packages used by the shared sources.
      if (importer && below(components, importer.split('?')[0]) && !id.startsWith('.') && !id.startsWith('/') && !id.startsWith('\0') && !id.startsWith('@theme') && !id.startsWith('@content/') && !id.startsWith('@tools/')) {
        return this.resolve(id, join(themeRoot, 'src', '__shared-component__.ts'), { ...options, skipSelf: true });
      }
    },
  };
}

export function withWorkspace(original = {}, theme) {
  const config = JSON.parse(readFileSync(resolve(root, 'blog.config.json'), 'utf8'));
  const project = config.projects[theme] || { path: '.', componentMap: {} };
  const themeRoot = resolve(root, project.path);
  const content = resolve(root, config.shared.content);
  const site = deploymentSite(config.site, process.env.BLOG_PAGES_URL);
  const outDir = resolve(root, process.env.BLOG_OUT_DIR || config.site.outDir);
  if (!outDir.startsWith(root + sep) || outDir === root) throw new Error('博客输出目录必须位于工作区内部。');
  const pattern = project.postLinkPattern;
  const markdown = pattern ? { ...original.markdown, remarkPlugins: [...(original.markdown?.remarkPlugins || []), [remarkPostLinks, { href: id => pattern.replace('{id}', id), base: site.base }]] } : original.markdown;
  return {
    ...original,
    ...(markdown ? { markdown } : {}),
    site: site.url,
    base: site.base,
    outDir,
    server: { ...original.server, port: config.site.port },
    vite: {
      ...original.vite,
      plugins: [sharedComponents(config, project), ...(original.vite?.plugins || [])],
      define: {
        ...original.vite?.define,
        __BLOG_CONTENT_RELATIVE__: JSON.stringify(portable(relative(themeRoot, content))),
        __BLOG_CONTENT_ABSOLUTE__: JSON.stringify(portable(content)),
      },
      resolve: {
        ...original.vite?.resolve,
        alias: [
          { find: /^@theme\//, replacement: portable(resolve(themeRoot, 'src')) + '/' },
          { find: /^@theme-root\//, replacement: portable(themeRoot) + '/' },
          { find: /^@content\//, replacement: portable(content) + '/' },
          { find: /^@tools\//, replacement: portable(resolve(root, 'scripts')) + '/' },
          ...aliasEntries(original.vite?.resolve?.alias).filter(({ find }) => !ownsAlias(find)),
        ],
      },
      server: {
        ...original.vite?.server,
        strictPort: true,
        fs: { ...original.vite?.server?.fs, allow: [root, ...(original.vite?.server?.fs?.allow || [])] },
      },
    },
  };
}
