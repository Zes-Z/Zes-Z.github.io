#!/usr/bin/env node
import {
  existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync,
  realpathSync, renameSync, rmdirSync, rmSync, statSync, symlinkSync, unlinkSync,
  writeFileSync
} from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, basename, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runProcess, InterruptedError } from './run-command.mjs';
import { shareThemeSources, rewriteThemeSource } from './share-theme-sources.mjs';
import { themeCommandManifest, THEME_COMMANDS } from './register-theme-commands.mjs';
export { themeCommandManifest } from './register-theme-commands.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MARKER = '// Managed by scripts/manage-themes.mjs; edit astro.theme.config instead.';
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const present = (file) => { try { lstatSync(file); return true; } catch (e) { if (e.code === 'ENOENT') return false; throw e; } };
const portable = (file) => file.split(sep).join('/');
const isArchive = project => project.type === 'package' && /\.tgz$/i.test(project.path);
const isWorkspaceProject = project => ['theme', 'package'].includes(project.type) && !isArchive(project);
const digest = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

export function inside(root, value, physicalBoundary = root) {
  if (typeof value !== 'string' || !value || isAbsolute(value)) throw new Error(`路径必须是工作区内的相对路径：${value}`);
  const path = resolve(root, value);
  if (path === root || !path.startsWith(root + sep)) throw new Error(`路径越过工作区边界：${value}`);
  const physicalRoot = realpathSync(physicalBoundary);
  let ancestor = path;
  while (!existsSync(ancestor)) {
    if (present(ancestor) && lstatSync(ancestor).isSymbolicLink()) {
      const target = resolve(dirname(ancestor), readlinkSync(ancestor));
      const allowed = [resolve(physicalBoundary), physicalRoot].some(p => target === p || target.startsWith(p + sep));
      if (!allowed) throw new Error(`链接路径越过工作区边界：${value}`);
    }
    ancestor = dirname(ancestor);
  }
  const physicalAncestor = realpathSync(ancestor);
  if (physicalAncestor !== physicalRoot && !physicalAncestor.startsWith(physicalRoot + sep)) throw new Error(`链接路径越过工作区边界：${value}`);
  return path;
}

function write(file, value) {
  mkdirSync(dirname(file), { recursive: true });
  if (!existsSync(file) || readFileSync(file, 'utf8') !== value) writeFileSync(file, value);
}
const writeJSON = (file, value) => write(file, JSON.stringify(value, null, 2) + '\n');

export function loadConfig(root = ROOT) {
  const config = json(resolve(root, 'blog.config.json'));
  for (const value of [config.shared.content, config.shared.components, config.site.outDir]) inside(root, value);
  const io = config.io?.directory || 'io-theme';
  const ioPath = inside(root, io);
  if (!/^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*$/u.test(io) || present(ioPath) && !lstatSync(ioPath).isDirectory()) throw new Error('io.directory 必须是根目录中的真实单个目录，不能使用隐藏目录、文件或链接。');
  if (['scripts', 'node_modules', 'exports', 'Blog', 'vendor'].some(name => name.toLowerCase() === io.toLowerCase())) throw new Error('主题交换目录与工作区工具或项目容器重叠。');
  const reserved = ['.theme-workspace', '.pnpm-store', 'node_modules', 'scripts', 'exports', io];
  if (reserved.slice(0, -1).some(path => io === path || io.startsWith(path + '/') || path.startsWith(io + '/'))) throw new Error('主题交换目录与工作区工具重叠。');
  for (const [id, project] of Object.entries(config.projects)) {
    if (!id || ['.', '..'].includes(id) || /[/\\]/.test(id)) throw new Error(`项目标识不合法：${id}`);
    const projectRoot = inside(root, project.path);
    if (project.type === 'theme') {
      inside(projectRoot, project.components || 'src/components', root);
      for (const [logical, target] of Object.entries(project.componentMap || {})) {
        inside(resolve(projectRoot, project.components || 'src/components'), logical, root);
        inside(resolve(root, config.shared.components), target, root);
      }
    }
  }
  for (const value of [config.shared.content, config.shared.components, config.site.outDir, ...Object.values(config.projects).map(p => p.path)]) {
    if (reserved.some(p => value === p || value.startsWith(p + '/'))) throw new Error(`目录与工作区工具重叠：${value}`);
  }
  const paths = [config.shared.content, config.shared.components, config.site.outDir, ...Object.values(config.projects).map(p => p.path)].map(p => inside(root, p));
  for (let i = 0; i < paths.length; i++) for (let j = i + 1; j < paths.length; j++) {
    if (paths[i] === paths[j] || paths[i].startsWith(paths[j] + sep) || paths[j].startsWith(paths[i] + sep)) {
      throw new Error(`共享、输出和项目目录不能重叠：${paths[i]} / ${paths[j]}`);
    }
  }
  for (const [alias, target] of Object.entries(config.shared.directoryMap || {})) {
    if (alias.includes('/') || target.includes('/') || alias === target || !alias || !target || [alias, target].some(s => s === '.' || s === '..')) {
      throw new Error(`内容目录映射必须指向不同的顶层目录：${alias} → ${target}`);
    }
    if (config.shared.directoryMap[target]) throw new Error('内容目录映射不支持链式或循环引用。');
  }
  return config;
}

