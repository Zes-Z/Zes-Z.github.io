import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, lstatSync, statSync, symlinkSync, existsSync, rmSync, readdirSync, copyFileSync, realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { parseAllDocuments, stringify } from 'yaml';
import { exportTheme, parseExportArgs, standaloneLockfile } from './export-theme.mjs';
import { normalizeCommand } from './manage-themes.mjs';

function fixture(t) {
  const base = mkdtempSync(resolve(tmpdir(), 'zesblog-export-test-'));
  const root = resolve(base, 'workspace');
  const out = resolve(base, 'standalone');
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const put = (name, text) => { const file = resolve(root, name); mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); };
  const config = {
    activeTheme: 'Blue', site: { url: 'https://example.com', base: '/blog/', outDir: 'dist', port: 4327 },
    shared: { content: 'content', components: 'components' },
    projects: { Blue: { path: 'Blog/Blue', type: 'theme', components: 'src/components', content: ['post'], tools: ['sync-example.mjs'] } },
  };
  const manifest = { name: 'blue', type: 'module', scripts: { build: 'astro build', prebuild: 'node ../../scripts/sync-example.mjs --theme Blue' }, dependencies: { astro: '^5.0.0' } };
  const lock = {
    lockfileVersion: '9.0', settings: { autoInstallPeers: true },
    importers: { '.': { dependencies: { 'gray-matter': { specifier: '^4.0.3', version: '4.0.3' } } }, 'Blog/Blue': { dependencies: { astro: { specifier: '^5.0.0', version: '5.0.0' } } }, Other: { dependencies: { unused: { specifier: '^1', version: '1.0.0' } } } },
    packages: { 'astro@5.0.0': {}, 'gray-matter@4.0.3': {}, 'unused@1.0.0': {} },
    snapshots: { 'astro@5.0.0': {}, 'gray-matter@4.0.3': {}, 'unused@1.0.0': {} },
  };
  const saveLock = () => put('pnpm-lock.yaml', stringify({ lockfileVersion: '9.0', importers: { '.': { packageManagerDependencies: { pnpm: { specifier: '12.11.2', version: '12.11.2' } } } } }) + '---\n' + stringify(lock));
  put('blog.config.json', JSON.stringify(config));
  put('package.json', JSON.stringify({ packageManager: 'pnpm@12.11.2', dependencies: { 'gray-matter': '^4.0.3' } }));
  put('pnpm-workspace.yaml', 'packages: [Blog/Blue]\nstoreDir: .pnpm-store\nregistry: https://registry.npmmirror.com\nenablePrePostScripts: true\nallowBuilds: { sharp: true }\n');
  put('Blog/Blue/package.json', JSON.stringify(manifest));
  put('Blog/Blue/astro.config.mjs', "import { withWorkspace } from '../../scripts/configure-astro.mjs';\n");
  put('Blog/Blue/astro.theme.config.mjs', 'export default { markdown: {}, trailingSlash: "always" };\n');
  put('Blog/Blue/public/avatar.jpg', 'theme avatar bytes');
  put('Blog/Blue/src/loaders/post.ts', "export { loader } from '../../../../scripts/content/load-content.ts';\n");
  put('content/post/book/chapter/zh.md', '---\ntitle: chapter\n---\nDeep content');
  put('content/project/unused.md', 'belongs to another theme');
  put('components/Blue/src/components/Header.astro', '<h1>Blue</h1>');
  symlinkSync('../../../content', resolve(root, 'Blog/Blue/src/content'), 'dir');
  symlinkSync('../../../components/Blue/src/components', resolve(root, 'Blog/Blue/src/components'), 'dir');
  put('scripts/content/load-content.ts', "import matter from 'gray-matter';\nimport { pathOf } from './resolve-content-paths.ts';\nexport const loader = () => [matter, pathOf];\n");
  put('scripts/content/resolve-content-paths.ts', 'export const pathOf = value => value;\n');
  put('scripts/sync-example.mjs', "import { resolveThemePaths } from './resolve-theme-paths.mjs';\nconsole.log(resolveThemePaths());\n");
  put('scripts/resolve-theme-paths.mjs', "export const resolveThemePaths = () => 'local';\n");
  put('Blog/Blue/node_modules/ignored/index.js', 'dependency must not be copied');
  put('Blog/Blue/dist/ignored.html', 'build must not be copied');
  put('Blog/Blue/.astro/cache', 'cache must not be copied');
  saveLock();
  return { base, root, out, put, config, manifest, lock, saveLock };
}

