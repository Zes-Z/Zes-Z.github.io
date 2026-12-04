type Language = 'zh' | 'en' | 'ja';
export interface FriendGroup { name: string; description: string; items: { name: string; description: string; link: string }[] }

function localized(value: unknown, lang: Language): string {
  if (typeof value === 'string') return value.trim();
  if (!value || typeof value !== 'object') return '';
  const values = value as Record<string, unknown>;
  const text = values[lang] ?? values[lang === 'zh' ? 'cn' : lang === 'en' ? 'eng' : 'ja'] ?? values.zh ?? values.cn ?? values.en ?? values.eng ?? values.ja;
  return typeof text === 'string' ? text.trim() : '';
}

/** Public friend.json accepts grouped entries and a plain list; all themes share the same language rules. */
export function friendGroups(source: unknown, lang: Language = 'zh'): FriendGroup[] {
  if (!Array.isArray(source)) throw new TypeError('friend.json 必须为友链数组或分组数组。');
  const groups: FriendGroup[] = [];
  const read = (entry: any) => {
    if (!entry || entry.draft === true) return [];
    const name = localized(entry.name, lang);
    const link = typeof entry.link === 'string' ? entry.link.trim() : '';
    let url: URL;
    try { url = new URL(link); } catch { return []; }
    if (!name || !['http:', 'https:'].includes(url.protocol)) return [];
    return [{ name, description: localized(entry.desc ?? entry.description, lang), link }];
  };
  let ungrouped: unknown[] = [];
  const flush = () => {
    const items = ungrouped.flatMap(read);
    if (items.length) groups.push({ name: '', description: '', items });
    ungrouped = [];
  };
  for (const entry of source) {
    if (entry && Array.isArray(entry.items)) {
      flush();
      if (entry.draft === true) continue;
      const items = entry.items.flatMap(read);
      if (items.length) groups.push({ name: localized(entry.name, lang), description: localized(entry.desc ?? entry.description, lang), items });
    } else ungrouped.push(entry);
  }
  flush();
  return groups;
}
