export type AlbumLanguage = 'zh' | 'en' | 'ja';
export const PORTFOLIO_TYPE = 'portfolio';
export const PORTFOLIO_FILE = `${PORTFOLIO_TYPE}.md`;
type PhotoRecord = Record<string, any>;
export type AlbumRecordGroup = [directory: string, records: [string, PhotoRecord][]];

export interface AlbumExif {
  camera: string;
  lens: string;
  focalLength: string;
  aperture: string;
  shutterSpeed: string;
  iso: string;
  exposureCompensation: string;
}

export interface AlbumEntry {
  id: string;
  file: string;
  src: string;
  width?: number;
  height?: number;
  kind: string;
  title: string;
  location: string;
  date: string;
  category: string;
  photographer: string;
  description: string;
  text: string;
  exif: AlbumExif;
  related: string[];
}

export interface AlbumPortfolio {
  type: typeof PORTFOLIO_TYPE;
  id: string;
  folder: string;
  title: string;
  category: string;
  description: string;
  src: string;
  coverFile: string;
  width?: number;
  height?: number;
  count: number;
  photographer: string;
  related: string[];
}

export const ALBUM_CONTENT_ROOT = '@content/album/';

export function albumFolder(file: string) {
  return file.substring(0, file.lastIndexOf('/'));
}

export function albumSlug(name: string) {
  return name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
}

export function albumId(file: string) {
  return albumSlug(file.replace(/\.[^./]+$/, ''));
}

/** Titles and legacy descriptions use [en, zh, ja]; text uses [zh, en, ja]. */
export function localizedField(value: unknown, lang: AlbumLanguage, fallback: string): string {
  if (typeof value === 'string' && value.trim()) return value.trim();
  const candidate = Array.isArray(value) ? value[lang === 'en' ? 0 : lang === 'zh' ? 1 : 2]
    : value && typeof value === 'object' ? (value as Record<string, unknown>)[lang] : undefined;
  return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : fallback;
}

function photoTitle(record: PhotoRecord, lang: AlbumLanguage, filename: string): string {
  const title = record.title;
  const value = typeof title === 'string' || title && typeof title === 'object' ? title : record[lang]?.title;
  return localizedField(value, lang, filename.replace(/\.[^.]+$/, ''));
}

function photoText(record: PhotoRecord, lang: AlbumLanguage): string {
  const value = record.text;
  if (Array.isArray(value)) {
    const text = value[lang === 'zh' ? 0 : lang === 'en' ? 1 : 2];
    return typeof text === 'string' ? text.trim() : '';
  }
  if (value && typeof value === 'object') {
    return typeof value[lang] === 'string' ? value[lang].trim() : '';
  }
  return localizedField(record.description, lang, '');
}

function photoExif(value: unknown): AlbumExif {
  const record = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const field = (name: string) => record[name] == null ? '' : String(record[name]).trim();
  return {
    camera: field('camera'), lens: field('lens'), focalLength: field('focalLength'),
    aperture: field('aperture'), shutterSpeed: field('shutterSpeed'), iso: field('iso'),
    exposureCompensation: field('exposureCompensation'),
  };
}

/** Keep index order and duplicate handling consistent across both album themes. */
export function* albumMetadataGroups(files: Record<string, PhotoRecord | PhotoRecord[]>): Generator<AlbumRecordGroup> {
  for (const [path, raw] of Object.entries(files)) {
    const directory = path.slice(ALBUM_CONTENT_ROOT.length).split('/').slice(0, -1).join('/');
    for (const group of Array.isArray(raw) ? raw : [raw]) yield [directory, Object.entries(group ?? {})];
  }
}

/** Asset globs stay in each theme so Vite can resolve their static import patterns. */
export function createAlbumReader(options: {
  assets: Record<string, string>;
  images: Record<string, { width: number; height: number }>;
  href: (path: string) => string;
}) {
  const { assets, images, href } = options;
  function assetPath(file: string): string {
    if (typeof file !== 'string' || !file.trim()) {
      throw new TypeError(`[Album] Expected an asset path string, received: ${String(file)}`);
    }
    return ALBUM_CONTENT_ROOT + file.replace(/^\/+/, '').replaceAll('\\', '/');
  }

  function getAssetUrl(file: string): string {
    const url = assets[assetPath(file)];
    if (!url) throw new Error(`[Album] Asset not found: ${file}`);
    return url;
  }

  function getImageDimensions(file: string): { width: number; height: number } | undefined {
    const image = images[assetPath(file)];
    return image ? { width: image.width, height: image.height } : undefined;
  }

  function entries(lang: AlbumLanguage, groups: Iterable<AlbumRecordGroup>, category: (folder: string) => string): AlbumEntry[] {
    const result = new Map<string, AlbumEntry>();
    const hidden = new Set<string>();
    for (const [directory, records] of groups) {
      for (const [key, item] of records) {
        const filename = typeof item?.file === 'string' ? item.file : key;
        if (!/\.(jpe?g|png|webp|avif|gif|mp4|webm|mov|m4v)$/i.test(filename)) continue;
        const file = [directory, filename].filter(Boolean).join('/');
        if (item?.draft === true) { hidden.add(file); continue; }
        try {
          result.set(file, {
            id: albumId(file), file, src: href(getAssetUrl(file)), kind: item.type ?? 'photo',
            ...getImageDimensions(file),
            title: photoTitle(item, lang, filename),
            location: typeof item.location === 'string' ? item.location.trim() : '',
            date: item.date ?? '', category: item.category ?? '', photographer: item.photographer ?? '',
            description: typeof item.description === 'string' ? item.description.trim() : '',
            text: photoText(item, lang), exif: photoExif(item.exif),
            related: Array.isArray(item.related) ? item.related.filter((value: unknown): value is string => typeof value === 'string') : [],
          });
        } catch { /* Indexes may refer to media that has not been added yet. */ }
      }
    }
    for (const [path, url] of Object.entries(assets)) {
      const file = path.slice(ALBUM_CONTENT_ROOT.length);
      if (result.has(file) || hidden.has(file)) continue;
      const name = file.split('/').at(-1) ?? file;
      const directory = albumFolder(file);
      result.set(file, {
        id: albumId(file), file, src: href(url), kind: /\.(mp4|webm|mov|m4v)$/i.test(file) ? 'video' : 'photo',
        ...getImageDimensions(file),
        title: name.replace(/\.[^.]+$/, ''), location: '', date: '', category: directory ? category(directory) : '',
        photographer: '', description: '', text: '', exif: photoExif(undefined), related: [],
      });
    }
    return [...result.values()];
  }

  return { getAssetUrl, getImageDimensions, entries };
}
