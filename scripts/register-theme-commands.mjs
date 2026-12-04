import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PREFIX = 'node scripts/manage-themes.mjs use ';
const reserved = new Set(['add', 'install', 'run', 'exec', 'dlx', 'remove', 'update', 'store', 'config', 'help', 'create', 'publish', 'pack', 'setup', 'env', 'init', 'list', 'why', 'fetch', 'deploy', 'rebuild', 'prune', 'import', 'in', 'out', '__proto__', 'constructor', 'prototype']);
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const below = (parent, path) => path === parent || path.startsWith(parent + sep);
const validName = name => /^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*$/u.test(name) && !reserved.has(name);

/** Discover command names only. Importing, moving files, and installing belong to `in`. */
export function themeCommandManifest(root, config) {
  const file = resolve(root, 'package.json');
  if (!existsSync(file)) return;
  const manifest = json(file);
  manifest.scripts ||= {};
  const names = new Set(Object.entries(config.projects).filter(([, project]) => project.type === 'theme').map(([id]) => id));
  const boundary = realpathSync(root);
  const io = config.io?.directory || 'io-theme';
  const knownPaths = new Set(Object.values(config.projects).map(project => resolve(root, project.path)));
  const omitted = new Set(['node_modules', 'scripts', 'exports', io, config.shared?.content, config.shared?.components, config.site?.outDir, ...(config.discovery?.exclude || [])]);
  const locations = new Set([io, ...(config.discovery?.enabled ? config.discovery.roots || ['.', 'Blog'] : [])]);
  for (const location of locations) {
    const directory = resolve(root, location);
    if (!below(root, directory)) throw new Error(`命令扫描目录越过工作区：${location}`);
    if (!existsSync(directory) || !lstatSync(directory).isDirectory()) continue;
    if (!below(boundary, realpathSync(directory))) throw new Error(`命令扫描目录链接越过工作区：${location}`);
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith('.') || location !== io && omitted.has(entry.name)) continue;
      const candidateRoot = resolve(directory, entry.name);
      if (knownPaths.has(candidateRoot) || Object.hasOwn(config.projects, entry.name)) continue;
      const candidateFile = resolve(candidateRoot, 'package.json');
      if (!existsSync(candidateFile) || !below(boundary, realpathSync(candidateFile))) continue;
      const candidate = json(candidateFile);
      if (candidate.dependencies?.astro || candidate.devDependencies?.astro) names.add(entry.name);
    }
  }
  for (const [name, command] of Object.entries(manifest.scripts)) {
    if (command.startsWith(PREFIX) && !names.has(name)) delete manifest.scripts[name];
  }
  for (const name of names) {
    const existing = manifest.scripts[name];
    if (!validName(name) || existing && !existing.startsWith(PREFIX)) throw new Error(`主题名 ${name} 与已有命令冲突或名称不合法，请重命名输入目录或修改 projects 标识。`);
    manifest.scripts[name] = PREFIX + "'" + name + "'";
  }
  return manifest;
}

/** Runs before pnpm resolves a script, including previously unknown theme names. */
export function registerThemeCommands(root = ROOT) {
  const configFile = resolve(root, 'blog.config.json');
  const manifestFile = resolve(root, 'package.json');
  if (!existsSync(configFile) || !existsSync(manifestFile)) return false;
  const before = readFileSync(manifestFile, 'utf8');
  const manifest = themeCommandManifest(root, json(configFile));
  if (JSON.stringify(JSON.parse(before)) === JSON.stringify(manifest)) return false;
  if (readFileSync(manifestFile, 'utf8') !== before) throw new Error('package.json 正在被其他程序修改，请重试当前命令。');
  const temporary = manifestFile + '.commands-' + process.pid + '.tmp';
  try {
    writeFileSync(temporary, JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
    renameSync(temporary, manifestFile);
  } finally { rmSync(temporary, { force: true }); }
  return true;
}

// pnpm >=12.3 loads updateConfig for script shortcuts, before script lookup.
// https://pnpm.io/pnpmfile#which-commands-load-the-pnpmfile
export const hooks = {
  updateConfig(config) {
    registerThemeCommands();
    return config;
  },
};
