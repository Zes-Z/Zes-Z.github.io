# Zs4u

一个清新的三语 Astro 博客主题。One theme, three languages, two color moods.

- **三语切换** — English / 中文 / 日本語,URL 前缀路由(`/en` `/zh` `/ja`),UI 文案与正文同步切换
- **文件夹式多语内容** — 每篇文章一个文件夹,内含各语种 `.md` 与文章图片,便于管理
- **明亮 / 暗黑双模式** — localStorage 持久化,无闪烁加载
- **正则搜索** — 顶部导航搜索按钮弹出面板,支持普通/正则两种模式、命中高亮与键盘导航
- **archive 归档页** — 顶部**分类胶囊(单选,含每类篇数)**;未筛选时按年份倒序的时间线,选中某个分类后切换为瀑布流(每行 1–3 个文章块,2:3 / 3:2 / 1:1 三种图片比例,角落显示文章名与日期)
- **Home 首页** — 全屏图柔和淡入淡出 → 置顶文章块(主图展示)
- **About Zes** — 首页首图右下角链接至独立个人站
- **友链页** — 全屏淡入图 + 好友块(每行 2–3 列,左图右两行文字)
- **RSS 订阅** — 三语各生成 RSS 2.0 订阅源,顶栏链接块提供 RSS 入口 + `<head>` 自动发现
- **顶栏链接块** — 顶栏最左侧带「链接」文字的按钮,展开后竖向排出一列彩色图标,收纳 GitHub / 邮箱 / 云盘 / 微信 / RSS(条目可在 `SiteConfig.ts` 自由增改)
- **文章能力** — Markdown + GFM、数学公式(KaTeX)、图片、视频、Shiki 代码高亮;支持 callout 提示框、定义列表、任务清单、脚注
- **阅读体验** — 文章页顶部细进度条 + 右侧吸顶大纲(TOC),随滚动高亮
- **全局** — 所有页面保留比例侧边留白;所有板块化对象统一圆角

## 快速开始

```bash
pnpm install        # 安装依赖
pnpm dev            # 开发服务器 http://localhost:4321
pnpm build          # astro check + astro build
pnpm preview        # 预览生产构建
pnpm newpost        # 交互式新建文章(自动盖章 pubDate)
pnpm newrecipe "菜名" # 创建三语料理草稿
pnpm newport        # 交互式新建作品集文件夹、三语 Markdown 和 mediameta.json
```

相册照片与作品集存放在 `src/content/album/`。

根目录普通照片的元信息保存在 `mediameta.json`；每个作品集文件夹使用 `mediameta.json` 保存照片元信息，使用 `zh.md`、`en.md`、`ja.md` 保存三语作品集标题、分类、封面等 frontmatter 和正文（日语页面路由仍为 `/ja/`）。照片元信息以文件名为键，包含 `draft`、`type`、`category`、`tag`、`location`、`date`、`photographer`、`title: [英文, 中文, 日文]`、`description`、`text: [中文, 英文, 日文]`、`exif` 和 `related`。照片与作品集各自的 `draft` 独立控制显示；`heroImage` 为作品集封面文件名。`pnpm dev`、`pnpm build` 或 `pnpm gallery:sync` 会根据媒体文件更新 `mediameta.json`、读取 EXIF 并补齐同作品集照片的 `related`。在作品集 Markdown 正文中写 `<!-- photo:IMG_1198_1.JPG -->` 可把指定照片插入文字之间；未指定的照片会自动接在正文之后。旧 `portfolio.md` 会在首次同步时迁移到新文件结构。

要求 Node.js >= 24 和 pnpm 12。`pnpm-workspace.yaml` 已放行 esbuild 和 sharp 的构建脚本。

## 部署到 GitHub Pages

项目自带自动部署工作流 `.github/workflows/deploy.yml`:push 到 `main`(或手动触发)即构建并发布到 Pages。

使用前:

1. 仓库 **Settings → Pages → Source** 选择 **GitHub Actions**;
2. **base 自动推导**:构建时会根据仓库自动加子路径——项目页(`user.github.io/<repo>`)自动用 `/<repo>/`,用户页(`user.github.io`)用 `/`;也可用环境变量 `ASTRO_BASE` 手动指定;
3. 建议把根目录 `SiteConfig.ts` 的 **`siteUrl`** 改成你的真实站点地址(RSS 与规范链接会用到,如 `https://user.github.io/<repo>/`)。

## 站点配置

所有站点级自定义集中在根目录 `SiteConfig.ts`:站点名称/副标题/描述(三语)、favicon、默认语言、全屏图、置顶数量等。

