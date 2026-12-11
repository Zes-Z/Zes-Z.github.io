# Aitai · 会いたい

一个可以在「星空 / 海月 / 朝凪」三个世界之间下潜、浮起、等待天亮的三语个人博客。

当前是 **M3 可运行切片**：Astro 7 + Tailwind 4 + Lenis，首页为「潮汐线 / 内容流 / 归港」三段、三主题切换、头像快捷菜单、三语路由、内容集合与站内 Sheet 渲染已经跑通。顶部导航已移除，右上角的球单击切语言、长按切主题。

## 启动

```sh
pnpm install
pnpm dev
```

本地默认打开 <http://localhost:4321/zh/>；GitHub Pages 构建会自动加 `/Aitai/` 前缀。

```sh
pnpm build    # astro check + astro build
pnpm preview  # 预览 dist
```

临时验证脚本、截图和录屏统一放在系统临时目录，不写入项目。

GitHub Pages 地址为 <https://zes-z.github.io/Aitai/>。`astro.config.mjs` 会按 `GITHUB_ACTIONS / CF_PAGES / ASTRO_BASE` 自动选择 `/Aitai/` 或 `/`；站内链接与资源路径都通过 `withBase` 生成。推送到 `main` 后，现有 GitHub Actions 工作流会自动构建并部署。

## 已实现

