import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readlinkSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, resolve } from 'node:path';

/** Disposable build and tool state belongs outside the source workspace. */
export function workspaceCache(root, ...parts) {
  const key = basename(root) + '-' + createHash('sha256').update(resolve(root)).digest('hex').slice(0, 12);
  const path = resolve(tmpdir(), 'zesblog-cache', key, ...parts);
  mkdirSync(path, { recursive: true });
  return path;
}

/** Preserve retired source files separately from disposable caches. */
export function workspaceArchive(root, ...parts) {
  const key = createHash('sha256').update(resolve(root)).digest('hex').slice(0, 12);
  const path = resolve(tmpdir(), 'zesblog-backups', key, ...parts);
  mkdirSync(path, { recursive: true });
  return path;
}

export function astroCache(root, theme, themeRoot) {
  const directory = workspaceCache(root, 'astro', theme);
  const types = workspaceCache(root, 'astro', theme, 'types');
  // Prerendered modules resolve packages from this external directory too.
  // Keep theme versions first, with root-only shared tool dependencies as fallback.
  const links = [
    [resolve(directory, 'node_modules'), resolve(themeRoot, 'node_modules')],
    [resolve(workspaceCache(root, 'astro'), 'node_modules'), resolve(root, 'node_modules')],
    [resolve(themeRoot, '.astro'), types],
  ];
  for (const [link, target] of links) {
    try {
      if (lstatSync(link).isSymbolicLink() && resolve(link, '..', readlinkSync(link)) === target) continue;
      rmSync(link, { recursive: true, force: true });
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    symlinkSync(target, link, process.platform === 'win32' ? 'junction' : 'dir');
  }
  return directory;
}
