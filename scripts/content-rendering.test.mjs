import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { albumMetadataGroups, createAlbumReader } from './content/album.ts';
import { createMarkdownRenderer } from './content/markdown.ts';

// Only workspace aliases and CSS need adaptation in Node; package resolution stays native.
async function markdownFor(theme) {
  const url = new URL(`../Blog/${theme}/src/utils/markdown.ts`, import.meta.url).href;
  const hook = registerHooks({
    resolve(specifier, context, next) {
      if (context.parentURL === url) {
        if (specifier.endsWith('.css')) return { url: 'data:text/javascript,', shortCircuit: true };
        if (specifier === '@tools/content/markdown.ts') return next(new URL('./content/markdown.ts', import.meta.url).href, context);
      }
      return next(specifier, context);
    },
  });
  try { return await import(url); } finally { hook.deregister(); }
}

test('共享 Markdown 模块直接在 Node 中加载，不要求根目录安装主题依赖', () => {
  assert.equal(typeof createMarkdownRenderer, 'function');
});

for (const theme of ['Zes4U', 'Aitai']) {
  test(`${theme} 的共享 Markdown 保留目录、媒体、指令与代码块行为`, async t => {
    const { renderMarkdown, markdownToText } = await markdownFor(theme);

    await t.test('目录使用最终标题 ID 和数学 HTML，并去掉标题内的链接', async () => {
      const { html, headings } = await renderMarkdown('## [求 $V_{oc}$](https://example.com)\n\n## Same\n\n### Same\n\n##### Excluded');
      assert.deepEqual(headings.map(heading => heading.depth), [2, 2, 3]);
      assert.equal(new Set(headings.map(heading => heading.slug)).size, 3);
      for (const heading of headings) assert.ok(html.includes(`id="${heading.slug}"`));
      assert.match(headings[0].html, /class="katex"/);
      assert.doesNotMatch(headings[0].html, /<a\b/);
    });

    await t.test('相对链接和图片适配部署路径，保留原图与外部链接', async () => {
      const { html } = await renderMarkdown('![Cover](./cover.png)\n\n[Child](./chapter/zh.md) [External](https://example.com) [Root](/root)', {
        resolveImage: async url => {
          assert.equal(url, './cover.png');
          return { src: '/blog/cover.avif', original: '/blog/cover.png', openLabel: 'Open', width: 320, height: 240 };
        },
        resolveLink: url => {
          assert.equal(url, './chapter/zh.md');
          return '/blog/zh/posts/chapter';
        },
      });
      assert.match(html, /src="\/blog\/cover.avif"/);
      assert.match(html, /data-post-original="\/blog\/cover.png"/);
      assert.match(html, /aria-label="Open: Cover"/);
      assert.match(html, /width="320" height="240"/);
      for (const href of ['/blog/zh/posts/chapter', 'https://example.com', '/root']) assert.ok(html.includes(`href="${href}"`));
    });

    await t.test('指令区分显式标题，代码保留文件名、高亮和复制按钮', async () => {
      const { html } = await renderMarkdown(':::note[Named]\nBody\n:::\n\n:::tip\nFirst paragraph\n:::\n\n> [!TIP]\n> Alert\n\n```ts title="sample.ts"\nconst value = 1;\n```\n\n```\nplain\n```');
      assert.equal((html.match(/class="directive-title"/g) ?? []).length, 1);
      assert.match(html, /directive-note/);
      assert.match(html, /directive-tip/);
      assert.match(html, /First paragraph/);
      assert.match(html, /markdown-alert-tip/);
      assert.match(html, /code-block-filename">sample.ts/);
      assert.match(html, /shiki/);
      assert.equal((html.match(/data-copy-code/g) ?? []).length, 2);
      assert.match(html, /code-block-copy--float/);
      assert.equal(markdownToText('# Title\n\n[Link](./file.md) **Bold** `code`\n\n```js\nhidden\n```'), 'Title Link Bold code');
    });

    await t.test('原始 HTML 与作品集视频分别解析播放源和封面', async () => {
      const { html } = await renderMarkdown('<img src="clip.mp4" alt="Clip">\n<video src="movie.mp4" poster="cover.jpg"></video>\n<img src="https://example.com/image.jpg">', {
        resolveMedia: url => ({ src: `/blog/${url}`, kind: url.endsWith('.mp4') ? 'video' : 'photo' }),
      });
      assert.match(html, /<video[^>]+src="\/blog\/clip.mp4"[^>]+controls[^>]+aria-label="Clip"/);
      assert.match(html, /src="\/blog\/movie.mp4" poster="\/blog\/cover.jpg"/);
      assert.match(html, /src="https:\/\/example.com\/image.jpg"/);
    });
  });
}

test('相册共用语言字段约定，保留原始元数据、尺寸、EXIF 和部署路径', () => {
  const record = { title: ['English', '中文', '日本語'], text: ['正文', 'Body', '本文'], exif: { iso: 100, camera: ' Camera ' }, related: ['post', 1] };
  const files = { '@content/album/photo-video.json': { 'cover.JPG': record } };
  const before = structuredClone(files);
  const album = createAlbumReader({ assets: { '@content/album/cover.JPG': '/cover.jpg' }, images: { '@content/album/cover.JPG': { width: 320, height: 240 } }, href: path => '/blog' + path });
  for (const [lang, title, text] of [['zh', '中文', '正文'], ['en', 'English', 'Body'], ['ja', '日本語', '本文']]) {
    const [entry] = album.entries(lang, albumMetadataGroups(files), () => '');
    assert.equal(entry.title, title);
    assert.equal(entry.text, text);
    assert.equal(entry.src, '/blog/cover.jpg');
    assert.equal(entry.width, 320);
    assert.equal(entry.height, 240);
    assert.equal(entry.exif.iso, '100');
    assert.equal(entry.exif.camera, 'Camera');
    assert.deepEqual(entry.related, ['post']);
  }
  assert.deepEqual(files, before);
});

test('相册忽略未添加的媒体、隐藏草稿，并补齐未登记的照片和视频', () => {
  const files = { '@content/album/trip/portfolio.json': [{ 'a.jpg': { description: ['English', '中文', '日本語'] }, 'hidden.jpg': { draft: true }, 'missing.jpg': {} }] };
  const assets = Object.fromEntries(['trip/a.jpg', 'trip/hidden.jpg', 'trip/new.jpg', 'trip/clip.mp4'].map(file => ['@content/album/' + file, '/' + file]));
  const album = createAlbumReader({ assets, images: {}, href: path => path });
  const entries = album.entries('zh', albumMetadataGroups(files), folder => folder === 'trip' ? '旅行' : '');
  assert.deepEqual(entries.map(entry => entry.file), ['trip/a.jpg', 'trip/new.jpg', 'trip/clip.mp4']);
  assert.equal(entries[0].text, '中文');
  assert.equal(entries[1].category, '旅行');
  assert.equal(entries[2].kind, 'video');
  assert.throws(() => album.getAssetUrl('missing.jpg'), /Asset not found/);
});
