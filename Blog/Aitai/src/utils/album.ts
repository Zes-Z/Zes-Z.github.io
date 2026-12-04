import { normalizeContentGlob as normalizeSharedContentGlob } from '@tools/content/normalize-content-glob.ts';
import type { ImageMetadata } from 'astro';
import matter from 'gray-matter';
import { posix } from 'node:path';
import type { Lang } from '../types';
import { withBase } from './paths';

import { ALBUM_CONTENT_ROOT as albumContentRoot, albumId as idFor, localizedField, albumMetadataGroups, createAlbumReader } from '@tools/content/album.ts';
import type { AlbumEntry, AlbumPortfolio } from '@tools/content/album.ts';
export type { AlbumEntry, AlbumExif } from '@tools/content/album.ts';

export interface PortfolioCard extends AlbumPortfolio {
  date: string;
  markdown: string;
}

const metadataFiles = normalizeSharedContentGlob(import.meta.glob<Record<string, any> | Record<string, any>[]>(
  "@content/album/**/*.json", { eager: true, import: 'default' },
));
const portfolioFiles = normalizeSharedContentGlob(import.meta.glob<string>(
  "@content/album/**/portfolio.md", { eager: true, query: '?raw', import: 'default' },
));
const albumAssets = normalizeSharedContentGlob(import.meta.glob<string>(
  "@content/album/**/*.{jpg,jpeg,png,webp,avif,gif,mp4,webm,mov,m4v,JPG,JPEG,PNG,WEBP,AVIF,GIF,MP4,WEBM,MOV,M4V}",
  { eager: true, query: '?url', import: 'default' },
));
const albumImageMetadata = normalizeSharedContentGlob(import.meta.glob<ImageMetadata>(
  "@content/album/**/*.{jpg,jpeg,png,webp,avif,gif,JPG,JPEG,PNG,WEBP,AVIF,GIF}",
  { eager: true, import: 'default' },
));

const album = createAlbumReader({ assets: albumAssets, images: albumImageMetadata, href: withBase });

function photoRecordsFromBody(body: string) {
  const records: [string, Record<string, any>][] = [];
  const ranges: Array<[number, number]> = [];
  const pattern = /"((?:\\.|[^"\\])+\.(?:jpe?g|png|webp|avif|gif|mp4|webm|mov|m4v))"\s*:\s*\{/giu;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(body))) {
    const file = JSON.parse(`"${match[1]}"`) as string;
    const start = pattern.lastIndex - 1;
    let depth = 0;
    let inString = false;
    let escaped = false;
    let end = -1;

    for (let index = start; index < body.length; index += 1) {
      const char = body[index];
      if (inString) {
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (char === '"') inString = false;
        continue;
      }
      if (char === '"') inString = true;
      else if (char === '{') depth += 1;
      else if (char === '}' && --depth === 0) {
        end = index + 1;
        break;
      }
    }

    if (end < 0) continue;
    try {
      const record = JSON.parse(body.slice(start, end));
      if (record && typeof record === 'object' && !Array.isArray(record)) {
        records.push([file, record]);
        ranges.push([match.index, end]);
      }
    } catch {
      // Ignore prose and examples that only resemble photo metadata.
    }
    pattern.lastIndex = end;
  }

  let markdown = body;
  for (const [start, end] of ranges.reverse()) markdown = markdown.slice(0, start) + markdown.slice(end);
  // Older portfolio files store photo records in a JSON-like array after the
  // frontmatter. Keep the prose around it, without exposing configuration.
  if (records.length) markdown = markdown.replace(/^\s*\[\s*(?:,\s*)*\]\s*$/gm, '');
  return { records, markdown: markdown.trim() };
}

