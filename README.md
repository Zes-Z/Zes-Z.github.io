# ZesBlog

Astro 多主题博客工作区，对应 [Zes-Z/Zes-Z.github.io](https://github.com/Zes-Z/Zes-Z.github.io)，统一发布到 [zes-z.github.io](https://zes-z.github.io/)。一份内容、一个组件库、一套 pnpm 依赖存储和一个部署工作流，由配置选择主题。

`blog.config.json` 是总配置。`activeTheme` 控制当前预览、默认构建和下次推送使用的主题。Zes4U、Aitai、haruya 按各自的 schema 和布局读取公共内容；flysea 是不读取内容文件的单页主题。

## 日常命令

所有工作区命令都在 **ZesBlog 根目录** 执行：

```sh
pnpm status                 # 查看当前主题、目录和项目类型
pnpm dev Aitai              # 选择 Aitai，启动 http://localhost:4327
pnpm dev Zes4U              # 选择 Zes4U，用同一个地址预览
pnpm build haruya           # 选择 haruya，构建到根目录 dist/
pnpm preview                # 预览已经构建的 dist/
pnpm select Zes4U           # 仅保存下次推送部署的主题
```

换主题时先按一次 Ctrl+C 停止服务，再启动另一个主题。同一端口只运行一个服务。`dev` 和 `build` 都会保存选择；这些本地命令不会自动提交或推送。

统一格式为 `pnpm <操作> [主题名] [参数]`。主题名不区分大小写；省略时使用 `blog.config.json` 中的 `activeTheme`。

| 命令 | 作用 |
| --- | --- |
| `pnpm dev [主题名]` | 保存默认主题并启动开发服务器 |
| `pnpm build [主题名]` | 构建成功后保存默认主题，输出到根 dist/ |
| `pnpm preview [主题名]` | 预览该主题最近成功构建的根 dist/；不匹配时提示先构建 |
| `pnpm select [主题名]` | 仅保存下次预览、构建和推送使用的默认主题 |
| `pnpm check [主题名]` | 调用该主题的 check 脚本 |
| `pnpm in [主题名]` | 从 io-theme/ 导入，或重新准备、验证已接入主题 |
| `pnpm out [主题名]` | 导出为 io-theme/<主题名>/ 下的普通 Astro 项目 |
| `pnpm newpost [主题名] "文章名"` / `pnpm newport [主题名] "作品集名"` | 调用公共内容创建工具；带名称参数时请明确填写主题名 |
| `pnpm gallery:sync [主题名]` / `pnpm music:sync [主题名]` | 同步作品集照片索引或主题音乐索引 |
| `pnpm images:prepare [主题名]` | 准备该主题的 public 图片 |
| `pnpm format [主题名]` | 调用该主题的 format 脚本；不存在时明确报错 |
| `pnpm astro [主题名] [参数]` | 使用该主题安装的 Astro CLI |

`preview/check/in/out` 和工具命令不改变默认主题。`in/out` 不替换工作区的正式 dist/。不再使用 `pnpm 主题名 操作` 或 `pnpm theme`。

例如，`pnpm dev Aitai --host` 选择 Aitai 并启动服务；之后 `pnpm build` 构建 Aitai。`pnpm out --source-only` 导出当前默认主题的源码。

以下命令作用于整个工作区，不接收主题名：

| 命令 | 作用 |
| --- | --- |
| `pnpm status` / `pnpm scan` | 查看登记、默认主题或自动发现结果 |
| `pnpm prepare:themes` | 手动重整工作区；in 已包含相应准备 |
| `pnpm verify` | 校验唯一内容目录、组件映射和差异归档 |
| `pnpm test` | 执行回归检查 |
| `pnpm check:player` | 检查公共播放器包 |
| `postinstall` | 安装依赖后自动记录状态，无需手动调用 |

命令定义在根 `package.json`，由 `scripts/manage-themes.mjs` 分发。所有主题共用固定操作入口，新增主题不需要注册同名 pnpm 命令。

## 导出：主题 → 普通 Astro 项目

```sh
pnpm out Aitai              # 输出 io-theme/Aitai/，安装依赖并构建验证
pnpm out flysea             # 单页主题也可导出，不附带内容文件

# 指定另一个尚不存在的目录
pnpm out Aitai --out io-theme/Aitai-copy

# 只输出源码和独立锁文件，稍后自行安装、构建
pnpm out Aitai --source-only --out io-theme/Aitai-source

# 全部依赖和下载源元数据已缓存时可离线验证
pnpm out Aitai --offline --out io-theme/Aitai-offline
```

导出拒绝覆盖已有目录。导出结果包含真实文件，不依赖 ZesBlog 的配置、公共区或 node_modules，可整体移到任意位置独立维护：

```text
io-theme/Aitai/
├── package.json
├── pnpm-lock.yaml                   # 仅保留这个项目需要的依赖图
├── pnpm-workspace.yaml              # 单项目 pnpm 设置
├── astro.config.mjs                 # 本项目可直接编辑的配置
├── src/
│   ├── content/
│   │   ├── post/
│   │   ├── album/
│   │   ├── project/
│   │   └── data.json 等原有内容对象
│   ├── components/                  # 该主题的组件，还原原来的逻辑名称
│   ├── pages/
│   └── ...                          # 布局、样式、前端脚本
├── public/                          # 该主题自己的静态资源
├── scripts/                         # 运行该主题所需的工具
├── vendor/*.tgz                     # 仅包含所需的本地包
├── .github/workflows/deploy.yml     # 独立 Pages 工作流
└── EXPORT.md                        # 独立运行说明
```

`post`、`album`、`project` 使用统一目录名。`data.json`、`friend.json` 等保留各自文件名，不合并含义不同的数据。`projects.<主题>.content` 可列出所需的顶层对象；未设置则包含全部公共内容，`[]` 表示不包含 src/content/。

使用 Node.js 24 或更高版本。默认导出已安装并构建；若使用了 --source-only，先安装：

```sh
cd io-theme/Aitai
pnpm install --frozen-lockfile
pnpm dev
pnpm build
pnpm preview
```

独立配置使用普通 Vite/TypeScript 路径别名，均指向项目内部。工具、本地 tgz 和依赖路径一同调整。副本不会自动同步工作区以后的修改。安装或构建失败时保留导出的源码，可进入该目录按错误提示重试。

独立项目可在 astro.config.mjs 修改 site/base，也支持 ASTRO_SITE、ASTRO_BASE。作为新仓库推送到 main，并把 Pages Source 设为 GitHub Actions，即可使用自己的部署流。

## 导入：普通 Astro 项目 → 主题

推荐将普通 Astro 项目放在 `io-theme/MyTheme/`，确保这一层就有 package.json 和 src/，然后执行：

```sh
# 保留交换区原项目，将它导入 Blog/MyTheme/，安装并构建验证
pnpm in MyTheme

# 预览成功后选择下次推送主题
pnpm dev MyTheme
pnpm select MyTheme
```

首次添加主题也只需 `pnpm in MyTheme`。MyTheme 是文件夹名称的占位符；例如输入目录是 io-theme/flysea/，就运行 `pnpm in flysea`。固定的 in 入口直接接收主题名，不需要先注册命令或运行 prepare。

```sh
# 将 io-theme/Aitai/ 副本导入为另一个主题，保留已登记的 Aitai
pnpm in Aitai --name AitaiCopy

# 只接入源码，留出调整内容 schema 或依赖规则的时间
pnpm in MyTheme --prepare-only
pnpm install
pnpm build MyTheme

# 已缓存全部依赖时离线安装验证
pnpm in MyTheme --offline
```

也支持直接把项目放进 `Blog/MyTheme/` 或根目录 `MyTheme/`，然后直接运行 `pnpm in MyTheme`，在原位置完成共享迁移、安装与构建验证。flysea 这类单页项目不需要创建文章或其他内容文件。

```sh
# 例如已经放入 ZesBlog/io-theme/flysea/
pnpm in flysea
pnpm dev flysea
```

直接接入会迁移原目录。需要保留独立原件时使用 io-theme/ 方式。若交换区存在与有效主题同名的副本，in 仍拒绝覆盖，需使用 --name 新名称。若是把已接入的主题移入交换区、原登记位置已经空缺，in 会保留原组件映射与选择，重新接入 Blog/<主题>/，并重建路径包装；旧归档继续保留。

导入会执行以下操作：

1. 检查标准 Astro 项目与目标名称，拒绝覆盖主题、命令或归档。
2. 复制源码到 Blog/<登记名>/，跳过依赖、构建产物、缓存和 Git 元数据；交换区原件保留。
3. 合并 src/content/ 到唯一的 content/；将 posts → post、projects → project、picture → album，并更新内容路径、集合名和查询。已有公共内容优先，差异文件归档。
4. 将组件加入公共 components/ 的并集，更新源码引用与 componentMap；相同组件复用，同名不同实现保留独立版本。主题内不创建 src/content 或 src/components。
5. 主题自有的 scripts/、cli/、tools/、src/scripts、样式、站点配置和 public/ 保留在主题内。根 scripts/ 只保存切换、in/out、共享内容读取等公共工具，不生成按主题命名的工具镜像。
6. 将 file:*.tgz 集中到 vendor/，复用相同包，避让同名不同包，更新依赖。原工作流和独立 pnpm 配置归档，使用根部署流与锁文件。
7. 默认安装依赖并构建到临时位置，验证后清理；不选择新主题、不覆盖正式 dist/。

准备阶段失败会回滚本次登记和新增公共对象。安装或构建失败时保留已接入源码，修复后执行 pnpm install 和 pnpm build [主题名]。--prepare-only 也需要在推送前完成这两步并更新根锁文件。

io-theme/ 中的输入、输出副本均不提交到工作区仓库。确认导入完成后，可自行移走或清理交换副本。

## 公共区与主题的边界

```text
ZesBlog/
├── blog.config.json                 # 唯一总配置
├── content/                         # 内容的唯一实际目录
│   ├── post/                        # 文章与任意深度章节
│   ├── album/
│   ├── project/
│   ├── welcome-site/
│   └── friend.json 等数据
├── components/                      # 所有主题组件的并集，没有主题镜像目录
│   ├── Hero.astro                   # 一种实现
│   ├── Hero.Aitai.astro             # 同名但不同的实现
│   ├── SmoothScroll.astro           # 多主题共用一份源码
│   ├── backgrounds/
│   └── ...
├── Blog/
│   ├── Zes4U/
│   │   ├── src/                     # 页面、布局、样式、schema、前端脚本
│   │   ├── public/                  # 主题专属资源
│   │   ├── astro.config.mjs         # 自动生成的工作区包装
│   │   └── astro.theme.config.mjs   # 原主题配置，继续在这里修改
│   ├── Aitai/
│   ├── haruya/
│   └── flysea/                      # 由交换区 in 接入的单页主题，content: []
├── io-theme/                        # 普通项目的输入输出副本，Git 忽略
├── vendor/*.tgz                     # 仅保留包压缩文件
├── node_modules/.pnpm/              # 共享依赖实例
├── dist/                            # 最后一次成功构建的部署输出
├── scripts/
│   ├── manage-themes.mjs            # 发现、准备、切换与构建
│   ├── register-theme-commands.mjs  # 统一操作入口清单
│   ├── import-theme.mjs             # in 的实现
│   ├── export-theme.mjs             # out 的实现
│   ├── share-theme-sources.mjs      # 组件合并、源码路径与类型别名
│   ├── configure-astro.mjs          # 站点、组件解析与内容别名
│   ├── resolve-theme-paths.mjs      # 工具的共享/独立路径解析
│   ├── create-content.ts           # 新建文章和项目
│   ├── sync-album-metadata.mjs      # 相册元数据和 EXIF
│   ├── sync-music-index.mjs         # 主题自己的音乐索引
│   ├── prepare-public-images.mjs   # 主题 public 图片预览
│   ├── run-command.mjs             # 子进程与 Ctrl+C
│   ├── check-player.mjs
│   ├── content/
│   │   ├── load-content.ts         # 递归加载器
│   │   ├── resolve-content-paths.ts # 内容标识与章节链接
│   │   ├── content-location.mjs    # 原生加载器/Node 工具的真实目录
│   │   └── normalize-content-glob.ts # 外部资源 glob 的稳定索引
│   └── *.test.mjs
├── .github/workflows/deploy.yml     # 唯一正式部署工作流
└── .theme-workspace/
    ├── conflicts/                   # 同路径不同内容的原文件
    ├── original-workflows/          # 原工作流归档，不执行
    ├── original-dependency-configs/ # 原锁文件与 pnpm 设置
    ├── git-backups/                 # 原项目 Git 历史的本地备份，不提交
    ├── migration.json              # 迁移记录与差异校验
    └── last-build.json             # 当前 dist 对应的主题
```

编辑内容直接进入根 content/，编辑组件直接进入根 components/。主题内没有内容目录或组件目录，也没有指向这两个公共区的链接。早期版本的同名目录是符号链接，并非内容副本；当前结构已移除这些入口和 components/<主题>/ 镜像。

主题通过 `@content/` 读取内容，通过 `@components/` 使用组件。`projects.<主题>.componentMap` 把原逻辑名称映射到公共库文件：Zes4U 的 @components/Hero.astro 可指向 Hero.astro，Aitai 的同一逻辑名称指向 Hero.Aitai.astro。同名不同实现不会互相覆盖。新增公共组件可直接从 @components/ 引入；冲突版本需在映射中明确选择。

组件需要主题自己的类型、工具或配置时，使用 @theme/（主题 src/）与 @theme-root/（主题根目录）；公共开发工具使用 @tools/。脚本会同时生成 Vite 和 TypeScript 解析配置。原生内容加载器使用 contentDirectory() 获取真实路径，图片 glob 的索引统一为 @content/，支持 Astro 5 与 7。

布局、CSS、TS 配置、内容 schema 和页面 URL 保留主题设计。所有 public/ 下的头像、壁纸、CV、音乐等资源独立维护，即使与公共内容相同也不去重。

## 迁移来源、清理记录与导出依据

现有记录分为历史和当前映射，均由脚本维护并随仓库保存：

| 文件或目录 | 保存什么 | 脚本如何使用 |
| --- | --- | --- |
| `.theme-workspace/migration.json` | 内容、组件、工具、工作流和仓库元数据的移动、复用、冲突与清理历史；包含所属项目、原位置、目标或归档位置，文件迁移还记录大小和 SHA-256 | prepare/in 追加迁移事件，verify 校验冲突归档；清理追加删除事件，保留旧历史 |
| `blog.config.json` 的 `projects.<主题>.componentMap` | 当前仍属于该主题的组件逻辑名称 → 公共库实际文件；同一公共文件可以属于多个主题 | 构建选择正确实现，out 按逻辑名称恢复该主题的真实组件文件 |
| `projects.<主题>.content`、`tools`、`astroConfig` | 内容对象选择、公共工具和原主题配置的位置 | out 携带所需的当前共享内容、工具与主题配置，并调整路径 |
| `.theme-workspace/original-workflows/<主题>/` | 该主题被抽离的原始工作流完整文件 | 作为历史归档，不在工作区执行 |
| `.theme-workspace/original-dependency-configs/<原项目路径>/` | 被集中前的 pnpm 锁文件和 workspace 设置 | 保留原依赖设置供追溯；out 从当前根锁文件提取独立依赖图 |

例如，`SmoothScroll.astro` 在组件迁移记录中分别属于 Zes4U 和 flysea；两者的 componentMap 都指向同一份公共文件。Aitai 的逻辑 `Hero.astro` 映射到公共库的 `Hero.Aitai.astro`，因此 out 时仍还原为该主题自己的 `src/components/Hero.astro`。

后续组件迁移事件还会明确写入 `logical`（主题内部逻辑路径）和 `originalSource`（迁移时主题中的源码路径），已有历史通过 project/source/target 连接此前的移动过程。本次无入口引用的 Folder 三个文件使用 `removed-unused-component` 记录，保留来源主题、原逻辑路径、大小、SHA-256 与清理原因，并从当前 componentMap 移除；未来 out 不再输出这些已清理文件。

out 生成使用当前共享内容和依赖的独立 Astro 项目。部署采用新生成的独立 GitHub Pages 工作流；旧项目的原始工作流继续保存在上述归档中。若需要检查最初输入中的差异内容，可依据 migration.json 的 preserved 路径查阅 conflicts/。

## 统一内容契约（以 Zes4U 为基准）

后续主题的 in/out 以这套规范适配；主题的布局、交互和缺省视觉继续由主题管理。

| 对象 | 统一位置与字段 |
| --- | --- |
| 文章 | content/post/**/*.md；title、description、date、category、tag、image、pined、draft；多语言与章节由公共加载器生成稳定 id 和 isSubpage |
| 相册 | content/album/；优先读取 photo-video.json，以媒体相对文件名作为键，保留 type、title、description、date、draft、EXIF 等字段 |
| 项目 | content/project/**/*.md；title、index、year、role、summary、tags、cover、draft；主题展示选项提供缺省值，项目标识统一为 slug/语言 |

文章 YAML 统一使用以下字段，保留各篇自己的标题、日期、分类、标签、封面和草稿状态：

```yaml
---
title: "文章标题"
description:
date: "2026-04-11"
category: "Math & Coding"
tag: [links]
image: "./海浪海鸥.jpg"
pined: 0
draft: false
---
```

`pined` 仅接受整数 0–3：0 不置顶，1–3 为置顶顺序。无封面时 `image` 留空，路径相对于当前 Markdown 文件。新建文章工具生成同一格式。公共加载器优先读取 `date/image/pined`，并为现有主题转换为内部的 `pubDate/postImage/homepined/pinedOrder`；旧文章字段仍可读取，但不会覆盖显式的新字段。funiki 优先读取公共相册索引，并为缺少封面的内容提供主题自己的占位图。新主题须将自己的 schema 和展示代码适配到统一字段，目录迁移不会自动猜测任意字段的语义。

funiki 和 haruya 的文章读取字段均已对齐 Zes4U。主题不支持的 frame 展示值使用本主题缺省样式，避免展示选项阻塞共享内容。funiki 的中文顶层文章显示为卡片，章节保留独立 Sheet 模板，Markdown 相对章节链接通过公共路径解析器打开对应 Sheet。草稿和其他语言副本不会混入中文卡片列表。Aitai 的项目配置也已补齐展示缺省值和普通单语项目的标识适配。

## 公共内容与递归章节

内容只保留 content/post、album、project 等唯一对象，不生成 posts/projects 兼容目录。优先使用 shared.contentPriority 指定的来源；已有公共文件不被其他主题覆盖，差异归档在 .theme-workspace/conflicts/，以 migration.json 为准。

共享加载器与路径函数位于 scripts/content/：

- `**/*.md` 支持任意深度的文章和章节。
- `书名/zh.md` 是顶层文章，`书名/章节/小节/zh.md` 是子文章，标识为 `zh/书名/章节/小节`。
- 普通 .md、index.md、语言目录、日期和标签按公共规则兼容。
- 章节相对路径、../、{lang}、查询和锚点由公共函数处理，解析不得越过 content/post/。
- isSubpage 区分章节与顶层文章，主题自行将内容标识转换成自己的 URL 和布局。

Zes4U 继续生成独立章节页；Aitai 在文章中展开章节；haruya 继续通过 Astro Markdown 渲染中文章节。作品集统一使用 `content/album/<作品集>/portfolio.md`（作品集介绍与元数据）和 `portfolio.json`（照片记录）；Zes4U、Aitai 均读取这两个文件，新建与同步工具不再生成 `zh.md/en.md/ja.md`。播放器使用 vendor/zsplayer-0.1.0.tgz。

## 配置字段与适配范围

| 字段 | 含义 |
| --- | --- |
| activeTheme | 当前预览、默认构建和推送主题 |
| io.directory | 普通 Astro 项目交换目录，默认 io-theme |
| site | 正式网址、base、端口和输出目录 |
| shared.content / shared.components | 唯一公共内容、组件库目录 |
| shared.directoryMap | 新输入的内容对象规范映射 |
| shared.contentPriority | 首次合并时的主题优先顺序 |
| projects.<名称>.path / type | 项目位置与类型：theme、package 或 custom |
| projects.<主题>.components | 原组件逻辑目录，供导入/导出使用，工作区中不创建该目录 |
| projects.<主题>.componentMap | 组件逻辑名称 → 公共库相对路径，准备脚本维护 |
| projects.<主题>.content | 主题所需顶层内容对象；未设置为全部，[] 表示无内容 |
| projects.<主题>.astroConfig | 保留的主题原配置 |
| projects.<主题>.tools | 使用的集中脚本，路径相对于 scripts/ |
| projects.<主题>.postLinkPattern | 文章标识对应的 URL 模板 |
| dependencies.registry / storeDir | 下载源与缓存策略 |
| dependencies.allowBuilds | 额外依赖的构建许可 |
| discovery.roots / exclude | 自动扫描位置与排除目录；交换区只生成命令，不自动导入 |

flysea 等单页项目的 content 为 []，不会读取或导出公共内容。新发现的普通项目原本无内容目录时自动使用这一设置。

支持标准 src/、现代 src/content.config.* 的单项目 Astro 主题。项目带有 pnpm-workspace.yaml 时，packages 仅声明当前目录（例如 `['.']`、`['./']`）也可以直接导入；构建许可会合并，原文件会归档。声明其他成员路径或包通配符的多项目 workspace 仍需先拆分。字段含义、schema、语言规则与页面设计由主题负责；自动迁移无法推断任意新主题的语义。旧 src/content/config.* 须先迁移为现代集合配置。自定义 srcDir、嵌套 workspace、workspace:/link: 依赖、依赖覆盖或特殊构建管线需先适配；本地包请打成 .tgz。统一 Pages 工作流适用于静态输出，SSR 需适配部署环境。

## 依赖与缓存

始终使用 pnpm。统一依赖存储在根 node_modules/.pnpm/；主题 node_modules 保留包管理器需要的引用入口。Astro、sharp 等不兼容版本保留各自需要的版本。

当前 dependencies.registry 是 https://registry.npmmirror.com，仅作用于本工作区。Actions 通过 BLOG_NPM_REGISTRY 使用官方源。dependencies.storeDir 为 null，使用用户级缓存；本机路径为 /Users/zes/Library/pnpm/store/v11，可用 pnpm store path 查看。

旧 .pnpm-store 已删除，正常安装不会重建。node_modules 是运行依赖入口，需要保留。pnpm-workspace.yaml 由准备脚本生成，修改缓存或依赖规则应编辑 blog.config.json，再运行 prepare:themes 和 pnpm install。

## 选择推送主题与部署

推送到 main 后，唯一的 .github/workflows/deploy.yml 读取已提交的 activeTheme，统一安装、验证、构建并部署 dist/。例如发布 Aitai：

```sh
pnpm build Aitai             # 选择主题并本地验证
# 或 pnpm select Aitai，只保存选择，交给 CI 构建
pnpm status
git add blog.config.json
git commit -m "Switch blog theme to Aitai"
git push origin main
```

仅切换主题时提交配置即可；新增主题、修改公共区或工具时需一并提交源码与更新后的根锁文件。io-theme/ 副本不提交。

仓库 Settings → Pages → Build and deployment → Source 选择 GitHub Actions。Actions 手动运行可填写 theme 临时指定部署主题，不写回配置。site.url/base 控制正式地址，主题自己写死的外部链接由其 SiteConfig 管理。

ZesBlog 是唯一仓库根目录，保留原 Zes4U 的提交历史。整个工作区更换电脑后从根运行 pnpm install；若要独立维护某个主题，先使用 pnpm out [主题名]。


funiki 页脚左下角的矩形图片由 `Blog/funiki/siteconfig.ts` 中 `footer.image` 独立配置，路径相对于该主题 public/；`footer.imageAlt` 设置替代文字，`footer.imagePosition` 设置裁切位置。留空 image 可隐藏该图片区，不会回退到 identity.avatar。当前使用该主题现有的 hero.jpg，可直接改成自己的图片路径。


funiki 的项目区使用公共 project 集合，以 index 排序（兼容旧 order）。显式 cover 优先；未配置时依次选择同一项目目录中的 cover 图片、该目录的其他图片、主题占位图。草稿始终按 draft 过滤，不会因增加图片或读取适配自动发布。


公共内容遵循项目优先：`scripts/content/content-contract.ts` 统一标准键优先级及公共缺省值，文章和项目在 `load-content.ts` 中先归一化再交给主题校验。显式标准字段（包括空值）不会被旧主题别名覆盖。主题只决定视觉样式、排版和展示层选项，不另建内容对象或私有索引。所有相册以 `content/album/photo-video.json` 为主，旧索引仅由公共读取层兼容；haruya 不再生成专用 photometa.json。

funiki 的两个条带位于 siteconfig.ts 的 bands.craft 和 bands.life，分别设置 words、duration、reverse，并独立响应悬停。页脚图片与署名作为同一组在左栏居中，较原先左对齐整体右移。

主题的占位图、相框和排版属于展示层；内容字段、兼容来源、索引选择及公共缺省键值由根目录公共层决定。

## 友链

公共数据统一维护在 `content/friend.json`。Funiki 与 Aitai 将友链区放在首屏下方，其余区域依次顺延；Zes4U 的原有友链页读取同一份数据。支持普通条目数组或带 `items` 的分组数组，条目使用 `name`、`desc`、`link`；名称与简介可使用字符串或 `zh/en/ja` 多语言对象，现有 `cn/eng/ja` 键继续兼容。`draft: true` 隐藏条目或分组。暂用简洁文字卡片，不依赖头像。