test('导出物化共享内容与组件、修正脚本引用，并保持源主题和选择不变', async t => {
  const { root, out } = fixture(t);
  const before = readFileSync(resolve(root, 'blog.config.json'), 'utf8');
  await exportTheme(root, 'blue', { out, sourceOnly: true });
  assert.equal(readFileSync(resolve(root, 'blog.config.json'), 'utf8'), before);
  for (const path of ['src/content', 'src/components', 'src/content/post/book/chapter/zh.md']) assert.equal(lstatSync(resolve(out, path)).isSymbolicLink(), false);
  assert.notEqual(statSync(resolve(out, 'src/content/post/book/chapter/zh.md')).ino, statSync(resolve(root, 'content/post/book/chapter/zh.md')).ino);
  writeFileSync(resolve(out, 'src/content/post/book/chapter/zh.md'), 'export-only edit');
  assert.match(readFileSync(resolve(root, 'content/post/book/chapter/zh.md'), 'utf8'), /Deep content/);
  assert.equal(existsSync(resolve(out, 'src/content/project')), false);
  assert.equal(readFileSync(resolve(out, 'public/avatar.jpg'), 'utf8'), 'theme avatar bytes');
  assert.match(readFileSync(resolve(out, 'src/loaders/post.ts'), 'utf8'), /\.\.\/\.\.\/scripts\/content\/load-content\.ts/);
  assert.ok(existsSync(resolve(out, 'scripts/content/resolve-content-paths.ts')));
  assert.ok(existsSync(resolve(out, 'scripts/resolve-theme-paths.mjs')));
  const manifest = JSON.parse(readFileSync(resolve(out, 'package.json')));
  assert.equal(manifest.scripts.prebuild, 'node scripts/sync-example.mjs');
  assert.equal(manifest.dependencies['gray-matter'], '^4.0.3');
  assert.equal(manifest.engines.node, '>=24');
  const settings = readFileSync(resolve(out, 'pnpm-workspace.yaml'), 'utf8');
  assert.doesNotMatch(settings, /storeDir:|packages:/);
  assert.doesNotMatch(readFileSync(resolve(out, 'astro.config.mjs'), 'utf8'), /blog\.config|withWorkspace|configure-astro/);
  const lockSource = readFileSync(resolve(out, 'pnpm-lock.yaml'), 'utf8');
  assert.match(lockSource, /^---\n/, 'pnpm 的启动器文档必须保留开头的文档分隔符');
  const lock = parseAllDocuments(lockSource).at(-1).toJS();
  assert.deepEqual(Object.keys(lock.importers), ['.']);
  assert.equal(lock.packages['unused@1.0.0'], undefined);
  for (const path of ['node_modules', '.git', '.astro', 'dist', 'blog.config.json']) assert.equal(existsSync(resolve(out, path)), false);
  assert.match(readFileSync(resolve(out, '.github/workflows/deploy.yml'), 'utf8'), /ASTRO_SITE:/);
});

test('拒绝覆盖已有目录、嵌入源项目或通过目录链接写入公共内容', async t => {
  const { root, out, put } = fixture(t);
  mkdirSync(out); writeFileSync(resolve(out, 'keep.txt'), 'keep');
  await assert.rejects(exportTheme(root, 'Blue', { out, sourceOnly: true }), /已存在/);
  assert.equal(readFileSync(resolve(out, 'keep.txt'), 'utf8'), 'keep');
  await assert.rejects(exportTheme(root, 'Blue', { out: resolve(root, 'Blog/Blue/child'), sourceOnly: true }), /不能覆盖/);
  symlinkSync('content', resolve(root, 'alias'), 'dir');
  await assert.rejects(exportTheme(root, 'Blue', { out: resolve(root, 'alias/exported'), sourceOnly: true }), /链接指向/);
  assert.equal(existsSync(resolve(root, 'content/exported')), false);
});

test('源主题的外部链接会中止导出并清除临时副本，不读取工作区外文件', async t => {
  const { base, root, out } = fixture(t);
  writeFileSync(resolve(base, 'outside.txt'), 'outside');
  symlinkSync(resolve(base, 'outside.txt'), resolve(root, 'Blog/Blue/public/leak.txt'));
  await assert.rejects(exportTheme(root, 'Blue', { out, sourceOnly: true }), /越过工作区/);
  assert.equal(existsSync(out), false);
  assert.equal(readdirSync(base).some(name => name.startsWith('.theme-export-')), false);
});

