import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, realpathSync, existsSync, rmSync, symlinkSync, statSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { prepare, verify, discover, loadConfig, inside, normalizeContentReferences, normalizeCommand } from './manage-themes.mjs';
import { deploymentSite } from './configure-astro.mjs';

function fixture(t) {
  const root = mkdtempSync(resolve(tmpdir(), 'astro-theme-workspace-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  function put(name, text) {
    const path = resolve(root, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
  const config = {
    version: 1, activeTheme: 'Large', site: { url: 'https://example.com', base: '/', outDir: 'dist', port: 4321 },
    shared: { content: 'content', components: 'components', directoryMap: { posts: 'post', projects: 'project' }, contentPriority: ['Large', 'Small'] },
    discovery: { enabled: true, exclude: [] },
    projects: { Large: { path: 'Large', type: 'theme', packages: { player: 'vendor/player' } }, Small: { path: 'Small', type: 'theme' }, player: { path: 'player', type: 'package' } }
  };
  put('blog.config.json', JSON.stringify(config));
  for (const name of ['Large', 'Small']) {
    put(`${name}/package.json`, JSON.stringify({ name: name.toLowerCase(), dependencies: { astro: '^7.0.0' } }));
    put(`${name}/astro.config.mjs`, 'export default { markdown: { syntaxHighlight: false } };\n');
    put(`${name}/pnpm-workspace.yaml`, 'allowBuilds:\n  sharp: true\n');
    put(`${name}/pnpm-lock.yaml`, 'lockfileVersion: 9\n');
    put(`${name}/.github/workflows/deploy.yml`, 'name: old deploy\n');
    put(`${name}/.git/HEAD`, 'ref: refs/heads/main\n');
    put(`${name}/src/components/Shared.astro`, '---\nimport x from "../utils/local";\n---\n<p>{x}</p>');
    put(`${name}/src/components/Hero.astro`, `<h1>${name}</h1>`);
  }
  put('Large/src/content/posts/hello/zh.md', 'same article');
  put('Small/src/content/post/hello/zh.md', 'same article');
  put('Small/src/content/post/new/zh.md', 'new article');
  put('Small/src/content/projects/example/zh.md', 'project content');
  put('Large/src/content.config.ts', "export const collections = { posts: defineCollection({ loader: glob({ base: './src/content/posts' }) }) };\n");
  put('Large/src/utils/posts.ts', "type Post = CollectionEntry<'posts'>;\nconst list = await getCollection(\n 'posts'\n);\n");
  put('Large/cli/new.ts', "const path = join(root, 'src', 'content', 'posts');\n");
  mkdirSync(resolve(root, 'Small/src/content/empty'), { recursive: true });
  put('Large/src/content/welcome-site/zh.md', 'preferred welcome');
  put('Small/src/content/welcome-site/zh.md', 'original small welcome');
  put('player/package.json', JSON.stringify({ name: 'player', version: '1.0.0' }));
  put('player/player.js', 'user changes');
  put('Large/vendor/player/package.json', JSON.stringify({ name: 'player', version: '1.0.0' }));
  put('Large/vendor/player/player.js', 'old player');
  return { root, put, config, read: (name) => readFileSync(resolve(root, name), 'utf8') };
}

test('迁移合并内容、归档差异并保留主题组件与播放器本地修改', (t) => {
  const { root, read } = fixture(t);
  const { report } = prepare(root, { quiet: true });
  assert.equal(read('content/post/hello/zh.md'), 'same article');
  assert.equal(read('content/post/new/zh.md'), 'new article');
  assert.equal(read('content/project/example/zh.md'), 'project content');
  assert.ok(!existsSync(resolve(root, 'content/posts')));
  assert.ok(!existsSync(resolve(root, 'content/projects')));
  assert.ok(existsSync(resolve(root, 'content/empty')));
  assert.equal(existsSync(resolve(root, 'Small/src/content')), false);
  assert.equal(existsSync(resolve(root, 'Large/src/content')), false);
  assert.match(read('Large/src/content.config.ts'), /post: defineCollection/);
  assert.match(read('Large/src/utils/posts.ts'), /CollectionEntry<'post'>/);
  assert.match(read('Large/cli/new.ts'), /'content', 'post'/);
  assert.equal(existsSync(resolve(root, 'Small/src/content')), false);
  assert.equal(read('content/welcome-site/zh.md'), 'preferred welcome');
  assert.equal(read('.theme-workspace/conflicts/Small/content/welcome-site/zh.md'), 'original small welcome');
  assert.equal(read('components/' + loadConfig(root).projects.Small.componentMap['Hero.astro']), '<h1>Small</h1>');
  assert.equal(read('components/' + loadConfig(root).projects.Large.componentMap['Hero.astro']), '<h1>Large</h1>');
  assert.equal(loadConfig(root).projects.Small.componentMap['Shared.astro'], loadConfig(root).projects.Large.componentMap['Shared.astro']);
  assert.equal(existsSync(resolve(root, 'components/Large')), false);
  assert.equal(read('Large/vendor/player/player.js'), 'user changes');
  assert.equal(read('.theme-workspace/conflicts/Large/package-player/player.js'), 'old player');
  assert.match(read('Large/astro.theme.config.mjs'), /syntaxHighlight/);
  assert.match(read('Large/astro.config.mjs'), /withWorkspace/);
  assert.equal(JSON.parse(read('Large/package.json')).dependencies.player, 'workspace:*');
  assert.ok(!existsSync(resolve(root, 'Small/pnpm-workspace.yaml')));
  assert.match(read('pnpm-workspace.yaml'), /\.\/Small/);
  assert.ok(!existsSync(resolve(root, 'Small/.git')));
  assert.ok(!existsSync(resolve(root, 'Small/.github/workflows')));
  assert.equal(read('.theme-workspace/git-backups/Small/HEAD'), 'ref: refs/heads/main\n');
  assert.equal(read('.theme-workspace/original-workflows/Small/deploy.yml'), 'name: old deploy\n');
  assert.ok(report.events.some(e => e.action === 'deduplicated'));
  assert.equal(verify(root).conflicts, 2);
});

test('重复准备不覆盖共享内容、不重复迁移，新增文章在两个主题中直接可见', (t) => {
  const { root, put, read } = fixture(t);
  prepare(root, { quiet: true });
  put('content/post/hello/zh.md', 'edited once');
  put('content/post/later/en.md', 'a new shared post');
  assert.equal(prepare(root, { quiet: true }).changed, 0);
  assert.equal(read('content/post/hello/zh.md'), 'edited once');
  assert.equal(read('content/post/later/en.md'), 'a new shared post');
  assert.equal(existsSync(resolve(root, 'Small/src/content')), false);
  assert.equal(verify(root).conflicts, 2);
});

test('新主题目录自动登记并接入现有内容，其他目录登记为 custom', (t) => {
  const { root, put } = fixture(t);
  prepare(root, { quiet: true });
  put('New/package.json', JSON.stringify({ name: 'new-theme', dependencies: { astro: '^7.0.0' } }));
  put('New/src/content/post/third/zh.md', 'third theme');
  put('New/src/components/Title.astro', '<h1>new</h1>');
  put('notes/file.txt', 'custom files');
  const config = discover(root, loadConfig(root));
  assert.equal(config.projects.New.type, 'theme');
  assert.equal(config.projects.notes.type, 'custom');
  const result = prepare(root, { quiet: true });
  assert.equal(result.config.projects.New.type, 'theme');
  assert.equal(existsSync(resolve(root, 'New/src/content')), false);
  assert.ok(existsSync(resolve(root, 'content/post/third/zh.md')));
});

test('拒绝越界路径、外部链接和重叠目录', (t) => {
  const { root, put, config } = fixture(t);
  assert.throws(() => inside(root, '../outside'), /边界/);
  symlinkSync(tmpdir(), resolve(root, 'external'), 'dir');
  assert.throws(() => inside(root, 'external/file'), /边界/);
  config.site.outDir = 'Large/dist';
  put('blog.config.json', JSON.stringify(config));
  assert.throws(() => prepare(root, { quiet: true }), /重叠/);
  assert.ok(existsSync(resolve(root, 'Large/src/content/posts/hello/zh.md')));
});

test('统一 Pages 地址支持仓库子路径、用户主页与自定义域名', () => {
  const site = { url: 'https://local.example', base: '/local' };
  assert.deepEqual(deploymentSite(site, 'https://user.github.io/blog/'), { url: 'https://user.github.io', base: '/blog' });
  assert.deepEqual(deploymentSite(site, 'https://user.github.io/'), { url: 'https://user.github.io', base: '/' });
  assert.deepEqual(deploymentSite(site, 'https://blog.example.com/'), { url: 'https://blog.example.com', base: '/' });
  assert.deepEqual(deploymentSite(site, ''), site);
  assert.throws(() => deploymentSite(site, 'file:///tmp/site'), /HTTP/);
});

test('旧共享目录和兼容链接升级为唯一的实际目录', (t) => {
  const { root, put, read } = fixture(t);
  put('content/posts/previous/zh.md', 'previous shared content');
  symlinkSync('posts', resolve(root, 'content/post'), 'dir');
  put('content/projects/previous/zh.md', 'previous project');
  prepare(root, { quiet: true });
  assert.equal(read('content/post/previous/zh.md'), 'previous shared content');
  assert.equal(read('content/project/previous/zh.md'), 'previous project');
  assert.ok(!existsSync(resolve(root, 'content/posts')));
  assert.ok(!existsSync(resolve(root, 'content/projects')));
  assert.equal(prepare(root, { quiet: true }).changed, 0);
});

test('内容引用归一化保持主题页面路由和展示用的复数变量', () => {
  const before = "const posts = getCollection('posts'); const p = getCollection<'posts'>; const route = '/zh/posts/slug'; const image = '/src/content/projects/a.jpg';";
  const after = normalizeContentReferences(before, { posts: 'post', projects: 'project' });
  assert.match(after, /const posts = getCollection\('post'\)/);
  assert.match(after, /getCollection<'post'>/);
  assert.match(after, /route = '\/zh\/posts\/slug'/);
  assert.match(after, /image = '\/src\/content\/project\/a.jpg'/);
});

test('移动到 Blog/vendor 后修复目录挂载并发现新主题', (t) => {
  const { root, put, read } = fixture(t);
  prepare(root, { quiet: true });
  mkdirSync(resolve(root, 'Blog'));
  mkdirSync(resolve(root, 'vendor'));
  for (const name of ['Large', 'Small']) renameSync(resolve(root, name), resolve(root, 'Blog', name));
  renameSync(resolve(root, 'player'), resolve(root, 'vendor/player'));
  const config = loadConfig(root);
  config.projects.Large.path = 'Blog/Large';
  config.projects.Small.path = 'Blog/Small';
  config.projects.player.path = 'vendor/player';
  config.discovery.roots = ['.', 'Blog', 'vendor'];
  put('blog.config.json', JSON.stringify(config));
  put('Blog/New/package.json', JSON.stringify({ name: 'new', dependencies: { astro: '^7.0.0' } }));
  put('Blog/New/src/content/post/newest/zh.md', 'shared newest article');
  const result = prepare(root, { quiet: true });
  assert.equal(result.config.projects.New.path, 'Blog/New');
  assert.equal(result.config.projects.Blog, undefined);
  assert.equal(result.config.projects.vendor, undefined);
  assert.equal(read('content/post/hello/zh.md'), 'same article');
  assert.equal(read('content/post/newest/zh.md'), 'shared newest article');
  assert.equal(read('Blog/Large/vendor/player/player.js'), 'user changes');
  assert.match(read('Blog/Large/astro.config.mjs'), /\.\.\/\.\.\/scripts\/configure-astro/);
  assert.equal(existsSync(resolve(root, 'components/Large')), false);
  assert.equal(verify(root).projects, 4);
  assert.equal(prepare(root, { quiet: true }).changed, 0);
});

test('缓存位置由总配置控制，可使用 pnpm 默认全局缓存', (t) => {
  const { root, put, config, read } = fixture(t);
  config.dependencies = { storeDir: null };
  put('blog.config.json', JSON.stringify(config));
  prepare(root, { quiet: true });
  assert.doesNotMatch(read('pnpm-workspace.yaml'), /storeDir:/);
});

test('通过父目录链接引用公共包时不会把同一份文件当成重复副本删除', (t) => {
  const { root, put, read } = fixture(t);
  mkdirSync(resolve(root, 'vendor'));
  renameSync(resolve(root, 'player'), resolve(root, 'vendor/player'));
  rmSync(resolve(root, 'Large/vendor'), { recursive: true });
  symlinkSync('../vendor', resolve(root, 'Large/vendor'), 'dir');
  const config = loadConfig(root);
  config.projects.player.path = 'vendor/player';
  config.discovery.exclude = ['vendor'];
  put('blog.config.json', JSON.stringify(config));
  prepare(root, { quiet: true });
  assert.equal(read('vendor/player/player.js'), 'user changes');
  assert.equal(read('Large/vendor/player/player.js'), 'user changes');
});

test('public 资源保持主题独立，即使与公共内容相同也不去重', (t) => {
  const { root, put, read } = fixture(t);
  put('Large/src/content/album/cover.jpg', 'same image');
  put('Large/public/wallpaper/cover.jpg', 'same image');
  prepare(root, { quiet: true });
  assert.notEqual(realpathSync(resolve(root, 'Large/public/wallpaper/cover.jpg')), realpathSync(resolve(root, 'content/album/cover.jpg')));
  put('content/album/cover.jpg', 'updated image');
  assert.equal(read('Large/public/wallpaper/cover.jpg'), 'same image');
  assert.equal(prepare(root, { quiet: true }).changed, 0);
});

test('主题简写明确区分开发预览、构建和仅选择主题', () => {
  assert.deepEqual(normalizeCommand(['use', 'Aitai', 'dev', '--host', '127.0.0.1']), { command: 'switch', args: ['Aitai', '--dev', '--host', '127.0.0.1'] });
  assert.deepEqual(normalizeCommand(['use', 'Aitai', 'build']), { command: 'switch', args: ['Aitai'] });
  assert.deepEqual(normalizeCommand(['use', 'Aitai', 'select']), { command: 'switch', args: ['Aitai', '--no-build'] });
  assert.throws(() => normalizeCommand(['use', 'Aitai', 'unknown']), /未知主题操作/);
});

test('自动生成主题入口并保留现有命令，主题重命名后移除旧入口', (t) => {
  const { root, put, read } = fixture(t);
  put('package.json', JSON.stringify({ name: 'workspace', scripts: { dev: 'node scripts/manage-themes.mjs dev' } }));
  prepare(root, { quiet: true });
  const scripts = JSON.parse(read('package.json')).scripts;
  assert.equal(scripts.Large, "node scripts/manage-themes.mjs use 'Large'");
  assert.equal(scripts.Small, "node scripts/manage-themes.mjs use 'Small'");
  assert.equal(scripts.dev, 'node scripts/manage-themes.mjs dev');
  const config = loadConfig(root);
  config.projects.Compact = config.projects.Small;
  delete config.projects.Small;
  // Only test entry synchronization; the old components namespace stays available.
  config.projects.Compact.type = 'custom';
  put('blog.config.json', JSON.stringify(config));
  prepare(root, { quiet: true });
  assert.equal(JSON.parse(read('package.json')).scripts.Small, undefined);
});

test('主题命令冲突时在迁移前报错，不覆盖用户命令', (t) => {
  const { root, put, read } = fixture(t);
  put('package.json', JSON.stringify({ scripts: { Large: 'echo custom command' } }));
  assert.throws(() => prepare(root, { quiet: true }), /命令冲突/);
  assert.equal(JSON.parse(read('package.json')).scripts.Large, 'echo custom command');
  assert.ok(existsSync(resolve(root, 'Large/src/content/posts/hello/zh.md')));
});


test('项目下载源可由 CI 显式覆盖，不改写持久配置', t => {
  const { root, put, read, config } = fixture(t);
  const previous = process.env.BLOG_NPM_REGISTRY;
  t.after(() => { if (previous === undefined) delete process.env.BLOG_NPM_REGISTRY; else process.env.BLOG_NPM_REGISTRY = previous; });
  delete process.env.BLOG_NPM_REGISTRY;
  config.dependencies = { registry: 'https://registry.npmmirror.com' };
  put('blog.config.json', JSON.stringify(config));
  prepare(root, { quiet: true });
  assert.match(read('pnpm-workspace.yaml'), /registry: "https:\/\/registry.npmmirror.com"/);
  process.env.BLOG_NPM_REGISTRY = 'https://registry.npmjs.org/';
  prepare(root, { quiet: true });
  assert.match(read('pnpm-workspace.yaml'), /registry: "https:\/\/registry.npmjs.org\/"/);
  assert.equal(JSON.parse(read('blog.config.json')).dependencies.registry, 'https://registry.npmmirror.com');
});


test('tgz 组件包登记为文件依赖，不生成 vendor 源码或 workspace 成员', t => {
  const { root, put, read, config } = fixture(t);
  rmSync(resolve(root, 'player'), { recursive: true });
  rmSync(resolve(root, 'Large/vendor/player'), { recursive: true });
  config.discovery.roots = ['.', 'vendor'];
  config.projects.player = { path: 'vendor/player-1.0.0.tgz', type: 'package', format: 'tgz', name: 'player' };
  put('vendor/player-1.0.0.tgz', 'archive bytes');
  put('vendor/other-2.0.0.tgz', 'second archive');
  put('blog.config.json', JSON.stringify(config));
  const result = prepare(root, { quiet: true });
  assert.equal(result.config.projects['other-2.0.0'].type, 'package');
  assert.equal(result.config.projects['other-2.0.0'].format, 'tgz');
  assert.equal(JSON.parse(read('Large/package.json')).dependencies.player, 'file:../vendor/player-1.0.0.tgz');
  assert.doesNotMatch(read('pnpm-workspace.yaml'), /\.tgz/);
  assert.ok(!existsSync(resolve(root, 'Large/vendor/player')));
  assert.equal(verify(root).conflicts, 1);
});

test('交换目录不能占用 Git、工具、主题容器或通过链接写入公共内容', t => {
  const { root, put, read, config } = fixture(t);
  put('.git/HEAD', 'keep git metadata');
  for (const directory of ['.git', 'scripts', 'Blog', 'vendor']) {
    config.io = { directory };
    put('blog.config.json', JSON.stringify(config));
    assert.throws(() => prepare(root, { quiet: true }), /交换目录|io.directory/);
  }
  mkdirSync(resolve(root, 'content'), { recursive: true });
  symlinkSync('content', resolve(root, 'exchange-alias'), 'dir');
  config.io = { directory: 'exchange-alias' };
  put('blog.config.json', JSON.stringify(config));
  assert.throws(() => prepare(root, { quiet: true }), /真实单个目录/);
  assert.equal(read('.git/HEAD'), 'keep git metadata');
});

test('主题简写支持 in/out 并保持所有导入导出参数', () => {
  assert.deepEqual(normalizeCommand(['use', 'flysea', 'in', '--prepare-only']), { command: 'in', args: ['flysea', '--prepare-only'] });
  assert.deepEqual(normalizeCommand(['use', 'flysea', 'out', '--source-only', '--out', 'io-theme/flysea-copy']), { command: 'out', args: ['flysea', '--source-only', '--out', 'io-theme/flysea-copy'] });
});

test('自动发现无内容项目时标记 content 空数组，关闭已有挂载也不会删除共享文件', t => {
  const { root, put, read } = fixture(t);
  put('Landing/package.json', JSON.stringify({ name: 'landing', dependencies: { astro: '^7.0.0' } }));
  put('Landing/src/pages/index.astro', '<h1>Landing</h1>');
  prepare(root, { quiet: true });
  assert.deepEqual(loadConfig(root).projects.Landing.content, []);
  assert.equal(existsSync(resolve(root, 'Landing/src/content')), false);
  const config = loadConfig(root);
  config.projects.Small.content = [];
  put('blog.config.json', JSON.stringify(config));
  prepare(root, { quiet: true });
  assert.equal(existsSync(resolve(root, 'Small/src/content')), false);
  assert.equal(existsSync(resolve(root, 'components/Small/src/content')), false);
  assert.equal(read('content/post/hello/zh.md'), 'same article');
  assert.equal(verify(root).projects, 4);
  assert.equal(prepare(root, { quiet: true }).changed, 0);
});

test('重新发现已有共享内容链接的主题时，不将未知的内容需求误判为空', t => {
  const { root, put, read } = fixture(t);
  prepare(root, { quiet: true });
  put('Linked/package.json', JSON.stringify({ name: 'linked', dependencies: { astro: '^7.0.0' } }));
  put('Linked/src/pages/index.astro', '<h1>Uses shared content</h1>');
  symlinkSync('../../content', resolve(root, 'Linked/src/content'), 'dir');
  prepare(root, { quiet: true });
  assert.equal(loadConfig(root).projects.Linked.content, undefined);
  assert.equal(existsSync(resolve(root, 'Linked/src/content')), false);
  assert.equal(read('content/post/hello/zh.md'), 'same article');
  assert.equal(verify(root).projects, 4);
});
