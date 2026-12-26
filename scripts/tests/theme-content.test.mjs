import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { prepare } from '../manage-themes.mjs';
import { writeJSON } from '../workspace-files.mjs';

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
