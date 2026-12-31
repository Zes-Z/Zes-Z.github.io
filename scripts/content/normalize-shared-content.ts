/** Adapt legacy album indexes to the Zs4u media index without changing stored files. */
export function normalizeAlbumIndex(text: string, { includeDrafts = false }: { includeDrafts?: boolean } = {}) {
  const input = JSON.parse(text);
  const legacyList = Array.isArray(input);
  const rows: [string, Record<string, any>][] = Array.isArray(input)
    ? input.map((row, i) => [String(i), row])
    : Object.entries(input);
  const label = (value: unknown): string => Array.isArray(value) ? String(value.find(Boolean) ?? '') : typeof value === 'string' ? value : '';
  return rows.filter(([, row]) => row && typeof row === 'object' && !Array.isArray(row) && (includeDrafts || row.draft !== true)).map(([key, row], index) => {
    const source = String(legacyList ? row.src ?? row.image ?? key : key).replace(/^(\.\/)+/, '');
    const isVideo = row.type === 'video' || /\.(mp4|webm|mov)$/i.test(source);
    const video = row.video ?? row.liveVideo ?? (isVideo ? source : undefined);
    const image = isVideo ? row.poster ?? row.cover ?? row.image ?? '' : source;
    return {
      ...row,
      id: String(legacyList ? row.id ?? row.slug ?? source : source),
      image,
      video,
      type: isVideo ? 'video' : video ? 'live' : 'photo',
      caption: (Object.hasOwn(row, 'title') ? label(row.title) : label(row.caption)) || source.replace(/\.[^.]+$/, ''),
      alt: label(row.alt) || label(row.title) || source,
      taken: Object.hasOwn(row, 'date') ? label(row.date) : label(row.taken),
      order: row.order ?? index,
    };
  });
}


/** Canonical project index wins; order supports older single-language themes. */
export function compareProjectOrder(a: { index?: string | number; order?: number }, b: { index?: string | number; order?: number }) {
  const key = (data: typeof a) => Object.hasOwn(data, 'index') ? String(data.index ?? '').trim() : String(data.order ?? 0);
  return key(a).localeCompare(key(b), 'zh-CN', { numeric: true });
}

/** Keep explicit Markdown links intact and show a project's website first. */
export function resolveProjectLink(
  entry: { data: { website?: string | null; link?: string; linkLabel?: string }; body?: string },
  lang: 'zh' | 'en' | 'ja',
) {
  const website = entry.data.website?.trim();
  const useWebsite = website && /^https?:\/\//i.test(website) && URL.canParse(website);
  const href = useWebsite ? website : entry.data.link?.trim();
  if (!href || entry.body?.includes(`](${href})`)) return;
  const label = useWebsite
    ? { zh: '访问网站', en: 'Visit website', ja: 'サイトを見る' }[lang]
    : entry.data.linkLabel?.trim();
  return { href, label };
}

/** Prefer the declared cover, otherwise use an image belonging to this project. */
export function resolveProjectCover<T>(id: string, cover: T | null | undefined, images: Record<string, T>): T | undefined {
  if (cover != null) return cover;
  const slug = id.replace(/\/(zh|en|ja)$/, '');
  const prefix = '@content/project/' + slug + '/';
  const keys = Object.keys(images).filter(key => key.startsWith(prefix)).sort();
  const namedCover = keys.find(key => /^cover\.[^/]+$/i.test(key.slice(prefix.length)));
  const selected = namedCover ?? keys[0];
  return selected ? images[selected] : undefined;
}
