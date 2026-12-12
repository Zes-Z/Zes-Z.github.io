import { normalizeContentGlob as normalizeSharedContentGlob } from '@tools/content/normalize-content-glob.ts';
import type { ImageMetadata } from 'astro';
import matter from 'gray-matter';
import type { Language } from '../types';
import { assetHref } from './paths';

import { ALBUM_CONTENT_ROOT as albumContentRoot, albumId as idFor, localizedField, albumMetadataGroups, createAlbumReader } from '@tools/content/album.ts';
import type { AlbumEntry, AlbumPortfolio } from '@tools/content/album.ts';
export type { AlbumEntry, AlbumExif } from '@tools/content/album.ts';

export interface PortfolioCard extends AlbumPortfolio {
  body: string;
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

const album = createAlbumReader({ assets: albumAssets, images: albumImageMetadata, href: assetHref });

export function albumImage(file: string): ImageMetadata | undefined {
  return albumImageMetadata[albumContentRoot + file];
}

function portfolioMetadata(folder: string, lang: Language) {
  const source = portfolioFiles[`${albumContentRoot}${folder}/portfolio.md`];
  if (!source) return { title: folder, category: '', description: '', related: [] as string[], draft: false, heroImage: '', body: '' };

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
      body: content.trim(),
    };
  } catch {
    return { title: folder, category: '', description: '', related: [] as string[], draft: false, heroImage: '', body: '' };
  }
}

export function getAlbumEntries(lang: Language): AlbumEntry[] {
  return album.entries(lang, albumMetadataGroups(metadataFiles), folder => portfolioMetadata(folder, lang).category);
}

export function getAlbumHomeItems(lang: Language): Array<AlbumEntry | PortfolioCard> {
  const entries = getAlbumEntries(lang);
  const home: Array<AlbumEntry | PortfolioCard> = [...entries];
  const groups = new Map<string, AlbumEntry[]>();
  for (const entry of entries) {
    const [directory] = entry.file.split('/');
    if (!entry.file.includes('/')) continue;
    const group = groups.get(directory) ?? [];
    group.push(entry);
    groups.set(directory, group);
  }
  for (const [directory, photos] of groups) {
    const metadata = portfolioMetadata(directory, lang);
    if (metadata.draft) continue;
    const requestedCover = metadata.heroImage.includes('/') ? metadata.heroImage : `${directory}/${metadata.heroImage}`;
    const cover = photos.find((photo) => photo.file === requestedCover) ?? photos[0];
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
      width: cover.width,
      height: cover.height,
      count: photos.length,
      photographer: cover.photographer,
      related: metadata.related,
      body: metadata.body,
    });
  }
  return home;
}

