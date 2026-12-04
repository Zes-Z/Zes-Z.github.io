import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, realpathSync, lstatSync, symlinkSync, existsSync, rmSync, readdirSync, copyFileSync, renameSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { stringify } from 'yaml';
import { loadConfig, prepare, verify } from './manage-themes.mjs';
import { exportTheme } from './export-theme.mjs';
import { importTheme, parseImportArgs } from './import-theme.mjs';

function fixture(t) {
  const root = realpathSync(mkdtempSync(resolve(tmpdir(), 'zesblog-import-test-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (path, text) => { const file = resolve(root, path); mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); };
  const read = name => readFileSync(resolve(root, name), 'utf8');
  const config = {
    activeTheme: 'Base', io: { directory: 'io-theme' },
    site: { url: 'https://example.com', base: '/', port: 4327, outDir: 'dist' },
    shared: { content: 'content', components: 'components', directoryMap: { posts: 'post', projects: 'project', picture: 'album' } },
    discovery: { enabled: true, roots: ['.', 'Blog', 'vendor'] },
    projects: { Base: { path: 'Blog/Base', type: 'theme' } },
    dependencies: { storeDir: null, registry: 'https://registry.npmmirror.com' },
  };
  put('blog.config.json', JSON.stringify(config));
  put('package.json', JSON.stringify({ name: 'workspace', type: 'module', packageManager: 'pnpm@12.11.2', scripts: { build: 'node scripts/manage-themes.mjs build' } }));
  put('Blog/Base/package.json', JSON.stringify({ name: 'base', type: 'module', dependencies: { astro: '7.4.14' }, scripts: { build: 'astro build' } }));
  put('Blog/Base/astro.config.mjs', 'export default {};\n');
  put('Blog/Base/src/components/Header.astro', '<h1>Base</h1>');
  put('Blog/Base/src/content/post/shared.md', 'shared original');
  put('Blog/Base/src/content/data.json', '{"label":"canonical"}');
  put('scripts/content/resolve-content-paths.ts', 'export const identity = value => value;\n');
  put('pnpm-lock.yaml', stringify({ lockfileVersion: '9.0', importers: { '.': {} }, packages: { 'astro@7.4.14': {} }, snapshots: { 'astro@7.4.14': {} } }));
  prepare(root, { quiet: true });
  const incoming = {
    name: 'simple', type: 'module', dependencies: { astro: '7.4.14' },
    scripts: { dev: 'astro dev', build: 'astro build', where: 'node scripts/where.mjs' },
  };
  put('io-theme/Simple/package.json', JSON.stringify(incoming));
  put('io-theme/Simple/astro.config.mjs', 'export default { markdown: { syntaxHighlight: false } };\n');
  put('io-theme/Simple/src/content/posts/shared.md', 'incoming conflict');
  put('io-theme/Simple/src/content/posts/book/chapter.md', 'nested chapter');
  put('io-theme/Simple/src/content/projects/work.md', 'a project');
  put('io-theme/Simple/src/content/picture/photo.jpg', 'album bytes');
  put('io-theme/Simple/src/content/data.json', '{"label":"incoming"}');
  put('io-theme/Simple/src/content.config.ts', "export const collections = { posts: defineCollection({ loader: glob({ base: './src/content/posts' }) }), projects: defineCollection({ loader: glob({ base: './src/content/projects' }) }) };\n");
  put('io-theme/Simple/src/pages/index.astro', "---\nconst entries = await getCollection('posts');\n---\n<p>simple</p>");
  put('io-theme/Simple/src/components/Header.astro', '<h1>Simple</h1>');
  put('io-theme/Simple/public/avatar.jpg', 'own avatar');
  put('io-theme/Simple/public/wallpaper/a.jpg', 'album bytes');
  put('io-theme/Simple/node_modules/should-not-copy', 'package cache');
  put('io-theme/Simple/dist/should-not-copy', 'old output');
  put('io-theme/Simple/.git/HEAD', 'ref: refs/heads/main');
  put('io-theme/Simple/.github/workflows/deploy.yml', 'name: original deploy\n');
  put('io-theme/Simple/pnpm-workspace.yaml', 'enablePrePostScripts: true\nallowBuilds: { esbuild: true, sharp: true, better-sqlite3: true }\n');
  put('io-theme/Simple/scripts/where.mjs', "import { resolveThemePaths } from './resolve-theme-paths.mjs'; console.log(JSON.stringify(resolveThemePaths([])));\n");
  copyFileSync(new URL('./resolve-theme-paths.mjs', import.meta.url), resolve(root, 'io-theme/Simple/scripts/resolve-theme-paths.mjs'));
  mkdirSync(resolve(root, 'scripts/content'), { recursive: true });
  for (const name of ['content/content-location.mjs', 'content/normalize-content-glob.ts', 'resolve-theme-paths.mjs']) copyFileSync(new URL('./' + name, import.meta.url), resolve(root, 'scripts', name));
  const saveLock = () => {
    const c = loadConfig(root);
    const importers = { '.': {} };
    for (const p of Object.values(c.projects).filter(p => p.type === 'theme')) importers[p.path] = { dependencies: { astro: { specifier: '7.4.14', version: '7.4.14' } } };
    put('pnpm-lock.yaml', stringify({ lockfileVersion: '9.0', importers, packages: { 'astro@7.4.14': {} }, snapshots: { 'astro@7.4.14': {} } }));
  };
  return { root, put, read, incoming, saveLock };
}

test('普通 Astro 项目导入后共享内容、组件和工具，原项目与当前主题保持完整', async t => {
  const { root, read } = fixture(t);
  const result = await importTheme(root, 'Simple', { prepareOnly: true });
  assert.equal(result.theme, 'Simple');
  assert.deepEqual(result.content, ['album', 'data.json', 'post', 'project']);
  const config = loadConfig(root);
  assert.equal(config.activeTheme, 'Base');
  assert.equal(config.projects['io-theme'], undefined);
  assert.equal(read('content/post/shared.md'), 'shared original');
  assert.equal(read('content/post/book/chapter.md'), 'nested chapter');
  assert.equal(read('content/project/work.md'), 'a project');
  assert.equal(read('content/album/photo.jpg'), 'album bytes');
  assert.equal(read('content/data.json'), '{"label":"canonical"}');
  assert.equal(read('.theme-workspace/conflicts/Simple/content/posts/shared.md'), 'incoming conflict');
  assert.equal(read('.theme-workspace/conflicts/Simple/content/data.json'), '{"label":"incoming"}');
  assert.equal(read('io-theme/Simple/src/content/posts/shared.md'), 'incoming conflict');
  assert.equal(existsSync(resolve(root, 'io-theme/Simple/.git/HEAD')), true);
  assert.equal(existsSync(resolve(root, 'Blog/Simple/.git')), false);
  assert.equal(existsSync(resolve(root, 'Blog/Simple/node_modules/should-not-copy')), false);
  assert.equal(existsSync(resolve(root, 'Blog/Simple/dist')), false);
  assert.equal(existsSync(resolve(root, 'Blog/Simple/src/content')), false);
  assert.equal(existsSync(resolve(root, 'Blog/Simple/src/components')), false);
  assert.equal(read('components/' + config.projects.Simple.componentMap['Header.astro']), '<h1>Simple</h1>');
  assert.equal(lstatSync(resolve(root, 'Blog/Simple/scripts')).isSymbolicLink(), false);
  assert.equal(existsSync(resolve(root, 'scripts/themes')), false);
  assert.match(read('Blog/Simple/src/content.config.ts'), /collections = \{ post: defineCollection/);
  assert.match(read('Blog/Simple/src/pages/index.astro'), /getCollection\('post'\)/);
  assert.equal(existsSync(resolve(root, 'content/posts')), false);
  assert.equal(existsSync(resolve(root, 'content/projects')), false);
  assert.equal(read('Blog/Simple/public/wallpaper/a.jpg'), 'album bytes');
  assert.notEqual(realpathSync(resolve(root, 'Blog/Simple/public/wallpaper/a.jpg')), realpathSync(resolve(root, 'content/album/photo.jpg')));
  assert.match(read('.theme-workspace/original-workflows/Simple/deploy.yml'), /original deploy/);
  assert.match(read('pnpm-workspace.yaml'), /better-sqlite3/);
  assert.doesNotMatch(read('pnpm-workspace.yaml'), /storeDir:|io-theme/);
  assert.equal(JSON.parse(read('package.json')).scripts.Simple, undefined);
  const paths = JSON.parse(execFileSync(process.execPath, ['Blog/Simple/scripts/where.mjs'], { cwd: root, encoding: 'utf8' }));
  assert.equal(paths.id, 'Simple');
  assert.equal(paths.contentRoot, resolve(root, 'content'));
  assert.equal(paths.publicDir, resolve(root, 'Blog/Simple/public'));
  assert.equal(paths.shared, true);
  assert.equal(verify(root).projects, 2);
});

test('普通项目可导入后再导出、再次导入，独立工具与 Astro 配置保持可用', async t => {
  const { root, read, saveLock } = fixture(t);
  await importTheme(root, 'Simple', { prepareOnly: true });
  saveLock();
  await exportTheme(root, 'Simple', { out: 'io-theme/Simple-copy', sourceOnly: true });
  for (const path of ['src/content', 'src/components', 'scripts']) assert.equal(lstatSync(resolve(root, 'io-theme/Simple-copy', path)).isSymbolicLink(), false);
  assert.equal(existsSync(resolve(root, 'io-theme/Simple-copy/src/content/posts')), false);
  assert.equal(read('io-theme/Simple-copy/src/content/post/book/chapter.md'), 'nested chapter');
  const paths = JSON.parse(execFileSync(process.execPath, ['scripts/where.mjs'], { cwd: resolve(root, 'io-theme/Simple-copy'), encoding: 'utf8' }));
  assert.equal(paths.shared, false);
  assert.equal(paths.contentRoot, resolve(root, 'io-theme/Simple-copy/src/content'));
  await importTheme(root, 'io-theme/Simple-copy', { name: 'SimpleAgain', prepareOnly: true });
  const config = loadConfig(root);
  assert.equal(config.activeTheme, 'Base');
  assert.notEqual(config.projects.SimpleAgain.astroConfig, 'astro.theme.config.mjs');
  assert.match(read('Blog/SimpleAgain/astro.config.mjs'), /SimpleAgain/);
  assert.equal(verify(root).projects, 3);
  assert.equal(prepare(root, { quiet: true }).changed, 0);
});

test('导入本地 tgz 时重用相同包、为不同包避让文件名，vendor 只保留压缩包', async t => {
  const { root, put, read, incoming } = fixture(t);
  put('vendor/player.tgz', 'existing different archive');
  put('io-theme/Simple/vendor/player.tgz', 'incoming archive');
  incoming.dependencies.player = 'file:vendor/player.tgz';
  put('io-theme/Simple/package.json', JSON.stringify(incoming));
  await importTheme(root, 'Simple', { prepareOnly: true });
  const dep = JSON.parse(read('Blog/Simple/package.json')).dependencies.player;
  assert.match(dep, /^file:\.\.\/\.\.\/vendor\/Simple-[a-f0-9]{10}-player\.tgz$/);
  assert.equal(read('vendor/player.tgz'), 'existing different archive');
  assert.equal(read('Blog/Simple/' + dep.slice(5)), 'incoming archive');
  assert.equal(existsSync(resolve(root, 'Blog/Simple/vendor/player.tgz')), false);
  assert.equal(read('io-theme/Simple/vendor/player.tgz'), 'incoming archive');
  assert.ok(Object.values(loadConfig(root).projects).some(p => p.type === 'package' && p.format === 'tgz' && p.name === 'player'));
  assert.ok(readdirSync(resolve(root, 'vendor')).every(name => name.endsWith('.tgz')));
});

test('同名、越界输入、旧内容配置与 workspace 链接在写入前明确报错', async t => {
  const { root, put, read, incoming } = fixture(t);
  const config = read('blog.config.json');
  await assert.rejects(importTheme(root, 'Simple', { name: 'base', prepareOnly: true }), /已存在/);
  await assert.rejects(importTheme(root, '../Blog/Base', { prepareOnly: true }), /交换|独立 Astro/);
  put('io-theme/Simple/src/content/config.ts', 'export const collections = {};');
  await assert.rejects(importTheme(root, 'Simple', { prepareOnly: true }), /src\/content.config/);
  rmSync(resolve(root, 'io-theme/Simple/src/content/config.ts'));
  incoming.dependencies.player = 'workspace:*';
  put('io-theme/Simple/package.json', JSON.stringify(incoming));
  await assert.rejects(importTheme(root, 'Simple', { prepareOnly: true }), /工作区链接/);
  assert.equal(read('blog.config.json'), config);
  assert.equal(existsSync(resolve(root, 'Blog/Simple')), false);
});

test('外部链接和迁移失败保留原输入，回滚新增注册、共享对象和工具目录', async t => {
  const { root, put, read } = fixture(t);
  const config = read('blog.config.json');
  put('outside.txt', 'outside');
  symlinkSync('../../../outside.txt', resolve(root, 'io-theme/Simple/public/external'));
  await assert.rejects(importTheme(root, 'Simple', { prepareOnly: true }), /外部链接/);
  rmSync(resolve(root, 'io-theme/Simple/public/external'));
  put('content/post/blocked.md', 'keep existing file');
  put('io-theme/Simple/src/content/aaa-empty/placeholder', 'must roll back');
  put('io-theme/Simple/src/content/posts/blocked.md/chapter.md', 'directory collides with shared file');
  await assert.rejects(importTheme(root, 'Simple', { prepareOnly: true }), /EEXIST|ENOTDIR/);
  assert.equal(read('blog.config.json'), config);
  assert.equal(read('content/post/blocked.md'), 'keep existing file');
  assert.equal(existsSync(resolve(root, 'content/aaa-empty')), false);
  for (const path of ['Blog/Simple', 'components/Simple', 'scripts/themes/Simple', '.theme-workspace/conflicts/Simple']) assert.equal(existsSync(resolve(root, path)), false);
  assert.equal(read('io-theme/Simple/src/content/posts/blocked.md/chapter.md'), 'directory collides with shared file');
  assert.equal(JSON.parse(read('package.json')).scripts.Simple, undefined);
  assert.ok(readdirSync(resolve(root, '.theme-workspace')).every(name => !name.startsWith('import-')));
  assert.equal(verify(root).projects, 1);
});

test('导入参数明确区分交换目录、登记名称与跳过安装验证', () => {
  assert.deepEqual(parseImportArgs(['Simple', '--name', 'SimpleNew', '--prepare-only', '--offline']), { theme: 'Simple', name: 'SimpleNew', prepareOnly: true, offline: true });
  assert.throws(() => parseImportArgs([]), /用法/);
  assert.throws(() => parseImportArgs(['Simple', '--name']), /主题名称/);
  assert.throws(() => parseImportArgs(['Simple', '--force']), /未知导入参数/);
});

test('同一次导入的两个同名 tgz 不会互相覆盖或指向错误的包', async t => {
  const { root, put, read, incoming } = fixture(t);
  put('io-theme/Simple/vendor/a/player.tgz', 'package A');
  put('io-theme/Simple/vendor/b/player.tgz', 'package B');
  incoming.dependencies.first = 'file:vendor/a/player.tgz';
  incoming.dependencies.second = 'file:vendor/b/player.tgz';
  put('io-theme/Simple/package.json', JSON.stringify(incoming));
  await importTheme(root, 'Simple', { prepareOnly: true });
  const deps = JSON.parse(read('Blog/Simple/package.json')).dependencies;
  assert.notEqual(deps.first, deps.second);
  assert.equal(read('Blog/Simple/' + deps.first.slice(5)), 'package A');
  assert.equal(read('Blog/Simple/' + deps.second.slice(5)), 'package B');
});

test('根目录单页项目可直接 in 并重复验证，不挂载内容且保留用户选择和目录位置', async t => {
  const { root, put, read, saveLock } = fixture(t);
  put('Landing/package.json', JSON.stringify({ name: 'landing', type: 'module', dependencies: { astro: '7.4.14' }, scripts: { build: 'astro build' } }));
  put('Landing/astro.config.mjs', 'export default {};\n');
  put('Landing/src/pages/index.astro', '<h1>Standalone landing page</h1>');
  put('Landing/src/components/Header.astro', '<header>Landing</header>');
  put('Landing/public/avatar.jpg', 'own avatar');
  const result = await importTheme(root, 'Landing', { prepareOnly: true });
  assert.equal(result.destination, resolve(root, 'Landing'));
  assert.deepEqual(result.content, []);
  assert.equal(existsSync(resolve(root, 'Landing/src/content')), false);
  assert.equal(loadConfig(root).projects.Landing.path, 'Landing');
  assert.equal(loadConfig(root).activeTheme, 'Base');
  assert.equal(read('content/post/shared.md'), 'shared original');
  assert.equal(JSON.parse(read('package.json')).scripts.Landing, undefined);
  assert.equal(verify(root).projects, 2);
  const before = read('.theme-workspace/migration.json');
  await importTheme(root, 'Landing', { prepareOnly: true });
  assert.equal(read('.theme-workspace/migration.json'), before);
  saveLock();
  await exportTheme(root, 'Landing', { sourceOnly: true });
  assert.equal(existsSync(resolve(root, 'io-theme/Landing/src/content')), false);
  assert.equal(read('io-theme/Landing/src/pages/index.astro'), '<h1>Standalone landing page</h1>');
  await assert.rejects(importTheme(root, 'Landing', { prepareOnly: true }), /已存在/);
  await importTheme(root, './Landing', { prepareOnly: true });
  assert.equal(verify(root).projects, 2);
});

test('从交换区导入没有内容目录的普通单页 Astro 项目，不建立公共内容链接', async t => {
  const { root, put, read } = fixture(t);
  rmSync(resolve(root, 'io-theme/Simple/src/content'), { recursive: true });
  rmSync(resolve(root, 'io-theme/Simple/src/content.config.ts'));
  put('io-theme/Simple/src/pages/index.astro', '<h1>Single page</h1>');
  await importTheme(root, 'Simple', { prepareOnly: true });
  assert.deepEqual(loadConfig(root).projects.Simple.content, []);
  assert.equal(existsSync(resolve(root, 'Blog/Simple/src/content')), false);
  assert.equal(read('content/post/shared.md'), 'shared original');
  assert.equal(verify(root).projects, 2);
});

test('首次接入 Blog 下的新项目可在原目录完成迁移', async t => {
  const { root, put } = fixture(t);
  put('Blog/Plain/package.json', JSON.stringify({ name: 'plain', dependencies: { astro: '7.4.14' }, scripts: { build: 'astro build' } }));
  put('Blog/Plain/src/pages/index.astro', '<h1>Plain</h1>');
  const result = await importTheme(root, 'Plain', { prepareOnly: true });
  assert.equal(result.destination, resolve(root, 'Blog/Plain'));
  assert.deepEqual(result.content, []);
  assert.equal(loadConfig(root).projects.Plain.path, 'Blog/Plain');
  assert.equal(existsSync(resolve(root, 'Blog/Plain/src/content')), false);
  assert.equal(verify(root).projects, 2);
});


test('已迁移主题移入交换区且旧位置已空时，in 恢复登记与组件映射并重建包装路径', async t => {
  const { root, put, read } = fixture(t);
  put('Landing/package.json', JSON.stringify({ name: 'landing', type: 'module', dependencies: { astro: '7.4.14' } }));
  put('Landing/astro.config.mjs', 'export default { trailingSlash: "always" };\n');
  put('Landing/src/pages/index.astro', '---\nimport Header from "../components/Header.astro";\n---\n<Header />');
  put('Landing/src/components/Header.astro', '<h1>Landing</h1>');
  put('Landing/.github/workflows/deploy.yml', 'name: original Landing workflow\n');
  await importTheme(root, 'Landing', { prepareOnly: true });
  const before = loadConfig(root).projects.Landing;
  const component = read('components/' + before.componentMap['Header.astro']);
  renameSync(resolve(root, 'Landing'), resolve(root, 'io-theme/Landing'));
  await importTheme(root, 'Landing', { prepareOnly: true });
  const restored = loadConfig(root).projects.Landing;
  assert.equal(restored.path, 'Blog/Landing');
  assert.deepEqual(restored.componentMap, before.componentMap);
  assert.deepEqual(restored.content, []);
  assert.equal(loadConfig(root).activeTheme, 'Base');
  assert.match(read('Blog/Landing/astro.config.mjs'), /from '\.\.\/\.\.\/scripts\/configure-astro.mjs'/);
  assert.equal(read('Blog/Landing/astro.theme.config.mjs'), 'export default { trailingSlash: "always" };\n');
  assert.equal(read('components/' + restored.componentMap['Header.astro']), component);
  assert.equal(read('.theme-workspace/original-workflows/Landing/deploy.yml'), 'name: original Landing workflow\n');
  assert.equal(existsSync(resolve(root, 'io-theme/Landing/src/pages/index.astro')), true);
  assert.equal(existsSync(resolve(root, 'Blog/Landing/astro.theme.config.imported.mjs')), false);
  assert.equal(verify(root).projects, 2);
  await assert.rejects(importTheme(root, 'Landing', { prepareOnly: true }), /已存在/);
});

test('重新接入失败时保留旧登记、旧归档与交换区输入，撤回新增组件', async t => {
  const { root, put, read } = fixture(t);
  put('Landing/package.json', JSON.stringify({ name: 'landing', dependencies: { astro: '7.4.14' } }));
  put('Landing/astro.config.mjs', 'export default {};\n');
  put('Landing/src/pages/index.astro', '<p>Landing</p>');
  put('Landing/.github/workflows/deploy.yml', 'name: keep archived workflow\n');
  await importTheme(root, 'Landing', { prepareOnly: true });
  renameSync(resolve(root, 'Landing'), resolve(root, 'io-theme/Landing'));
  put('io-theme/Landing/src/components/NewComponent.astro', '<p>roll back new component</p>');
  put('io-theme/Landing/.github/workflows/deploy.yml', 'name: cannot replace previous archive\n');
  const config = read('blog.config.json');
  await assert.rejects(importTheme(root, 'Landing', { prepareOnly: true }), /归档已存在/);
  assert.equal(read('blog.config.json'), config);
  assert.equal(read('.theme-workspace/original-workflows/Landing/deploy.yml'), 'name: keep archived workflow\n');
  assert.equal(existsSync(resolve(root, 'Blog/Landing')), false);
  assert.equal(existsSync(resolve(root, 'components/NewComponent.astro')), false);
  assert.equal(read('io-theme/Landing/src/components/NewComponent.astro'), '<p>roll back new component</p>');
});


test('packages 只声明当前目录的 pnpm 设置可随普通 Astro 项目导入', async t => {
  for (const packages of [['.'], ['./'], ['./.']]) await t.test(JSON.stringify(packages), async t => {
    const { root, put, read } = fixture(t);
    const original = stringify({ packages, allowBuilds: { esbuild: true, sharp: true, 'better-sqlite3': true } });
    put('io-theme/Simple/pnpm-workspace.yaml', original);
    await importTheme(root, 'Simple', { prepareOnly: true });
    assert.equal(loadConfig(root).projects.Simple.path, 'Blog/Simple');
    assert.equal(read('io-theme/Simple/pnpm-workspace.yaml'), original);
    assert.equal(read('.theme-workspace/original-dependency-configs/Blog/Simple/pnpm-workspace.yaml'), original);
    assert.match(read('pnpm-workspace.yaml'), /better-sqlite3/);
    assert.equal(verify(root).projects, 2);
  });
});

test('其他 workspace 成员与无效 packages 设置在迁移前被拒绝', async t => {
  for (const packages of [['packages/*'], ['.', 'packages/*'], 'packages/*']) await t.test(JSON.stringify(packages), async t => {
    const { root, put, read } = fixture(t);
    const originalConfig = read('blog.config.json');
    put('io-theme/Simple/pnpm-workspace.yaml', stringify({ packages }));
    await assert.rejects(importTheme(root, 'Simple', { prepareOnly: true }), /单个 Astro 项目|packages 必须/);
    assert.equal(read('blog.config.json'), originalConfig);
    assert.equal(existsSync(resolve(root, 'Blog/Simple')), false);
    assert.equal(read('io-theme/Simple/src/content/posts/book/chapter.md'), 'nested chapter');
  });
});


test('旧专属工具镜像可恢复到主题原目录，并清除上下文链接', async t => {
  const { root, put, read } = fixture(t);
  await importTheme(root, 'Simple', { prepareOnly: true });
  const legacy = resolve(root, 'scripts/themes/Simple');
  mkdirSync(legacy, { recursive: true });
  renameSync(resolve(root, 'Blog/Simple/scripts'), resolve(legacy, 'scripts'));
  symlinkSync('../../scripts/themes/Simple/scripts', resolve(root, 'Blog/Simple/scripts'));
  put('scripts/themes/Simple/.theme-context.json', JSON.stringify({ workspace: '../../..', theme: 'Simple' }));
  symlinkSync('../../../Blog/Simple/package.json', resolve(legacy, 'package.json'));
  const config = loadConfig(root);config.projects.Simple.toolDirectories = ['scripts'];
  put('blog.config.json', JSON.stringify(config));
  prepare(root, { quiet: true });
  assert.equal(lstatSync(resolve(root, 'Blog/Simple/scripts')).isSymbolicLink(), false);
  assert.equal(existsSync(resolve(root, 'scripts/themes')), false);
  assert.equal(loadConfig(root).projects.Simple.toolDirectories, undefined);
  const paths = JSON.parse(execFileSync(process.execPath, ['Blog/Simple/scripts/where.mjs'], { cwd: root, encoding: 'utf8' }));
  assert.equal(paths.id, 'Simple');
  assert.equal(prepare(root, { quiet: true }).changed, 0);
});