function portfolioMetadata(folder: string, lang: Lang) {
  const path = `${albumContentRoot}${folder}/portfolio.md`;
  const source = portfolioFiles[path];
  const fallback = { title: folder, category: '', description: '', related: [] as string[], draft: false, heroImage: '', markdown: '', date: '' };
  if (!source) return fallback;

  try {
    const { data, content } = matter(source);
    return {
      title: localizedField(data.title, lang, folder),
      category: typeof data.category === 'string' ? data.category.trim() : '',
      description: localizedField(data.description, lang, ''),
      related: Array.isArray(data.related)
        ? data.related.filter((value: unknown): value is string => typeof value === 'string')
        : [],
      draft: data.draft === true,
      heroImage: typeof data.heroImage === 'string' ? data.heroImage.trim() : '',
      markdown: photoRecordsFromBody(content).markdown,
      date: data.pubDate instanceof Date
        ? data.pubDate.toISOString().slice(0, 10)
        : String(data.pubDate ?? data.date ?? '').slice(0, 10),
    };
  } catch {
    return fallback;
  }
}

export function resolvePortfolioAsset(folder: string, ref: string) {
  if (!ref || /^(?:[a-z][\w+.-]*:|\/|#)/i.test(ref)) return undefined;
  let clean = ref.split(/[?#]/, 1)[0];
  try { clean = decodeURIComponent(clean); } catch { /* keep the original filename */ }
  const file = posix.normalize(posix.join(folder, clean.replaceAll('\\', '/')));
  const url = albumAssets[albumContentRoot + file];
  if (!url) return undefined;
  return {
    file,
    src: withBase(url),
    kind: /\.(mp4|webm|mov|m4v)$/i.test(file) ? 'video' : 'photo',
    ...album.getImageDimensions(file),
  };
}

export function getAlbumEntries(lang: Lang): AlbumEntry[] {
  const groups = [...albumMetadataGroups(metadataFiles)]
    .filter(([directory]) => !directory || !portfolioFiles[`${albumContentRoot}${directory}/portfolio.md`]);

  for (const [markdownPath, source] of Object.entries(portfolioFiles)) {
    const directory = markdownPath.slice(albumContentRoot.length).split('/').slice(0, -1).join('/');
    try {
      const { data, content } = matter(source);
      const records = new Map<string, any>();
      if (data.photos && typeof data.photos === 'object' && !Array.isArray(data.photos)) {
        for (const [file, record] of Object.entries(data.photos)) records.set(file, record);
      }
      for (const [file, record] of photoRecordsFromBody(content).records) records.set(file, record);
      groups.push([directory, [...records]]);
    } catch { /* The gallery sync command reports malformed portfolio Markdown. */ }
  }

  const entries = album.entries(lang, groups, folder => portfolioMetadata(folder, lang).category);
  const hiddenFolders = Object.keys(portfolioFiles)
    .map((path) => path.slice(albumContentRoot.length, -'/portfolio.md'.length))
    .filter((folder) => portfolioMetadata(folder, lang).draft);
  return entries.filter((entry) => !hiddenFolders.some((folder) => entry.file.startsWith(folder + '/')));
}

export function getAlbumHomeItems(lang: Lang): Array<AlbumEntry | PortfolioCard> {
  const entries = getAlbumEntries(lang);
  const home: Array<AlbumEntry | PortfolioCard> = [...entries];
  const folders = Object.keys(portfolioFiles).map((path) => path.slice(albumContentRoot.length, -'/portfolio.md'.length));
  for (const directory of folders) {
    const photos = entries.filter((entry) => entry.file.startsWith(directory + '/'));
    const metadata = portfolioMetadata(directory, lang);
    if (metadata.draft) continue;
    const requestedCover = metadata.heroImage.includes('/') ? metadata.heroImage : `${directory}/${metadata.heroImage}`;
    const cover = photos.find((photo) => photo.file === requestedCover)
      ?? photos.find((photo) => photo.kind !== 'video') ?? photos[0];
    if (!cover) continue;
    home.push({
      type: 'portfolio',
      id: idFor(directory),
      folder: directory,
      title: metadata.title,
      category: metadata.category,
      description: metadata.description,
      src: cover.src,
      coverFile: cover.file,
      date: metadata.date,
      markdown: metadata.markdown,
      width: cover.width,
      height: cover.height,
      count: photos.length,
      photographer: cover.photographer,
      related: metadata.related,
    });
  }
  return home;
}