export function discover(root, config) {
  if (!config.discovery?.enabled) return config;
  const skip = new Set(['node_modules', 'scripts', 'exports', config.io?.directory || 'io-theme', config.shared.content, config.shared.components, config.site.outDir, ...(config.discovery.exclude || [])]);
  const registered = new Set(Object.values(config.projects).map(p => p.path));
  const roots = config.discovery.roots || ['.'];
  const containers = new Set(roots.filter(p => p !== '.').map(p => portable(relative(root, inside(root, p)))));
  for (const location of roots) {
    const parent = location === '.' ? root : inside(root, location);
    if (!existsSync(parent)) continue;
    const exchange = inside(root, config.io?.directory || 'io-theme');
    if (existsSync(exchange) && (realpathSync(parent) === realpathSync(exchange) || realpathSync(parent).startsWith(realpathSync(exchange) + sep))) continue;
    for (const entry of readdirSync(parent, { withFileTypes: true })) {
      const dir = resolve(parent, entry.name);
      const path = portable(relative(root, dir));
      if (entry.name.startsWith('.') || skip.has(entry.name) || skip.has(path) || containers.has(path) || registered.has(path)) continue;
      if (entry.isFile() && /\.tgz$/i.test(entry.name)) {
        const id = entry.name.replace(/\.tgz$/i, '');
        if (config.projects[id]) throw new Error(`发现重名组件包 ${id}。`);
        config.projects[id] = { path, type: 'package', format: 'tgz' };
        registered.add(path);
        continue;
      }
      if (!entry.isDirectory()) continue;
      if (config.projects[entry.name]) throw new Error(`发现重名项目 ${entry.name}，请在 projects 中指定独立标识。`);
      const manifest = existsSync(resolve(dir, 'package.json')) ? json(resolve(dir, 'package.json')) : {};
      const theme = Boolean(manifest.dependencies?.astro || manifest.devDependencies?.astro || readdirSync(dir).some(n => /^astro\.config\./.test(n)));
      const content = resolve(dir, 'src/content');
      const contentObjects = theme && present(content) && lstatSync(content).isSymbolicLink() ? undefined
        : theme && existsSync(content) ? [...new Set(readdirSync(content).filter(name => !name.startsWith('.')).map(name => config.shared.directoryMap?.[name] || name))] : [];
      config.projects[entry.name] = { path, type: theme ? 'theme' : manifest.name ? 'package' : 'custom', ...(theme && contentObjects ? { content: contentObjects } : {}) };
      registered.add(path);
    }
  }
  return config;
}

function files(dir, { skipLinks = false, onDirectory, exclude = new Set() } = {}) {
  if (!existsSync(dir)) return [];
  const result = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (exclude.has(entry.name)) continue;
    const path = resolve(dir, entry.name);
    if (entry.isDirectory()) { onDirectory?.(path); result.push(...files(path, { skipLinks, onDirectory, exclude })); }
    else if (entry.isSymbolicLink()) { if (!skipLinks) throw new Error(`待迁移目录中存在链接，请先在配置中明确处理：${path}`); }
    else if (entry.isFile()) result.push(path);
  }
  return result;
}

