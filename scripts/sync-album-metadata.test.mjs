import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, existsSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import matter from 'gray-matter';

test('作品集同步只维护 portfolio.md/json，保留介绍且不重建语言副本', t => {
  const root = mkdtempSync(join(tmpdir(), 'zesblog-portfolio-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const folder = join(root, 'src/content/album/trip');
  mkdirSync(folder, { recursive: true });
  mkdirSync(join(root, 'scripts'));
  writeFileSync(join(root, 'package.json'), '{"type":"module"}');
  symlinkSync(fileURLToPath(new URL('../node_modules', import.meta.url)), join(root, 'node_modules'), 'dir');
  for (const name of ['sync-album-metadata.mjs', 'resolve-theme-paths.mjs']) {
    copyFileSync(new URL(name, import.meta.url), join(root, 'scripts', name));
  }
  writeFileSync(join(folder, 'cover.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=', 'base64'));
  writeFileSync(join(folder, 'portfolio.md'), '---\ntitle: {zh: 旅行, en: Trip, ja: 旅}\ncategory: travel\nheroImage: missing.jpg\ndraft: true\n---\n\nCollection introduction.\n\n[\n  "cover.png": {"photographer": "old"}\n]\n');
  writeFileSync(join(folder, 'portfolio.json'), JSON.stringify({ 'cover.png': { title: ['Cover', '封面', 'カバー'], photographer: 'zes' } }));
  const run = () => {
    const result = spawnSync(process.execPath, ['scripts/sync-album-metadata.mjs'], { cwd: root, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    for (const lang of ['zh', 'en', 'ja']) assert.equal(existsSync(join(folder, lang + '.md')), false);
  };
  run();
  const doc = readFileSync(join(folder, 'portfolio.md'), 'utf8');
  const parsed = matter(doc);
  assert.deepEqual(parsed.data.title, { zh: '旅行', en: 'Trip', ja: '旅' });
  assert.equal(parsed.data.draft, true);
  assert.equal(parsed.data.heroImage, 'cover.png');
  assert.equal(parsed.content.trim(), 'Collection introduction.');
  const photos = JSON.parse(readFileSync(join(folder, 'portfolio.json'), 'utf8'));
  assert.equal(photos['cover.png'].photographer, 'zes');
  run();
  assert.equal(readFileSync(join(folder, 'portfolio.md'), 'utf8'), doc);
});
