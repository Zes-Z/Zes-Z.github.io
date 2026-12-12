# funiki

基于 Astro 5、GSAP、Lenis 的中英日三语个人站。首页包含个人介绍、三列友链、项目横向列表、照片与作品集纵深流、随想解体画廊和独立图片页脚。

## 运行

在 ZesBlog 根目录运行 `pnpm dev funiki`、`pnpm build funiki`。导出后的独立项目在自己的目录运行：

```bash
pnpm install
pnpm dev
pnpm check
pnpm build
pnpm preview
```

工作区中的内容来自 ZesBlog 的公共 `content/`；独立项目读取自己的 `src/content/`。依赖使用项目自己的 `package.json`，Markdown 与 Zes4U 使用相同的解析链及正文样式。类型、Vite 与图片缓存存放在系统临时目录。

站点头像放在公共 `content/avatar/`，简历放在 `content/resume/`；`SiteConfig.ts` 使用 `/avatar/…`、`/resume/…` 路径。Hero 图等主题素材保留在 `public/`。素材脚本仅在显式指定 `--only avatar` 或 `--only resume` 时重新生成共享头像或简历。

## 语言与文件结构

`/` 直接渲染 `SiteConfig.ts` 中的默认语言；`/zh/`、`/en/`、`/ja/` 是独立的语言页面。头像长按轮换语言，保留当前阅读位置、查询参数和段落锚点。部署在 `/funiki/` 等子路径时，链接与资源自动带上部署前缀。

```text
SiteConfig.ts                       个人信息、三语文案、图片及动效配置
astro.theme.config.mjs              Astro 语言与构建配置
src/
  types.ts                          Lang、语言名称与日期 locale
  i18n/
    index.ts                        文案查找与配置语言解析
    messages.ts                     通用界面与无障碍提示
  pages/
    index.astro                     默认语言首页
    [lang]/index.astro              生成 zh / en / ja 首页
  layouts/BaseLayout.astro          HTML 语言、SEO、片头与脚本
  components/
    HomePage.astro                  各语言共用的页面组装
    Dock.astro                      头像菜单、语言切换与操作说明
    Hero.astro                      个人介绍、座右铭、社交链接
    ProjectsRail.astro              当前语言的项目列表与阅读模板
    LifeWall.astro                  本地化照片、作品集与图片查看器
    ThoughtsWall.astro              当前语言的文章、子章节与阅读模板
    MarkdownArticle.astro           Zes4U 的阅读标题、元信息与正文布局
    Tail.astro                      独立字带、矩形图片与页脚
    Dock.astro / Sheet.astro         个人菜单与阅读器外壳
  utils/
    paths.ts                        语言路由与部署路径
    render-entry.ts                 Markdown 图片与同语言章节链接
    markdown.ts / album.ts          正文解析与照片、作品集读取
  scripts/                          动画、拖动、语言切换与阅读器交互
  styles/                           主题样式与 Zes4U 正文样式
  content.config.ts                 post / project 内容集合
```

## 配置文案

`SiteConfig.ts` 中的介绍、所在地、区块标题、提示和图片替代文字采用 `{ zh, en, ja }`。座右铭 `hero.motto.lines` 使用与 Zes4U 一致的原文列表，各语言共用。通用按钮与阅读器提示放在 `src/i18n/messages.ts`。修改图片、链接、动效参数时，保留原来的配置项即可。

```ts
sections: {
  friends: {
    index: '01',
    title: { zh: '友链', en: 'Friends', ja: '友達のリンク' },
  },
}
```

`hero.coverImage` 配置首页封面；`footer.image`、`footer.imageAlt`、`footer.imagePosition` 配置页脚独立矩形图片。`bands.craft` 和 `bands.life` 各自配置词语、速度、方向与悬停暂停。

## 内容维护

文章与项目沿用 Zes4U / Aitai 的语言文件结构，图片由同一对象的三个译文共享：

