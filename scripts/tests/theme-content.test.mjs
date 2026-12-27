import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { prepare, verify } from '../manage-themes.mjs';
import { parse } from 'yaml';
import { write, writeJSON } from '../workspace-files.mjs';

test('a theme without an album skips media migration even when the active theme uses one', t => {
  const root = mkdtempSync(join(tmpdir(), 'zesblog-content-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = name => join(root, name);
  writeJSON(file('blog.config.json'), {
    activeTheme: 'Gallery',
    site: { outDir: 'dist' },
    shared: { content: 'content', components: 'components' },
    projects: {
      Gallery: { type: 'theme', path: 'Blog/Gallery', content: ['album'] },
      kuma: { type: 'theme', path: 'Blog/kuma', content: ['academic', 'avatar', 'project'] },
    },
  });
  for (const name of ['Gallery', 'kuma']) writeJSON(file(`Blog/${name}/package.json`), { name });
  const legacy = file('content/album/photometa.json');
  const migrated = file('content/album/mediameta.json');
  writeJSON(legacy, { 'photo.jpg': { title: 'Daylight' } });

  prepare(root, { quiet: true, contentTheme: 'kuma' });
  assert.ok(existsSync(legacy));
  assert.ok(!existsSync(migrated));

  prepare(root, { quiet: true, contentTheme: 'Gallery' });
  assert.ok(!existsSync(legacy));
  assert.ok(existsSync(migrated));
});

test('shared components return to the remaining theme when the active theme disappears', t => {
  const root = mkdtempSync(join(tmpdir(), 'zesblog-share-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = name => join(root, name);
  const projects = {};
  for (const id of ['A', 'B']) {
    const path = 'Blog/' + id;
    projects[id] = { path, type: 'theme', components: 'src/ui' };
    writeJSON(file(path + '/package.json'), { name: id });
    write(file(path + '/src/ui/Label.ts'), "export { value } from '../data';");
    write(file(path + '/src/data.ts'), `export const value = '${id}';`);
    write(file(path + '/src/page.ts'), "import { value } from './ui/Label';");
  }
  writeJSON(file('blog.config.json'), {
    activeTheme: 'B', projects, site: { outDir: 'dist' },
    shared: { content: 'content', components: 'components' },
  });
  write(file('pnpm-lock.yaml'), 'importers:\n  .: {}\n  Blog/A: {}\n  Blog/B: {}\n');
  prepare(root, { quiet: true });
  assert.match(readFileSync(file('components/Label.ts'), 'utf8'), /@theme\/data/);
  assert.match(readFileSync(file('Blog/A/src/page.ts'), 'utf8'), /@components\/Label/);
  assert.ok(!existsSync(file('Blog/A/src/ui/Label.ts')));
  rmSync(file('Blog/B'), { recursive: true });
  const { config } = prepare(root, { quiet: true });
  assert.equal(config.activeTheme, 'A');
  assert.deepEqual(Object.keys(parse(readFileSync(file('pnpm-lock.yaml'), 'utf8')).importers), ['.', 'Blog/A']);
  assert.deepEqual(config.projects.A.componentMap, {});
  assert.ok(existsSync(file('Blog/A/src/ui/Label.ts')));
  assert.ok(!existsSync(file('components/Label.ts')));
  assert.equal(prepare(root, { quiet: true }).changed, 0);
  assert.equal(verify(root).projects, 1);
});
