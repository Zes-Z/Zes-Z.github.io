#!/usr/bin/env node
import {
  existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync,
  realpathSync, renameSync, rmdirSync, rmSync, statSync, symlinkSync, unlinkSync,
  writeFileSync, linkSync
} from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, basename, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runProcess, InterruptedError } from './process.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MARKER = '// Managed by scripts/theme.mjs; edit astro.theme.config instead.';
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
  const reserved = ['.theme-workspace', '.pnpm-store', 'node_modules', 'scripts'];
  for (const [id, project] of Object.entries(config.projects)) {
    if (!id || ['.', '..'].includes(id) || /[/\\]/.test(id)) throw new Error(`项目标识不合法：${id}`);
    inside(root, project.path);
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
  const skip = new Set(['node_modules', 'scripts', config.shared.content, config.shared.components, config.site.outDir, ...(config.discovery.exclude || [])]);
  const registered = new Set(Object.values(config.projects).map(p => p.path));
  const roots = config.discovery.roots || ['.'];
  const containers = new Set(roots.filter(p => p !== '.').map(p => portable(relative(root, inside(root, p)))));
  for (const location of roots) {
    const parent = location === '.' ? root : inside(root, location);
    if (!existsSync(parent)) continue;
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
      config.projects[entry.name] = { path, type: theme ? 'theme' : manifest.name ? 'package' : 'custom' };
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

function themeCommandManifest(root, config) {
  const file = resolve(root, 'package.json');
  if (!existsSync(file)) return;
  const manifest = json(file);
  manifest.scripts ||= {};
  const prefix = 'node scripts/theme.mjs use ';
  const names = new Set(Object.entries(config.projects).filter(([, p]) => p.type === 'theme').map(([id]) => id));
  for (const [name, command] of Object.entries(manifest.scripts)) {
    if (command.startsWith(prefix) && !names.has(name)) delete manifest.scripts[name];
  }
  const reserved = new Set(['add', 'install', 'run', 'exec', 'dlx', 'remove', 'update', 'store', 'config', 'help', 'create', 'publish', 'pack', 'setup', 'env', 'init', 'list', 'why', 'fetch', 'deploy', 'rebuild', 'prune', 'import']);
  for (const name of names) {
    const existing = manifest.scripts[name];
    if (reserved.has(name) || existing && !existing.startsWith(prefix)) throw new Error(`主题名 ${name} 与已有命令冲突，请在 projects 中使用其他标识。`);
    const quoted = "'" + name.replaceAll("'", "'\\''") + "'";
    manifest.scripts[name] = prefix + quoted;
  }
  return manifest;
}

export function normalizeCommand(argv) {
  const [command = 'status', ...args] = argv;
  if (command !== 'use') return { command, args };
  const [theme, action = 'dev', ...flags] = args;
  if (!theme) throw new Error('请指定主题名称。');
  if (action === 'dev') return { command: 'switch', args: [theme, '--dev', ...flags] };
  if (action === 'build') return { command: 'switch', args: [theme, ...flags] };
  if (action === 'select') return { command: 'switch', args: [theme, '--no-build', ...flags] };
  throw new Error(`未知主题操作 ${action}；可用操作：dev | build | select。`);
}

export function prepare(root = ROOT, { quiet = false } = {}) {
  const config = discover(root, loadConfig(root));
  if (config.projects[config.activeTheme]?.type !== 'theme') throw new Error(`当前主题不存在：${config.activeTheme}`);
  const commands = themeCommandManifest(root, config);
  const state = resolve(root, '.theme-workspace');
  const reportPath = resolve(state, 'migration.json');
  const report = existsSync(reportPath) ? json(reportPath) : { version: 1, events: [] };
  const start = report.events.length;
  const record = (event) => { report.events.push(event); writeJSON(reportPath, report); };
  const rel = (path) => portable(relative(root, path));
  const themes = Object.entries(config.projects).filter(([, p]) => p.type === 'theme');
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
    merge(resolve(dir, 'src/content'), contentRoot, name, 'content', config.shared.directoryMap);
    project.components ||= existsSync(resolve(dir, 'src/component')) ? 'src/component' : 'src/components';
    const context = resolve(inside(root, config.shared.components), name);
    const componentTarget = resolve(context, project.components);
    const componentSource = inside(dir, project.components, root);
    // Upgrade the initial flat extraction while retaining every component file.
    if (present(componentSource) && lstatSync(componentSource).isSymbolicLink()
      && resolve(dirname(componentSource), readlinkSync(componentSource)) === context) {
      const temporary = context + '.moving';
      renameSync(context, temporary);
      mkdirSync(dirname(componentTarget), { recursive: true });
      renameSync(temporary, componentTarget);
      unlinkSync(componentSource);
      for (const event of report.events.filter(e => e.kind === 'components')) {
        for (const field of ['source', 'target']) if (event[field]?.startsWith(rel(context) + '/')) {
          event[field] = rel(componentTarget) + event[field].slice(rel(context).length);
        }
      }
    }
    merge(componentSource, componentTarget, name, 'components');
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
    // Keep original configuration beside the theme; the wrapper supplies only mounts/site/output.
    const configFiles = readdirSync(dir).filter(n => /^astro\.config\.(mjs|js|ts|mts|cjs)$/.test(n));
    let original;
    if (configFiles.length > 1) throw new Error(`${name} 存在多个 Astro 配置文件。`);
    if (configFiles.length && !readFileSync(resolve(dir, configFiles[0]), 'utf8').startsWith(MARKER)) {
      original = configFiles[0].replace('astro.config.', 'astro.theme.config.');
      if (existsSync(resolve(dir, original))) throw new Error(`${name} 的原配置归档已存在。`);
      renameSync(resolve(dir, configFiles[0]), resolve(dir, original));
    } else original = readdirSync(dir).find(n => /^astro\.theme\.config\./.test(n));
    const helper = portable(relative(dir, resolve(root, 'scripts/astro-workspace.mjs')));
    write(resolve(dir, 'astro.config.mjs'), `${MARKER}\n${original ? `import original from './${original}';\n` : 'const original = {};\n'}import { withWorkspace } from '${helper.startsWith('.') ? helper : './' + helper}';\nexport default withWorkspace(original);\n`);
    for (const name of ['pnpm-workspace.yaml', 'pnpm-lock.yaml']) {
      const file = resolve(dir, name);
      if (!existsSync(file)) continue;
      const archive = resolve(state, 'original-dependency-configs', project.path, name);
      if (existsSync(archive)) throw new Error(`依赖配置归档已存在：${archive}`);
      mkdirSync(dirname(archive), { recursive: true });
      renameSync(file, archive);
    }
    // Unmoved theme files are referenced here, never copied into the context.
    // This retains ../utils, ../../SiteConfig and node_modules resolution after extraction.
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || ['src', 'dist', 'node_modules'].includes(entry.name)) continue;
      mount(resolve(context, entry.name), resolve(dir, entry.name));
    }
    mount(resolve(context, 'node_modules'), resolve(dir, 'node_modules'));
    for (const entry of readdirSync(resolve(dir, 'src'), { withFileTypes: true })) {
      if (resolve(dir, 'src', entry.name) === componentSource) continue;
      mount(resolve(context, 'src', entry.name), resolve(dir, 'src', entry.name));
    }
    const exclude = new Set(['node_modules', '.astro', '.git', 'dist', 'public', 'vendor']);
    const sources = [...files(dir, { skipLinks: true, exclude }), ...files(componentTarget, { skipLinks: true })];
    for (const file of sources.filter(p => /\.(?:astro|[cm]?ts|tsx|[cm]?js|jsx|css|md|json)$/.test(p))) {
      const before = readFileSync(file, 'utf8');
      const after = normalizeContentReferences(before, config.shared.directoryMap || {}, /content(?:\.config|\/config)\.[cm]?[jt]s$/.test(file));
      if (after !== before) {
        writeFileSync(file, after);
        record({ action: 'normalized-references', project: name, source: rel(file) });
      }
    }
  }

  // One repository owns deployment. Retain old workflows and Git history locally.
  for (const [name, project] of Object.entries(config.projects).filter(([, p]) => isWorkspaceProject(p))) {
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

  // Hard links preserve each component's relative-import context and share physical storage.
  const components = files(inside(root, config.shared.components), { skipLinks: true });
  const seen = new Map();
  for (const file of components) {
    const key = basename(file) + ':' + digest(file);
    const first = seen.get(key);
    if (first && statSync(first).ino !== statSync(file).ino) {
      const bytes = statSync(file).size;
      const temporary = file + '.shared-link';
      linkSync(first, temporary); // If linking fails, the original file is still intact.
      renameSync(temporary, file);
      record({ action: 'hardlinked', kind: 'components', source: rel(file), target: rel(first), bytes });
    } else if (!first) seen.set(key, file);
  }
  const packagePaths = Object.values(config.projects).filter(isWorkspaceProject).map(p => `  - ${JSON.stringify('./' + p.path)}`).join('\n');
  const storeDir = Object.hasOwn(config.dependencies || {}, 'storeDir') ? config.dependencies.storeDir : '.pnpm-store';
  const store = storeDir == null ? '' : `storeDir: ${JSON.stringify(storeDir)}\n`;
  const registry = process.env.BLOG_NPM_REGISTRY || config.dependencies?.registry;
  if (registry && !['http:', 'https:'].includes(new URL(registry).protocol)) throw new Error('依赖下载源必须是 HTTP 或 HTTPS 地址。');
  const registrySetting = registry ? `registry: ${JSON.stringify(registry)}\n` : '';
  write(resolve(root, 'pnpm-workspace.yaml'), `# Generated from blog.config.json by scripts/theme.mjs\npackages:\n${packagePaths}\n\n${store}${registrySetting}sharedWorkspaceLockfile: true\nenablePrePostScripts: true\nallowBuilds:\n  esbuild: true\n  sharp: true\nminimumReleaseAgeExclude:\n  - '@astrojs/runtime@0.1.2'\n  - 'astro@7.4.13'\n`);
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
    if (realpathSync(resolve(dir, 'src/content')) !== content) throw new Error(`${id} 没有引用公共内容。`);
    if (realpathSync(inside(dir, project.components, root)) !== realpathSync(resolve(inside(root, config.shared.components), id, project.components))) throw new Error(`${id} 的组件挂载不正确。`);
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
    savedBytes: report.events.filter(e => ['deduplicated', 'hardlinked'].includes(e.action)).reduce((n, e) => n + e.bytes, 0) };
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

