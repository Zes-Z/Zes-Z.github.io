#!/usr/bin/env node
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { writeManifest } from './music.mjs';

const root = path.resolve('public/music');
const [command, ...args] = process.argv.slice(2);
async function createIfMissing(name, contents) {
  try { await writeFile(path.join(root, name), JSON.stringify(contents, null, 2) + '\n', { flag: 'wx' }); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
}
try {
  if (command === 'init' && !args.length) {
    await mkdir(root, { recursive: true });
    await createIfMissing('setting.json', {});
    await createIfMissing('data.json', { playlists: [] });
    console.log(`Initialized ${root} (existing files preserved).`);
  } else if (command === 'cre' && !args.length) {
    const manifest = await writeManifest(root);
    console.log(`Indexed ${manifest.playlists.reduce((n, list) => n + list.tracks.length, 0)} tracks in ${root}/data.json.`);
  } else if (command === 'dele' && (args.length === 0 || (args.length === 1 && args[0] === '--yes'))) {
    if (!args.length) {
      if (!stdin.isTTY) throw new Error('Deletion needs confirmation. Use --yes for non-interactive use.');
      const prompt = createInterface({ input: stdin, output: stdout });
      const answer = await prompt.question(`Permanently delete ${root} and all its contents? Type yes to confirm: `);
      prompt.close();
      if (answer.trim() !== 'yes') { console.log('Cancelled.'); process.exit(0); }
    }
    await rm(root, { recursive: true, force: true });
    console.log(`Removed ${root}.`);
  } else {
    console.error('Usage: zsply init | cre | dele [--yes]');
    process.exitCode = 1;
  }
} catch (error) {
  console.error(`zsply: ${error.message}`);
  process.exitCode = 1;
}
