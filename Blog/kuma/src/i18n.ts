import type { Language } from '@theme-root/SiteConfig';

export const languages = { zh: '中文', en: 'English', ja: '日本語' };
export const sections = ['timeline', 'research', 'projects', 'publications', 'courses', 'skills'] as const;

export const themeLabels = {
  zh: { dark: '切换至深色主题', light: '切换至浅色主题' },
  en: { dark: 'Switch to dark theme', light: 'Switch to light theme' },
  ja: { dark: 'ダークテーマに切り替え', light: 'ライトテーマに切り替え' },
} satisfies Record<Language, Record<'light' | 'dark', string>>;

type Messages = {
  title: string;
  about: string;
  email: string;
  source: string;
  empty: string;
  tabs: Record<typeof sections[number], string>;
};

export const messages: Record<Language, Messages> = {
  zh: {
    title: '在时的个人主页', about: '关于我', email: '邮箱', source: '项目链接', empty: '暂无记录',
    tabs: {
      timeline: '学术经历', research: '研究方向', projects: '个人项目',
      publications: '发表论文', courses: '自学课程', skills: '掌握技能',
    },
  },
  en: {
    title: 'Academic profile', about: 'About me', email: 'Email', source: 'Project link', empty: 'No entries yet.',
    tabs: {
      timeline: 'Timeline', research: 'Research', projects: 'Projects',
      publications: 'Publications', courses: 'Self-study', skills: 'Skills',
    },
  },
  ja: {
    title: '在時のプロフィール', about: '自己紹介', email: 'メール', source: 'プロジェクトリンク', empty: 'まだ掲載されていません。',
    tabs: {
      timeline: '経歴', research: '研究分野', projects: 'プロジェクト',
      publications: '発表論文', courses: '自主学習', skills: 'スキル',
    },
  },
};
