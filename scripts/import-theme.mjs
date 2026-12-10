#!/usr/bin/env node
import {
  copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, realpathSync, renameSync, rmSync, rmdirSync, writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { basename, dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, parseAllDocuments, stringify } from 'yaml';
import { inside, synchronizeWorkspace, moveDirectory, prepare, themeCommandManifest, verify } from './manage-themes.mjs';
import { workspaceCache } from './workspace-cache.mjs';
import { InterruptedError, runProcess } from './run-command.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const portable = path => path.split(sep).join('/');
const below = (root, path) => path === root || path.startsWith(root + sep);
const present = path => { try { lstatSync(path); return true; } catch (e) { if (e.code === 'ENOENT') return false; throw e; } };
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const writeJSON = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const ignored = new Set(['node_modules', '.git', '.astro', '.pnpm-store', '.theme-workspace', 'dist', '.DS_Store', '__pycache__', '__tests__', 'tests', 'test', 'coverage', '.cache', '.vite']);
const sections = ['dependencies', 'devDependencies', 'optionalDependencies'];

/** Reuse a standalone project's locked versions instead of resolving its graph again. */
export function mergeThemeLockfile(root, source, projectPath, manifest) {
  if (!source) return false;
  const incoming = parseAllDocuments(source).findLast(document => document.getIn(['importers', '.']));
  if (!incoming || incoming.errors.length) return false;
  const addition = incoming.toJS();
  const importer = addition.importers['.'];
  for (const section of sections) {
    if (Object.keys(importer[section] || {}).length !== Object.keys(manifest[section] || {}).length) return false;
    for (const [name, specifier] of Object.entries(manifest[section] || {})) {
      const entry = importer[section]?.[name];
      if (!entry || !specifier.startsWith('file:') && entry.specifier !== specifier) return false;
      entry.specifier = specifier;
    }
  }
  const file = resolve(root, 'pnpm-lock.yaml');
  if (!existsSync(file)) return false;
  const documents = parseAllDocuments(readFileSync(file, 'utf8'));
  const position = documents.findLastIndex(document => document.get('importers'));
  if (position < 0 || documents.some(document => document.errors.length)) return false;
  const data = documents.map(document => document.toJS());
  const lock = data[position];
  if (lock.lockfileVersion !== addition.lockfileVersion) return false;
  // A local archive must keep the root workspace's canonical tarball location.
  const mappings = [];
  for (const section of sections) for (const [name, specifier] of Object.entries(manifest[section] || {})) {
    if (!specifier.startsWith('file:')) continue;
    const version = importer[section][name].version;
    const from = version.match(/^file:.*?\.tgz/)?.[0];
    const path = resolve(root, projectPath, specifier.slice(5));
    const to = 'file:' + path.slice(root.length + 1).replaceAll('\\', '/');
    if (from && from !== to) mappings.push([from, to]);
  }
  const rewrite = value => {
    if (typeof value === 'string') return mappings.reduce((text, [from, to]) => text.replaceAll(from, to), value);
    if (Array.isArray(value)) return value.map(rewrite);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, entry]) => [rewrite(key), rewrite(entry)]));
    return value;
  };
  const migrated = rewrite(addition);
  for (const section of ['packages', 'snapshots']) {
    lock[section] ||= {};
    for (const [key, entry] of Object.entries(migrated[section] || {})) lock[section][key] ??= entry;
  }
  lock.importers[projectPath] = migrated.importers['.'];
  writeFileSync(file, (data.length > 1 ? '---\n' : '') + data.map(document => stringify(document, { lineWidth: 0 })).join('---\n'));
  return true;
}

function validateSingleProjectWorkspace(settings) {
  if (settings.packages == null) return;
  if (!Array.isArray(settings.packages) || settings.packages.some(value => typeof value !== 'string' || !value)) throw new Error('pnpm-workspace.yaml 的 packages 必须是路径数组。');
  const isSelf = value => !/^(?:[\\/]|[A-Za-z]:)/.test(value)
    && value.replaceAll('\\', '/').split('/').filter(Boolean).every(part => part === '.');
  if (settings.packages.some(value => !isSelf(value))) throw new Error('导入对象必须是单个 Astro 项目；pnpm-workspace.yaml 声明了其他成员路径，请先将嵌套 workspace 中的主题独立出来。');
}

