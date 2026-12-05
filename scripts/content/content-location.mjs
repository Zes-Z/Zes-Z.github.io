import { resolve } from 'node:path';
import { resolveThemePaths } from '../resolve-theme-paths.mjs';

/** One real content root in the workspace; ordinary src/content in an exported project. */
export function contentDirectory(object = '') {
  return resolve(resolveThemePaths().contentRoot, object);
}


/** The same media index name is used by workspace themes and standalone exports. */
export function albumIndexPath() {
  return contentDirectory('album/mediameta.json');
}
