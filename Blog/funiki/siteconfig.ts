import { LANGS, type Lang } from './src/types';

/**
 * ————————————————————————————————————————————————
 *  funiki · siteconfig
 *  这里是整站唯一的「自定义中心」：头像、链接、座右铭、
 *  首屏比例、动画节奏……改这里就够了。
 * ————————————————————————————————————————————————
 */

export const siteConfig = {
  /* ---------------------------------- 站点 ---------------------------------- */
  site: {
    title: 'Funiki',
    titleZh: '浮尼记',
    description: { zh: "独立设计师与前端开发者。做品牌、做产品，也做自己觉得有趣的小东西。", en: "Independent designer and frontend developer. Building brands, products, and little things out of curiosity.", ja: "独立デザイナー兼フロントエンド開発者。ブランドやプロダクト、心惹かれる小さなものをつくっています。" },
    defaultLang: 'zh' as Lang,
    langs: LANGS,
    url: 'https://zes-z.github.io/funiki/',
    themeColor: '#ffffff',
  },

  /* ---------------------------------- 身份 ---------------------------------- */
  identity: {
    name: 'Funiki',
    displayName: { zh: '浮尼奇', en: 'Funiki', ja: 'フニキ' },
    /** 基础信息行的年龄 */
    age: 24,
    /** 地址旁的网页链接 */
    website: { label: 'funiki.design', url: 'https://zes-z.github.io/funiki/' },
    role: { zh: "独立设计师 & 前端开发者", en: "Independent designer & frontend developer", ja: "独立デザイナー & フロントエンド開発者" },
    bio: { zh: "做品牌、做产品，也做自己觉得有趣的小东西。相信好的设计是克制的，好的代码也是。", en: "I build brands, products, and little things I find interesting. Good design is thoughtful and restrained. So is good code.", ja: "ブランドやプロダクト、面白いと思う小さなものをつくっています。よいデザインは控えめで、よいコードも同じだと思っています。" },
    location: { zh: "杭州，中国", en: "Hangzhou, China", ja: "中国・杭州" },
    timezone: 'Asia/Shanghai',
    /** 头像：放在 public/ 下，建议 800×800 以上正方形 */
    avatar: '/favicon.jpeg',
    /** 头像的替代文字（给读屏 / SEO 用，不是图片地址） */
    avatarAlt: { zh: "Funiki 的黑白头像", en: "Black-and-white portrait of Funiki", ja: "Funiki のモノクロポートレート" },
    /** 简历：放在 public/ 下，文件名可含空格 */
    resume: '/kim cv.pdf',
    resumeLabel: { zh: "下载简历", en: "Download CV", ja: "履歴書をダウンロード" },
    resumeMeta: 'PDF · 110 KB',
    email: 'zzs234@yeah.net',
  },

  /* -------------------------------- 首屏（第一幅） -------------------------------- */
  hero: {
    /** 上半部分图像区占首屏高度的比例（0–1），下半部分自动补齐 */
    imageAreaRatio: 0.56,
    /** 首屏上半区的大图（放在 public/ 下，替换成你自己的图片即可） */
    coverImage: '/hero.jpg',
    /** 首屏大图的替代文字（给读屏 / SEO 用，不是图片地址） */
    coverAlt: { zh: "云海之上的雪山与日出", en: "Sunrise over snowy mountains and a sea of clouds", ja: "雲海の上に広がる雪山と日の出" },
    /** 头像直径的 clamp 值（位于上下两块之间的分界线上） */
    avatarSize: 'clamp(104px, 13vh, 140px)',
    /** 头像形状：'circle' | 'rounded' | 'arch' */
    avatarShape: 'circle',
    /** 座右铭每句展示时长后开始删除（毫秒） */
    motto: {
      lines: {
        zh: ['把好奇心做成日常。', '在代码与画面之间随机漫步。', '随心所欲，不逾矩。'],
        en: ['Make curiosity a daily habit.', 'Wandering between code and canvas.', 'Follow your heart, with care.'],
        ja: ['好奇心を、毎日の習慣に。', 'コードと風景のあいだを、気ままに歩く。', '心のままに、節度を忘れずに。'],
      },
      /** 逐字打出的速度（毫秒/字） */
      typeSpeed: 90,
      /** 逐字删除的速度（毫秒/字） */
      deleteSpeed: 30,
      /** 整句展示时长（毫秒） */
      hold: 3000,
      /** 删除后切换到下一句的停顿（毫秒） */
      gap: 1000,
    },
    scrollHint: { zh: "向下滚动", en: "Scroll down", ja: "下にスクロール" },
  },

  /* -------------------------------- 社交链接 -------------------------------- */
  /** 社交图标（首屏 / 左上角菜单 / 页脚共用）；icon: 'mailcolor' 会自动用邮箱地址 */
  socials: [
    { label: 'GitHub', icon: 'github', url: 'https://github.com/funiki' },
    { label: { zh: "邮件", en: "Email", ja: "メール" }, icon: 'mailcolor', url: 'mailto' },
    { label: { zh: "小红书", en: "Xiaohongshu", ja: "小紅書" }, icon: 'xiaohongshu', url: 'https://www.xiaohongshu.com/user/profile/funiki' },
    { label: 'Bilibili', icon: 'bilibili', url: 'https://space.bilibili.com/3490000000000000' },
  ],

  /* ------------------------------ 左上角头像 & 菜单 ------------------------------ */
  dock: {
    /** 头像停靠后的直径（px） */
    size: 56,
    /** 距离视口左上角的距离（px） */
    offset: { x: 26, y: 24 },
    /** 弹出菜单的动效时长（秒） */
    openDuration: 0.44,
    closeDuration: 0.26,
  },

  /* --------------------------------- 各幅文案 --------------------------------- */
  sections: {
    friends: {
      index: '01',
      title: { zh: "友链", en: "Friends", ja: "友達のリンク" },
    },
    work: {
      index: '02',
      label: { zh: "Experience & Projects", en: "Experience & Projects", ja: "経験とプロジェクト" },
      title: { zh: "实习与项目", en: "Experience & Projects", ja: "経験とプロジェクト" },
      intro: { zh: "一些正在做、做过、和还没做完的事。左右拖动看看，点开读全文。", en: "Things I have built, am building, or have yet to finish. Drag to explore and open a card to read more.", ja: "これまでにつくったもの、進めているもの、まだ途中のもの。左右にドラッグし、カードを開いて読んでみてください。" },
      hint: { zh: "拖动 / 滚动查看更多", en: "Drag / scroll to explore", ja: "ドラッグ・スクロールでさらに見る" },
      railLabel: { zh: "项目列表", en: "Project list", ja: "プロジェクト一覧" },
    },
    life: {
      index: '03',
      label: { zh: "Life in Frames", en: "Life in Frames", ja: "日々のひとこま" },
      title: { zh: "生活切片", en: "Life in Frames", ja: "日々のひとこま" },
      intro: { zh: "相机快门按下的那些瞬间，偶尔还有几秒实况。", en: "Moments caught by the shutter, sometimes with a few seconds of life in motion.", ja: "シャッターで切り取った瞬間。ときには、数秒の動きも添えて。" },
      hint: { zh: "点开任意一张查看大图", en: "Open any image to see it in full", ja: "画像をクリックして大きく表示" },
      wallLabel: { zh: "生活图片", en: "Life photographs", ja: "日々の写真" },
    },
    thoughts: {
      index: '04',
      label: { zh: "Random Thoughts", en: "Random Thoughts", ja: "気ままな随筆" },
      title: { zh: "随想", en: "Random Thoughts", ja: "気ままな随筆" },
      intro: { zh: "一些没头没尾的念头，被装进不同的相框里。", en: "Loose thoughts, kept in frames of different shapes.", ja: "とりとめのない思いつきを、それぞれの額縁に。" },
      hint: { zh: "自动平移 · 悬停暂停 · 左右拖动 · 点开阅读全文", en: "Auto scroll · Hover to pause · Drag to explore · Open to read", ja: "自動スクロール · ホバーで一時停止 · 左右にドラッグ · クリックで読む" },
    },
    beyond: {
      label: { zh: "Beyond Work", en: "Beyond Work", ja: "仕事の、その先" },
      title: { zh: "个人扩展", en: "Beyond Work", ja: "仕事の、その先" },
      intro: { zh: "工作之外，构成我的那些东西。", en: "The things that make me who I am, beyond work.", ja: "仕事以外で、私をかたちづくるもの。" },
    },
    tail: {
      footerLine: { zh: "目前接受品牌与产品设计委托，也乐意做点没头没尾的小实验。", en: "Available for brand and product design, and always up for a curious little experiment.", ja: "ブランド・プロダクトデザインのご相談を受付中。気ままな小さな実験も歓迎です。" },
      backToTop: { zh: "回到顶部", en: "Back to top", ja: "ページ上部へ" },
      copyright: '© 2026 Funiki. Built with Astro, GSAP & a lot of coffee.',
    },
  },

  /** 两个独立条带：内容、方向、速度和悬停状态互不影响。 */
  bands: {
    craft: { words: ['Design', 'Code', 'foo', 'Coffee', 'Film', 'umi', 'Typography', 'Slow Tools'], duration: 42, reverse: false },
    life: { words: ['Coffee', 'Film', 'sea', 'Walking', 'skaura', 'toast', 'Design', 'Mountains', 'Curiosity'], duration: 48, reverse: true },
  },

  /* 页脚左下角的独立矩形图片；路径相对于本主题 public/，留空时隐藏。 */
  footer: {
    image: '/hero.jpg',
    imageAlt: { zh: "云海之上的雪山与日出", en: "Sunrise over snowy mountains and a sea of clouds", ja: "雲海の上に広がる雪山と日の出" },
    imagePosition: 'center',
  },

  /* -------------------------------- 尾幅扩展区 -------------------------------- */
  /* ------------------------------ 生活图片区（第三幅） ------------------------------ */
  life: {
    /** 桌面端列数；移动端自动 1–2 列 */
    columns: 3,
    /** 图片之间的间距（px） */
    gap: 18,
    /** 滚动进入时的上浮距离（px） */
    revealY: 42,
  },

  /* ------------------------------ 随想区（第四幅） ------------------------------ */
  thoughts: {
    /** 横向列表完整循环一圈的时长（秒），越大越慢 */
    marqueeDuration: 52,
    /** 每个相框的宽度 */
    itemWidth: 'clamp(220px, 22vw, 320px)',
    /** 相框的固定高度 */
    stripHeight: 'clamp(290px, 29vw, 370px)',
    mobileStripHeight: '300px',
  },

  /* --------------------------------- 动效参数 --------------------------------- */
  motion: {
    /** 是否启用平滑滚动 */
    smoothScroll: true,
    /** 平滑滚动的阻尼（越小越顺滑） */
    smoothScrollLerp: 0.1,
    /** 全局缓动 */
    ease: 'power3.out',
    /** 滚动显现的默认时长（秒） */
    revealDuration: 0.9,
    /** 滚动显现的错峰间隔（秒） */
    revealStagger: 0.07,
    /** 是否显示自定义光标（关闭时使用系统原生光标，更稳定） */
    customCursor: false,
  },
} as const;

export type SiteConfig = typeof siteConfig;
export default siteConfig;
