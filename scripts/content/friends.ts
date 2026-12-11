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
  zh: { groupName: '朋友', groupDescription: '常联系。', profile: '个人概览', about: '关于 TA', story: '故事', sections: '友链信息', visit: '访问网站', emptyAbout: '暂时没有更多介绍。', emptyStory: '故事还没写下。' },
  en: { groupName: 'Friends', groupDescription: 'Friendship forever.', profile: 'Profile', about: 'About', story: 'Story', sections: 'Friend details', visit: 'Visit website', emptyAbout: 'No additional introduction yet.', emptyStory: 'The story is yet to be written.' },
  ja: { groupName: '友達', groupDescription: '一期一会。', profile: 'プロフィール', about: '紹介', story: '物語', sections: '友達の情報', visit: 'サイトを開く', emptyAbout: '詳しい紹介はまだありません。', emptyStory: '物語はこれから。' },
} as const;

function object(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function localized(value: unknown, lang: FriendLanguage, fallback = true): string {
  if (typeof value === 'string') return value.trim();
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
  try { if (['http:', 'https:'].includes(new URL(link).protocol)) return link; } catch { /* An unfinished website does not hide the person. */ }
  return '';
}

/** Object keys identify friends; old lists, groups and locale aliases remain readable. */
export function friendGroups(source: unknown, lang: FriendLanguage = 'zh'): FriendGroup[] {
  const groups: FriendGroup[] = [];
  let sequence = 0;
  const read = (value: unknown, key = ''): Friend[] => {
    const entry = object(value);
    if (!entry || entry.draft === true) return [];
    const name = localized(entry.name, lang) || key.replace(/[-_]+/g, ' ').trim();
    if (!name) return [];
    const id = key || (typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : `friend-${sequence}`);
    sequence += 1;
    const description = localized(entry.description ?? entry.desc, lang, false);
    return [{
      id, name, description, link: website(entry.link),
      avatar: typeof entry.avatar === 'string' ? entry.avatar.trim() : '',
      about: localized(entry.about, lang, false) || description,
      story: localized(entry.story, lang, false),
    }];
  };
  if (!Array.isArray(source)) {
    const entries = object(source);
    if (!entries) throw new TypeError('friend.json 必须为以朋友标识为键的对象，或旧版友链数组。');
    const items = Object.entries(entries).flatMap(([key, value]) => read(value, key));
    const labels = friendMessages[lang];
    return items.length ? [{ name: labels.groupName, description: labels.groupDescription, items }] : [];
  }
  let ungrouped: unknown[] = [];
  const flush = () => {
    const items = ungrouped.flatMap(value => read(value));
    if (items.length) groups.push({ name: '', description: '', items });
    ungrouped = [];
  };
  for (const value of source) {
    const entry = object(value);
    if (entry && Array.isArray(entry.items)) {
      flush();
      if (entry.draft === true) continue;
      const items = entry.items.flatMap(value => read(value));
      if (items.length) groups.push({ name: localized(entry.name, lang), description: localized(entry.description ?? entry.desc, lang, false), items });
    } else ungrouped.push(value);
  }
  flush();
  return groups;
}