- **三段首页**：潮汐线 / 内容流 / 归港；内容流把 Zes4U posts 与 album 合并成 depth field，没有标题、eyebrow、说明或计数。
- **三主题**：星空 / 海月（海上明月，不是水母）/ 朝凪；默认朝凪（`SiteConfig.theme.default` 可改）；长按主题球直接循环切换、全屏换界、localStorage 持久化、无闪首帧。
- **头像菜单**：读取 `SiteConfig.identity.socials`，点击在右下方 90° 区域内等角度展开，基础半径 80px；长按 460ms 回到当前页面顶部，Space / Home 回顶，↓ 打开链接，Escape 关闭。GitHub / 邮件 / CV 图标沿用 funiki 的 SVG 风格。自定义图标用 `iconSrc`，空链接显示为不可点击的占位；CV 使用 `{ label: 'CV', href: '/resume/郑在时 cv.pdf', icon: 'cv' }`，头像、首屏、漂流物和尾幅的下载入口共用这条配置。
- **对称边界**：头像按钮与主题球都是 46px，顶部与左右边缘使用相等的安全区边距。所有页面的内容留白由按钮内侧边界推导；窄屏标题、列表和相册随内容宽度排版。
- **三语**：`/[lang]/`，zh / en / ja；一个键 × 三语的 `messages`；`hreflang` 与三语路由。
- **友链**：共用 `friend.json` 与公共卡片组件，桌面三列、2:1 卡片、左右 1:5；头像、关于和故事图标切换右侧内容。`description`、`about`、`story` 按 `zh/en/ja` 填写，头像位于公共 `content/avatar/`；缺省正文使用当前语言的提示。
- **内容集合**：`src/content/post/<slug>/{zh,en,ja}.md` 为 md 文章，`<slug>/<chapter>/{zh,en,ja}.md` 为子章节；`zestLoader` 自动标记 `isSubpage`。另保留 `content/project`（项目 md）、`content/album`、`welcome-site`、`friend.json`。
- **相册**：`src/content/album` 整体复制，`utils/album.ts` 直接读取 `mediameta.json`、`portfolio.md` 和文件夹资源；相册条目不进 content collection，与 Zes4U 的 gallery 管线一致。
- **页面转场**：Tide / Constellate / Develop / Veil 四种；ClientRouter 负责导航，自研 overlay + Web Animations API 负责「封面 + 揭示」；支持返回、中断、reduced-motion；Astro 默认转场已关闭。
- **语言切换**：不再播放主题内转场（Frame / Curtain / Slices 已停用）。通过 ClientRouter 原地换页，页面不刷新、不闪白、不锁定滚动；切换后保留当前滚动位置，URL 更新到目标语言路径。
- **页面范围**：只生成三语首页、根首页与 404，共 5 页；根路径不再显示 meta refresh 预加载页；项目/相册/随想的归档页和详情页已移除。
- **交互**：Lenis 平滑滚动、自定义光标、滚动揭示、数字滚动、轨道拖拽、复制邮箱 Toast；浏览器页面滚动条隐藏。
- **角落长按**：控制球与左上角头像不再依赖 `setPointerCapture`，改用窗口级 `pointerup/pointercancel` + 420ms 指针抬起兜底；鼠标允许 36px 抖动、触控 18px，避免轻微移动取消长按；按钮 `touch-action: none`。
- **首页 Hero**：标题、副标题、欢迎页引用链接、简历/写信/GitHub 操作及状态与地点信息在宽窄屏幕上居中排列。
- **内容流**：移植 funiki 02 Life in Frames 的 **depth field**——图片按深度散落、滚动穿越、鼠标磁性倾斜、可拖拽；reduced-motion / 无 JS 时回退到 justified 图片墙。Zes4U posts 与 album 按日期混合，无任何标题与提示。album 单图 / 视频点击打开 funiki lightbox 风格查看器；post 点击后用全屏 Sheet 原地渲染每篇独立的 md；父文章通过正文链接打开子文章，不跳转页面。缩略图统一生成 **AVIF 质量 90 / 900px**，点击查看器再加载原始 JPG。
- **主题球**：46px 控制球；单击切换语言（按主题选择 Frame / Curtain / Slices），长按 460ms 按「朝凪 → 海月 → 星空」循环主题；键盘 Space / ↓ 切主题，Enter 切语言。朝凪恢复 CSS 太阳（从 12px 放大到 20px），去掉球内轨道圆圈，太阳沿 7 个关键点的闭合路径绕球心游走；海月直接使用 ReactBits Crystalized Ball（`eclipse` / `#DDEBFA` / 3 strands / 500 particles，按 46px 容器把 size 调到 0.9）；星空是 WebGL 三维光线追踪的黑洞与吸积盘。朝凪是轻量 CSS，海月是 ogl，星空是持久化 WebGL。
- **Markdown**：`MarkdownArticle.astro` 统一阅读标题、元信息与正文布局；`styles/markdown.css`、`styles/reader.css` 沿用 Zes4U 的排版、明暗配色和代码字体。解析支持 GFM、KaTeX、directive、defList、GitHub alert、Shiki 高亮与代码复制；KaTeX 的渲染器和样式使用同一版本。
- **首页友链**：根路径与 `/zh/`、`/en/`、`/ja/` 共用 `HomePage.astro`，都包含三列友链区；移动端自动变为两列或一列。
- **作品集**：图片与说明直接显示，不再挂载滚动淡入动画、ScrollTrigger 或相应的 ResizeObserver。
- **统一背景画布**：三个主题的背景都是固定全屏层，hero 不再有独立渐变遮罩；内容流与归港全部透明，三段共用同一张背景资源。
- **星空背景**：直接使用 ReactBits Galaxy 源码（WebGL2 星场、星云、闪烁、层深），只在星空主题挂载。
- **朝凪背景**：直接使用 ReactBits Side Rays 源码，**默认配色和参数**（origin top-right / sunbeam 默认值），只在朝凪挂载；`followMouse=false` 去掉跟随鼠标，点击空白处保留一次短暂强度脉冲。
- **海月月亮**：Crystalized Ball 改为月光银 `#DDEBFA`，haze 0.22 / glow 0.85，不再是偏黑的色。
- **海月背景**：直接使用 ReactBits Gradient Waves 源码，按 ocean URL 参数：`horizonColor=#2563eb`、`waveColor=#38bdf8`、`crestColor=#e0f2fe`、`speed=0.5`、`amplitude=1.8`、`waveScale=0.9`、`swell=25`、`turbulence=28`、`lightAngle=150`；只在海月挂载。`mouseInteraction=false` 去掉跟随鼠标，`swellOnClick` 保留点击涌浪。

## 结构

当前处于 ZesBlog 工作区：组件实际位于根 `components/`，内容实际位于根 `content/`；下方为导出独立主题时的逻辑结构。`folder/` 已确认无入口调用并清理，`chroma/` 和 `orb/` 继续使用。

