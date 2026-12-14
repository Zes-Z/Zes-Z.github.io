import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { importTheme } from '../import-theme.mjs';
import { prepare, verify } from '../manage-themes.mjs';
import { readJSON, write, writeJSON } from '../workspace-files.mjs';

const aboutTitles = { zh: '关于在时', en: 'About Zes', ja: '在時について' };
const aboutTemplate = lang => `---\ntitle: "${aboutTitles[lang]}"\n---\n`;

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'zesblog-about-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = name => join(root, name);
  const read = name => readFileSync(file(name), 'utf8');
  writeJSON(file('package.json'), { name: 'test', private: true });
  writeJSON(file('blog.config.json'), {
    site: { url: 'https://example.org', base: '/', outDir: 'dist' },
    shared: { content: 'content', components: 'components' },
    projects: {},
  });
  for (const lang of ['zh', 'en', 'ja']) {
    write(file(`content/about/${lang}.md`), aboutTemplate(lang));
  }
  prepare(root, { quiet: true });
  function addTheme(name) {
    const theme = path => file(`io-theme/${name}/${path}`);
    writeJSON(theme('package.json'), { name, dependencies: { astro: '^5.0.0' } });
    write(theme('src/pages/index.astro'), '<a href="https://example.org/about">About</a>');
    return theme;
  }
  return { root, file, read, addTheme };
}

test('internal About fills only untouched languages, keeps the route and archives conflicts', async t => {
  const { root, read, file, addTheme } = fixture(t);
  const theme = addTheme('Internal');
  const zh = '---\ntitle: 个人介绍\n---\n\n正文\n';
  const en = '---\ntitle: My own title\n---\n';
  write(file('content/about/en.md'), en);
  write(theme('src/content/about/zh.md'), zh);
  write(theme('src/content/about/en.md'), 'Different content');
  write(theme('src/content.config.ts'), "export const base = './src/content/about';");
  write(theme('src/pages/about.astro'), "---\nimport { Content } from '../content/about/zh.md';\n---\n<Content />");
  await importTheme(root, 'Internal', { prepareOnly: true });

  assert.equal(read('content/about/zh.md'), zh);
  assert.equal(readFileSync(theme('src/content/about/zh.md'), 'utf8'), zh);
  assert.equal(read('content/about/en.md'), en);
  assert.equal(read('content/about/ja.md'), aboutTemplate('ja'));
  assert.equal(read('.theme-workspace/conflicts/Internal/content/about/en.md'), 'Different content');
  assert.deepEqual(readJSON(file('blog.config.json')).projects.Internal.content, ['about']);
  assert.match(read('Blog/Internal/src/content.config.ts'), /contentDirectory\("about"\)/);
  assert.match(read('Blog/Internal/src/pages/about.astro'), /@content\/about\/zh\.md/);
  assert.equal(prepare(root, { quiet: true }).changed, 0);
  assert.equal(verify(root).conflicts, 1);
});

test('an external link adds no dependency, and the registration survives a failed prepare', async t => {
  const { root, file, read, addTheme } = fixture(t);
  addTheme('External');
  await importTheme(root, 'External', { prepareOnly: true });
  const dependencies = () => readJSON(file('blog.config.json')).projects.External.content;
  assert.deepEqual(dependencies(), []);
  assert.equal(read('Blog/External/src/pages/index.astro'), read('io-theme/External/src/pages/index.astro'));
  assert.ok(!existsSync(file('Blog/External/src/pages/about.astro')));
  write(file('Blog/External/src/content/about/ja.md'), '---\ntitle: 自己紹介\n---\n\n本文');
  write(file('Blog/External/tsconfig.json'), '{ invalid');
  assert.throws(() => prepare(root, { quiet: true }), /tsconfig/);
  writeJSON(file('Blog/External/tsconfig.json'), {});
  prepare(root, { quiet: true });
  assert.deepEqual(dependencies(), ['about']);
  assert.match(read('content/about/ja.md'), /本文/);
});

test('failed import restores the exact template and leaves the source intact', async t => {
  const { root, file, read, addTheme } = fixture(t);
  const theme = addTheme('Broken');
  const original = read('content/about/zh.md');
  write(theme('src/content/about/zh.md'), 'An introduction');
  write(theme('tsconfig.json'), '{ invalid');
  await assert.rejects(importTheme(root, 'Broken', { prepareOnly: true }), /tsconfig/);
  assert.equal(read('content/about/zh.md'), original);
  assert.equal(readFileSync(theme('src/content/about/zh.md'), 'utf8'), 'An introduction');
  assert.ok(!existsSync(file('Blog/Broken')));
});