async function build(root, config, id) {
  const staging = resolve(root, '.theme-workspace/build', id);
  const output = inside(root, config.site.outDir);
  const previous = resolve(root, '.theme-workspace/previous-dist');
  rmSync(staging, { recursive: true, force: true });
  await run(root, config.projects[id], 'build', [], { BLOG_OUT_DIR: relative(root, staging) });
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
  if (!['switch', 'build', 'dev', 'preview', 'check'].includes(command)) throw new Error('命令：scan | prepare | verify | status | switch <主题> [--no-build|--dev] | build | dev | preview | check');
  const { config } = prepare(ROOT, { quiet: true });
  const id = command === 'switch' ? Object.keys(config.projects).find(n => n.toLowerCase() === args[0]?.toLowerCase()) : config.activeTheme;
  if (!id || config.projects[id]?.type !== 'theme') throw new Error(`未知主题：${args[0] || id}`);
  if (command !== 'switch' || !args.includes('--no-build')) await ensureDependencies(ROOT);
  if (command === 'switch') {
    if (!args.includes('--no-build') && !args.includes('--dev')) await build(ROOT, config, id);
    config.activeTheme = id;
    writeJSON(resolve(ROOT, 'blog.config.json'), config);
    console.log(`当前主题：${id}`);
    if (args.includes('--dev')) await run(ROOT, config.projects[id], 'dev', args.slice(1).filter(a => a !== '--dev'));
  } else if (command === 'build') await build(ROOT, config, id);
  else {
    if (command === 'preview') {
      const last = resolve(ROOT, '.theme-workspace/last-build.json');
      if (!existsSync(last) || json(last).theme !== id) throw new Error('当前主题尚未构建，请先运行 pnpm build。');
    }
    await run(ROOT, config.projects[id], command, args);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    if (error instanceof InterruptedError) return;
    console.error(`[主题工作区] ${error.message}`);
    process.exitCode = 1;
  });
}
