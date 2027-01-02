import matter from 'gray-matter';
import {
  ALBUM_CONTENT_ROOT, PORTFOLIO_FILE, PORTFOLIO_TYPE, albumFolder, albumSlug, localizedField,
  type AlbumEntry, type AlbumLanguage, type AlbumPortfolio,
} from './album.ts';

export interface PortfolioCard extends AlbumPortfolio {
  body: string;
  members: AlbumEntry[];
}

type FolderInfo = Pick<PortfolioCard, 'title' | 'category' | 'description' | 'body' | 'related'> & { heroImage: string };

/** A folder is a collection only when it has its own description file. */
export function portfolioFolders(files: Record<string, string>, lang: AlbumLanguage) {
  const folders = new Map<string, FolderInfo>();
  for (const [path, source] of Object.entries(files)) {
    const file = path.slice(ALBUM_CONTENT_ROOT.length);
    const folder = albumFolder(file);
    if (!folder || file !== `${folder}/${PORTFOLIO_FILE}`) continue;
    const { data, content } = matter(source);
    if (data.draft === true) continue;
    folders.set(folder, {
      title: localizedField(data.title, lang, folder.split('/').at(-1)!),
      category: typeof data.category === 'string' ? data.category.trim() : '',
      description: localizedField(data.description, lang, ''),
      related: Array.isArray(data.related) ? data.related.filter((id): id is string => typeof id === 'string') : [],
      heroImage: typeof data.heroImage === 'string' ? data.heroImage.trim() : '',
      body: content.trim(),
    });
  }
  return folders;
}

// Preserve readable paths for ordinary names. Distinct paths can produce the
// same slug (e.g. A/B and A-B), so give collisions an unambiguous suffix.
function routeIds() {
  const used = new Set<string>();
  return (slug: string, path: string) => {
    const key = slug.toLowerCase();
    if (!slug || used.has(key)) return `${slug}~${Buffer.from(path).toString('hex')}`;
    used.add(key);
    return slug;
  };
}

export function createAlbumListing(media: AlbumEntry[], folders: Map<string, FolderInfo>, lang: AlbumLanguage) {
  const mediaId = routeIds();
  const entries = media.map(entry => ({
    ...entry, id: mediaId(entry.id, entry.file), category: entry.category.trim(),
  }));
  const groups = Map.groupBy(entries, entry => albumFolder(entry.file));

  const folderId = routeIds();
  const portfolios: PortfolioCard[] = [];
  for (const [folder, { heroImage, ...metadata }] of folders) {
    const members = groups.get(folder) ?? [];
    const photos = members.filter(item => item.kind !== 'video');
    const cover = photos.find(item => item.file === `${folder}/${heroImage}` || item.file === heroImage) ?? photos[0];
    if (!cover) continue;
    portfolios.push({
      ...metadata, type: PORTFOLIO_TYPE, folder, members,
      id: folderId(albumSlug(folder), folder), count: members.length,
      src: cover.src, coverFile: cover.file, width: cover.width, height: cover.height,
      photographer: cover.photographer,
    });
  }

  const counts: [key: string, count: number, label: string][] = [];
  const categoryKeys = new Map<string, string>();
  const categories = Map.groupBy(entries, item => item.category.toLowerCase());
  const types = Map.groupBy(portfolios, (item): string => item.type);
  const categoryId = routeIds();
  for (const [type, items] of types) {
    counts.push([categoryId(type, type), items.length, type]);
  }
  const photoLabel = { zh: '照片', en: 'Photos', ja: '写真' }[lang];
  for (const [name, items] of [...categories].sort(([a], [b]) => a.localeCompare(b))) {
    if (!name) continue;
    const key = categoryId(albumSlug(name), name);
    const label = items[0].category;
    categoryKeys.set(name, key);
    counts.push([key, items.length, types.has(name) ? `${label} · ${photoLabel}` : label]);
  }
  const cards = [
    ...entries.map(item => ({ item, filter: categoryKeys.get(item.category.toLowerCase()) ?? '', inAll: true })),
    ...portfolios.map(item => ({ item, filter: item.type, inAll: false })),
  ];
  return { entries, portfolios, cards, counts, categoryKeys };
}
