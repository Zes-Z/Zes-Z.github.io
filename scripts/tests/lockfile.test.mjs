import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { parse, parseAllDocuments, stringify } from 'yaml';
import { exportTheme, standaloneLockfile } from '../export-theme.mjs';
import { mergeThemeLockfile } from '../import-theme.mjs';
import { write, writeJSON } from '../workspace-files.mjs';

test('local archives round-trip through a multi-document pnpm lockfile', async t => {
  const root = mkdtempSync(join(tmpdir(), 'zesblog-lock-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = name => join(root, name);
  const read = name => readFileSync(path(name), 'utf8');
  const documents = source => parseAllDocuments(source).map(doc => doc.toJS());
  const project = 'Blog/Example';
  const manifest = { name: 'example', dependencies: { widget: 'file:../../archives/widget.tgz' } };
  writeJSON(path('blog.config.json'), {
    site: { outDir: 'dist' }, shared: { content: 'content', components: 'components' },
    projects: { Example: { type: 'theme', path: project, content: [] } },
  });
  writeJSON(path('package.json'), { name: 'workspace', private: true });
  writeJSON(path(project + '/package.json'), manifest);
  write(path(project + '/astro.config.mjs'), 'export default {};');
  write(path('scripts/workspace-cache.mjs'), '');
  write(path('archives/widget.tgz'), 'fixture');

  const bootstrap = { importers: { '.': { packageManagerDependencies: { pnpm: { version: '12.11.2' } } } } };
  const lock = {
    lockfileVersion: '9.0',
    importers: { '.': {}, [project]: { dependencies: { widget: { specifier: manifest.dependencies.widget, version: 'file:archives/widget.tgz(peer@1.0.0)' } } } },
    packages: { 'widget@file:archives/widget.tgz': { resolution: { tarball: 'file:archives/widget.tgz' } }, 'unused@1.0.0': {} },
    snapshots: { 'widget@file:archives/widget.tgz(peer@1.0.0)': { optionalDependencies: { helper: '1.0.0' } }, 'helper@1.0.0': {}, 'unused@1.0.0': {} },
  };
  const source = '---\n' + stringify(bootstrap) + '---\n' + stringify(lock);
  write(path('pnpm-lock.yaml'), source);
  await exportTheme(root, 'Example', { sourceOnly: true });
  const exported = read('io-theme/Example/pnpm-lock.yaml');
  const [manager, theme] = documents(exported);
  assert.deepEqual(manager, bootstrap);
  assert.equal(theme.importers['.'].dependencies.widget.version, 'file:vendor/widget.tgz(peer@1.0.0)');
  assert.equal(theme.packages['widget@file:vendor/widget.tgz'].resolution.tarball, 'file:vendor/widget.tgz');
  assert.deepEqual(Object.keys(theme.snapshots), ['widget@file:vendor/widget.tgz(peer@1.0.0)', 'helper@1.0.0']);
  assert.equal(mergeThemeLockfile(root, exported, 'Blog/Copy', manifest), true);
  lock.importers['Blog/Copy'] = lock.importers[project];
  assert.deepEqual(documents(read('pnpm-lock.yaml')), [bootstrap, lock]);
});

test('standalone themes keep the locked dependency without requiring a workspace catalog', async t => {
  const root = mkdtempSync(join(tmpdir(), 'zesblog-catalog-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const read = name => readFileSync(join(root, name), 'utf8');
  const project = 'Blog/Example';
  const catalog = { astro: '7.4.14' };
  writeJSON(join(root, 'blog.config.json'), {
    site: { outDir: 'dist' }, shared: { content: 'content', components: 'components' },
    projects: { Example: { type: 'theme', path: project, content: [] } },
    dependencies: { catalog },
  });
  writeJSON(join(root, 'package.json'), { name: 'workspace', private: true });
  writeJSON(join(root, project, 'package.json'), { name: 'example', dependencies: { astro: 'catalog:' } });
  write(join(root, project, 'astro.config.mjs'), 'export default {};');
  write(join(root, 'scripts/workspace-cache.mjs'), '');

  const entry = { specifier: catalog.astro, version: catalog.astro };
  const lock = {
    lockfileVersion: '9.0',
    catalogs: { default: { astro: entry } },
    importers: { [project]: { dependencies: { astro: { ...entry, specifier: 'catalog:' } } } },
    packages: { [`astro@${entry.version}`]: {} },
    snapshots: { [`astro@${entry.version}`]: {} },
  };
  write(join(root, 'pnpm-lock.yaml'), stringify(lock));
  await exportTheme(root, 'Example', { sourceOnly: true });
  assert.deepEqual(parse(read('pnpm-workspace.yaml')).catalog, catalog);
  assert.equal(parse(read('io-theme/Example/pnpm-workspace.yaml')).catalog, undefined);
  assert.equal(JSON.parse(read('io-theme/Example/package.json')).dependencies.astro, catalog.astro);
  const exported = parse(read('io-theme/Example/pnpm-lock.yaml'));
  assert.equal(exported.catalogs, undefined);
  assert.deepEqual(exported.importers['.'].dependencies.astro, entry);

  entry.specifier = '7.0.0';
  write(join(root, 'pnpm-lock.yaml'), stringify(lock));
  await assert.rejects(exportTheme(root, 'Example', { sourceOnly: true, out: 'io-theme/Stale' }), /astro 与锁文件不匹配/);
});

test('standalone lockfile refuses malformed YAML or a missing importer', () => {
  assert.throws(() => standaloneLockfile('importers: [', 'Blog/Missing', {}));
  assert.throws(() => standaloneLockfile('importers: {}', 'Blog/Missing', {}), /锁文件缺少 Blog\/Missing/);
});
