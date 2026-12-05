import type { ImageMetadata } from 'astro';
import matter from 'gray-matter';
import { posix } from 'node:path';
import { normalizeContentGlob } from '@tools/content/normalize-content-glob.ts';
import { normalizeAlbumIndex } from '@tools/content/normalize-shared-content.ts';
import { ALBUM_CONTENT_ROOT, albumId, albumMetadataGroups, createAlbumReader, localizedField } from '@tools/content/album.ts';
import type { AlbumEntry, AlbumPortfolio, AlbumRecordGroup } from '@tools/content/album.ts';
import { assetUrl } from './assetUrl';

type Language = 'zh' | 'en' | 'ja';
export interface PortfolioCard extends AlbumPortfolio { date: string; markdown: string }

const indexes = normalizeContentGlob(import.meta.glob<Record<string, any> | Record<string, any>[]>(
  '@content/album/**/mediameta.json', { eager: true, import: 'default' },
));
const portfolios = normalizeContentGlob(import.meta.glob<string>(
  '@content/album/**/portfolio.md', { eager: true, query: '?raw', import: 'default' },
));
const assets = normalizeContentGlob(import.meta.glob<string>(
  '@content/album/**/*.{jpg,jpeg,png,webp,avif,gif,mp4,webm,mov,m4v,JPG,JPEG,PNG,WEBP,AVIF,GIF,MP4,WEBM,MOV,M4V}',
  { eager: true, query: '?url', import: 'default' },
));
const images = normalizeContentGlob(import.meta.glob<ImageMetadata>(
  '@content/album/**/*.{jpg,jpeg,png,webp,avif,gif,JPG,JPEG,PNG,WEBP,AVIF,GIF}',
  { eager: true, import: 'default' },
));

// A standalone funiki index may still be a list. The workspace uses filename keys.
const metadataFiles = Object.fromEntries(Object.entries(indexes).map(([path, records]) => [path,
  Array.isArray(records) && records.some(row => row?.image || row?.src)
    ? Object.fromEntries(normalizeAlbumIndex(JSON.stringify(records), { includeDrafts: true }).map((row: Record<string, any>) => [
        row.type === 'video' ? row.video : row.image,
        { ...row, title: row.title ?? row.caption, date: row.date ?? row.taken },
      ]))
    : records,
]));
const groups = [...albumMetadataGroups(metadataFiles)];
const records = new Map(groups.flatMap(([folder, items]) => items.map(([file, value]) => [
  [folder, typeof value?.file === 'string' ? value.file : file].filter(Boolean).join('/'), value,
] as const)));
const album = createAlbumReader({ assets, images, href: assetUrl });

function portfolioMetadata(folder: string, lang: Language) {
  const source = portfolios[`${ALBUM_CONTENT_ROOT}${folder}/portfolio.md`];
  if (!source) return { title: folder, description: '', category: '', heroImage: '', date: '', draft: false, related: [] as string[], markdown: '', photos: {} as Record<string, any> };
  const { data, content } = matter(source);
  return {
    title: localizedField(data.title, lang, folder),
    description: localizedField(data.description, lang, ''),
    category: typeof data.category === 'string' ? data.category : '',
    heroImage: typeof data.heroImage === 'string' ? data.heroImage.trim() : '',
    date: data.pubDate instanceof Date ? data.pubDate.toISOString().slice(0, 10) : String(data.pubDate ?? data.date ?? '').slice(0, 10),
    draft: data.draft === true,
    related: Array.isArray(data.related) ? data.related.filter((id): id is string => typeof id === 'string') : [],
    markdown: content,
    photos: data.photos && typeof data.photos === 'object' ? data.photos as Record<string, any> : {},
  };
}

const folders = Object.keys(portfolios).map(path => path.slice(ALBUM_CONTENT_ROOT.length, -'/portfolio.md'.length));

export function getAlbumEntries(lang: Language = 'zh'): AlbumEntry[] {
  const legacy: AlbumRecordGroup[] = folders.map(folder => [folder, Object.entries(portfolioMetadata(folder, lang).photos)]);
  const entries = album.entries(lang, [...legacy, ...groups], folder => portfolioMetadata(folder, lang).category);
  const hidden = folders.filter(folder => portfolioMetadata(folder, lang).draft);
  return entries.filter(entry => !hidden.some(folder => entry.file.startsWith(folder + '/')));
}

/** As in Aitai, keep the photographs and add an explicit cover entry for each portfolio. */
export function getAlbumHomeItems(lang: Language = 'zh'): Array<AlbumEntry | PortfolioCard> {
  const entries = getAlbumEntries(lang);
  const items: Array<AlbumEntry | PortfolioCard> = [...entries];
  for (const folder of folders) {
    const metadata = portfolioMetadata(folder, lang);
    if (metadata.draft) continue;
    const photos = entries.filter(entry => entry.file.startsWith(folder + '/'));
    const requested = posix.normalize(posix.join(folder, metadata.heroImage));
    const cover = photos.find(photo => photo.file === requested || photo.file === metadata.heroImage)
      ?? photos.find(photo => photo.kind !== 'video') ?? photos[0];
    if (!cover) continue;
    items.push({
      type: 'portfolio', id: albumId(folder), folder, title: metadata.title,
      description: metadata.description, category: metadata.category,
      src: cover.src, coverFile: cover.file, width: cover.width, height: cover.height,
      count: photos.length, photographer: cover.photographer, related: metadata.related,
      date: metadata.date, markdown: metadata.markdown,
    });
  }
  return items;
}

export function albumMedia(entry: AlbumEntry) {
  const record = records.get(entry.file) ?? {};
  const resolveFile = (value: unknown) => {
    if (typeof value !== 'string' || !value) return undefined;
    const relative = posix.normalize(posix.join(posix.dirname(entry.file), value));
    return assets[ALBUM_CONTENT_ROOT + value] ? value : assets[ALBUM_CONTENT_ROOT + relative] ? relative : undefined;
  };
  const videoFile = resolveFile(record.video ?? record.liveVideo ?? (entry.kind === 'video' ? entry.file : undefined));
  const imageFile = entry.kind === 'video' ? resolveFile(record.poster ?? record.cover ?? record.image) : entry.file;
  return {
    image: imageFile ? images[ALBUM_CONTENT_ROOT + imageFile] : undefined,
    video: videoFile ? assetUrl(assets[ALBUM_CONTENT_ROOT + videoFile]) : undefined,
  };
}