```
src/
  components/      AvatarDock, ThemeOrb, Hero, ContentFlow, Harbor, PageTransition..., chroma/ (内容卡片网格), backgrounds/Galaxy + SideRays + GradientWaves, orb/CrystalizedBall (React + ogl)
  content/post/           md posts/<slug>/{zh,en,ja}.md + 子章节
  content/project/       项目 md（project Sheet 数据源）
  content/welcome-site/  Zes4U welcome markdown
  content/album/         相册媒体 + 子文件夹 portfolio（相册内容源）
  content/friend.json   友链数据
  loaders/               zest.ts（post 目录 loader）
  utils/                 markdown.ts（LaTeX/directive/Shiki）、album.ts
  data/sample.ts         技能示例数据
  i18n/                  一个键 × 三语
  pages/[lang]/          三语首页（内容归档/详情路由已删除）
  scripts/               theme, orb-art, avatar-dock, shell, page-transitions, contentDepth/contentSheet
  theme/                 palettes, orb-shaders (star black hole), orb-fallback
  transitions/           language.ts（语言切换已停用）、snapshot.ts（隔离页面快照）
  styles/page-transitions.css
  styles/global.css
SiteConfig.ts            身份、站点、主题
```

## 下一步

1. 继续完善 Zes4U 内容：相册 EXIF/portfolio 分组、文章内图片 lazy/AVIF、搜索与 RSS。
2. 把主题切换从单层圆环升级为 6 条分镜（坠星 / 升星 / 浮月 / 沉日 / 暮落 / 破晓），接入 Three.js / TSL。
3. 补 Peel / 共享元素 / 组件 ↔ 页面转场。
4. Giscus 留言、命令面板、环境音。
5. 性能与 a11y 收尾：图片资源、Lighthouse、键盘全链路。

## 说明

- 朝凪球使用 CSS；海月与星空由原生 WebGL 实时渲染，全部材质程序化生成，不使用图片纹理、视频或外部模型文件。无 WebGL 时降级为 Canvas 绘制的动态海水与三维投影吸积盘。黑洞造型参考 [NASA 黑洞可视化](https://svs.gsfc.nasa.gov/14619)。
- 语言转场的 Frame / Curtain / Slices 编排参考并改写自 [Codrops Interlude](https://github.com/codrops/interlude)，以原生 Web Animations API 接入；保留 [MIT 许可证](third-party/interlude-LICENSE.txt)。全部颜色读取当前主题变量。
- 头像位于公共 `content/avatar/avatar.jpg`，CV 位于 `content/resume/郑在时 cv.pdf`；在 `SiteConfig.ts` 使用 `/avatar/…`、`/resume/…` 配置，导出独立项目后对应 `src/content/`。主题素材继续放在 `public/`。
- 相册目前用 `palette` 渐变和 `cover.svg` 占位；`mediameta.json` 的 `src` 指向尚未放入的真实照片。
- 三主题、头像快捷菜单、三语路由、内容集合、页面转场、媒体查看器与内容 Sheet 已可交互。
- 顶部导航与移动端 Dock 已移除；全站导航靠滚动和右上角的主题球。
- 主题切换目前是单层圆环 `Bloom`；6 条完整分镜与 Three.js 世界还在下一步。

文章目录由 `src/scripts/reader-toc.ts` 在阅读器打开时根据 h2–h4 生成，桌面显示在正文左侧，独立滚动并高亮当前位置；点击目录只滚动阅读器。目录仅包含当前文章的 h2–h4，沿用 Markdown 渲染器生成的标题 ID，数学标题保留公式。与 Zes4U 一致，1024px 及以下收起左栏；没有对应标题时不显示空目录。

多层级文章沿用 Zes4U 的处理：每个 Markdown 文件分别生成阅读模板，子文章不追加到父文章末尾，也不出现在首页列表。正文相对链接按源文件位置解析，支持 `{lang}`、`../`、旧 `index.md` 引用和标题锚点；打开子文章会原地替换阅读内容与目录。

友链区不显示介绍文案，标题与 Projects 共用 `collection-title` 的字号与排版。