test('本地 tgz 随独立项目复制，file 依赖和锁文件同步改写', async t => {
  const { root, out, put, manifest, lock, saveLock } = fixture(t);
  put('vendor/player.tgz', 'packaged runtime bytes');
  manifest.dependencies.player = 'file:../../vendor/player.tgz';
  put('Blog/Blue/package.json', JSON.stringify(manifest));
  lock.importers['Blog/Blue'].dependencies.player = { specifier: manifest.dependencies.player, version: 'file:vendor/player.tgz' };
  lock.packages['player@file:vendor/player.tgz'] = { resolution: { integrity: 'test', tarball: 'file:vendor/player.tgz' } };
  lock.snapshots['player@file:vendor/player.tgz'] = {};
  saveLock();
  await exportTheme(root, 'Blue', { out, sourceOnly: true });
  assert.equal(JSON.parse(readFileSync(resolve(out, 'package.json'))).dependencies.player, 'file:vendor/player.tgz');
  assert.equal(readFileSync(resolve(out, 'vendor/player.tgz'), 'utf8'), 'packaged runtime bytes');
  const result = parseAllDocuments(readFileSync(resolve(out, 'pnpm-lock.yaml'), 'utf8')).at(-1).toJS();
  assert.equal(result.importers['.'].dependencies.player.specifier, 'file:vendor/player.tgz');
});

test('未打包的 workspace 依赖明确报错，不输出看似独立的残缺项目', async t => {
  const { root, out, put, manifest } = fixture(t);
  manifest.dependencies.player = 'workspace:*';
  put('Blog/Blue/package.json', JSON.stringify(manifest));
  await assert.rejects(exportTheme(root, 'Blue', { out, sourceOnly: true }), /工作区链接/);
  assert.equal(existsSync(out), false);
});

test('独立锁文件保留 peer 和可选依赖，剔除其他主题的依赖图', () => {
  const lock = {
    lockfileVersion: '9.0', importers: { Theme: { dependencies: { astro: { specifier: '^5', version: '5.0.0(foo@1.0.0)' } } } },
    packages: { 'astro@5.0.0': {}, 'foo@1.0.0': {}, 'bar@2.0.0': {}, 'unused@99.0.0': {} },
    snapshots: { 'astro@5.0.0(foo@1.0.0)': { dependencies: { foo: '1.0.0' }, optionalDependencies: { bar: '2.0.0' } }, 'foo@1.0.0': {}, 'bar@2.0.0': {}, 'unused@99.0.0': {} },
  };
  const result = parseAllDocuments(standaloneLockfile(stringify(lock), 'Theme', { dependencies: { astro: '^5' } }))[0].toJS();
  assert.deepEqual(Object.keys(result.packages).sort(), ['astro@5.0.0', 'bar@2.0.0', 'foo@1.0.0']);
  assert.ok(result.snapshots['astro@5.0.0(foo@1.0.0)']);
});

test('导出入口支持主题简写和显式参数，并拒绝含糊的参数', () => {
  assert.deepEqual(normalizeCommand(['use', 'Aitai', 'out', '--source-only']), { command: 'out', args: ['Aitai', '--source-only'] });
  assert.throws(() => normalizeCommand(['use', 'Aitai', 'export']), /未知主题操作/);
  assert.deepEqual(parseExportArgs(['Aitai', '--out', '/tmp/theme', '--source-only', '--offline']), { theme: 'Aitai', out: '/tmp/theme', sourceOnly: true, offline: true });
  assert.throws(() => parseExportArgs(['Aitai', '--out']), /导出目录/);
  assert.throws(() => parseExportArgs(['Aitai', '--force']), /未知导出参数/);
});

test('集中工具脚本在共享工作区和独立项目中解析到各自的真实内容目录', async t => {
  const { root, put } = fixture(t);
  copyFileSync(new URL('./resolve-theme-paths.mjs', import.meta.url), resolve(root, 'scripts/resolve-theme-paths.mjs'));
  const { resolveThemePaths } = await import(pathToFileURL(resolve(root, 'scripts/resolve-theme-paths.mjs')).href);
  const workspace = resolveThemePaths(['newpost', 'note', '--theme', 'blue']);
  assert.equal(workspace.contentRoot, resolve(realpathSync(root), 'content'));
  assert.deepEqual(workspace.args, ['newpost', 'note']);
  assert.equal(workspace.shared, true);
  rmSync(resolve(root, 'blog.config.json'));
  const standalone = resolveThemePaths([]);
  assert.equal(standalone.contentRoot, resolve(realpathSync(root), 'src/content'));
  assert.equal(standalone.shared, false);
});

