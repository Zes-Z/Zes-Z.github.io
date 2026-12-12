/** Shared metadata policy. Theme schemas validate this data and adapt its presentation. */
export const CONTENT_DEFAULTS = Object.freeze({
  category: '随笔', draft: false, pined: 0,
  projectIndex: '99',
});

export function contentField(data: Record<string, unknown>, canonical: string, legacy?: string): unknown {
  return Object.hasOwn(data, canonical) ? data[canonical] : legacy ? data[legacy] : undefined;
}

export function contentTags(value: unknown): string[] {
  return (Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : []).map(value => String(value).trim()).filter(Boolean);
}

export function contentImage(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

export function normalizeProjectData(data: Record<string, unknown>) {
  const rawDate = contentField(data, 'date', 'year');
  const date = rawDate instanceof Date ? rawDate.toISOString().slice(0, 10) : String(rawDate ?? '');
  const category = String(contentField(data, 'category', 'role') ?? '');
  return {
    ...data,
    index: String(contentField(data, 'index', 'order') ?? CONTENT_DEFAULTS.projectIndex),
    date, category,
    // Runtime aliases keep older imported themes compatible; stored YAML uses date/category.
    year: date, role: category,
    summary: String(contentField(data, 'summary', 'description') ?? ''),
    tags: contentTags(contentField(data, 'tags', 'tag')),
    cover: contentImage(data.cover), draft: data.draft ?? CONTENT_DEFAULTS.draft,
  };
}

/** Public pin order: zero disables pinning; 1–3 select the display order. */
export function postPin(data: Record<string, unknown>): number {
  if (Object.hasOwn(data, 'pined')) {
    if (!Number.isInteger(data.pined) || Number(data.pined) < 0 || Number(data.pined) > 3) {
      throw new Error('post.pined must be an integer from 0 to 3');
    }
    return Number(data.pined);
  }
  if (!data.homepined && !data.homeFeatured && !data.pinned) return CONTENT_DEFAULTS.pined;
  const order = Number(data.pinedOrder ?? data.pinned ?? 1);
  return Number.isInteger(order) && order >= 1 && order <= 3 ? order : 1;
}
