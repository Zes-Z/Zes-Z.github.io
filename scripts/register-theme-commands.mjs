import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const THEME_COMMANDS = Object.freeze([
  'dev', 'build', 'preview', 'check', 'select', 'in', 'out',
  'newpost', 'newport', 'gallery:sync', 'music:sync', 'images:prepare', 'format', 'astro',
]);

/** Static action entries work for registered themes and first-time imports alike. */
export function themeCommandManifest(root) {
  const file = resolve(root, 'package.json');
  if (!existsSync(file)) return;
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  manifest.scripts ||= {};
  for (const [name, command] of Object.entries(manifest.scripts)) {
    if (command.startsWith('node scripts/manage-themes.mjs use ') || name === 'theme' && command === 'node scripts/manage-themes.mjs switch') delete manifest.scripts[name];
  }
  for (const command of THEME_COMMANDS) {
    const entry = `node scripts/manage-themes.mjs ${command}`;
    if (manifest.scripts[command] && manifest.scripts[command] !== entry) throw new Error(`操作 ${command} 与已有命令冲突，请先重命名该自定义脚本。`);
    manifest.scripts[command] = entry;
  }
  return manifest;
}
