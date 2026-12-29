import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import matter from 'gray-matter';
import { exportTheme } from '../export-theme.mjs';
import { readJSON, write, writeJSON } from '../workspace-files.mjs';

test('newrecipe creates localized drafts in shared content and in a standalone export', async t => {
  const root = mkdtempSync(join(tmpdir(), 'zesblog-recipe-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = name => join(root, name);
  const source = resolve(import.meta.dirname, '../..');
  cpSync(join(source, 'scripts'), file('scripts'), { recursive: true });
  symlinkSync(join(source, 'node_modules'), file('node_modules'), 'junction');
  const project = 'Blog/Zs4u';
  const { newrecipe } = readJSON(join(source, project, 'package.json')).scripts;
  const { directoryMap } = readJSON(join(source, 'blog.config.json')).shared;
  writeJSON(file('blog.config.json'), {
    activeTheme: 'Zs4u', site: { outDir: 'dist' },
    shared: { content: 'content', components: 'components', directoryMap },
    projects: { Zs4u: { type: 'theme', path: project, content: ['recipe'], tools: ['create-content.ts'] } },
  });
  writeJSON(file('package.json'), { name: 'workspace', private: true });
  writeJSON(file(project + '/package.json'), {
    name: 'zs4u', scripts: { newrecipe }, dependencies: { 'gray-matter': '4.0.3', prompts: '2.4.2' },
  });
  write(file(project + '/astro.config.mjs'), 'export default {};');
  write(file(project + '/src/content/recipes/tofu/zh.md'), '豆腐');
  writeJSON(file('pnpm-lock.yaml'), {
    importers: { [project]: { dependencies: { 'gray-matter': { version: '4.0.3' }, prompts: { version: '2.4.2' } } } },
    snapshots: { 'gray-matter@4.0.3': {}, 'prompts@2.4.2': {} },
  });
  const run = (cwd, ...args) => spawnSync(process.execPath, args, {
    cwd, encoding: 'utf8', env: { ...process.env, TMPDIR: root, PATH: '' },
  });
  const manage = (...args) => run(root, 'scripts/manage-themes.mjs', ...args);
  const ok = result => assert.equal(result.status, 0, result.stderr);
  ok(manage('record-dependencies'));
  assert.equal(readJSON(file('package.json')).scripts.newrecipe, 'node scripts/manage-themes.mjs newrecipe');
  const title = "咖喱饭 '两人份'";
  ok(manage('newrecipe', 'zs4u', title));
  assert.equal(readFileSync(file('content/recipe/tofu/zh.md'), 'utf8'), '豆腐');
  const folder = file('content/recipe/' + title);
  for (const lang of ['zh', 'en', 'ja']) {
    const { data } = matter.read(join(folder, lang + '.md'));
    assert.equal(data.title, title);
    assert.equal(data.draft, true);
    assert.match(data.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(data.minutes > 0 && data.servings > 0);
    assert.ok(data.ingredients[0].name && data.steps[0].text);
    assert.equal(data.cover, undefined);
  }
  assert.match(manage('newrecipe', 'Zs4u', '../escape').stderr, /path separators/);
  assert.ok(!existsSync(file('content/escape')));
  write(join(folder, 'zh.md'), 'edited');
  assert.match(manage('newrecipe', title).stderr, /already exists/);
  assert.equal(readFileSync(join(folder, 'zh.md'), 'utf8'), 'edited');

  const { destination } = await exportTheme(root, 'Zs4u', { sourceOnly: true });
  const script = readJSON(join(destination, 'package.json')).scripts.newrecipe;
  assert.equal(script, 'node scripts/create-content.ts newrecipe');
  assert.ok(existsSync(join(destination, 'src/content/recipe', title, 'ja.md')));
  ok(run(destination, ...script.split(' ').slice(1), '温泉卵'));
  assert.ok(existsSync(join(destination, 'src/content/recipe/温泉卵/en.md')));
  assert.ok(!existsSync(file('content/recipe/温泉卵')));
});
