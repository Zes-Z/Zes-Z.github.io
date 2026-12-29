import type { Language, LocalizedText } from '../types';
import { siteConfig } from '../../SiteConfig';

/** UI string dictionary for English (the key source of truth). */
const en = {
  'nav.archive': 'Archive',
  'nav.links': 'Friends',
  'nav.recipe': 'Recipes',

  'lang.name': 'English',
  'lang.switch': 'Language',

  'theme.light': 'Light',
  'theme.dark': 'Dark',

  'search.open': 'Search',
  'search.placeholder': 'Search posts and recipes…',
  'search.regex': 'Regex',
  'search.noResults': 'No matching results.',
  'search.count': 'results',
  'search.invalidRegex': 'Invalid regular expression',

  'menu.open': 'More links',
  'menu.label': 'Links',

  'home.pinned': 'Pinned',
  'home.projects': 'Projects',
  'project.directory': 'Project list',
  'project.about': 'About the project',
  'project.source': 'Source code',


  'archive.categories': 'Categories',
  'archive.all': 'All posts',
  'archive.noMatch': 'No posts match the current filters.',


  'post.toc': 'On this page',

  '404.title': 'Page not found',
  '404.desc': 'The page you are looking for does not exist or was removed.',
  '404.home': 'Go home',
} satisfies Record<string, string>;

export type UiKey = keyof typeof en;

/** UI string dictionary for Chinese. */
const zh: Record<UiKey, string> = {
  'nav.archive': '归档',
  'nav.links': '友链',
  'nav.recipe': '料理',
  'lang.name': '中文',
  'lang.switch': '语言',

  'theme.light': '明亮',
  'theme.dark': '暗黑',

  'search.open': '搜索',
  'search.placeholder': '搜索文章和料理…',
  'search.regex': '正则',
  'search.noResults': '没有匹配的结果。',
  'search.count': '条结果',
  'search.invalidRegex': '正则表达式无效',

  'menu.open': '更多链接',
  'menu.label': '链接',

  'home.pinned': '置顶文章',
  'home.projects': '项目',
  'project.directory': '项目目录',
  'project.about': '项目介绍',
  'project.source': '项目源码',


  'archive.categories': '分类',
  'archive.all': '归档',
  'archive.noMatch': '没有符合当前筛选的文章。',


  'post.toc': '本页目录',

  '404.title': '页面不存在',
  '404.desc': '你访问的页面不存在或已被移除。',
  '404.home': '回到首页',
};

/** UI string dictionary for Japanese. */
const ja: Record<UiKey, string> = {
  'nav.archive': 'アーカイブ',
  'nav.links': '友達リンク',
  'nav.recipe': '料理',

  'lang.name': '日本語',
  'lang.switch': '言語',

  'theme.light': 'ライト',
  'theme.dark': 'ダーク',

  'search.open': '検索',
  'search.placeholder': '記事やレシピを検索…',
  'search.regex': '正規表現',
  'search.noResults': '一致する結果がありません。',
  'search.count': '件',
  'search.invalidRegex': '正規表現が無効です',

  'menu.open': 'その他のリンク',
  'menu.label': 'リンク',

  'home.pinned': 'ピン留め記事',
  'home.projects': 'プロジェクト',
  'project.directory': 'プロジェクト一覧',
  'project.about': 'プロジェクト紹介',
  'project.source': 'ソースコード',


  'archive.categories': 'カテゴリ',
  'archive.all': 'すべての記事',
  'archive.noMatch': '条件に一致する記事がありません。',


  'post.toc': '目次',

  '404.title': 'ページが見つかりません',
  '404.desc': 'お探しのページは存在しないか、削除されました。',
  '404.home': 'ホームへ戻る',
};

const dictionaries: Record<Language, Record<UiKey, string>> = { en, zh, ja };

export function t(lang: Language, key: UiKey): string {
  return dictionaries[lang][key] ?? en[key];
}

/** Pick the best available language from a localized field. */
export function localize(field: LocalizedText | undefined, lang: Language): string {
  if (field === undefined) return '';
  if (typeof field === 'string') return field;
  const order: Language[] = [lang, siteConfig.defaultLang, 'en', 'zh', 'ja'];
  const keyOf = (l: Language) => (l === 'en' ? 'eng' : l === 'zh' ? 'cn' : 'ja');
  for (const l of order) {
    const value = field[keyOf(l)];
    if (value) return value;
  }
  return '';
}