站点与友链头像统一放在公共 `content/avatar/`，简历放在 `content/resume/`；配置路径使用 `/avatar/…`、`/resume/…`。导出独立主题后位于 `src/content/`。壁纸等主题素材继续保留在 `public/`。

### 顶部导航

导航栏由 `SiteConfig.ts` 的 `nav` 数组驱动,可自由增改条目(内置页面用函数生成各语言路径,外链直接写 URL):

```ts
nav: [
  {
    label: { cn: '首页', eng: 'Home', ja: 'ホーム' },
    href: (lang) => `/${lang}`,
    avatar: '/avatar/bear sun.jpg',
    children: [/* GitHub / Email / WeChat / 云盘 / RSS */],
  },
  { label: { cn: '友链', eng: 'Friends', ja: '友達' }, href: (lang) => `/${lang}/links`, icon: 'friends' },
  { label: { cn: '归档', eng: 'Archive', ja: 'アーカイブ' }, href: (lang) => `/${lang}/archive`, icon: 'database' },
  { label: { cn: '相册', eng: 'Album', ja: '写真集' }, href: (lang) => `/${lang}/album`, icon: 'album' },
  { label: { cn: '料理', eng: 'Recipes', ja: '料理' }, href: (lang) => `/${lang}/recipe`, icon: 'recipe' },
],
```

- `href` 可以是字符串,也可以是接收当前语言的函数;`external: true` 会在新标签页打开;
- `icon` 取值见下方「图标」一节;
- **头像条目**：单击回首页，长按 560ms 展开联系子项，键盘 ↓ 展开；移动端头像常驻顶部。普通分组条目单击展开面板;
  当子项之一正好是当前页时,父项也会高亮。

联系与普通分组共用 `src/components/NavMenu.astro`，面板都是 `.nav-submenu.nav-submenu--icons`(竖向、图标-only、宽度自适应、水平居中于触发块)。

- **不常驻**:头像长按或分组单击时展开;页面一滚动(超过 `20px`)就自动收回;
  另外点击别处、按 `Esc`、点击面板内链接也会收回;
- 触发按钮上的文字滚动后会像导航项一样收起,悬停胶囊时再滑出;窄屏(≤700px)只留图标。

### 搜索右侧的链接块

原来位于页脚的图标栏已移除,其条目由 `SiteConfig.ts` 的 `menu` 数组驱动,
在顶栏右侧渲染成一个带「链接」文字的按钮,点开向下弹出面板:

顶栏控件顺序为:**「链接」→ 语言 → 搜索 → 主题**。

```ts
menu: [
  { icon: 'github', href: 'https://github.com/you', label: { cn: 'GitHub' } },
  { icon: 'email', href: 'mailto:you@example.com', label: { cn: '邮箱' } },
  { icon: 'rss', href: (lang) => `/${lang}/rss.xml`, label: { cn: 'RSS' } },
  { icon: 'link', href: 'https://example.com', label: { cn: '任意外链' } },
  // 微信:点击复制微信号,不做跳转
  { icon: 'wechat', wechatId: 'your-wechat-id', href: '#', label: { cn: '微信' } },
],
```

这个面板是**图标-only** 的:展开后竖向排出一列圆形图标按钮,不显示文字。
`label` 仍然必须写——它只用于无障碍(`aria-label` / 读屏),不会显示在页面上。

`icon` 可选 `github` / `email` / `cloud` / `wechat` / `rss` / `link`(link 为通用图标);
`href` 可以是字符串,也可以是接收当前语言的函数。

> 顶栏控件一律不给 `title`(避免出现浏览器悬停提示),可访问名称统一走 `aria-label`。

### 面板背景(与顶栏"同源但不同款")

展开面板沿用主导航的视觉语言,但刻意做出区分,避免看起来像顶栏的复制品:

| | 顶栏胶囊(滚动后) | 展开面板 |
| --- | --- | --- |
| 底色 | `color-mix(--bg 72%, transparent)` | `color-mix(--surface 80%, --bg)`(更实) |
| 模糊 | `blur(12px)` | `blur(14px) saturate(1.35)` |
| 圆角 | `999px`(胶囊) | `var(--radius-lg)`(24px) |

要调整就改 `src/components/Header.astro` 里 `.nav-submenu` 的这几项。

## 内容格式

### 文章(`src/content/post/<slug>/`)

**每篇文章一个文件夹**,里面是各语种的 `.md` 文件与文章图片:

```text
src/content/post/
└─ hello-zs4u/
   ├─ zh.md      ← 中文
   ├─ en.md      ← English
   ├─ ja.md      ← 日本語
   ├─ cover.svg  ← 文章封面(及正文用到的图片)
   └─ ...
```

