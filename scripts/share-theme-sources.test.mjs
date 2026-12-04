import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { shareThemeSources, rewriteThemeSource } from './share-theme-sources.mjs';
import { prepare, loadConfig, normalizeCommand } from './manage-themes.mjs';
import { normalizeContentGlob } from './content/normalize-content-glob.ts';

function fixture(t) {
  const root = mkdtempSync(resolve(tmpdir(), 'zesblog-component-union-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (name, text) => { const path = resolve(root, name); mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); };
  const read = name => readFileSync(resolve(root, name), 'utf8');
  const config = {
    activeTheme: 'One', site: { url: 'https://example.com', base: '/', port: 4327, outDir: 'dist' },
    io: { directory: 'io-theme' }, shared: { content: 'content', components: 'components', directoryMap: {} },
    projects: { One: { type: 'theme', path: 'Blog/One' }, Two: { type: 'theme', path: 'Blog/Two' } },
  };
  put('blog.config.json', JSON.stringify(config));
  put('package.json', JSON.stringify({ type: 'module', scripts: { 'prepare:themes': 'node scripts/manage-themes.mjs prepare' } }));
  for (const name of ['One', 'Two']) {
    put('Blog/' + name + '/package.json', JSON.stringify({ name: name.toLowerCase(), dependencies: { astro: '7.4.14' } }));
    put('Blog/' + name + '/astro.config.mjs', 'export default {};\n');
  }
  return { root, config, put, read };
}

test('公共组件是源码并集：相同实现可跨文件名复用，同名不同实现各自保留', t => {
  const { root, config, put, read } = fixture(t);
  put('Blog/One/src/components/Shared.astro', '<p>same component</p>');
  put('Blog/Two/src/components/Nested/Equivalent.astro', '<p>same component</p>');
  put('Blog/One/src/components/Hero.astro', '<h1>one</h1>');
  put('Blog/Two/src/components/Hero.astro', '<h1>two</h1>');
  const records = [];
  shareThemeSources(root, config, 'One', event => records.push(event));
  shareThemeSources(root, config, 'Two', event => records.push(event));
  const sharedRecord = records.find(event => event.project === 'Two' && event.logical === 'Nested/Equivalent.astro');
  assert.equal(sharedRecord.action, 'component-reused');
  assert.equal(sharedRecord.originalSource, 'Blog/Two/src/components/Nested/Equivalent.astro');
  assert.equal(sharedRecord.target, 'components/Shared.astro');
  const one = config.projects.One.componentMap, two = config.projects.Two.componentMap;
  assert.equal(one['Shared.astro'], two['Nested/Equivalent.astro']);
  assert.notEqual(one['Hero.astro'], two['Hero.astro']);
  assert.equal(read('components/' + one['Hero.astro']), '<h1>one</h1>');
  assert.equal(read('components/' + two['Hero.astro']), '<h1>two</h1>');
  assert.equal(readdirSync(resolve(root, 'components')).length, 3);
  for (const id of ['One', 'Two']) {
    assert.equal(existsSync(resolve(root, 'Blog', id, 'src/components')), false);
    assert.equal(existsSync(resolve(root, 'components', id)), false);
  }
  const aliases = JSON.parse(read('Blog/Two/tsconfig.json')).compilerOptions.paths;
  assert.deepEqual(aliases['@components/Nested/Equivalent.astro'], ['../../components/Shared.astro']);
});

test('带前导空行的 Astro 文件也迁移依赖，公共组件通过主题别名保留上下文', t => {
  const { root, config, put, read } = fixture(t);
  put('Blog/One/src/components/Header.astro', '\n---\nimport { title } from "../utils/site";\nimport Child from "./Child.astro";\n---\n<Child>{title}</Child>');
  put('Blog/One/src/components/Child.astro', '<p>child</p>');
  put('components/Extra.astro', '---\nimport Nested from \"@components/ExtraNested.astro\";\n---\n<Nested />');
  put('components/ExtraNested.astro', '<p>nested</p>');
  put('Blog/One/src/layouts/Base.astro', '\n---\nimport Header from "../components/Header.astro";\nimport Extra from "@components/Extra.astro";\n---\n<Header /><Extra />');
  shareThemeSources(root, config, 'One');
  assert.match(read('components/Header.astro'), /from "@theme\/utils\/site"/);
  assert.match(read('components/Header.astro'), /from "@components\/Child.astro"/);
  assert.match(read('Blog/One/src/layouts/Base.astro'), /from "@components\/Header.astro"/);
  assert.equal(config.projects.One.componentMap['Extra.astro'], 'Extra.astro');
  assert.equal(config.projects.One.componentMap['ExtraNested.astro'], 'ExtraNested.astro');
});

test('原生集合 base 使用真实目录，Vite glob 保留静态字面量，模板目录分隔符不丢失', () => {
  const options = { root: '/workspace', themeRoot: '/workspace/Blog/One', componentRoot: '/workspace/Blog/One/src/components', from: '/workspace/Blog/One/src/pages/index.astro' };
  const source = '\n---\nconst loader = glob({ base: "./src/content/post" });\nconst images = import.meta.glob("../content/album/**/*.{jpg,png}");\nconst key = `../content/album/${album}/${photo}`;\n---\n';
  const output = rewriteThemeSource(source, options);
  assert.match(output, /base: contentDirectory\("post"\)/);
  assert.match(output, /normalizeSharedContentGlob\(import.meta.glob\("@content\/album\/\*\*\/\*\.\{jpg,png\}"\)\)/);
  assert.match(output, /`@content\/album\/\$\{album\}\/\$\{photo\}`/);
  assert.equal(rewriteThemeSource(output, options), output);
});

test('Node 开发工具的内容路径与帮助函数使用文件系统路径，避免浏览器别名进入 Node', () => {
  const output = rewriteThemeSource('import { readFileSync } from "node:fs";\nconst path = resolve(root, "src/content/post/a.md");\nconst url = new URL("../src/content/post/a.md", import.meta.url);', {
    root: '/workspace', themeRoot: '/workspace/Blog/One', componentRoot: '/workspace/Blog/One/src/components',
    from: '/workspace/Blog/One/scripts/read.mjs', to: '/workspace/scripts/themes/One/scripts/read.mjs', cli: true,
  });
  assert.match(output, /from "\.\.\/\.\.\/\.\.\/content\/content-location.mjs"/);
  assert.match(output, /contentDirectory\("post\/a.md"\)/);
  assert.match(output, /new URL\("\.\.\/\.\.\/\.\.\/\.\.\/content\/post\/a.md"/);
  assert.doesNotMatch(output, /@(content|tools)\//);
});

test('资源 glob 的 Astro 5/7 路径统一为内容别名，索引和值保持一致', () => {
  globalThis.__BLOG_CONTENT_RELATIVE__ = '../../content';
  globalThis.__BLOG_CONTENT_ABSOLUTE__ = '/workspace/content';
  try {
    for (const prefix of ['@content', '../../content', '/../../content', '/workspace/content', '/@fs/workspace/content', '/src/content']) {
      const image = { src: '/image.webp' };
      const result = normalizeContentGlob({ [prefix + '/album/书/封面.jpg']: image, './other.png': 'other' });
      assert.equal(result['@content/album/书/封面.jpg'], image);
      assert.equal(result['./other.png'], 'other');
      assert.equal(Object.keys(result).length, 2);
    }
  } finally {
    delete globalThis.__BLOG_CONTENT_RELATIVE__;
    delete globalThis.__BLOG_CONTENT_ABSOLUTE__;
  }
});

test('prepare 保留固定操作入口且不导入交换区新主题，旧 export 操作被明确拒绝', t => {
  const { root, config, put, read } = fixture(t);
  put('Blog/One/src/content/post/a.md', 'canonical');
  put('Blog/One/src/components/Title.astro', '<p>title</p>');
  put('Blog/Two/src/pages/index.astro', '<p>two</p>');
  put('io-theme/NewTheme/package.json', JSON.stringify({ dependencies: { astro: '7.4.14' } }));
  put('io-theme/NewTheme/src/content/post/input.md', 'keep original');
  const first = prepare(root, { quiet: true });
  assert.equal(first.config.projects.NewTheme, undefined);
  assert.equal(existsSync(resolve(root, 'Blog/NewTheme')), false);
  assert.equal(read('io-theme/NewTheme/src/content/post/input.md'), 'keep original');
  const commands = JSON.parse(read('package.json')).scripts;
  assert.equal(commands.NewTheme, undefined);
  for (const action of ['in', 'out']) assert.equal(commands[action], `node scripts/manage-themes.mjs ${action}`);
  for (const old of ['import:theme', 'export:theme']) assert.equal(commands[old], undefined);
  assert.equal(prepare(root, { quiet: true }).changed, 0);
  for (const id of ['One', 'Two']) for (const object of ['content', 'components']) assert.equal(existsSync(resolve(root, 'Blog', id, 'src', object)), false);
  assert.deepEqual(normalizeCommand(['in', 'One']), { command: 'in', args: ['One'] });
  assert.deepEqual(normalizeCommand(['out', 'One']), { command: 'out', args: ['One'] });
  assert.throws(() => normalizeCommand(['use', 'One', 'export']), /pnpm <操作>/);
  const invalid = loadConfig(root);
  invalid.projects.One.componentMap['../../outside'] = 'Title.astro';
  put('blog.config.json', JSON.stringify(invalid));
  assert.throws(() => loadConfig(root), /边界/);
});


test('迁移组件保留 CSS 选择器、小数和日期分隔符，只改写真正的相对路径', () => {
  const source = `import Header from './Header.astro';
const selector = document.querySelector('.hero .card');
const date = value.replaceAll('-', '.');
const decimal = '.5';`;
  const result = rewriteThemeSource(source, { root: '/workspace', themeRoot: '/workspace/Blog/One', componentRoot: '/workspace/Blog/One/src/components', from: '/workspace/Blog/One/src/components/Home.ts', component: true });
  assert.match(result, /from "@components\/Header.astro"/);
  assert.match(result, /querySelector\('\.hero \.card'\)/);
  assert.match(result, /replaceAll\('-', '\.'\)/);
  assert.match(result, /const decimal = '\.5'/);
});
