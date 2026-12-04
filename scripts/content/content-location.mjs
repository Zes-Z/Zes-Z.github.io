import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { resolveThemePaths } from '../resolve-theme-paths.mjs';

/** One real content root in the workspace; ordinary src/content in an exported project. */
export function contentDirectory(object = '') {
  return resolve(resolveThemePaths().contentRoot, object);
}


/** The workspace index always wins over an older theme index. */
export function albumIndexPath() {
  const canonical = contentDirectory('album/photo-video.json');
  const legacy = contentDirectory('album/photometa.json');
  return existsSync(canonical) || !existsSync(legacy) ? canonical : legacy;
}