export function parseImportArgs(args) {
  const options = { theme: args[0], prepareOnly: false, offline: false };
  if (!options.theme || options.theme.startsWith('--')) throw new Error('用法：pnpm in [主题名] [--name <新主题名>] [--prepare-only] [--offline]');
  for (let i = 1; i < args.length; i++) {
    if (args[i] === '--name') {
      if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error('--name 后需要主题名称。');
      options.name = args[++i];
    } else if (args[i] === '--prepare-only') options.prepareOnly = true;
    else if (args[i] === '--offline') options.offline = true;
    else throw new Error(`未知导入参数：${args[i]}`);
  }
  return options;
}

async function validateImportedTheme(root, id, project, options) {
  const destination = inside(root, project.path);
  if (!options.prepareOnly) {
    const output = resolve(workspaceCache(root, 'build'), `import-${id}`);
    const env = { ...process.env, BLOG_WORKSPACE_ROOT: root, BLOG_THEME: id, BLOG_OUT_DIR: output };
    try {
      await runProcess('pnpm', ['--dir', root, 'install', ...(options.offline ? ['--offline'] : [])], { cwd: root, stdio: 'inherit' });
      // Types of packages used by shared components can be resolved only after installation.
      prepare(root, { quiet: true, discoverProjects: false, themeIds: [id] });
      await runProcess('pnpm', ['--dir', destination, 'run', 'build'], { cwd: root, stdio: 'inherit', env });
      if (!existsSync(resolve(root, output))) throw new Error('主题 build 没有生成约定的 Astro 输出目录，请检查自定义构建脚本。');
    } catch (error) {
      if (!(error instanceof InterruptedError)) error.message += `\n${id} 已接入工作区，当前主题与正式 dist 未切换。请在 ${project.path} 修正依赖或内容 schema 后运行 pnpm install，再运行 pnpm build ${id}。`;
      throw error;
    } finally { rmSync(resolve(root, output), { recursive: true, force: true }); }
    console.log(`接入后的主题构建通过：${id}`);
  } else console.log('已完成源码接入；预览前请运行 pnpm install，CI 推送前须更新根锁文件并构建验证。');
}

/** Direct projects retain their configured location instead of creating a second copy. */
async function connectDirectTheme(root, config, requested, options) {
  const explicitPath = requested?.includes('/') || requested?.includes('\\');
  const path = explicitPath ? resolve(root, requested) : undefined;
  const existing = Object.entries(config.projects).find(([id, project]) => explicitPath
    ? resolve(root, project.path) === path : id.toLowerCase() === requested?.toLowerCase());
  if (existing && existing[1].type !== 'theme') throw new Error(`${requested} 已登记为 ${existing[1].type}，不能作为主题接入。`);
  const candidates = explicitPath ? [path] : [resolve(root, requested || ''), resolve(root, 'Blog', requested || '')];
  const source = existing ? inside(root, existing[1].path) : candidates.find(path => existsSync(resolve(path, 'package.json'))) || candidates[0];
  if (!existing && ![root, resolve(root, 'Blog')].includes(dirname(source))) return;
  if (!existsSync(source) || !lstatSync(source).isDirectory() || !existsSync(resolve(source, 'package.json')) || !existsSync(resolve(source, 'src'))) return;
  inside(root, portable(relative(root, source)));
  const manifest = json(resolve(source, 'package.json'));
  const sourceLock = existsSync(resolve(source, 'pnpm-lock.yaml')) ? readFileSync(resolve(source, 'pnpm-lock.yaml'), 'utf8') : undefined;
  if (!manifest.dependencies?.astro && !manifest.devDependencies?.astro) return;
  const id = options.name || existing?.[0] || basename(source);
  if (!/^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*$/u.test(id) || ['__proto__', 'constructor', 'prototype'].includes(id)) throw new Error('主题名称不合法。');
  if (existing && id !== existing[0]) throw new Error(`此项目已登记为 ${existing[0]}；如需另一份主题，请先 out，再从交换目录使用 --name 导入。`);
  if (!existing && Object.keys(config.projects).some(name => name.toLowerCase() === id.toLowerCase())) throw new Error(`主题或项目 ${id} 已存在。`);
  const legacy = ['ts', 'js', 'mts', 'mjs', 'cts', 'cjs'].find(ext => existsSync(resolve(source, 'src/content/config.' + ext)));
  if (legacy) throw new Error(`请先将旧版 src/content/config.${legacy} 迁移到现代 src/content.config.*。`);
  const project = existing?.[1] || { path: portable(relative(root, source)), type: 'theme' };
  const contentSource = resolve(source, 'src/content');
  if (!Object.hasOwn(project, 'content') && !Object.hasOwn(project, 'componentMap') && (!present(contentSource) || !lstatSync(contentSource).isSymbolicLink())) {
    project.content = existsSync(contentSource) ? [...new Set(readdirSync(contentSource).filter(name => !name.startsWith('.')).map(name => config.shared.directoryMap?.[name] || name))] : [];
  }
  project.components ||= existsSync(resolve(source, 'src/component')) ? 'src/component' : 'src/components';
  config.projects[id] = project;
  themeCommandManifest(root, config);
  writeJSON(resolve(root, 'blog.config.json'), config);
  prepare(root, { quiet: true, discoverProjects: false, themeIds: [id] });
  mergeThemeLockfile(root, sourceLock, project.path, manifest);
  verify(root);
  console.log(`已接入 ${id} → ${project.path}；当前主题仍为 ${config.activeTheme}。`);
  await validateImportedTheme(root, id, project, options);
  return { theme: id, source, destination: source, content: project.content, verified: !options.prepareOnly };
}