```text
content/                            独立项目中对应 src/content/
  post/<slug>/
    zh.md
    en.md
    ja.md
    cover.jpg
    <chapter>/zh.md                  可选子章节，同样支持 en.md / ja.md
  project/<slug>/
    zh.md
    en.md
    ja.md
    cover.jpg
  album/
    mediameta.json                   普通照片与视频的元信息
    <portfolio>/
      portfolio.md                  作品集标题、简介及封面
      mediameta.json                该作品集的照片元信息
      photo.jpg
  friend.json                       title 三语标题、items 朋友对象
```

每个页面仅列出对应语言且未标记 `draft` 的文章和项目。缺少某种译文时，不会把其他语言的正文混入列表；列表为空时显示当前语言的提示。旧的 `index.md` 或与项目目录同名的 Markdown 按中文处理。

文章可使用 `title`、`date` / `pubDate`、`image` / `postImage`、`description`、`tag`。项目使用 `title`、`date`、`summary`、`category`、`tags`、`cover`、`draft`、`link`、`linkLabel`、`index`；兼容旧 `year`、`role`、`order`，也支持 `video`。相对图片路径照常书写；章节链接可写成 `./chapter/{lang}.md`、`../index.md`，也支持标题锚点。按 Zes4U 的内容 ID 解析任意层级路径，显式指定其他语言时进入对应语言页面。每个 Markdown 文件单独渲染标题、目录和正文，子文章不拼入父文章，也不出现在首页列表。

相册字段与公共数据约定一致：`title` 的数组顺序为 `[en, zh, ja]`，`text` 为 `[zh, en, ja]`，也可使用语言对象。公共 `friend.json` 使用 `{ "title": ["朋友，常联系", "Friend forever", "友達、一期一会"], "items": { "cyou-daii": { … } } }` 结构，`title` 按 `[zh, en, ja]` 显示副标题，`items` 的键作为朋友标识与默认显示名（连字符转为空格），昵称可选填 `name`；`description`、`about`、`story` 按 `zh/en/ja` 填写，兼容旧分组标题键、平铺对象、数组、`desc` 与 `cn/eng/ja`。卡片保持 2:1，左侧头像、关于与故事切换右侧内容；公共头像位于 `content/avatar/`，未填故事显示当前语言的空状态。正文内容由作者提供译文，界面翻译不会改写原文。

## 交互

项目与文章列表支持自动平移、悬停暂停、拖动和单击阅读；项目滚动不包含倾斜效果。照片流保留纵深滚动和拖动，作品集封面打开对应分组；切图等待解码完成，预览与原图使用同一显示尺寸；打开作品集后不播放图片淡入动画。首页纵深图片流保留原有运动。文章阅读器沿用 Zes4U 的标题、元信息、正文排版和代码字体，支持代码复制、原图查看及章节链接，不显示上一篇 / 下一篇导航。

文章目录由 `src/scripts/reader-toc.ts` 在阅读器打开时根据 h2–h4 生成，桌面显示在正文左侧，独立滚动并高亮当前位置；点击目录只滚动阅读器。目录仅包含当前文章的 h2–h4，沿用 Markdown 渲染器生成的标题 ID，数学标题保留公式。与 Zes4U 一致，1024px 及以下收起左栏；没有对应标题时不显示空目录。

头像单击轮换语言（键盘 Alt+L），长按 560ms 打开个人链接（键盘 ArrowDown）；悬停或键盘聚焦显示操作说明。头像首次到达左上角时轻轻呼吸两次，并短暂显示三语切换提示，同一标签页内不重复提示；开启减少动态效果时只显示提示。头像菜单使用与 Zes4U 共用的缩放、淡入和逐项浮现动画。切换语言使用 Astro ClientRouter，保留页面位置、查询参数和章节锚点，不重新播放开场动画。每次页面切换会清理事件、定时器、图片流动画与滚动实例。随想列表超过拖动阈值后拦截本次点击，普通单击与键盘阅读正常。

随想区使用原生 WebGL 绘制横向循环图片带，左右边缘拆解成方块，移回中央后重新拼合；鼠标、触摸拖动与横向触控板滚动均可浏览，点击打开原文章阅读器。`SiteConfig.thoughts` 配置自动速度、方块尺寸、边缘范围和桌面/移动端高度。不可见、后台或阅读器打开时停止绘制；减少动态效果时使用原生横向列表，不支持 WebGL 时保留图片列表。