export function normalizeContentReferences(source, mapping, collectionConfig = false) {
  for (const [from, to] of Object.entries(mapping)) {
    const name = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    source = source.replace(new RegExp(`\\bcontent/${name}(?=/|$|[\\s'"\\x60])`, 'g'), `content/${to}`);
    source = source.replace(new RegExp(`(['"])content\\1(\\s*,\\s*)(['"])${name}\\3`, 'g'), `$1content$1$2$3${to}$3`);
    source = source.replace(new RegExp(`(\\b(?:getCollection|getEntry|reference)\\s*\\(\\s*['"])${name}(['"])`, 'g'), `$1${to}$2`);
    source = source.replace(new RegExp(`(\\b(?:getCollection|CollectionEntry)\\s*<\\s*['"])${name}(['"])`, 'g'), `$1${to}$2`);
    source = source.replace(new RegExp(`(\\bcollection\\s*:\\s*['"])${name}(['"])`, 'g'), `$1${to}$2`);
    if (collectionConfig) {
      source = source.replace(new RegExp(`\\b${name}(?=\\s*:\\s*defineCollection\\s*\\()`, 'g'), to);
      // Preserve existing variable names in a shorthand collection export.
      source = source.replace(new RegExp(`([,{]\\s*)${name}(?=\\s*[,}])`, 'g'), `$1${to}: ${from}`);
    }
  }
  return source;
}

function removeEmpty(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) if (entry.isDirectory()) removeEmpty(resolve(dir, entry.name));
  rmdirSync(dir); // Refuse to remove a directory containing any unprocessed file.
}

function mount(source, target) {
  if (present(source)) {
    if (!lstatSync(source).isSymbolicLink()) throw new Error(`挂载点已被其他文件占用：${source}`);
    if (resolve(dirname(source), readlinkSync(source)) === target) return;
    if (existsSync(source)) throw new Error(`挂载点已被其他文件占用：${source}`);
    unlinkSync(source); // A moved theme can retain a dangling relative mount.
  }
  mkdirSync(dirname(source), { recursive: true });
  symlinkSync(relative(dirname(source), target), source, existsSync(target) && statSync(target).isFile() ? 'file' : 'dir');
}

export function normalizeCommand(argv) {
  const [command = 'status', ...args] = argv;
  if (['use', 'switch'].includes(command)) throw new Error('请使用 pnpm <操作> [主题名]，例如 pnpm dev Aitai 或 pnpm select Aitai。');
  return { command, args };
}

/** Resolve only the first positional argument; option values remain untouched. */
export function themeInvocation(args, config, allowUnknown = false) {
  const explicit = args[0] && args[0] !== '--' && !args[0].startsWith('-');
  const requested = explicit ? args[0] : config.activeTheme;
  const known = Object.keys(config.projects).find(id => id.toLowerCase() === requested?.toLowerCase());
  if (known && config.projects[known].type !== 'theme' || !known && !allowUnknown) throw new Error(`未知主题：${requested}`);
  return { theme: known ?? requested, args: explicit ? args.slice(1) : args[0] === '--' ? args.slice(1) : args };
}

