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
  "@content/album/**/mediameta.json", { eager: true, import: 'default' },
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
      markdown: content.trim(),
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
  const entries = album.entries(lang, albumMetadataGroups(metadataFiles), folder => portfolioMetadata(folder, lang).category);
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
