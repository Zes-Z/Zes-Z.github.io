import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { zestLoader, astroPostLoader, relativeContentPath, normalizePostData } from './content/load-content.ts';
import { describeProjectPath, describePostPath, resolvePostLink, postSourcePath, remarkPostLinks } from './content/resolve-content-paths.ts';

test('公共加载器兼容 index.md、日期和标签，并保留多语子文档与欢迎页标识', async t => {
  const root = mkdtempSync(resolve(tmpdir(), 'zesblog-content-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (path, body) => { const file = resolve(root, path); mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, body); };
  put('content/post/note/index.md', '---\ntitle: A note\ndate: 2026-01-01\ntags: [shared]\ncover: ./cover.svg\nlabel: Notes\nexcerpt: Legacy summary\n---\nBody');
  put('content/post/book/chapter/zh.md', '# Chapter body');
  put('content/welcome-site/zh.md', '---\ntitle: Welcome\n---\nHello');
  const entries = new Map();
  const context = {
    config: { root: pathToFileURL(root + '/') },
    store: { keys: () => entries.keys(), set: entry => entries.set(entry.id, entry), delete: id => entries.delete(id) },
    parseData: async ({ data }) => data,
    generateDigest: value => String(value.length)
  };
  await zestLoader({ base: './content/post' }).load(context);
  const note = entries.get('zh/note');
  assert.equal(note.data.pubDate.toISOString().slice(0, 10), '2026-01-01');
  assert.deepEqual(note.data.tag, ['shared']);
  assert.equal(note.data.postImage, './cover.svg');
  assert.equal(note.data.description, 'Legacy summary');
  assert.equal(note.data.category, 'Notes');
  assert.equal(entries.get('zh/book/chapter').data.isSubpage, true);
  assert.equal(entries.get('zh/book/chapter').data.title, 'chapter');
  entries.clear();
  await zestLoader({ base: './content/welcome-site' }).load(context);
  assert.ok(entries.has('zh'));
});

test('共享目录监听识别逻辑路径与真实路径，并排除其他内容集合的事件', () => {
  const logical = '/workspace/Blog/theme/src/content/post';
  const canonical = '/workspace/content/post';
  assert.equal(relativeContentPath(logical, canonical, logical + '/note/zh.md'), 'note/zh.md');
  assert.equal(relativeContentPath(logical, canonical, canonical + '/note/zh.md'), 'note/zh.md');
  assert.equal(relativeContentPath(logical, canonical, '/workspace/content/welcome-site/zh.md'), undefined);
  assert.equal(relativeContentPath(logical, canonical, '/workspace/README.md'), undefined);
});


test('任意章节深度共用稳定标识，普通文件和 index.md 也正确区分子文章', () => {
  assert.deepEqual(describePostPath('book/chapter/section/zh.md'), { id: 'zh/book/chapter/section', language: 'zh', slug: 'book/chapter/section', isSubpage: true });
  assert.equal(describePostPath('book/chapter/index.md').id, 'zh/book/chapter');
  assert.equal(describePostPath('book/chapter.md').id, 'zh/book/chapter');
  assert.equal(describePostPath('note.md').isSubpage, false);
  assert.equal(describePostPath('en.md').id, 'en');
});

test('共享解析器处理子级、父级、语言、编码、查询与锚点，拒绝外部链接及越界', () => {
  const child = resolvePostLink('book/zh.md', './chapter/%7Blang%7D.md?view=1#heading', 'zh');
  assert.equal(child.id, 'zh/book/chapter');
  assert.equal(child.suffix, '?view=1#heading');
  assert.equal(resolvePostLink('book/chapter/zh.md', '../en.md').id, 'en/book');
  assert.equal(resolvePostLink('book/chapter/zh.md', '../section/index.md').id, 'zh/book/section');
  assert.equal(resolvePostLink('flat.md', './other.md').id, 'zh/other');
  assert.equal(resolvePostLink('book/zh.md', '../notes/intro.md').id, 'zh/notes/intro');
  for (const link of ['../../outside/zh.md', 'https://example.com/zh.md', '/root/zh.md', '//example.com/zh.md', '#heading', 'image.jpg', '%2froot/zh.md']) {
    assert.equal(resolvePostLink('book/zh.md', link), undefined, link);
  }
  assert.equal(postSourcePath('../../content/post/book/chapter/zh.md'), 'book/chapter/zh.md');
});

test('Astro 原生渲染适配器递归读取并补齐章节标题，保留主题自己的 schema', async t => {
  const root = mkdtempSync(resolve(tmpdir(), 'zesblog-native-content-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(resolve(root, 'content/post'), { recursive: true });
  let record;
  const glob = options => ({ name: 'native', async load(context) {
    assert.equal(options.pattern, '**/*.md');
    const entry = 'book/chapter/deep/zh.md';
    assert.equal(options.generateId({ entry }), 'zh/book/chapter/deep');
    record = await context.parseData({ id: options.generateId({ entry }), data: { tags: ['native'], date: '2026-01-01' }, filePath: resolve(root, 'content/post', entry) });
  }});
  await astroPostLoader(glob, { base: './content/post' }).load({ config: { root: pathToFileURL(root + '/') }, parseData: async record => record });
  assert.equal(record.data.title, 'deep');
  assert.equal(record.data.isSubpage, true);
  assert.deepEqual(record.data.tag, ['native']);
  assert.equal(record.data.pubDate.getUTCFullYear(), 2026);
});

test('原生 Markdown 的章节与引用式链接使用同一解析器，并遵守部署前缀', () => {
  const links = [
    { type: 'link', url: './chapter/{lang}.md#section' },
    { type: 'definition', url: '../other/index.md?q=1' },
    { type: 'link', url: 'https://example.com/a.md' },
    { type: 'image', url: './picture.jpg' },
  ];
  remarkPostLinks({ href: id => `/post/${id}/`, base: '/blog/' })({ children: links }, { history: ['/workspace/content/post/book/zh.md'] });
  assert.equal(links[0].url, '/blog/post/zh/book/chapter/#section');
  assert.equal(links[1].url, '/blog/post/zh/other/?q=1');
  assert.equal(links[2].url, 'https://example.com/a.md');
  assert.equal(links[3].url, './picture.jpg');
});


test('项目目录归一为 slug/语言，兼容同名 Markdown 与 index.md', () => {
  assert.equal(describeProjectPath('aitai/ja.md').id, 'aitai/ja');
  assert.equal(describeProjectPath('slow-tools/slow-tools.md').id, 'slow-tools/zh');
  assert.equal(describeProjectPath('paper/index.md').id, 'paper/zh');
});


test('文章新字段优先，date/image/pined 统一转换为主题读取值', async () => {
  const source = { date: '2026-04-11', pubDate: '2000-01-01', image: './海浪海鸥.jpg', postImage: './old.jpg', pined: 2, homepined: false, pinedOrder: 3, description: null, tag: ['links'] };
  const data = await normalizePostData(source, '');
  assert.equal(data.pubDate.toISOString().slice(0, 10), '2026-04-11');
  assert.equal(data.date, data.pubDate);
  assert.equal(data.postImage, './海浪海鸥.jpg');
  assert.equal(data.image, data.postImage);
  assert.equal(data.homepined, true);
  assert.equal(data.pinedOrder, 2);
  assert.equal(data.pined, 2);
  assert.equal(data.description, undefined);
  assert.equal(source.homepined, false);
});

test('空 image 和 pined: 0 明确关闭旧封面与置顶，非法顺序报错', async () => {
  const data = await normalizePostData({ date: '2026-04-11', image: null, postImage: './old.jpg', cover: './other.jpg', pined: 0, homepined: true, pinedOrder: 2 }, '');
  assert.equal(data.image, undefined);
  assert.equal(data.postImage, undefined);
  assert.equal(data.homepined, false);
  assert.equal(data.pinedOrder, 0);
  for (const pined of [-1, 4, 1.5, '2', null]) {
    await assert.rejects(normalizePostData({ pined }, ''), /integer from 0 to 3/);
  }
});

test('旧文章的置顶开关与零序号转换为第一位置，未置顶保持零', async () => {
  assert.equal((await normalizePostData({ homepined: true, pinedOrder: 0 }, '')).pined, 1);
  assert.equal((await normalizePostData({ homepined: true, pinedOrder: 3 }, '')).pined, 3);
  assert.equal((await normalizePostData({ homepined: false, pinedOrder: 2 }, '')).pined, 0);
});