export function prepare(root = ROOT, { quiet = false, discoverProjects = true, themeIds } = {}) {
  const config = discoverProjects ? discover(root, loadConfig(root)) : loadConfig(root);
  if (config.projects[config.activeTheme]?.type !== 'theme') throw new Error(`当前主题不存在：${config.activeTheme}`);
  const commands = themeCommandManifest(root, config);
  const ioDirectory = config.io?.directory || 'io-theme';
  mkdirSync(inside(root, ioDirectory), { recursive: true });
  if (!present(resolve(root, ioDirectory, '.gitkeep'))) write(resolve(root, ioDirectory, '.gitkeep'), '');
  const ignoreFile = resolve(root, '.gitignore');
  const ignored = new Set((existsSync(ignoreFile) ? readFileSync(ignoreFile, 'utf8') : '').split('\n').filter(Boolean));
  ignored.add('.theme-workspace/import-*/');
  ignored.add(`${ioDirectory}/*`);
  ignored.add(`!${ioDirectory}/.gitkeep`);
  write(ignoreFile, [...ignored].join('\n') + '\n');
  const state = resolve(root, '.theme-workspace');
  const reportPath = resolve(state, 'migration.json');
  const report = existsSync(reportPath) ? json(reportPath) : { version: 1, events: [] };
  const start = report.events.length;
  const record = (event) => { report.events.push(event); writeJSON(reportPath, report); };
  const rel = (path) => portable(relative(root, path));
  const themes = Object.entries(config.projects).filter(([id, p]) => p.type === 'theme' && (!themeIds || themeIds.includes(id)));
  const priority = config.shared.contentPriority || [];
  themes.sort(([a], [b]) => (priority.includes(a) ? priority.indexOf(a) : Infinity) - (priority.includes(b) ? priority.indexOf(b) : Infinity));

  function merge(source, target, project, kind, directoryMap = {}, linkSource = true) {
    // A parent directory may itself be a symlink to the public area.
    if (existsSync(source) && existsSync(target) && realpathSync(source) === realpathSync(target)) return;
    if (present(source) && lstatSync(source).isSymbolicLink()) {
      mount(source, target);
      return;
    }
    mkdirSync(target, { recursive: true });
    if (existsSync(source)) {
      const directories = [];
      const entries = files(source, { onDirectory: p => directories.push(p) }); // Preflight the whole tree.
      const destination = (from) => {
        const parts = portable(relative(source, from)).split('/');
        parts[0] = directoryMap[parts[0]] || parts[0];
        return resolve(target, ...parts);
      };
      for (const directory of directories) mkdirSync(destination(directory), { recursive: true });
      for (const from of entries) {
        const name = portable(relative(source, from));
        const to = destination(from);
        const bytes = statSync(from).size;
        const hash = digest(from);
        if (!present(to)) {
          mkdirSync(dirname(to), { recursive: true });
          renameSync(from, to);
          record({ action: 'moved', project, kind, source: rel(from), target: rel(to), bytes, sha256: hash });
        } else if (statSync(to).isFile() && hash === digest(to)) {
          unlinkSync(from);
          record({ action: 'deduplicated', project, kind, source: rel(from), target: rel(to), bytes, sha256: hash });
        } else {
          const archive = resolve(state, 'conflicts', project, kind, name);
          if (present(archive)) throw new Error(`冲突归档已存在，请先处理：${archive}`);
          mkdirSync(dirname(archive), { recursive: true });
          renameSync(from, archive);
          record({ action: 'conflict', project, kind, source: rel(from), target: rel(to), preserved: rel(archive), bytes, sha256: hash });
        }
      }
      removeEmpty(source);
    }
    if (linkSource) mount(source, target);
  }

  const contentRoot = inside(root, config.shared.content);
  mkdirSync(contentRoot, { recursive: true });
  for (const [oldName, canonical] of Object.entries(config.shared.directoryMap || {})) {
    const source = resolve(contentRoot, oldName);
    const target = resolve(contentRoot, canonical);
    // Remove a former backwards alias before turning its name into the real directory.
    if (present(target) && lstatSync(target).isSymbolicLink() && resolve(dirname(target), readlinkSync(target)) === source) unlinkSync(target);
    if (present(source) && lstatSync(source).isSymbolicLink()) {
      if (resolve(dirname(source), readlinkSync(source)) !== target) throw new Error(`内容链接指向不明：${source}`);
      unlinkSync(source);
    } else if (present(source)) merge(source, target, 'shared', `directory-${oldName}`, {}, false);
    mkdirSync(target, { recursive: true });
    const prefix = portable(relative(root, source)) + '/';
    for (const event of report.events) if (event.target?.startsWith(prefix)) event.target = rel(target) + '/' + event.target.slice(prefix.length);
  }

  for (const [name, project] of themes) {
    const dir = inside(root, project.path);
    const contentSource = resolve(dir, 'src/content');
    if (present(contentSource) && lstatSync(contentSource).isSymbolicLink()) {
      if (existsSync(contentSource) && realpathSync(contentSource) !== realpathSync(contentRoot)) throw new Error(`${name} 的内容链接指向不明。`);
      unlinkSync(contentSource);
      record({ action: 'removed-content-mount', project: name, source: rel(contentSource) });
    } else if (present(contentSource)) merge(contentSource, contentRoot, name, 'content', config.shared.directoryMap, false);
    project.components ||= existsSync(resolve(dir, 'src/component')) ? 'src/component' : 'src/components';
    shareThemeSources(root, config, name, record, (text, file) => normalizeContentReferences(text, config.shared.directoryMap || {}, /content(?:\.config|\/config)\.[cm]?[jt]s$/.test(file)));
    for (const [packageId, location] of Object.entries(project.packages || {})) {
      const pkg = config.projects[packageId];
      if (pkg?.type !== 'package') throw new Error(`组件包未登记：${packageId}`);
      const file = resolve(dir, 'package.json');
      const manifest = json(file);
      manifest.dependencies ||= {};
      if (isArchive(pkg)) {
        manifest.dependencies[pkg.name || packageId] = 'file:' + portable(relative(dir, inside(root, pkg.path)));
      } else {
        merge(inside(dir, location, root), inside(root, pkg.path), name, `package-${packageId}`);
        manifest.dependencies[json(resolve(root, pkg.path, 'package.json')).name] = 'workspace:*';
      }
      writeJSON(file, manifest);
    }
    // Theme-specific tools remain real files inside the theme.
    const toolFiles = [];
    const legacyContext = resolve(root, 'scripts/themes', name);
    const directories = new Set([...(project.toolDirectories || []), ...['scripts', 'cli', 'tools'].filter(directory => present(resolve(dir, directory)))]);
    for (const directory of directories) {
      if (!['scripts', 'cli', 'tools'].includes(directory)) throw new Error(`不支持的开发工具目录：${directory}`);
      const local = resolve(dir, directory), legacy = resolve(legacyContext, directory);
      if (present(local) && lstatSync(local).isSymbolicLink()) {
        if (!existsSync(legacy) || realpathSync(local) !== realpathSync(legacy)) throw new Error(`主题工具链接指向不明：${local}`);
        for (const file of files(legacy, { skipLinks: true }).filter(file => /\.[cm]?[jt]sx?$/.test(file))) {
          const destination = resolve(local, relative(legacy, file));
          const before = readFileSync(file, 'utf8');
          const after = before.replace(/(['"])(\.\.?\/[^'"\r\n]+)\1/g, (match, quote, value) => {
            const target = resolve(dirname(file), value);
            if (target.startsWith(legacyContext + sep) || !existsSync(target)) return match;
            const next = portable(relative(dirname(destination), realpathSync(target)));
            return quote + (next.startsWith('.') ? next : './' + next) + quote;
          });
          if (after !== before) writeFileSync(file, after);
        }
        unlinkSync(local);
        renameSync(legacy, local);
        record({ action: 'restored-theme-tools', project: name, source: rel(legacy), target: rel(local) });
      }
      if (existsSync(local)) toolFiles.push(...files(local, { skipLinks: true }));
    }
    if (existsSync(legacyContext)) {
      for (const entry of readdirSync(legacyContext, { withFileTypes: true })) {
        const file = resolve(legacyContext, entry.name);
        if (entry.isSymbolicLink() || entry.name === '.theme-context.json') unlinkSync(file);
        else throw new Error(`旧工具目录仍有未处理文件：${file}`);
      }
      rmdirSync(legacyContext);
    }
    delete project.toolDirectories;
    // Keep original configuration beside the theme; the wrapper supplies only mounts/site/output.
    const configFiles = readdirSync(dir).filter(n => /^astro\.config\.(mjs|js|ts|mts|cjs)$/.test(n));
    let original = project.astroConfig;
    if (original && (!/^astro\.theme\.config\.[\w.-]+$/.test(original) || !existsSync(resolve(dir, original)))) throw new Error(`${name} 的原 Astro 配置不存在或路径不合法。`);
    if (configFiles.length > 1) throw new Error(`${name} 存在多个 Astro 配置文件。`);
    if (configFiles.length && !readFileSync(resolve(dir, configFiles[0]), 'utf8').startsWith(MARKER)) {
      original = configFiles[0].replace('astro.config.', 'astro.theme.config.');
      if (existsSync(resolve(dir, original))) throw new Error(`${name} 的原配置归档已存在。`);
      renameSync(resolve(dir, configFiles[0]), resolve(dir, original));
    } else original ||= readdirSync(dir).find(n => /^astro\.theme\.config\./.test(n));
    const helper = portable(relative(dir, resolve(root, 'scripts/configure-astro.mjs')));
    write(resolve(dir, 'astro.config.mjs'), `${MARKER}\n${original ? `import original from './${original}';\n` : 'const original = {};\n'}import { withWorkspace } from '${helper.startsWith('.') ? helper : './' + helper}';\nexport default withWorkspace(original, ${JSON.stringify(name)});\n`);
    for (const name of ['pnpm-workspace.yaml', 'pnpm-lock.yaml']) {
      const file = resolve(dir, name);
      if (!existsSync(file)) continue;
      const archive = resolve(state, 'original-dependency-configs', project.path, name);
      if (existsSync(archive)) throw new Error(`依赖配置归档已存在：${archive}`);
      mkdirSync(dirname(archive), { recursive: true });
      renameSync(file, archive);
    }
    const exclude = new Set(['node_modules', '.astro', '.git', 'dist', 'public', 'vendor']);
    const sources = [...files(dir, { skipLinks: true, exclude }), ...toolFiles];
    for (const file of sources.filter(p => /\.(?:astro|[cm]?ts|tsx|[cm]?js|jsx|css|md|json)$/.test(p))) {
      const before = readFileSync(file, 'utf8');
      let after = normalizeContentReferences(before, config.shared.directoryMap || {}, /content(?:\.config|\/config)\.[cm]?[jt]s$/.test(file));
      if (toolFiles.includes(file) && /\.[cm]?[jt]sx?$/.test(file)) after = rewriteThemeSource(after, { root, themeRoot: dir, componentRoot: resolve(dir, project.components), contentRoot, from: file, to: file, cli: true });
      if (after !== before) {
        writeFileSync(file, after);
        record({ action: 'normalized-references', project: name, source: rel(file) });
      }
    }
  }

  // One repository owns deployment. Retain old workflows and Git history locally.
  for (const [name, project] of Object.entries(config.projects).filter(([id, p]) => isWorkspaceProject(p) && (!themeIds || themeIds.includes(id)))) {
    const dir = inside(root, project.path);
    for (const [path, archiveDir, action] of [
      ['.github/workflows', 'original-workflows', 'archived-workflows'],
      ['.git', 'git-backups', 'archived-git']
    ]) {
      const source = resolve(dir, path);
      if (!present(source)) continue;
      const target = resolve(state, archiveDir, name);
      if (present(target)) throw new Error(`归档已存在，拒绝覆盖：${target}`);
      mkdirSync(dirname(target), { recursive: true });
      renameSync(source, target);
      record({ action, project: name, source: rel(source), preserved: rel(target) });
    }
    const github = resolve(dir, '.github');
    if (existsSync(github) && readdirSync(github).length === 0) rmdirSync(github);
  }

  const legacyTools = resolve(root, 'scripts/themes');
  if (existsSync(legacyTools) && readdirSync(legacyTools).length === 0) rmdirSync(legacyTools);
  const packagePaths = Object.values(config.projects).filter(isWorkspaceProject).map(p => `  - ${JSON.stringify('./' + p.path)}`).join('\n');
  const storeDir = Object.hasOwn(config.dependencies || {}, 'storeDir') ? config.dependencies.storeDir : null;
  const store = storeDir == null ? '' : `storeDir: ${JSON.stringify(storeDir)}\n`;
  const registry = process.env.BLOG_NPM_REGISTRY || config.dependencies?.registry;
  if (registry && !['http:', 'https:'].includes(new URL(registry).protocol)) throw new Error('依赖下载源必须是 HTTP 或 HTTPS 地址。');
  const registrySetting = registry ? `registry: ${JSON.stringify(registry)}\n` : '';
  const allowBuilds = Object.entries({ esbuild: true, sharp: true, ...(config.dependencies?.allowBuilds || {}) }).map(([name, allowed]) => {
    if (typeof allowed !== 'boolean') throw new Error(`依赖构建许可必须为布尔值：${name}`);
    return `  ${JSON.stringify(name)}: ${allowed}`;
  }).join('\n');
  write(resolve(root, 'pnpm-workspace.yaml'), `# Generated from blog.config.json by scripts/manage-themes.mjs\npackages:\n${packagePaths}\n\n${store}${registrySetting}sharedWorkspaceLockfile: true\nenablePrePostScripts: true\nallowBuilds:\n${allowBuilds}\nminimumReleaseAgeExclude:\n  - '@astrojs/runtime@0.1.2'\n  - 'astro@7.4.13'\n`);
  writeJSON(resolve(root, 'blog.config.json'), config);
  if (commands) writeJSON(resolve(root, 'package.json'), commands);
  writeJSON(reportPath, report);
  if (!quiet) console.log(`已准备 ${themes.length} 个主题；本次迁移 ${report.events.length - start} 项。差异版本保存在 .theme-workspace/conflicts/。`);
  return { config, report, changed: report.events.length - start };
}

export function verify(root = ROOT) {
  const config = loadConfig(root);
  const content = realpathSync(inside(root, config.shared.content));
  for (const [oldName, canonical] of Object.entries(config.shared.directoryMap || {})) {
    if (present(resolve(content, oldName))) throw new Error(`仍存在重复的内容目录：${oldName}`);
    if (!lstatSync(resolve(content, canonical)).isDirectory()) throw new Error(`内容对象必须是实际目录：${canonical}`);
  }
  for (const [id, project] of Object.entries(config.projects)) {
    const projectDir = inside(root, project.path);
    if (isArchive(project)) {
      if (!statSync(projectDir).isFile()) throw new Error(`${id} 的 tgz 组件包不存在。`);
      continue;
    }
    if (isWorkspaceProject(project) && (present(resolve(projectDir, '.git')) || present(resolve(projectDir, '.github/workflows')))) throw new Error(`${id} 仍包含独立仓库或工作流。`);
    if (project.type !== 'theme') continue;
    const dir = inside(root, project.path);
    if (present(resolve(dir, 'src/content'))) throw new Error(`${id} 仍保留主题内容目录或链接。`);
    if (present(resolve(dir, project.components))) throw new Error(`${id} 仍保留主题组件目录或链接。`);
    for (const target of Object.values(project.componentMap || {})) {
      const file = inside(root, config.shared.components + '/' + target);
      if (!statSync(file).isFile() || lstatSync(file).isSymbolicLink()) throw new Error(`${id} 的公共组件不存在或不是实际文件：${target}`);
    }
    for (const [pkg, location] of Object.entries(project.packages || {})) {
      if (isArchive(config.projects[pkg])) continue;
      if (realpathSync(inside(dir, location, root)) !== realpathSync(inside(root, config.projects[pkg].path))) throw new Error(`${id}/${pkg} 未使用公共组件包。`);
    }
  }
  const report = json(resolve(root, '.theme-workspace/migration.json'));
  for (const event of report.events.filter(e => e.action === 'conflict')) {
    if (digest(inside(root, event.preserved)) !== event.sha256) throw new Error(`归档校验失败：${event.preserved}`);
  }
  return { theme: config.activeTheme, projects: Object.keys(config.projects).length, conflicts: report.events.filter(e => e.action === 'conflict').length,
    savedBytes: report.events.filter(e => ['deduplicated', 'hardlinked', 'component-reused'].includes(e.action)).reduce((n, e) => n + e.bytes, 0) };
}

function run(root, project, command, args = [], env = {}) {
  const manifest = json(resolve(root, project.path, 'package.json'));
  if (!manifest.scripts?.[command]) throw new Error(`${project.path} 没有 ${command} 脚本。`);
  return runProcess('pnpm', ['--dir', resolve(root, project.path), 'run', command, ...args], {
    cwd: root, stdio: 'inherit', env: { ...process.env, BLOG_WORKSPACE_ROOT: root, ...env }
  });
}

function dependencySignature(root) {
  const config = loadConfig(root);
  const manifests = ['package.json', 'pnpm-workspace.yaml', 'pnpm-lock.yaml', ...Object.values(config.projects)
    .filter(isWorkspaceProject).map(p => p.path + '/package.json'), ...Object.values(config.projects).filter(isArchive).map(p => p.path)].sort();
  const hash = createHash('sha256');
  for (const name of manifests) { hash.update(name); if (existsSync(resolve(root, name))) hash.update(readFileSync(resolve(root, name))); }
  return hash.digest('hex');
}

function recordDependencies(root) {
  writeJSON(resolve(root, '.theme-workspace/dependencies.json'), { signature: dependencySignature(root) });
}

async function ensureDependencies(root) {
  const file = resolve(root, '.theme-workspace/dependencies.json');
  if (existsSync(file) && json(file).signature === dependencySignature(root)) return;
  console.log('项目或依赖配置有变化，统一安装工作区依赖……');
  await runProcess('pnpm', ['--dir', root, 'install', '--reporter=append-only'], { cwd: root, stdio: 'inherit' });
  recordDependencies(root);
}

async function build(root, config, id, args = []) {
  const staging = resolve(root, '.theme-workspace/build', id);
  const output = inside(root, config.site.outDir);
  const previous = resolve(root, '.theme-workspace/previous-dist');
  rmSync(staging, { recursive: true, force: true });
  await run(root, config.projects[id], 'build', args, { BLOG_OUT_DIR: relative(root, staging) });
  if (!existsSync(staging)) throw new Error('主题构建没有生成约定的输出目录。');
  rmSync(previous, { recursive: true, force: true });
  for (const project of Object.values(config.projects).filter(p => p.type === 'theme')) {
    const legacy = resolve(root, project.path, 'dist');
    if (legacy !== output && existsSync(legacy) && !lstatSync(legacy).isSymbolicLink()) rmSync(legacy, { recursive: true, force: true });
  }
  if (existsSync(output)) renameSync(output, previous);
  try { renameSync(staging, output); } catch (e) { if (existsSync(previous)) renameSync(previous, output); throw e; }
  rmSync(previous, { recursive: true, force: true });
  writeJSON(resolve(root, '.theme-workspace/last-build.json'), { theme: id, site: config.site, builtAt: new Date().toISOString() });
  console.log(`已构建 ${id} → ${config.site.outDir}/`);
}

function selectTheme(id) {
  // Re-read before updating so unrelated concurrent configuration edits survive.
  const config = loadConfig();
  if (config.activeTheme !== id) {
    config.activeTheme = id;
    writeJSON(resolve(ROOT, 'blog.config.json'), config);
  }
  console.log(`当前主题：${id}`);
}

async function main() {
  const { command, args } = normalizeCommand(process.argv.slice(2));
  if (command === 'record-dependencies') { recordDependencies(ROOT); return; }
  if (command === 'scan' || command === 'status') {
    const config = discover(ROOT, loadConfig());
    console.table(Object.entries(config.projects).map(([id, p]) => ({ project: id, type: p.type, path: p.path, active: id === config.activeTheme })));
    return;
  }
  if (command === 'prepare') { prepare(); return; }
  if (command === 'verify') { console.log(verify()); return; }
  if (!THEME_COMMANDS.includes(command)) throw new Error(`命令：${THEME_COMMANDS.join(' | ')} [主题名]；工作区：scan | prepare | verify | status`);
  const invocation = themeInvocation(args, loadConfig(), command === 'in');
  const id = invocation.theme;
  const flags = invocation.args;
  if (command === 'out') {
    const { exportTheme, parseExportArgs } = await import('./export-theme.mjs');
    const options = parseExportArgs([id, ...flags]);
    await exportTheme(ROOT, options.theme, options);
    return;
  }
  if (command === 'in') {
    const { importTheme, parseImportArgs } = await import('./import-theme.mjs');
    const options = parseImportArgs([id, ...flags]);
    await importTheme(ROOT, options.theme, options);
    return;
  }
  if (command === 'select') {
    if (flags.length) throw new Error('用法：pnpm select [主题名]');
    selectTheme(id);
    return;
  }
  const { config } = prepare(ROOT, { quiet: true });
  if (command === 'preview') {
    const last = resolve(ROOT, '.theme-workspace/last-build.json');
    if (!existsSync(last) || json(last).theme !== id) throw new Error(`主题 ${id} 尚无当前构建，请先运行 pnpm build ${id}。`);
  }
  await ensureDependencies(ROOT);
  if (command === 'build') {
    await build(ROOT, config, id, flags);
    selectTheme(id);
    return;
  }
  if (command === 'dev') selectTheme(id);
  const commonTools = { newpost: 'create-content.ts', newport: 'create-content.ts', 'gallery:sync': 'sync-album-metadata.mjs', 'music:sync': 'sync-music-index.mjs', 'images:prepare': 'prepare-public-images.mjs' };
  if (commonTools[command]) {
    await runProcess(process.execPath, [resolve(ROOT, 'scripts', commonTools[command]), ...(['newpost', 'newport'].includes(command) ? [command] : []), '--theme', id, ...flags], { cwd: ROOT, stdio: 'inherit' });
  } else if (command === 'astro') {
    await runProcess('pnpm', ['--dir', resolve(ROOT, config.projects[id].path), 'exec', 'astro', ...flags], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, BLOG_WORKSPACE_ROOT: ROOT } });
  } else await run(ROOT, config.projects[id], command, flags);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    if (error instanceof InterruptedError) return;
    console.error(`[主题工作区] ${error.message}`);
    process.exitCode = 1;
  });
}
