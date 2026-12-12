import type { L10n } from '../types';
import { siteConfig } from '../../SiteConfig';

/**
 * 一个键 × 三语。新增语言时只改这里和 Lang 类型。
 */
export const messages = {
  'nav.home': { zh: '首页', en: 'Home', ja: 'ホーム' },

  'content.projects': { zh: '项目', en: 'Projects', ja: 'プロジェクト' },
  'content.posts': { zh: '文章', en: 'Posts', ja: '記事' },
  'content.projects.empty': { zh: '项目正在酝酿中。', en: 'Projects are taking shape.', ja: 'プロジェクトは準備中です。' },
  'content.posts.empty': { zh: '文字还在路上。', en: 'Stories are on their way.', ja: '記事は準備中です。' },
  'content.portfolio': { zh: '作品集', en: 'Portfolio', ja: '作品集' },
  'content.mediaCount': { zh: '项影像', en: 'media', ja: '点の作品' },
  'content.openImage': { zh: '查看原图', en: 'View original image', ja: '元の画像を表示' },
  'content.reader': { zh: '内容阅读', en: 'Content reader', ja: 'コンテンツを読む' },
  'content.date': { zh: '日期', en: 'Date', ja: '日付' },
  'content.location': { zh: '地点', en: 'Location', ja: '場所' },
  'content.photographer': { zh: '摄影', en: 'Photographer', ja: '撮影者' },
  'content.category': { zh: '分类', en: 'Category', ja: 'カテゴリ' },
  'content.expand': { zh: '展开', en: 'Show more', ja: 'もっと見る' },
  'content.collapse': { zh: '收起', en: 'Show less', ja: '折りたたむ' },


  'hero.scroll.dawn': siteConfig.hero.scrollCue.dawn,
  'hero.scroll.sea': siteConfig.hero.scrollCue.sea,
  'hero.scroll.star': siteConfig.hero.scrollCue.star,
  'hero.downloadCv': { zh: '下载简历', en: 'Download CV', ja: '履歴書をダウンロード' },
  'hero.email': { zh: '写信', en: 'Email me', ja: 'メールする' },
  'hero.github': { zh: 'GitHub', en: 'GitHub', ja: 'GitHub' },



  'harbor.title': { zh: '下次再见。', en: 'See you.', ja: 'またね。' },
  'harbor.intro': { zh: '感谢来访。', en: 'Thanks for your visit.', ja: 'ご訪問ありがとうございます。' },
  'harbor.contact': { zh: '漂流瓶', en: 'Message in a bottle', ja: '漂流瓶' },
  'harbor.email': { zh: '复制邮箱', en: 'Copy email', ja: 'メールをコピー' },
  'harbor.backToTop': { zh: '回到水面', en: 'Back to surface', ja: '水面へ戻る' },

  'footer.rights': { zh: '保留所有想念', en: 'All longing reserved', ja: '想いは、すべて保留' },
  'footer.built': { zh: '用 Astro 和一点点夜色做成', en: 'Made with Astro and a little night', ja: 'Astro と少しの夜でできています' },

  'theme.star': { zh: '星空', en: 'Starfield', ja: '星空' },
  'theme.sea': { zh: '海月', en: 'Sea Moon', ja: '海月' },
  'theme.dawn': { zh: '朝凪', en: 'Morning Calm', ja: '朝凪' },
  'theme.switch': { zh: '切换世界', en: 'Switch world', ja: '世界を変える' },
  'lang.switch': { zh: '语言', en: 'Language', ja: '言語' },
  'orb.label': { zh: '单击切换主题', en: 'Click to change theme', ja: 'クリックでテーマを切り替え' },
  'orb.hint': { zh: '切换主题', en: 'Change theme', ja: 'テーマ切替' },
  'avatar.label': { zh: '单击切换语言，长按展开个人链接，右键返回首页；Alt+L 切换语言', en: 'Click to change language. Hold for personal links. Right-click to return home. Alt+L changes language.', ja: 'クリックで言語切替、長押しでリンク、右クリックでホームへ。Alt+Lでも言語切替' },
  'avatar.hint': { zh: '单击：切换语言 · 长按：个人链接 · 右键：返回首页', en: 'Click: language · Hold: links · Right-click: home', ja: 'クリック：言語 · 長押し：リンク · 右クリック：ホーム' },
  'avatar.links': { zh: '个人链接', en: 'Personal links', ja: '個人リンク' },
  'avatar.pending': { zh: '待配置', en: 'Not configured', ja: '未設定' },

  'aria.theme': { zh: '切换主题世界', en: 'Switch theme world', ja: 'テーマの世界を切り替える' },
  'aria.close': { zh: '关闭', en: 'Close', ja: '閉じる' },
  'aria.previous': { zh: '上一个', en: 'Previous', ja: '前へ' },
  'aria.next': { zh: '下一个', en: 'Next', ja: '次へ' },

  'toast.copied': { zh: '已复制，等你来信。', en: 'Copied. I will wait for your letter.', ja: 'コピーしました。手紙、待っています。' },
  '404.title': { zh: '这里什么都没有。', en: 'Nothing here.', ja: 'ここには何もない。' },
  '404.desc': {
    zh: '你可能漂到了地图之外。',
    en: 'You may have drifted off the map.',
    ja: '地図の外に流れ着いたようです。',
  },
  '404.home': { zh: '回到岸边', en: 'Back to shore', ja: '岸へ戻る' },
} satisfies Record<string, L10n>;

export type MessageKey = keyof typeof messages;
