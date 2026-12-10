#!/usr/bin/env node
import {
  copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, realpathSync, renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { builtinModules } from 'node:module';
import { dirname, extname, relative, resolve, sep, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, parseAllDocuments, stringify } from 'yaml';
import ts from 'typescript';
import { prepare, inside } from './manage-themes.mjs';
import { runProcess, InterruptedError } from './run-command.mjs';
import { moduleReferences } from './share-theme-sources.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const portable = path => path.split(sep).join('/');
const present = path => { try { lstatSync(path); return true; } catch (e) { if (e.code === 'ENOENT') return false; throw e; } };
const below = (base, path) => path === base || path.startsWith(base + sep);
const textTypes = new Set(['.mjs', '.cjs', '.mts', '.cts', '.js', '.ts', '.tsx', '.jsx', '.astro', '.css']);
const omitted = new Set(['node_modules', '.git', '.astro', '.pnpm-store', '.theme-workspace', 'dist', '.DS_Store', '__pycache__', '__tests__', 'tests', 'test', 'coverage', '.cache', '.vite']);
const builtins = new Set([...builtinModules, ...builtinModules.map(name => 'node:' + name)]);
const imports = /\b(?:from\s*|import\s*\(\s*|import\s+|require\s*\(\s*|import\.meta\.resolve\s*\(\s*)(['"])([^'"\r\n]+)\1/g;
const dependencies = ['dependencies', 'devDependencies', 'optionalDependencies'];
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const writeJSON = (file, data) => writeFileSync(file, JSON.stringify(data, null, 2) + '\n');

export function parseExportArgs(args) {
  const options = { theme: args[0], sourceOnly: false, offline: false };
  if (!options.theme || options.theme.startsWith('--')) throw new Error('用法：pnpm out [主题名] [--out <目录>] [--source-only] [--offline]');
  for (let i = 1; i < args.length; i++) {
    if (args[i] === '--out') {
      if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error('--out 后需要导出目录。');
      options.out = args[++i];
    } else if (args[i] === '--source-only') options.sourceOnly = true;
    else if (args[i] === '--offline') options.offline = true;
    else throw new Error(`未知导出参数：${args[i]}`);
  }
  return options;
}

/** Keep exactly the selected importer's resolved graph, including peers and optional packages. */
export function standaloneLockfile(source, projectPath, manifest, fileMappings = []) {
  const documents = parseAllDocuments(source);
  for (const document of documents) if (document.errors.length) throw new Error(document.errors[0].message);
  const data = documents.map(doc => doc.toJS());
  const index = data.findLastIndex(doc => doc?.importers?.[projectPath]);
  if (index < 0) throw new Error(`锁文件缺少 ${projectPath}，请先在工作区运行 pnpm install。`);
  let lock = structuredClone(data[index]);
  // Do not retain historical workspace pnpmfile checksums in standalone themes.
  delete lock.pnpmfileChecksum;
  delete lock.pnpmfileChecksums;
  if (fileMappings.length) {
    const rewrite = value => {
      if (typeof value === 'string') return fileMappings.reduce((text, { from, to }) => text.replaceAll(from, to), value);
      if (Array.isArray(value)) return value.map(rewrite);
      if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, value]) => [rewrite(key), rewrite(value)]));
      return value;
    };
    lock = rewrite(lock);
  }
  const selected = lock.importers[projectPath];
  const shared = lock.importers['.'] || {};
  const importer = {};
  for (const section of dependencies) {
    const result = {};
    for (const [name, specifier] of Object.entries(manifest[section] || {})) {
      const entry = selected[section]?.[name]
        || dependencies.map(key => selected[key]?.[name]).find(Boolean)
        || dependencies.map(key => shared[key]?.[name]).find(Boolean);
      if (!entry) throw new Error(`锁文件缺少依赖 ${name}，请先运行 pnpm install。`);
      if (/^(?:workspace:|link:)/.test(entry.version || '')) throw new Error(`${name} 仍是工作区链接，请先改为 vendor 中的 tgz 依赖。`);
      result[name] = { ...entry, specifier };
    }
    if (Object.keys(result).length) importer[section] = result;
  }
  const retained = new Set();
  const queue = dependencies.flatMap(section => Object.entries(importer[section] || {}).map(([name, entry]) => [name, entry.version]));
  while (queue.length) {
    const [name, version] = queue.shift();
    const key = [`${name}@${version}`, version].find(key => Object.hasOwn(lock.snapshots || {}, key));
    if (!key) throw new Error(`锁文件依赖图不完整：${name}@${version}`);
    if (retained.has(key)) continue;
    retained.add(key);
    const snapshot = lock.snapshots[key];
    for (const section of ['dependencies', 'optionalDependencies']) queue.push(...Object.entries(snapshot[section] || {}));
  }
  const packageKeys = new Set([...retained].map(key => key.split('(')[0]));
  lock.importers = { '.': importer };
  lock.snapshots = Object.fromEntries(Object.entries(lock.snapshots || {}).filter(([key]) => retained.has(key)));
  lock.packages = Object.fromEntries(Object.entries(lock.packages || {}).filter(([key]) => packageKeys.has(key)));
  data[index] = lock;
  // pnpm 12 also keeps its package-manager bootstrap lock in the first document.
  return (data.length > 1 ? '---\n' : '') + data.map(doc => stringify(doc, { lineWidth: 0 })).join('---\n');
}

function independentConfig(original, site, pattern, helperDirectory, componentDirectory) {
  const plugin = pattern ? `import { remarkPostLinks } from './${helperDirectory}/content/resolve-content-paths.ts';\n` : '';
  return `// Standalone Astro configuration. Edit this project without a parent workspace.\nimport theme from './${original}';\nimport { astroCache } from './${helperDirectory}/workspace-cache.mjs';\nimport { dirname, resolve } from 'node:path';\nimport { fileURLToPath } from 'node:url';\n${plugin}\nconst directory = dirname(fileURLToPath(import.meta.url));\nconst cache = astroCache(directory, 'standalone', directory);\nconst aliases = value => Array.isArray(value) ? value : Object.entries(value || {}).map(([find, replacement]) => ({ find, replacement }));\nconst deployment = process.env.ASTRO_SITE ? new URL(process.env.ASTRO_SITE) : undefined;\nconst site = deployment?.origin ?? ${JSON.stringify(site.url)};\nconst base = process.env.ASTRO_BASE ?? (deployment ? deployment.pathname.replace(/\\/+$/, '') || '/' : ${JSON.stringify(site.base)});\nexport default {\n  ...theme,\n  site,\n  base,\n  outDir: './dist',\n  cacheDir: resolve(cache, 'cache'),\n  server: { ...theme.server, port: ${JSON.stringify(site.port || 4321)} },\n  vite: { ...theme.vite, cacheDir: resolve(cache, 'vite'), server: { ...theme.vite?.server, fs: { ...theme.vite?.server?.fs, allow: [directory, cache, ...(theme.vite?.server?.fs?.allow || [])] } }, define: { ...theme.vite?.define, __BLOG_CONTENT_RELATIVE__: JSON.stringify('src/content'), __BLOG_CONTENT_ABSOLUTE__: JSON.stringify(resolve(directory, 'src/content')) }, resolve: { ...theme.vite?.resolve, alias: [\n    { find: /^@components\\//, replacement: resolve(directory, ${JSON.stringify(componentDirectory)}) + '/' },\n    { find: /^@content\\//, replacement: resolve(directory, 'src/content') + '/' },\n    { find: /^@theme\\//, replacement: resolve(directory, 'src') + '/' },\n    { find: /^@theme-root\\//, replacement: directory + '/' },\n    ...aliases(theme.vite?.resolve?.alias),\n  ] } },\n${pattern ? `  markdown: { ...theme.markdown, remarkPlugins: [...(theme.markdown?.remarkPlugins || []), [remarkPostLinks, { href: id => ${JSON.stringify(pattern)}.replace('{id}', id), base }]] },\n` : ''}};\n`;
}

export function standaloneWorkflow() {
  return `name: Deploy Astro to GitHub Pages\n\non:\n  push:\n    branches: [main]\n  workflow_dispatch:\n\npermissions:\n  contents: read\n\nconcurrency:\n  group: github-pages\n  cancel-in-progress: true\n\njobs:\n  build:\n    runs-on: ubuntu-latest\n    env:\n      PNPM_CONFIG_REGISTRY: https://registry.npmjs.org/\n    permissions:\n      contents: read\n      pages: read\n    steps:\n      - uses: actions/checkout@v7\n      - uses: actions/setup-node@v7\n        with:\n          node-version: '24'\n      - uses: pnpm/action-setup@v6\n        with:\n          run_install: false\n          cache: true\n      - run: pnpm install --frozen-lockfile\n      - uses: actions/configure-pages@v5\n        id: pages\n      - run: pnpm build\n        env:\n          ASTRO_SITE: \${{ steps.pages.outputs.base_url }}\n      - uses: actions/upload-pages-artifact@v4\n        with:\n          path: dist\n  deploy:\n    needs: build\n    runs-on: ubuntu-latest\n    permissions:\n      pages: write\n      id-token: write\n    environment:\n      name: github-pages\n      url: \${{ steps.deployment.outputs.page_url }}\n    steps:\n      - uses: actions/deploy-pages@v4\n        id: deployment\n`;
}

export async function exportTheme(root = ROOT, requested, options = {}) {
  const { config } = prepare(root, { quiet: true });
  const id = Object.keys(config.projects).find(id => id.toLowerCase() === requested?.toLowerCase());
  const project = config.projects[id];
  if (project?.type !== 'theme') throw new Error(`未知主题：${requested}`);
  const source = inside(root, project.path);
  const destination = resolve(root, options.out || `${config.io?.directory || 'io-theme'}/${id}`);
  if (present(destination)) throw new Error(`导出目录已存在，拒绝覆盖：${destination}`);
  const protectedPaths = [root, inside(root, config.shared.content), inside(root, config.shared.components), ...Object.values(config.projects).map(p => inside(root, p.path)), ...['scripts', 'node_modules', '.git', '.theme-workspace'].map(name => resolve(root, name))];
  if (below(destination, root) || protectedPaths.slice(1).some(path => below(path, destination) || below(destination, path))) throw new Error('导出目录不能覆盖工作区、内容、组件或主题目录。');
  let ancestor = dirname(destination);
  while (!existsSync(ancestor)) ancestor = dirname(ancestor);
  const actualDestination = resolve(realpathSync(ancestor), relative(ancestor, destination));
  if (protectedPaths.slice(1).filter(existsSync).some(path => below(realpathSync(path), actualDestination) || below(actualDestination, realpathSync(path)))) throw new Error('导出目录通过链接指向源项目，拒绝写入。');
  const original = project.astroConfig || readdirSync(source).find(name => /^astro\.theme\.config\.[cm]?[jt]s$/.test(name));
  if (!original) throw new Error('主题缺少 astro.theme.config，请先运行 pnpm prepare:themes。');
  const sourceManifest = json(resolve(source, 'package.json'));
  const manifest = structuredClone(sourceManifest);
  const rootManifest = json(resolve(root, 'package.json'));
  const configFile = ['tsconfig.json', 'jsconfig.json'].map(name => resolve(source, name)).find(existsSync);
  let paths = {};
  if (configFile) {
    const parsed = ts.readConfigFile(configFile, ts.sys.readFile);
    if (parsed.error) throw new Error(`无法读取主题路径别名：${ts.flattenDiagnosticMessageText(parsed.error.messageText, '\n')}`);
    paths = ts.parseJsonConfigFileContent(parsed.config, ts.sys, source, undefined, configFile).options.paths || {};
  }
  const aliases = [...Object.keys(paths), ...Object.keys(manifest.imports || {})];
  const aliased = specifier => aliases.some(alias => {
    const star = alias.indexOf('*');
    return star < 0 ? specifier === alias : specifier.startsWith(alias.slice(0, star)) && specifier.endsWith(alias.slice(star + 1));
  });
  const content = project.content || readdirSync(inside(root, config.shared.content)).filter(name => !name.startsWith('.'));
  const direct = Object.hasOwn(project, 'componentMap');
  const contentSource = direct ? inside(root, config.shared.content) : resolve(source, 'src/content');
  for (const name of content) {
    if (typeof name !== 'string' || !name || name.includes('/') || name.includes('\\') || name === '.' || name === '..') throw new Error(`内容对象必须是顶层文件或目录：${name}`);
    if (!existsSync(resolve(contentSource, name))) throw new Error(`主题内容对象不存在：${name}`);
  }
  mkdirSync(dirname(destination), { recursive: true });
  const temporary = mkdtempSync(resolve(dirname(destination), '.theme-export-'));
  const copied = [];
  const scriptRoot = realpathSync(resolve(root, 'scripts'));
  const physicalSource = realpathSync(source);
  const physicalContent = realpathSync(inside(root, config.shared.content));
  const externalPackages = new Set();
  const scriptCopies = new Set();
  const archiveMappings = [];
  const sourceBoundary = realpathSync(root);
  let helperRoot;

  function copy(from, to, parents = new Set()) {
    const actual = realpathSync(from);
    if (!below(sourceBoundary, actual)) throw new Error(`源文件链接越过工作区：${from}`);
    const info = lstatSync(actual);
    if (info.isDirectory()) {
      if (parents.has(actual)) throw new Error(`源目录存在循环链接：${from}`);
      const next = new Set(parents).add(actual);
      mkdirSync(to, { recursive: true });
      for (const entry of readdirSync(actual)) {
        if (omitted.has(entry) || /(?:^|[._-])(?:test|spec)(?:[._-]|$)/i.test(entry)) continue;
        if (from === resolve(source, 'src') && entry === 'content' && content.length === 0) continue;
        if (from === source && (/^astro\.config\./.test(entry) || ['pnpm-lock.yaml', 'pnpm-workspace.yaml'].includes(entry))) continue;
        if (from === resolve(source, 'src/content') && !content.includes(entry)) continue;
        copy(resolve(from, entry), resolve(to, entry), next);
      }
    } else if (info.isFile()) {
      mkdirSync(dirname(to), { recursive: true });
      copyFileSync(actual, to);
      copied.push({ from: actual, to });
    } else throw new Error(`不支持导出的文件类型：${from}`);
  }
  function copyScript(name) {
    const path = inside(root, 'scripts/' + name);
    if (!existsSync(path) || lstatSync(path).isDirectory()) throw new Error(`工具脚本不存在：${name}`);
    if (scriptCopies.has(path)) return;
    scriptCopies.add(path);
    copy(path, resolve(helperRoot, name));
  }
  function copyArchive(archive) {
    if (!below(sourceBoundary, realpathSync(archive)) || !/\.tgz$/i.test(archive)) throw new Error(`独立导出只接受工作区内的 tgz 依赖：${archive}`);
    const target = resolve(temporary, 'vendor', basename(archive));
    if (present(target) && !readFileSync(target).equals(readFileSync(archive))) throw new Error(`组件包文件名冲突：${basename(archive)}`);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(archive, target);
    return 'file:vendor/' + basename(archive);
  }
  try {
    copy(source, temporary);
    if (direct) {
      for (const name of content) copy(resolve(contentSource, name), resolve(temporary, 'src/content', name));
      for (const [logical, shared] of Object.entries(project.componentMap)) copy(inside(root, config.shared.components + '/' + shared), resolve(temporary, project.components, logical));
    }
    helperRoot = resolve(temporary, 'scripts');
    if (present(helperRoot)) {
      let suffix = 0;
      do { helperRoot = resolve(temporary, 'scripts', '_workspace' + (suffix++ || '')); } while (present(helperRoot));
    }
    copyScript('workspace-cache.mjs');
    for (const name of project.tools || []) copyScript(name);
    if (project.postLinkPattern) copyScript('content/resolve-content-paths.ts');
    // Materialize shared source imports and rewrite them relative to each exported file.
    for (let i = 0; i < copied.length; i++) {
      const { from, to } = copied[i];
      if (!textTypes.has(extname(to))) continue;
      let text = readFileSync(to, 'utf8');
      text = text.replace(/(['"])((?:\.\.?\/|@tools\/)[^'"\r\n]+)\1/g, (match, quote, specifier) => {
        const resolved = specifier.startsWith('@tools/') ? resolve(scriptRoot, specifier.slice('@tools/'.length)) : resolve(dirname(from), specifier);
        if (direct && below(physicalContent, resolved)) {
          const local = resolve(temporary, 'src/content', relative(physicalContent, resolved));
          const rebased = portable(relative(dirname(to), local));
          return quote + (rebased.startsWith('.') ? rebased : './' + rebased) + quote;
        }
        if (direct && below(physicalSource, resolved) && !below(scriptRoot, resolved)) {
          const local = resolve(temporary, relative(physicalSource, resolved));
          const rebased = portable(relative(dirname(to), local));
          return quote + (rebased.startsWith('.') ? rebased : './' + rebased) + quote;
        }
        if (!below(scriptRoot, resolved)) return match;
        const name = portable(relative(scriptRoot, resolved));
        copyScript(name);
        const rebased = portable(relative(dirname(to), resolve(helperRoot, name)));
        return quote + (rebased.startsWith('.') ? rebased : './' + rebased) + quote;
      });
      for (const { specifier, typeOnly } of moduleReferences(text, extname(to))) {
        if (typeOnly) continue;
        if (specifier.startsWith('.') || specifier.startsWith('/') || specifier.startsWith('@/') || /^[a-z][\w+.-]*:/i.test(specifier) || /^@(components|content|theme|theme-root|tools)\//.test(specifier) || builtins.has(specifier) || aliased(specifier)) continue;
        externalPackages.add(specifier.startsWith('@') ? specifier.split('/').slice(0, 2).join('/') : specifier.split('/')[0]);
      }
      writeFileSync(to, text);
    }
    // Tool scripts are workspace-relative in the source theme, local in the exported project.
    for (const [name, command] of Object.entries(manifest.scripts || {})) {
      if (!command.includes('../') || !command.includes('scripts/')) continue;
      manifest.scripts[name] = command.replace(/(?:\.\.\/)+scripts\//g, portable(relative(temporary, helperRoot)) + '/').replace(/\s+--theme(?:=|\s+)(?:"[^"]*"|'[^']*'|[^\s;&|]+)/g, '');
    }
    for (const name of externalPackages) {
      if (dependencies.some(section => Object.hasOwn(manifest[section] || {}, name)) || Object.hasOwn(manifest.peerDependencies || {}, name)) continue;
      const section = dependencies.find(section => Object.hasOwn(rootManifest[section] || {}, name));
      if (!section) throw new Error(`共享代码依赖 ${name} 未在主题或根 package.json 中声明。`);
      manifest[section] ||= {};
      manifest[section][name] = rootManifest[section][name];
    }
    for (const section of dependencies) for (const [name, specifier] of Object.entries(manifest[section] || {})) {
      if (/^(?:workspace:|link:)/.test(specifier)) throw new Error(`${name} 是工作区链接，请先打包为 vendor 中的 tgz 文件。`);
      if (specifier.startsWith('file:')) {
        const origin = Object.hasOwn(sourceManifest[section] || {}, name) ? source : root;
        const archive = resolve(origin, specifier.slice(5));
        const relocated = copyArchive(archive);
        manifest[section][name] = relocated;
        const lock = parseAllDocuments(readFileSync(resolve(root, 'pnpm-lock.yaml'), 'utf8')).findLast(doc => doc.toJS()?.importers?.[project.path])?.toJS();
        const version = lock?.importers[project.path]?.[section]?.[name]?.version || dependencies.map(key => lock?.importers['.']?.[key]?.[name]?.version).find(Boolean);
        const baseVersion = version?.match(/^file:.*?\.tgz/)?.[0];
        if (baseVersion && baseVersion !== relocated) archiveMappings.push({ from: baseVersion, to: relocated });
      }
    }
    manifest.packageManager = rootManifest.packageManager;
    manifest.engines = { ...manifest.engines, node: '>=24' };
    if (manifest.pnpm?.overrides) throw new Error('主题包含独立 pnpm overrides，需要先同步到工作区锁文件。');
    writeJSON(resolve(temporary, 'package.json'), manifest);
    const lock = standaloneLockfile(readFileSync(resolve(root, 'pnpm-lock.yaml'), 'utf8'), project.path, manifest, archiveMappings);
    writeFileSync(resolve(temporary, 'pnpm-lock.yaml'), lock);
    const settings = parse(readFileSync(resolve(root, 'pnpm-workspace.yaml'), 'utf8'));
    for (const key of ['packages', 'storeDir', 'sharedWorkspaceLockfile']) delete settings[key];
    settings.storeDir = '${HOME}/Library/pnpm/store';
    writeFileSync(resolve(temporary, 'pnpm-workspace.yaml'), '# Standalone pnpm settings; no parent workspace or project-local store.\n' + stringify(settings));
    writeFileSync(resolve(temporary, 'astro.config.mjs'), independentConfig(original, config.site, project.postLinkPattern, portable(relative(temporary, helperRoot)), project.components || 'src/components'));
    const tsconfigFile = resolve(temporary, 'tsconfig.json');
    if (existsSync(tsconfigFile)) {
      const parsed = ts.readConfigFile(tsconfigFile, ts.sys.readFile);
      if (parsed.error) throw new Error('导出项目的 tsconfig.json 无法读取。');
      const compiler = parsed.config;
      compiler.compilerOptions ||= {};
      const paths = compiler.compilerOptions.paths ||= {};
      for (const [name, targets] of Object.entries(paths)) {
        if (/^@(components|content|theme|theme-root|tools)\//.test(name) || targets.some(target => !below(temporary, resolve(temporary, target)))) delete paths[name];
      }
      paths['@components/*'] = ['./' + (project.components || 'src/components') + '/*'];
      paths['@content/*'] = ['./src/content/*']; paths['@theme/*'] = ['./src/*']; paths['@theme-root/*'] = ['./*'];
      compiler.include = (compiler.include || ['.astro/types.d.ts', '**/*']).filter(value => below(temporary, resolve(temporary, value)));
      writeJSON(tsconfigFile, compiler);
    }
    const workflows = resolve(temporary, '.github/workflows');
    rmSync(workflows, { recursive: true, force: true });
    mkdirSync(workflows, { recursive: true });
    writeFileSync(resolve(workflows, 'deploy.yml'), standaloneWorkflow());
    writeFileSync(resolve(temporary, 'EXPORT.md'), `# ${id} 独立 Astro 项目\n\n本目录包含真实内容、组件和必要工具，不依赖原 ZesBlog 工作区。\n\nNode.js >=24，使用 ${manifest.packageManager}。\n\n\`\`\`sh\npnpm install --frozen-lockfile\npnpm dev\n# 发布前验证\npnpm build\npnpm preview\n\`\`\`\n\n在 astro.config.mjs 修改默认 site/base；ASTRO_SITE 和 ASTRO_BASE 可覆盖部署地址。\n将本目录作为新仓库根目录推送到 main，Pages Source 选择 GitHub Actions。\n原主题说明保留在 README.md。此独立副本不会自动同步原工作区以后的修改。\n`);
    const ignore = resolve(temporary, '.gitignore');
    const lines = new Set((existsSync(ignore) ? readFileSync(ignore, 'utf8') : '').split('\n').filter(Boolean));
    for (const name of ['node_modules/', 'dist/', '.astro', '.pnpm-store/', '.DS_Store']) lines.add(name);
    writeFileSync(ignore, [...lines].join('\n') + '\n');
    for (const { to } of copied) {
      if (!textTypes.has(extname(to))) continue;
      const text = readFileSync(to, 'utf8');
      for (const match of text.matchAll(imports)) {
        if (match[2].startsWith('.') && !below(temporary, resolve(dirname(to), match[2]))) throw new Error(`仍有父目录依赖：${portable(relative(temporary, to))} → ${match[2]}`);
      }
    }
    if (present(destination)) throw new Error(`导出过程中目录被占用，拒绝覆盖：${destination}`);
    renameSync(temporary, destination);
  } catch (error) {
    rmSync(temporary, { recursive: true, force: true });
    throw error;
  }
  console.log(`已导出 ${id} → ${destination}`);
  if (!options.sourceOnly) {
    const env = { ...process.env };
    for (const key of ['BLOG_WORKSPACE_ROOT', 'BLOG_OUT_DIR', 'BLOG_THEME', 'BLOG_PAGES_URL']) delete env[key];
    try {
      await runProcess('pnpm', ['--dir', destination, 'install', '--frozen-lockfile', ...(options.offline ? ['--offline'] : [])], { cwd: destination, stdio: 'inherit', env });
      await runProcess('pnpm', ['--dir', destination, 'run', 'build'], { cwd: destination, stdio: 'inherit', env });
    } catch (error) {
      if (!(error instanceof InterruptedError)) error.message += `\n独立源码已保留在 ${destination}，可进入该目录重新安装或构建。`;
      throw error;
    }
    console.log(`独立安装与构建通过：${id}`);
  }
  return { theme: id, destination, content, verified: !options.sourceOnly };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  Promise.resolve().then(() => {
    const options = parseExportArgs(process.argv.slice(2));
    return exportTheme(ROOT, options.theme, options);
  }).catch(error => {
    if (error instanceof InterruptedError) return;
    console.error(`[导出主题] ${error.message}`);
    process.exitCode = 1;
  });
}
