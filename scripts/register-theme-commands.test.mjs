import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { registerThemeCommands } from './register-theme-commands.mjs';

function fixture(t) {
  const root = mkdtempSync(resolve(tmpdir(), 'zesblog-command-registration-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (name, text) => { const file = resolve(root, name); mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); };
  const read = name => readFileSync(resolve(root, name), 'utf8');
  const config = { io: { directory: 'io-theme' }, discovery: { enabled: true, roots: ['.', 'Blog'] }, shared: { content: 'content', components: 'components' }, site: { outDir: 'dist' }, projects: {} };
  put('blog.config.json', JSON.stringify(config));
  put('package.json', JSON.stringify({ name: 'command-registration-test', private: true, type: 'module', scripts: {} }));
  put('pnpm-workspace.yaml', 'packages: []\nverifyDepsBeforeRun: false\n');
  return { root, config, put, read };
}

test('命令发现仅登记入口，不迁移交换区和未接入主题，不重复改写清单', t => {
  const { root, config, put, read } = fixture(t);
  put('io-theme/FreshTheme/package.json', JSON.stringify({ dependencies: { astro: '7.4.14' } }));
  put('io-theme/FreshTheme/src/pages/index.astro', '<p>untouched</p>');
  put('Blog/AnotherTheme/package.json', JSON.stringify({ devDependencies: { astro: '7.4.14' } }));
  put('content/package.json', JSON.stringify({ dependencies: { astro: '7.4.14' } }));
  put('notes/package.json', JSON.stringify({ name: 'plain-package' }));
  const before = read('blog.config.json');
  assert.equal(registerThemeCommands(root), true);
  const scripts = JSON.parse(read('package.json')).scripts;
  assert.equal(scripts.FreshTheme, "node scripts/manage-themes.mjs use 'FreshTheme'");
  assert.equal(scripts.AnotherTheme, "node scripts/manage-themes.mjs use 'AnotherTheme'");
  for (const name of ['notes', 'content', 'in', 'out']) assert.equal(scripts[name], undefined);
  assert.equal(read('blog.config.json'), before);
  assert.equal(read('io-theme/FreshTheme/src/pages/index.astro'), '<p>untouched</p>');
  assert.equal(existsSync(resolve(root, 'Blog/FreshTheme')), false);
  const manifest = read('package.json');
  assert.equal(registerThemeCommands(root), false);
  assert.equal(read('package.json'), manifest);
  rmSync(resolve(root, 'io-theme/FreshTheme'), { recursive: true });
  assert.equal(registerThemeCommands(root), true);
  assert.equal(JSON.parse(read('package.json')).scripts.FreshTheme, undefined);
});

test('自定义命令、保留名称和扫描边界受到保护', t => {
  const { root, config, put, read } = fixture(t);
  put('package.json', JSON.stringify({ scripts: { build: 'echo keep' } }));
  put('io-theme/build/package.json', JSON.stringify({ dependencies: { astro: '7.4.14' } }));
  const before = read('package.json');
  assert.throws(() => registerThemeCommands(root), /命令冲突/);
  assert.equal(read('package.json'), before);
  rmSync(resolve(root, 'io-theme/build'), { recursive: true });
  config.discovery.roots = ['../outside'];
  put('blog.config.json', JSON.stringify(config));
  assert.throws(() => registerThemeCommands(root), /边界|越过/);
});

test('pnpm 首次调用未知主题名时自动发现并将 in 参数交给脚本，无需 prepare', t => {
  const { root, put, read } = fixture(t);
  put('io-theme/BrandNew/package.json', JSON.stringify({ dependencies: { astro: '7.4.14' } }));
  put('io-theme/BrandNew/src/pages/index.astro', '<p>keep input</p>');
  put('scripts/manage-themes.mjs', "console.log('DISPATCHED ' + JSON.stringify(process.argv.slice(2)));\n");
  copyFileSync(new URL('./register-theme-commands.mjs', import.meta.url), resolve(root, 'scripts/register-theme-commands.mjs'));
  put('.pnpmfile.mjs', "export { hooks } from './scripts/register-theme-commands.mjs';\n");
  assert.equal(JSON.parse(read('package.json')).scripts.BrandNew, undefined);
  const output = execFileSync('pnpm', ['BrandNew', 'in'], { cwd: root, encoding: 'utf8', timeout: 15000 });
  assert.match(output, /DISPATCHED \["use","BrandNew","in"\]/);
  assert.equal(JSON.parse(read('blog.config.json')).projects.BrandNew, undefined);
  assert.equal(read('io-theme/BrandNew/src/pages/index.astro'), '<p>keep input</p>');
  assert.equal(existsSync(resolve(root, 'Blog/BrandNew')), false);
  assert.equal(readdirSync(root).some(name => name.includes('.commands-')), false);
});
