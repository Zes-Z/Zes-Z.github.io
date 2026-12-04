import { fileURLToPath } from 'node:url';
import { dirname, resolve, extname } from 'node:path';
import { readdirSync } from 'node:fs';
import { runProcess } from './run-command.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.resolve('zsplayer'))), '..');
const sources = directory => readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
  const path = resolve(directory, entry.name);
  if (entry.name === 'node_modules') return [];
  return entry.isDirectory() ? sources(path) : ['.js', '.mjs'].includes(extname(path)) ? [path] : [];
});
const files = sources(root);
if (!files.length) throw new Error('zsplayer 包中没有可检查的脚本。');
for (const file of files) await runProcess(process.execPath, ['--check', file], { stdio: 'inherit' });
console.log(`zsplayer tgz：${files.length} 个脚本语法检查通过。`);