每个语言文件的 YAML 导言区:

```markdown
---
title: 你好,Zs4u        # 本语言标题
category: 技术          # 必填,且只能有一个(三个文件保持一致)
tag: [Astro, 主题]      # 可为空,支持多个
description: 文章简介……
pubDate: 2026-08-21     # 可省略:自动读取文件创建时间(如 2026/8/21)
postImage: ./cover.svg  # 封面图,相对路径指向本文件夹
homepined: true         # 首页置顶区以主图展示
pinedOrder: 1           # 置顶顺序(越小越靠前)
draft: false
---
(正文 Markdown……)
```

说明:

- 文件名即语言:`zh.md` / `en.md` / `ja.md`
- `category`、`tag`、`postImage`、`homepined`、`pinedOrder`、`draft` 在三个语言文件中保持一致
- **数学公式**:行内 `$e^{i\pi}+1=0$`,独立公式 `$$\int …$$`(KaTeX 渲染)
- **图片**:放在文章文件夹内,正文写相对路径 `![alt](./img.png)`,构建时自动解析并优化;支持 **jpg / jpeg / png**(含大写扩展名,如 `IMG_001.JPG`)、webp、gif、svg、avif;也可用 `/images/...` 绝对路径或外链
- **视频**:正文直接写 `<video controls src="...">`,也支持 iframe 嵌入
- 没有 `pubDate` 时,自动读取文件创建时间
- `pnpm newpost` 会按此结构一次生成文件夹与三个语言文件

#### 正文支持语法

除标准 Markdown + GFM(表格 / 任务清单 / 脚注 / 删除线)外,还支持:

- **Callout 提示框**(Obsidian 风格,标题用加粗首行):
  ```markdown
  :::tip
  **技巧标题**
  提示内容……
  :::
  ```
  类型:`:::note`(蓝)、`:::tip`(绿)、`:::important`(紫)、`:::warning`(琥珀)、`:::caution`(红)。
- **定义列表**:
  ```markdown
  术语
  : 定义一
  : 定义二
  ```
- **任务清单** 支持 `- [ ] 待办` 和 `- [x] 已完成`。点击方框或文字切换，刷新后保留本机勾选状态。
- **脚注**:`文字[^1]` + 文末 `[^1]: 说明`
- **标题会自动生成锚点 id**,供右侧大纲跳转。
- **代码块增强**:顶栏左侧显示语言标签,支持 `title="文件名"` 显示文件名,右上角复制按钮:
  ````markdown
  ```python title="main.py"
  # 代码……
  ```
  ````
- **图片**:`![alt](./图片.jpg)` 相对路径指向文章文件夹内与 `.md` 同级别的图片(支持 jpg/png/webp 等与中文文件名),构建时自动解析优化;绝对路径 `/images/...` 或外链也可。

### 阅读体验(文章页)

- **顶部进度条**:阅读时顶部有一条细进度条,随滚动位置填充;
- **右侧大纲(TOC)**:文章 h2–h4 标题生成吸顶大纲,随滚动高亮当前章节;窄屏(<1024px)自动隐藏。

### 首页项目

项目读取 `project/<slug>/{zh,en,ja}.md`。在 YAML 中填写可选的 `website`，日期和标签旁会显示网站入口。没有展示网站时使用 `link` 和 `linkLabel`。正文中已写出的同一链接只显示一次。

### 料理

在工作区根目录运行 `pnpm newrecipe Zs4u "菜名"`，或在独立主题中运行 `pnpm newrecipe "菜名"`。工作区的料理位于 `content/recipe/`，独立导出后位于 `src/content/recipe/`。

```text
recipe/日式咖喱饭/
  zh.md
  en.md
  ja.md
  cover.webp
  step-1.webp
  step-2.webp
  step-3.webp
```

三份 Markdown 共用一个目录名和图片。每个语种独立发布，将对应文件的 `draft` 改为 `false` 后才会出现在列表、详情和搜索中。切换到尚未发布译文的语言时，会返回该语言的料理列表。

- `title`、`date`、`category`、`description`、`minutes` 和可选的 `cover` 用于列表和详情。日期写成 `YYYY-MM-DD`，图片路径相对于当前文件。
- `servings` 是基础份数。每项 `ingredients` 填写 `name`、`amount` 和可选的 `unit`。数字用量会按份数等比换算，文字用量如“少许”保持原样。三语食材保持相同顺序，便于切换语言时保留勾选。
- `steps` 按顺序写入 `title`、`text` 和可选的 `image`。页面只在有步骤图时显示图片开关。
- Markdown 正文为餐桌随笔，可用 `storyTitle` 设置标题。`note` 为可选的料理手记。

