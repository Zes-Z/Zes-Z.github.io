import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { themeCommandManifest, THEME_COMMANDS } from './register-theme-commands.mjs';
import { themeInvocation } from './manage-themes.mjs';

const config = { activeTheme: 'Blue', projects: { Blue: { type: 'theme' }, Red: { type: 'theme' }, Player: { type: 'package' } } };

test('操作参数支持默认主题、大小写与选项值，未知主题只允许导入', () => {
  assert.deepEqual(themeInvocation([], config), { theme: 'Blue', args: [] });
  assert.deepEqual(themeInvocation(['rEd', '--host', '0.0.0.0'], config), { theme: 'Red', args: ['--host', '0.0.0.0'] });
  assert.deepEqual(themeInvocation(['--host', '0.0.0.0'], config), { theme: 'Blue', args: ['--host', '0.0.0.0'] });
  assert.deepEqual(themeInvocation(['--source-only', '--out', 'io-theme/copy'], config), { theme: 'Blue', args: ['--source-only', '--out', 'io-theme/copy'] });
  assert.deepEqual(themeInvocation(['NewTheme', '--name', 'Copy'], config, true), { theme: 'NewTheme', args: ['--name', 'Copy'] });
  assert.throws(() => themeInvocation(['Missing'], config), /未知主题/);
  assert.throws(() => themeInvocation(['Player'], config), /未知主题/);
});

test('固定操作清单移除旧主题入口，保留工作区命令且与主题数量无关', t => {
  const root = mkdtempSync(resolve(tmpdir(), 'zesblog-actions-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = resolve(root, 'package.json');
  writeFileSync(file, JSON.stringify({ scripts: { Blue: "node scripts/manage-themes.mjs use 'Blue'", theme: 'node scripts/manage-themes.mjs switch', test: 'keep tests', scan: 'keep scan' } }));
  const manifest = themeCommandManifest(root, config);
  assert.equal(manifest.scripts.Blue, undefined);
  assert.equal(manifest.scripts.theme, undefined);
  assert.equal(manifest.scripts.test, 'keep tests');
  assert.equal(manifest.scripts.scan, 'keep scan');
  for (const action of THEME_COMMANDS) assert.equal(manifest.scripts[action], `node scripts/manage-themes.mjs ${action}`);
  writeFileSync(file, JSON.stringify(manifest));
  assert.deepEqual(themeCommandManifest(root), manifest);
});

test('真实 pnpm 参数顺序：操作在前、可省略主题、首次导入无需注册', t => {
  const root = mkdtempSync(resolve(tmpdir(), 'zesblog-pnpm-actions-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(resolve(root, 'scripts'));
  writeFileSync(resolve(root, 'package.json'), JSON.stringify({ name: 'actions-test', private: true, type: 'module', scripts: {} }));
  writeFileSync(resolve(root, 'pnpm-workspace.yaml'), 'packages: []\nverifyDepsBeforeRun: false\n');
  writeFileSync(resolve(root, 'package.json'), JSON.stringify(themeCommandManifest(root)));
  const module = new URL('./manage-themes.mjs', import.meta.url).href;
  writeFileSync(resolve(root, 'scripts/manage-themes.mjs'), `import { normalizeCommand, themeInvocation } from ${JSON.stringify(module)}; const {command,args}=normalizeCommand(process.argv.slice(2)); console.log('DISPATCHED '+JSON.stringify({command,...themeInvocation(args,${JSON.stringify(config)},command==='in')}));`);
  for (const args of [['dev', 'Red', '--host', '127.0.0.1'], ['build'], ['preview', 'Blue', '--port', '4328'], ['out', '--source-only'], ['in', 'BrandNew'], ['select', 'Red'], ['check'], ['gallery:sync', 'Blue']]) {
    const output = execFileSync('pnpm', args, { cwd: root, encoding: 'utf8', timeout: 15000 });
    const record = JSON.parse(output.match(/DISPATCHED (.+)/)[1]);
    assert.equal(record.command, args[0]);
    assert.equal(record.theme, args[0] === 'in' ? 'BrandNew' : args[1] === 'Red' ? 'Red' : 'Blue');
  }
  assert.equal(JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')).scripts.BrandNew, undefined);
});
