import { readFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function deploymentSite(site, pagesURL) {
  if (!pagesURL) return { url: site.url, base: site.base };
  const url = new URL(pagesURL);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Pages 网址必须是 HTTP 或 HTTPS。');
  return { url: url.origin, base: url.pathname.replace(/\/+$/, '') || '/' };
}

// The original theme config still supplies integrations, Markdown, i18n and CSS.
export function withWorkspace(original = {}) {
  const config = JSON.parse(readFileSync(resolve(root, 'blog.config.json'), 'utf8'));
  const site = deploymentSite(config.site, process.env.BLOG_PAGES_URL);
  const outDir = resolve(root, process.env.BLOG_OUT_DIR || config.site.outDir);
  if (!outDir.startsWith(root + sep) || outDir === root) {
    throw new Error('博客输出目录必须位于工作区内部。');
  }
  return {
    ...original,
    site: site.url,
    base: site.base,
    outDir,
    server: { ...original.server, port: config.site.port },
    vite: {
      ...original.vite,
      server: {
        ...original.vite?.server,
        strictPort: true,
        fs: { ...original.vite?.server?.fs, allow: [root, ...(original.vite?.server?.fs?.allow || [])] }
      }
    }
  };
}