列表按日期倒序排列。从分类进入详情时，页尾的“下一道”限定在该分类内。只有一道料理时自动隐藏。

### 独立页面(`src/content/welcome-site/`)

供 `/{lang}/welcome-site` 这类"内容驱动"的静态页使用,内含
`zh.md` / `en.md` / `ja.md`,由 `getEntry('pages', '<lang>')` 读取后渲染 Markdown。

目前仓库里只有 `welcome-site`(首页左下角欢迎块指向的介绍页)。
原 About 单页已迁至独立的 `Web/flysea` Astro 项目，首页右下角的入口在 `SiteConfig.ts` 配置。

### 友链数据

`/{lang}/links` 通过 `SiteConfig.ts` 的 `friends` 读取公共 `content/friend.json`（独立导出后为 `src/content/friend.json`）。卡片按数组顺序显示，名称和简介支持普通字符串及 `zh/en/ja` 对象。头像位于 `content/avatar/`，网址或头像可以留空。

```json
[
  {
    "name": "朋友的站点",
    "desc": { "zh": "简短介绍", "en": "Introduction", "ja": "紹介" },
    "avatar": "/avatar/friend.jpg",
    "link": "https://example.com/"
  }
]
```

## 语言与主题切换

- **语言**:右上角地球图标按钮,**单击轮换** zh → en → ja → zh,直接跳转到当前页面的对应语言版本(无需弹列表)
- **主题**:太阳/月亮按钮,**单击切换** 明亮 ⇄ 暗黑;未手动选择时跟随系统偏好,选择持久化于 localStorage,并在 `BaseLayout` 中以内联脚本防闪屏

## 搜索

导航栏 🔍 按钮打开搜索面板:

- 默认**普通匹配**(子串、不区分大小写)
- 点击 `.*` 切换**正则模式**,按正则表达式实时匹配(非法表达式会提示)
- 命中片段高亮,↑↓ 选择、回车跳转、Esc 关闭
- 索引按语言生成于 `/zh/search-index.json` 等,面板按当前语言懒加载

## RSS 订阅

- 每种语言一个订阅源:`/en/rss.xml`、`/zh/rss.xml`、`/ja/rss.xml`(根 `/rss.xml` 重定向到默认语言)
- 每页 `<head>` 带 RSS 自动发现标签,顶栏链接块提供 RSS 入口
- 频道与条目使用当前语言的文章标题/简介,`pubDate` 为 RFC 822 格式

## archive 交互

- 顶部:分类**胶囊单选**(每组含篇数),选中后只显示该分类;点"全部"回到时间线
- 右侧:无筛选时按年份倒序时间线;有筛选时切换为瀑布流(宽屏 3 列 / 中屏 2 列 / 小屏 1 列)
- 瀑布流图片比例取自封面原图真实宽高比,映射到最近的 3:2 / 2:3 / 1:1
- 分类胶囊是真实链接(`/zh/archive?category=xxx`),可直接分享/收藏带筛选的地址

## 页面路由

| 路径 | 说明 |
| --- | --- |
| `/` | 直接渲染默认语言首页(不做跳转中转) |
| `/{lang}` | 首页(全屏淡入图 + 置顶文章) |
| `/{lang}/archive` | 归档(时间线 / 分类瀑布流) |
| `/{lang}/recipe` | 料理相册与分类筛选 |
| `/{lang}/recipe/{slug}` | 料理详情、食材清单和做法 |
| `/{lang}/links` | 友链 |
| `/{lang}/posts/{slug}` | 文章页(`{slug}` 支持多级,如 `电路学笔记/一、基本电路观念`) |
| `/{lang}/unknown` | 占位页 |
| `/{lang}/welcome-site` | 首页左下角欢迎块指向的介绍页 |
| `/{lang}/rss.xml` | RSS 2.0 订阅源(当前语言) |
| `/{lang}/search-index.json` | 搜索索引(构建产物) |
| `/rss.xml` | 301 到默认语言的订阅源 |

## 技术栈

Astro 7 · TypeScript · Tailwind CSS 4 · @astrojs/rss · unified(remark-gfm / remark-math / rehype-katex / rehype-raw / @shikijs/rehype)· 零前端框架(原生 JS 交互)。

结构上参考了 astro-astrofly(语言前缀路由与友链数据)、astro-theme-misthaven(主题切换与翻译表)、astro-tone(置顶网格与搜索面板)等开源模板的实现思路。

