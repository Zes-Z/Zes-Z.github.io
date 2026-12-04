import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

let root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
while (!existsSync(resolve(root, 'package.json')) && dirname(root) !== root) root = dirname(root);
let inferredTheme;
const localRoot = root;
for (let parent = dirname(root); dirname(parent) !== parent; parent = dirname(parent)) {
  const file = resolve(parent, 'blog.config.json');
  if (!existsSync(file)) continue;
  const candidate = JSON.parse(readFileSync(file, 'utf8'));
  inferredTheme = Object.keys(candidate.projects).find(id => resolve(parent, candidate.projects[id].path) === localRoot);
  if (inferredTheme) root = parent;
  break;
}

/** Resolve tool inputs in the workspace and in an exported standalone theme. */
export function resolveThemePaths(argv = process.argv.slice(2)) {
  const args = [...argv];
  const position = args.indexOf('--theme');
  let requested;
  if (position !== -1) {
    requested = args[position + 1];
    if (!requested || requested.startsWith('--')) throw new Error('--theme 后需要主题名。');
    args.splice(position, 2);
  }
  const configFile = resolve(root, 'blog.config.json');
  if (!existsSync(configFile)) {
    return { root, themeRoot: root, contentRoot: resolve(root, 'src/content'), publicDir: resolve(root, 'public'), shared: false, args };
  }
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  const id = Object.keys(config.projects).find(id => id.toLowerCase() === (requested || inferredTheme || config.activeTheme).toLowerCase());
  const project = config.projects[id];
  if (project?.type !== 'theme') throw new Error(`未知主题：${requested || inferredTheme || config.activeTheme}`);
  const within = value => {
    const path = resolve(root, value);
    if (isAbsolute(value) || path === root || !path.startsWith(root + sep)) throw new Error(`脚本路径越界：${value}`);
    const actual = realpathSync(path);
    const rel = relative(realpathSync(root), actual);
    if (rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel)) throw new Error(`脚本路径越界：${value}`);
    return path;
  };
  const themeRoot = within(project.path);
  return { root, id, themeRoot, contentRoot: within(config.shared.content), publicDir: resolve(themeRoot, 'public'), shared: true, args };
}
