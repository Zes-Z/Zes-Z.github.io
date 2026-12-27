import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, relative, resolve, sep } from 'node:path';

export const portable = path => path.split(sep).join('/');
export function relativeSpecifier(from, to) {
  const value = portable(relative(dirname(from), to));
  return value.startsWith('.') ? value : './' + value;
}
export const below = (root, path) => path === root || path.startsWith(root + sep);
export const readJSON = file => JSON.parse(readFileSync(file, 'utf8'));
export const fileHash = file => createHash('sha256').update(readFileSync(file)).digest('hex');

/** Unlike existsSync, dangling symlinks still count as occupied paths. */
export function present(path) {
  try { lstatSync(path); return true; }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}

/** Avoid rewriting unchanged configuration or waking file watchers. */
export function write(file, value) {
  if (existsSync(file) && readFileSync(file).equals(Buffer.from(value))) return;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, value);
}

export const writeJSON = (file, value) => write(file, JSON.stringify(value, null, 2) + '\n');

const omitted = new Set(['node_modules', '.git', '.astro', '.pnpm-store', '.theme-workspace', 'dist', '.DS_Store', '__pycache__', '__tests__', 'tests', 'test', 'coverage', '.cache', '.vite']);
export const copyEntryAllowed = name => !omitted.has(name) && !/(?:^|[._-])(?:test|spec)(?:[._-]|$)/i.test(name);

/** Materialize internal symlinks while rejecting escapes and directory cycles. */
export function treeCopier({ boundary, filter = () => true, onFile = () => {} }) {
  const physicalBoundary = realpathSync(boundary);
  return function copy(from, to, parents = new Set()) {
    const actual = realpathSync(from);
    if (!below(physicalBoundary, actual)) throw new Error(`源文件链接越过允许目录：${from}`);
    const info = lstatSync(actual);
    if (info.isDirectory()) {
      if (parents.has(actual)) throw new Error(`源目录存在循环链接：${from}`);
      const next = new Set(parents).add(actual);
      mkdirSync(to, { recursive: true });
      for (const name of readdirSync(actual)) {
        if (filter(from, name)) copy(resolve(from, name), resolve(to, name), next);
      }
    } else if (info.isFile()) {
      mkdirSync(dirname(to), { recursive: true });
      copyFileSync(actual, to);
      onFile(actual, to);
    } else throw new Error(`不支持复制的文件类型：${from}`);
  };
}
