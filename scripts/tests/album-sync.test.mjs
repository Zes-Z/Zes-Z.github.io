import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import matter from 'gray-matter';
import sharp from 'sharp';
import { readJSON, write, writeJSON } from '../workspace-files.mjs';

test('album sync follows files, keeps edits and drops stale records even in empty directories', async t => {
  const root = mkdtempSync(join(tmpdir(), 'zsblog-album-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repo = resolve(import.meta.dirname, '../..');
  const album = join(root, 'src/content/album');
  const index = join(album, 'mediameta.json');
  const portfolio = join(album, 'flowers/mediameta.json');
  const document = join(album, 'flowers/portfolio.md');
  writeJSON(join(root, 'package.json'), { type: 'module' });
  symlinkSync(join(repo, 'node_modules'), join(root, 'node_modules'), 'junction');
  for (const name of ['sync-album-metadata.mjs', 'create-content.ts', 'resolve-theme-paths.mjs', 'content/album.ts']) {
    cpSync(join(repo, 'scripts', name), join(root, 'scripts', name));
  }
  const sync = () => execFileSync(process.execPath, ['scripts/sync-album-metadata.mjs'], { cwd: root });

  const photo = { draft: true, title: ['Leaf', '叶', '葉'], exif: { camera: 'Manual' }, tag: ['old'] };
  writeJSON(index, { 'leaf.JPG': photo, 'old.jpg': {}, 'photos/life-01.jpg': {} });
  write(join(root, 'prompt.mjs'), "import prompts from 'prompts'; prompts.inject(['flower']);");
  execFileSync(process.execPath, ['--import', './prompt.mjs', 'scripts/create-content.ts', 'newport', 'flowers'], { cwd: root });
  const { data } = matter.read(document);
  assert.ok(!Object.hasOwn(data, 'tag'));
  write(document, matter.stringify('Flowers in bloom', { ...data, tag: ['old'] }));
  writeJSON(portfolio, { 'deleted.jpg': {}, 'new.jpg': { tag: ['old'] } });
  write(join(album, 'readme.txt'), 'Not media');
  write(join(album, 'clip.MP4'), '');
  write(join(album, 'ordinary/nested/movie.mp4'), '');
  await sharp({ create: { width: 1, height: 1, channels: 3, background: 'green' } })
    .jpeg().toFile(join(album, 'leaf.JPG'));
  cpSync(join(album, 'leaf.JPG'), join(album, 'flowers/new.jpg'));
  sync();

  const records = readJSON(index);
  assert.ok(!existsSync(join(album, 'ordinary/portfolio.md')));
  assert.ok(!existsSync(join(album, 'ordinary/nested/portfolio.md')));
  assert.deepEqual(Object.keys(readJSON(join(album, 'ordinary/nested/mediameta.json'))), ['movie.mp4']);
  assert.deepEqual(Object.keys(records).sort(), ['clip.MP4', 'leaf.JPG']);
  assert.equal(records['clip.MP4'].type, 'video');
  assert.equal(records['leaf.JPG'].draft, true);
  assert.deepEqual(records['leaf.JPG'].title, photo.title);
  assert.equal(records['leaf.JPG'].exif.camera, 'Manual');
  const photos = readJSON(portfolio);
  assert.deepEqual(Object.keys(photos), ['new.jpg']);
  const updated = matter.read(document);
  for (const item of [...Object.values(records), photos['new.jpg'], updated.data]) {
    assert.ok(!Object.hasOwn(item, 'tag'));
  }
  assert.equal(updated.data.category, 'flower');
  assert.equal(updated.content.trim(), 'Flowers in bloom');

  const modified = statSync(index).mtimeMs;
  sync();
  assert.equal(statSync(index).mtimeMs, modified);
  unlinkSync(join(album, 'clip.MP4'));
  unlinkSync(join(album, 'leaf.JPG'));
  unlinkSync(join(album, 'flowers/new.jpg'));
  sync();
  assert.deepEqual(readJSON(index), {});
  assert.deepEqual(readJSON(portfolio), {});
  assert.equal(readFileSync(join(album, 'readme.txt'), 'utf8'), 'Not media');
});