test('默认输出到交换目录，保留 data.json 原名且交换副本不被自动登记', async t => {
  const { root, config, put } = fixture(t);
  config.io = { directory: 'io-theme' };
  config.projects.Blue.content.push('data.json');
  config.discovery = { enabled: true, roots: ['.', 'Blog', 'io-theme'] };
  put('content/data.json', '{"hello":"world"}');
  put('blog.config.json', JSON.stringify(config));
  const result = await exportTheme(root, 'Blue', { sourceOnly: true });
  assert.equal(result.destination, resolve(root, 'io-theme/Blue'));
  assert.equal(readFileSync(resolve(result.destination, 'src/content/data.json'), 'utf8'), '{"hello":"world"}');
  const { discover, loadConfig } = await import('./manage-themes.mjs');
  const discovered = discover(root, loadConfig(root));
  assert.equal(discovered.projects['io-theme'], undefined);
  assert.deepEqual(Object.keys(discovered.projects), ['Blue']);
});

test('主题已有 scripts 时，共享工具使用独立子目录，不覆盖原脚本或破坏配置引用', async t => {
  const { root, out, config, put } = fixture(t);
  put('Blog/Blue/scripts/sync-example.mjs', 'console.log("theme-owned tool");\n');
  config.projects.Blue.postLinkPattern = '/post/{id}/';
  put('blog.config.json', JSON.stringify(config));
  await exportTheme(root, 'Blue', { out, sourceOnly: true });
  assert.match(readFileSync(resolve(out, 'scripts/sync-example.mjs'), 'utf8'), /theme-owned tool/);
  assert.ok(existsSync(resolve(out, 'scripts/_workspace/sync-example.mjs')));
  assert.equal(JSON.parse(readFileSync(resolve(out, 'package.json'))).scripts.prebuild, 'node scripts/_workspace/sync-example.mjs');
  assert.match(readFileSync(resolve(out, 'src/loaders/post.ts'), 'utf8'), /scripts\/_workspace\/content\/load-content\.ts/);
  assert.match(readFileSync(resolve(out, 'astro.config.mjs'), 'utf8'), /scripts\/_workspace\/content\/resolve-content-paths\.ts/);
});

test('导出保留 JSONC tsconfig 的路径别名和 package imports，不误识别为下载依赖', async t => {
  const { root, out, manifest, put } = fixture(t);
  put('Blog/Blue/config/tsconfig.base.json', '{ "compilerOptions": { "paths": { "@components/*": ["src/components/*"], "~/*": ["src/*"] } } }');
  put('Blog/Blue/tsconfig.json', '{ // ordinary Astro tsconfig\n "extends": "./config/tsconfig.base.json", "compilerOptions": { "strict": true, }, }');
  manifest.imports = { '#settings': './settings.mjs' };
  put('Blog/Blue/package.json', JSON.stringify(manifest));
  put('Blog/Blue/settings.mjs', 'export default {};');
  put('Blog/Blue/src/pages/index.astro', "---\nimport Header from '@components/Header.astro';\nimport post from '~/loaders/post';\nimport settings from '#settings';\n---\n<Header/>");
  await exportTheme(root, 'Blue', { out, sourceOnly: true });
  const result = JSON.parse(readFileSync(resolve(out, 'package.json')));
  assert.equal(result.dependencies['@components/Header.astro'], undefined);
  assert.equal(result.dependencies['~'], undefined);
  assert.deepEqual(result.imports, { '#settings': './settings.mjs' });
  assert.match(readFileSync(resolve(out, 'src/pages/index.astro'), 'utf8'), /@components\/Header.astro/);
});

test('content 空数组导出时跳过整个内容目录，原共享内容保持完整', async t => {
  const { root, out, config, put } = fixture(t);
  config.projects.Blue.content = [];
  put('blog.config.json', JSON.stringify(config));
  await exportTheme(root, 'Blue', { out, sourceOnly: true });
  assert.equal(existsSync(resolve(out, 'src/content')), false);
  assert.equal(lstatSync(resolve(root, 'Blog/Blue/src/content')).isSymbolicLink(), true);
  assert.match(readFileSync(resolve(root, 'content/post/book/chapter/zh.md'), 'utf8'), /Deep content/);
});


test('独立锁文件移除仅属于父工作区命令钩子的校验和', () => {
  const source = stringify({ lockfileVersion: '9.0', pnpmfileChecksum: 'workspace-only', pnpmfileChecksums: ['workspace-hook'], importers: { '.': {}, 'Blog/Blue': {} }, packages: {}, snapshots: {} });
  const result = parseAllDocuments(standaloneLockfile(source, 'Blog/Blue', {})).at(-1).toJS();
  assert.equal(result.pnpmfileChecksum, undefined);
  assert.equal(result.pnpmfileChecksums, undefined);
  assert.match(source, /workspace-only/);
});
