#!/usr/bin/env node
import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { realpathSync } from 'node:fs';

const audio = /\.(mp3|m4a|aac|ogg|opus|wav|flac|webm)$/i;
const encode = value => value.split('/').map(encodeURIComponent).join('/');
export async function scanMusic(root) {
  let old = {};
  try {
    const manifest = JSON.parse(await readFile(path.join(root, 'data.json'), 'utf8'));
    for (const list of manifest.playlists || []) for (const track of list.tracks || []) old[decodeURIComponent(track.url.replace(/^\.\//, ''))] = track;
  } catch {}
  const groups = new Map();
  async function walk(dir, relative = '') {
    let entries;
    try { entries = await readdir(dir, { withFileTypes: true }); } catch (error) { if (error.code === 'ENOENT') return; throw error; }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    const files = new Set(entries.filter(e => e.isFile()).map(e => e.name));
    for (const entry of entries) {
      const rel = relative ? `${relative}/${entry.name}` : entry.name;
      if (entry.isDirectory()) { await walk(path.join(dir, entry.name), rel); continue; }
      if (!entry.isFile() || !audio.test(entry.name)) continue;
      const stem = entry.name.replace(audio, '');
      const previous = old[rel] || {};
      const track = { ...previous, id: rel, title: previous.title || stem, artist: previous.artist || '', url: `./${encode(rel)}` };
      for (const [key, candidates] of [['lrc', [`${stem}.lrc`]], ['cover', [`${stem}.jpg`, `${stem}.png`, `${stem}.webp`, 'cover.jpg', 'cover.png', 'cover.webp', 'cover.svg']]]) {
        const name = candidates.find(file => files.has(file));
        if (name) track[key] = `./${encode(relative ? `${relative}/${name}` : name)}`;
      }
      const group = relative || '默认歌单';
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(track);
    }
  }
  await walk(root);
  return { playlists: [...groups].map(([title, tracks]) => ({ id: title, title, tracks })) };
}
export async function writeManifest(root) {
  const manifest = await scanMusic(root);
  await mkdir(root, { recursive: true });
  await writeFile(path.join(root, 'data.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}
if (process.argv[1] && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(path.resolve(process.argv[1]))) {
  const root = path.resolve(process.argv[2] || 'public/music');
  const manifest = await writeManifest(root);
  console.log(`ZsPlayer: ${manifest.playlists.reduce((n, p) => n + p.tracks.length, 0)} tracks indexed in ${root}`);
}
