import { normalizeContentGlob as normalizeSharedContentGlob } from '@tools/content/normalize-content-glob.ts';
import type { ImageMetadata } from 'astro';
import { createAlbumListing, portfolioFolders } from '@tools/content/album-listing.ts';
import type { Language } from '../types';
import { assetHref } from './paths';

import { ALBUM_CONTENT_ROOT as albumContentRoot, albumMetadataGroups, createAlbumReader } from '@tools/content/album.ts';
export type { AlbumEntry, AlbumExif } from '@tools/content/album.ts';
export type { PortfolioCard } from '@tools/content/album-listing.ts';

const metadataFiles = normalizeSharedContentGlob(import.meta.glob<Record<string, any> | Record<string, any>[]>(
  "@content/album/**/mediameta.json", { eager: true, import: 'default' },
));
const portfolioFiles = normalizeSharedContentGlob(import.meta.glob<string>(
  "@content/album/**/*.md", { eager: true, query: '?raw', import: 'default' },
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

export function getAlbumListing(lang: Language) {
  const folders = portfolioFolders(portfolioFiles, lang);
  const entries = album.entries(lang, albumMetadataGroups(metadataFiles), folder => folders.get(folder)?.category ?? '');
  return createAlbumListing(entries, folders, lang);
}

