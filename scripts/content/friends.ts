export type FriendLanguage = 'zh' | 'en' | 'ja';

export interface Friend {
  id: string;
  name: string;
  description: string;
  avatar: string;
  link: string;
  about: string;
  story: string;
}
export interface FriendGroup { name: string; description: string; items: Friend[] }

export const friendMessages = {
  zh: { listTitle: '朋友，常联系', profile: '个人概览', about: '关于 TA', story: '故事', sections: '友链信息', visit: '访问网站', emptyAbout: '暂时没有更多介绍。', emptyStory: '故事还没写下。' },
  en: { listTitle: 'Friend forever', profile: 'Profile', about: 'About', story: 'Story', sections: 'Friend details', visit: 'Visit website', emptyAbout: 'No additional introduction yet.', emptyStory: 'The story is yet to be written.' },
  ja: { listTitle: '友達、一期一会', profile: 'プロフィール', about: '紹介', story: '物語', sections: '友達の情報', visit: 'サイトを開く', emptyAbout: '詳しい紹介はまだありません。', emptyStory: '物語はこれから。' },
} as const;

function object(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function localized(value: unknown, lang: FriendLanguage, fallback = true): string {
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) {
    const selected = value[(['zh', 'en', 'ja'] as const).indexOf(lang)];
    if (typeof selected === 'string') return selected.trim();
    return fallback ? value.find((item): item is string => typeof item === 'string' && !!item.trim())?.trim() ?? '' : '';
  }
  const values = object(value);
  if (!values) return '';
  const keys = [lang, lang === 'zh' ? 'cn' : lang === 'en' ? 'eng' : 'ja'];
  if (fallback) keys.push('zh', 'cn', 'en', 'eng', 'ja');
  for (const key of keys) if (typeof values[key] === 'string') return (values[key] as string).trim();
  return '';
}

function website(value: unknown): string {
  if (typeof value !== 'string') return '';
  const link = value.trim();
  return /^https?:\/\//i.test(link) && URL.canParse(link) ? link : '';
}

function isFriend(entry: Record<string, unknown>): boolean {
  return ['name', 'avatar', 'link', 'url', 'description', 'desc', 'about', 'story'].some(key => {
    if (typeof entry[key] === 'string' || Array.isArray(entry[key])) return true;
    const value = object(entry[key]);
    return value && ['zh', 'en', 'ja', 'cn', 'eng'].some(lang => typeof value[lang] === 'string');
  });
}

/** Read the ordered list of name/desc/link/avatar entries, including older groups and maps. */
export function friendGroups(source: unknown, lang: FriendLanguage = 'zh', flatListTitle = ''): FriendGroup[] {
  const groups: FriendGroup[] = [];
  let sequence = 0;
  const read = (value: unknown, key = ''): Friend[] => {
    const entry = object(value);
    if (!entry || entry.draft === true || !isFriend(entry) || Array.isArray(entry.items) || object(entry.items)) return [];
    const name = localized(entry.name, lang) || key.replace(/[-_]+/g, ' ').trim();
    if (!name) return [];
    const id = key || (typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : `friend-${sequence}`);
    sequence += 1;
    const description = localized(entry.desc ?? entry.description, lang, false);
    return [{
      id, name, description,
      link: website(entry.link ?? entry.url),
      avatar: typeof entry.avatar === 'string' ? entry.avatar.trim() : '',
      about: localized(entry.about, lang, false) || description,
      story: localized(entry.story, lang, false),
    }];
  };
  const readGroup = (entry: Record<string, unknown>, name = ''): FriendGroup[] => {
    if (entry.draft === true) return [];
    const members = object(entry.items);
    const items = Array.isArray(entry.items) ? entry.items.flatMap(value => read(value))
      : members ? Object.entries(members).flatMap(([key, value]) => read(value, key)) : [];
    return items.length ? [{
      name: localized(entry.title ?? entry.name, lang) || name,
      description: localized(entry.description ?? entry.desc, lang, false), items,
    }] : [];
  };
  if (!Array.isArray(source)) {
    const entries = object(source);
    if (!entries) throw new TypeError('friend.json 应为友链条目数组，或使用旧版友链对象。');
    if (Array.isArray(entries.items) || object(entries.items)) return readGroup(entries);
    const items = Object.entries(entries).flatMap(([key, value]) => read(value, key));
    if (items.length) groups.push({ name: '', description: '', items });
    for (const [name, value] of Object.entries(entries)) {
      const group = object(value);
      if (!group || group.draft === true) continue;
      if (Array.isArray(group.items) || object(group.items)) {
        groups.push(...readGroup(group, name));
        continue;
      }
      if (isFriend(group)) continue;
      const items = Object.entries(group).flatMap(([key, value]) => read(value, key));
      if (items.length) groups.push({ name, description: '', items });
    }
    return groups;
  }
  let ungrouped: unknown[] = [];
  const flush = () => {
    const items = ungrouped.flatMap(value => read(value));
    if (items.length) {
      groups.push({ name: groups.length === 0 ? flatListTitle : '', description: '', items });
    }
    ungrouped = [];
  };
  for (const value of source) {
    const entry = object(value);
    if (entry && (Array.isArray(entry.items) || object(entry.items))) {
      flush();
      groups.push(...readGroup(entry));
    } else ungrouped.push(value);
  }
  flush();
  return groups;
}