/** Import a self-contained Astro source tree; leave the exchange copy untouched. */
export async function importTheme(root = ROOT, requested, options = {}) {
  const config = synchronizeWorkspace(root);
  if (!options.name) {
    const connected = Object.entries(config.projects).find(([id, project]) => project.type === 'theme' && id.toLowerCase() === requested?.toLowerCase());
    if (connected) return connectDirectTheme(root, config, connected[0], options);
  }
  const io = inside(root, config.io?.directory || 'io-theme');
  const source = requested && !requested.includes('/') && !requested.includes('\\') ? resolve(io, requested) : resolve(root, requested || '');
  if (dirname(source) !== io || !present(source)) {
    const connected = await connectDirectTheme(root, config, requested, options);
    if (connected) return connected;
  }
  if (dirname(source) !== io || !existsSync(source) || !lstatSync(source).isDirectory() || realpathSync(source) !== resolve(realpathSync(io), basename(source))) throw new Error(`请将独立 Astro 项目放在 ${config.io?.directory || 'io-theme'}/<目录名>，也可以将项目直接放到根目录或 Blog/ 后执行 pnpm in [主题名]；不能导入工作区外目录或目录链接。`);
  let id = options.name || basename(source);
  if (!/^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*$/u.test(id) || ['__proto__', 'constructor', 'prototype'].includes(id)) throw new Error('主题名只能包含字母、数字、下划线、短横线和点，且不能以点开头。');
  const existing = Object.entries(config.projects).find(([name]) => name.toLowerCase() === id.toLowerCase());
  const wrapper = resolve(source, 'astro.config.mjs');
  const wrapperSource = existsSync(wrapper) ? readFileSync(wrapper, 'utf8') : '';
  const managedTheme = wrapperSource.startsWith('// Managed by scripts/manage-themes.mjs;')
    ? wrapperSource.match(/withWorkspace\(original,\s*("(?:[^"\\]|\\.)*")\s*\)/)?.[1] : undefined;
  const relocated = existing?.[1].type === 'theme' && !present(inside(root, existing[1].path))
    && managedTheme && JSON.parse(managedTheme) === existing[0];
  if (existing && !relocated) throw new Error(`主题或项目 ${id} 已存在；使用 --name <新主题名> 导入另一份主题。`);
  if (relocated) id = existing[0];
  const destination = inside(root, 'Blog/' + id);
  const auxiliaryPaths = [resolve(root, '.theme-workspace/conflicts', id), resolve(root, '.theme-workspace/original-workflows', id), resolve(root, '.theme-workspace/original-dependency-configs/Blog', id)];
  if (present(destination)) throw new Error(`主题 ${id} 的目标目录已存在，拒绝覆盖。`);
  // Existing archives of a relocated workspace theme remain owned by that theme.
  const contextPaths = [destination, ...auxiliaryPaths.filter(path => !present(path))];
  if (!existsSync(resolve(source, 'package.json')) || !existsSync(resolve(source, 'src')) || !lstatSync(resolve(source, 'src')).isDirectory()) throw new Error('导入项目需要 package.json 和标准 src/ 目录。');
  const manifest = json(resolve(source, 'package.json'));
  const sourceLock = existsSync(resolve(source, 'pnpm-lock.yaml')) ? readFileSync(resolve(source, 'pnpm-lock.yaml'), 'utf8') : undefined;
  if (!manifest.dependencies?.astro && !manifest.devDependencies?.astro) throw new Error('package.json 中未声明 Astro 依赖。');
  if (existsSync(resolve(source, 'blog.config.json'))) throw new Error('请导入普通 Astro 项目，不能将整个 ZesBlog 工作区再次导入。');
  const legacy = ['ts', 'js', 'mts', 'mjs', 'cts', 'cjs'].find(ext => existsSync(resolve(source, 'src/content/config.' + ext)));
  if (legacy) throw new Error(`src/content/config.${legacy} 是主题专属配置，不能合并进公共内容。请先将旧内容集合迁移为 Astro 5+ 的 src/content.config.* 再导入。`);
  const configs = readdirSync(source).filter(name => /^astro\.config\.(?:mjs|js|ts|mts|cjs|cts)$/.test(name));
  if (configs.length > 1) throw new Error('存在多个 astro.config 文件，请先保留实际使用的配置。');
  const settings = existsSync(resolve(source, 'pnpm-workspace.yaml')) ? parse(readFileSync(resolve(source, 'pnpm-workspace.yaml'), 'utf8')) || {} : {};
  validateSingleProjectWorkspace(settings);
  for (const key of ['overrides', 'catalog', 'catalogs', 'packageExtensions', 'patchedDependencies']) {
    if (settings[key] || manifest.pnpm?.[key]) throw new Error(`项目包含 ${key}，需要先将此规则适配到根工作区依赖配置。`);
  }
  const allowed = { ...(settings.allowBuilds || {}), ...(manifest.pnpm?.allowBuilds || {}) };
  for (const name of [...(settings.onlyBuiltDependencies || []), ...(manifest.pnpm?.onlyBuiltDependencies || [])]) allowed[name] = true;
  for (const name of [...(settings.ignoredBuiltDependencies || []), ...(manifest.pnpm?.ignoredBuiltDependencies || []), ...(settings.neverBuiltDependencies || []), ...(manifest.pnpm?.neverBuiltDependencies || [])]) allowed[name] = false;
  for (const [name, value] of Object.entries(allowed)) if (typeof value !== 'boolean') throw new Error(`无法导入依赖构建许可：${name}`);
  const contentSource = resolve(source, 'src/content');
  const content = relocated ? existing[1].content : existsSync(contentSource) ? [...new Set(readdirSync(contentSource).filter(name => !name.startsWith('.')).map(name => config.shared.directoryMap?.[name] || name))].sort() : [];
  const archives = [];
  const plannedArchives = new Map();
  // Resolve local packages before making any change to the workspace.
  for (const section of sections) for (const [name, specifier] of Object.entries(manifest[section] || {})) {
    if (/^(?:workspace:|link:)/.test(specifier)) throw new Error(`${name} 使用工作区链接；请先打包为项目内 vendor/*.tgz。`);
    if (!specifier.startsWith('file:')) continue;
    const archive = resolve(source, specifier.slice(5));
    if (!existsSync(archive) || !/\.tgz$/i.test(archive) || !below(realpathSync(source), realpathSync(archive))) throw new Error(`${name} 必须指向此独立项目内部的 .tgz 文件。`);
    let filename = basename(archive);
    let target = inside(root, 'vendor/' + filename);
    const occupiedHash = target => present(target) ? hash(target) : plannedArchives.get(target);
    if (occupiedHash(target) && occupiedHash(target) !== hash(archive)) {
      filename = `${id}-${hash(archive).slice(0, 10)}-${filename}`;
      target = inside(root, 'vendor/' + filename);
      if (occupiedHash(target) && occupiedHash(target) !== hash(archive)) throw new Error(`组件包文件名冲突：${filename}`);
    }
    plannedArchives.set(target, hash(archive));
    archives.push({ source: archive, target, existed: present(target) });
    manifest[section][name] = 'file:' + portable(relative(destination, target));
    if (!Object.values(config.projects).some(p => p.path === portable(relative(root, target)))) {
      let packageId = filename.replace(/\.tgz$/i, '');
      if (Object.hasOwn(config.projects, packageId) || packageId.toLowerCase() === id.toLowerCase()) packageId = `${id}-${packageId}`;
      if (Object.hasOwn(config.projects, packageId)) throw new Error(`组件包标识冲突：${packageId}`);
      config.projects[packageId] = { path: portable(relative(root, target)), type: 'package', format: 'tgz', name };
    }
  }
  const project = relocated
    ? { ...structuredClone(existing[1]), path: 'Blog/' + id }
    : { path: 'Blog/' + id, type: 'theme', components: existsSync(resolve(source, 'src/component')) ? 'src/component' : 'src/components', content };
  if (relocated) {
    project.astroConfig ||= readdirSync(source).find(name => /^astro\.theme\.config\.[cm]?[jt]s$/.test(name));
    if (!project.astroConfig || !existsSync(resolve(source, project.astroConfig))) throw new Error('迁移过的主题缺少原 Astro 配置，请从独立导出副本导入。');
  }
  config.projects[id] = project;
  config.discovery ||= { enabled: true };
  config.discovery.roots = [...new Set([...(config.discovery.roots || ['.']), 'Blog', 'vendor'])];
  if (Object.keys(allowed).length) {
    config.dependencies ||= {};
    config.dependencies.allowBuilds = { ...allowed, esbuild: true, sharp: true, ...config.dependencies.allowBuilds };
  }
  themeCommandManifest(root, config); // Check script-name collisions before touching files.
  verify(root); // Existing workspace must be healthy; import only migrates the new theme.
  const state = resolve(root, '.theme-workspace');
  mkdirSync(state, { recursive: true });
  const temporary = mkdtempSync(resolve(workspaceCache(root), 'import-'));
  const snapshots = new Map(['blog.config.json', 'package.json', 'pnpm-workspace.yaml', '.gitignore', '.theme-workspace/migration.json'].map(name => [name, existsSync(resolve(root, name)) ? readFileSync(resolve(root, name)) : null]));
  const start = json(resolve(state, 'migration.json')).events.length;
  const copiedArchives = [];
  const sharedRoot = inside(root, config.shared.content);
  const listDirectories = path => [path, ...readdirSync(path, { withFileTypes: true }).filter(entry => entry.isDirectory()).flatMap(entry => listDirectories(resolve(path, entry.name)))];
  const existingDirectories = new Set(listDirectories(sharedRoot));
  const componentRoot = inside(root, config.shared.components);
  const componentDirectories = new Set(listDirectories(componentRoot));
  let committed = false;
  function copy(from, to, parents = new Set()) {
    const actual = realpathSync(from);
    if (!below(realpathSync(source), actual)) throw new Error(`独立项目包含外部链接：${portable(relative(source, from))}`);
    const info = lstatSync(actual);
    if (info.isDirectory()) {
      if (parents.has(actual)) throw new Error(`独立项目存在循环链接：${portable(relative(source, from))}`);
      const next = new Set(parents).add(actual);
      mkdirSync(to, { recursive: true });
      for (const entry of readdirSync(actual)) if (!ignored.has(entry) && !/(?:^|[._-])(?:test|spec)(?:[._-]|$)/i.test(entry)) copy(resolve(from, entry), resolve(to, entry), next);
    } else if (info.isFile()) { mkdirSync(dirname(to), { recursive: true }); copyFileSync(actual, to); }
    else throw new Error(`不支持的文件类型：${from}`);
  }
  try {
    copy(source, temporary);
    manifest.packageManager = json(resolve(root, 'package.json')).packageManager;
    manifest.scripts = { dev: 'astro dev', build: 'astro build', preview: 'astro preview', ...manifest.scripts };
    if (manifest.pnpm) delete manifest.pnpm; // Workspace-level settings were checked above.
    writeJSON(resolve(temporary, 'package.json'), manifest);
    if (relocated) {
      rmSync(resolve(temporary, 'astro.config.mjs')); // Recreate the wrapper for the new location.
    } else if (configs.length) {
      const extension = configs[0].slice('astro.config.'.length);
      let original = 'astro.theme.config.' + extension;
      let suffix = 0;
      while (present(resolve(temporary, original))) original = `astro.theme.config.imported${suffix++ || ''}.${extension}`;
      renameSync(resolve(temporary, configs[0]), resolve(temporary, original));
      project.astroConfig = original;
    } else {
      project.astroConfig = 'astro.theme.config.mjs';
      if (!present(resolve(temporary, project.astroConfig))) writeFileSync(resolve(temporary, project.astroConfig), 'export default {};\n');
    }
    const npmrc = resolve(temporary, '.npmrc');
    if (existsSync(npmrc)) writeFileSync(npmrc, readFileSync(npmrc, 'utf8').split('\n').filter(line => !/^\s*(?:store-dir|storeDir|virtual-store-dir|workspace-dir)\s*=/.test(line)).join('\n'));
    for (const archive of archives) {
      if (!archive.existed && !present(archive.target)) {
        mkdirSync(dirname(archive.target), { recursive: true });
        copyFileSync(archive.source, archive.target);
        copiedArchives.push(archive.target);
      }
      rmSync(resolve(temporary, relative(source, archive.source)), { force: true });
    }
    mkdirSync(dirname(destination), { recursive: true });
    if (present(destination)) throw new Error('导入过程中目标目录被占用，拒绝覆盖。');
    moveDirectory(temporary, destination);
    committed = true;
    writeJSON(resolve(root, 'blog.config.json'), config);
    prepare(root, { quiet: true, discoverProjects: false, themeIds: [id] });
  } catch (error) {
    // Only newly imported objects were migrated. Shared files always keep priority.
    if (committed) {
      const events = json(resolve(state, 'migration.json')).events.slice(start);
      const parents = new Set();
      const contentRoot = inside(root, config.shared.content);
      for (const event of events) {
        if (event.project !== id || !['moved', 'component-shared'].includes(event.action) || !event.target) continue;
        const target = inside(root, event.target);
        const boundary = event.action === 'component-shared' ? componentRoot : contentRoot;
        if (!below(boundary, target) || !existsSync(target) || hash(target) !== event.sha256) continue;
        rmSync(target);
        for (let dir = dirname(target); dir !== boundary && below(boundary, dir); dir = dirname(dir)) parents.add(dir);
      }
      for (const dir of [...parents].sort((a, b) => b.length - a.length)) if (existsSync(dir) && !readdirSync(dir).length) rmdirSync(dir);
      for (const path of listDirectories(sharedRoot).sort((a, b) => b.length - a.length)) if (!existingDirectories.has(path) && !readdirSync(path).length) rmdirSync(path);
      for (const path of listDirectories(componentRoot).sort((a, b) => b.length - a.length)) if (!componentDirectories.has(path) && !readdirSync(path).length) rmdirSync(path);
      for (const path of contextPaths) rmSync(path, { recursive: true, force: true });
    }
    for (const file of copiedArchives) rmSync(file, { force: true });
    for (const [name, value] of snapshots) {
      const path = resolve(root, name);
      if (value === null) rmSync(path, { force: true });
      else writeFileSync(path, value);
    }
    throw error;
  } finally { rmSync(temporary, { recursive: true, force: true }); }
  mergeThemeLockfile(root, sourceLock, project.path, manifest);
  console.log(`已导入 ${id} → ${project.path}；交换目录中的原项目保持完整，当前主题仍为 ${config.activeTheme}。`);
  await validateImportedTheme(root, id, project, options);
  return { theme: id, source, destination, content, verified: !options.prepareOnly };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  Promise.resolve().then(() => {
    const options = parseImportArgs(process.argv.slice(2));
    return importTheme(ROOT, options.theme, options);
  }).catch(error => {
    if (error instanceof InterruptedError) return;
    console.error(`[导入主题] ${error.message}`);
    process.exitCode = 1;
  });
}
