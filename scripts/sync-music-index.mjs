import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolveThemePaths } from './resolve-theme-paths.mjs';

const { publicDir } = resolveThemePaths();
const entry = fileURLToPath(import.meta.resolve('zsplayer'));
const { writeManifest } = await import(pathToFileURL(resolve(dirname(entry), '../music.mjs')).href);
const directory = resolve(publicDir, 'music');
const manifest = await writeManifest(directory);
console.log(`Indexed ${manifest.playlists.reduce((sum, playlist) => sum + playlist.tracks.length, 0)} tracks in ${directory}/data.json.`);
