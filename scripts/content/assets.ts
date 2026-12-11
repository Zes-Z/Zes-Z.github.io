import { normalizeContentGlob } from './normalize-content-glob.ts';

/** Shared personal assets are bundled by Vite, including deployment base and exports. */
const assets = normalizeContentGlob(import.meta.glob<string>([
  '@content/avatar/**/*',
  '@content/resume/**/*',
], { eager: true, query: '?url', import: 'default' }));

export function contentAssetUrl(path: string): string | undefined {
  if (!/^\/(?:avatar|resume)\//.test(path)) return undefined;
  return assets[`@content${path}`];
}