## 图标

图标统一放在 `public/icon/`(每个图标一个 `.svg`),通过 `src/icons/index.ts` 的
`iconSrc(name)` 直接生成 URL(`/icon/<name>.svg`,自动带部署 base 前缀)。
顶栏组件用 `<img src={iconSrc(name)}>` 读取,不再内联 SVG,也不再区分
`color/` 彩色层与单色兜底层。

- 新增图标:在 `public/icon/` 放 `<name>.svg`,然后在 `SiteConfig.ts` 里写 `icon: '<name>'`;
- 换图标:直接用同名文件覆盖 `public/icon/<name>.svg` 即可,不用改配置或组件;
- 搜索 / 主题 / 汉堡 这几个功能性按钮仍内联 `currentColor` 单色 SVG,
  以便在大图 Hero 上跟随文字变白;

### 顶栏图标配色

| 导航项 | 颜色 | | 「链接」面板 | 颜色 |
| --- | --- | --- | --- | --- |
| 首页 home | `#5FA8F5` / `#A8D8FC` | | 链接 link | `#4C6FE0` / `#7E9BF5` |
| 归档 archive | `#F0A93B` / `#FFC96B` | | GitHub | `#181717` (白圆底) |
| 友链 friends | `#2FA36B` / `#7BCB9E` | | 微信 | `#07C160` |
| 未知 unknown | `#8E86E8` | | RSS | `#F26522` |
| 语言 globe | `#79AEF5` / `#C6E0FB` | | | |

> 搜索 / 主题 / 汉堡 这几个**功能性按钮**仍是 `currentColor` 单色——
> 跟随文字色才能在大图 Hero 上正确变白。语言按钮使用 `public/icon/globe.svg`。

### 顶栏间距

所有间距收敛到同一套值(改 `src/components/Header.astro` 即可全局生效):

| 位置 | 值 | 选择器 |
| --- | --- | --- |
| 图标 ↔ 文字 | `5px` | `.nav-link`、`.icon-btn--label` 的 `gap` |
| 导航项之间 | `4px` | `.site-nav ul` 的 `gap` |
| 右侧动作按钮之间 | `4px` | `.header-actions` 的 `gap` |
| 导航区 ↔ 动作区 | `8px` | `.header-inner` 的 `gap` |

> 文字"收起 / 滑出"的动画走 `margin-left`,所以这些规则里 `margin-left` 一律为 `0`
> (静止间距只由 `gap` 提供),否则会出现 `gap + margin` 的双重间距。

### 浏览器翻译提示

语言用 URL 前缀路由,Chrome 每次切到另一种语言都会判定为"外语页"并弹翻译提示。
`BaseLayout` 的 `<head>` 里已加:

```html
<meta name="google" content="notranslate" />
```

它告诉浏览器"本页已是正确语言、不需要机器翻译",从根源上抑制该提示。
(站点本身不需要被机器翻译——三语内容都是人手写的。)

## 项目结构要点

- `SiteConfig.ts` — 站点级配置，包括导航、Hero 图和主题背景色。友链数据在工作区的 `content/friend.json`
- 根目录 `scripts/content/load-content.ts` 的 `zs4uLoader` 从多语文件夹生成 `id = <lang>/<slug>`，自动判定子文档与 `pubDate`。
- `src/utils/markdown.ts` — unified 渲染管线(指令、代码块工具栏、KaTeX、Shiki 双主题、TOC 收集)
- `src/components/ArchivePanel.astro` — 归档页筛选与瀑布流
- `src/pages/[lang]/album/[...path].astro` — 相册子页面路由;URL 结构仍包含分类、作品集和照片路径
- `scripts/create-content.ts`（工作区根目录）— `pnpm newpost`、`pnpm newrecipe` 和 `pnpm newport` 共用的内容创建入口

## 关于 `pubDate` 的注意事项

导言区没有写 `pubDate` 时,loader 会回落到**文件系统时间**(`birthtime`,不可用时取 `ctime`):

```ts
const info = await stat(filePath);
pubDate = info.birthtime || info.ctime;
```

这套兜底只在"文件本来就在本机创建"时符合预期。`git clone` 或 CI 检出后,
`birthtime` 会变成检出时间,于是所有未写 `pubDate` 的文章都会显示同一个日期,
排序也会一起失准。**建议每篇文章都显式写上 `pubDate`**(`pnpm newpost` 已自动盖章)。

首页和联系合并为圆形头像入口；留言导航已移除。友链使用原留言图标，文件已按用途改为 `public/icon/friends.svg`；旧 `message.svg`、`home.svg` 已清理。
