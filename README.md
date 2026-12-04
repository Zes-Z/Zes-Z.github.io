# ZesBlog

Astro 多主题博客工作区，对应 [Zes-Z/Zes-Z.github.io](https://github.com/Zes-Z/Zes-Z.github.io)，统一发布到 [zes-z.github.io](https://zes-z.github.io/)。一份内容、一个组件库、一套 pnpm 依赖存储和一个部署工作流，由配置选择主题。

`blog.config.json` 是总配置。`activeTheme` 控制当前预览、默认构建和下次推送使用的主题。Zes4U、Aitai、haruya 按各自的 schema 和布局读取公共内容；flysea 是不读取内容文件的单页主题。

## 日常命令

所有工作区命令都在 **ZesBlog 根目录** 执行：

```sh
pnpm status                 # 查看当前主题、目录和项目类型
pnpm Aitai dev              # 选择 Aitai，启动 http://localhost:4327
pnpm Zes4U dev              # 选择 Zes4U，用同一个地址预览
pnpm haruya build           # 选择 haruya，构建到根目录 dist/
pnpm preview                # 预览已经构建的 dist/
pnpm Zes4U select           # 仅保存下次推送部署的主题
```

换主题时先按一次 Ctrl+C 停止服务，再启动另一个主题。同一端口只运行一个服务。`dev` 和 `build` 都会保存选择；这些本地命令不会自动提交或推送。

每个主题只有一个同名入口，后面填写一个操作：

| 命令 | 作用 |
| --- | --- |
| `pnpm <主题> dev` | 保存选择并启动开发服务器；省略操作时也默认为 dev |
| `pnpm <主题> build` | 保存选择并构建到根目录 dist/ |
| `pnpm <主题> select` | 仅保存 activeTheme |
| `pnpm <主题> in` | 导入普通 Astro 项目，或重新准备、验证已接入项目 |
| `pnpm <主题> out` | 导出普通 Astro 项目，默认到 io-theme/<主题>/ |

导入、导出只使用 **`pnpm <主题> in/out`**。不提供旧的 export 操作、import:theme/export:theme 或通用 in/out 入口。`in` 和 `out` 都不会改变 activeTheme，也不会替换工作区的正式 dist/。

| 工作区命令 | 作用 |
| --- | --- |
| `pnpm dev` / `pnpm build` | 预览或构建 activeTheme |
| `pnpm preview` | 预览上次成功构建的主题 |
| `pnpm status` | 查看登记与选择 |
| `pnpm scan` | 查看自动发现结果，不迁移 |
| `pnpm prepare:themes` | 手动重整整个工作区；日常导入不需要执行，in 会完成相应准备 |
| `pnpm verify` | 校验唯一内容目录、公共组件映射、工具引用和差异归档 |
| `pnpm check` | 调用当前主题的 check；主题需提供该脚本 |
| `pnpm check:player` | 检查本地 tgz 播放器 |
| `pnpm test` | 执行迁移、内容路径、双向交换和进程退出的回归检查 |
| `pnpm theme <主题> --dev / --no-build` | 保留的早期切换兼容入口，日常使用同名主题命令即可 |
| `postinstall` | pnpm 安装后自动记录依赖状态，一般不手动调用 |

命令定义在根 `package.json`。pnpm 启动时会根据配置和输入目录自动补齐主题入口，随后由 in 完成导入准备，不需要先运行 prepare:themes。当前主题是 Zes4U、Aitai、haruya、flysea。

## 导出：主题 → 普通 Astro 项目

```sh
pnpm Aitai out              # 输出 io-theme/Aitai/，安装依赖并构建验证
pnpm flysea out             # 单页主题也可导出，不附带内容文件

# 指定另一个尚不存在的目录
pnpm Aitai out --out io-theme/Aitai-copy

# 只输出源码和独立锁文件，稍后自行安装、构建
pnpm Aitai out --source-only --out io-theme/Aitai-source

# 全部依赖和下载源元数据已缓存时可离线验证
pnpm Aitai out --offline --out io-theme/Aitai-offline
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

`post`、`album`、`project` 使用统一目录名。`data.json`、`friends.json` 等保留各自文件名，不合并含义不同的数据。`projects.<主题>.content` 可列出所需的顶层对象；未设置则包含全部公共内容，`[]` 表示不包含 src/content/。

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
pnpm MyTheme in

# 预览成功后选择下次推送主题
pnpm MyTheme dev
pnpm MyTheme select
```

首次添加主题也只需一条 in 命令。MyTheme 是文件夹名称的占位符：例如文件夹是 io-theme/flysea/，就运行 pnpm flysea in。项目固定使用 pnpm 12.11.2；根 .pnpmfile.mjs 通过 [pnpm 启动配置钩子](https://pnpm.io/pnpmfile#which-commands-load-the-pnpmfile)调用 scripts/register-theme-commands.mjs，在命令查找前补齐入口。这个步骤只登记命令，实际迁移、依赖安装和构建验证仍由 in 执行。

```sh
# 将 io-theme/Aitai/ 副本导入为另一个主题，保留已登记的 Aitai
pnpm Aitai in --name AitaiCopy

# 只接入源码，留出调整内容 schema 或依赖规则的时间
pnpm MyTheme in --prepare-only
pnpm install
pnpm MyTheme build

# 已缓存全部依赖时离线安装验证
pnpm MyTheme in --offline
```

也支持直接把项目放进 `Blog/MyTheme/` 或根目录 `MyTheme/`，然后直接运行 `pnpm MyTheme in`，在原位置完成共享迁移、安装与构建验证。flysea 这类单页项目不需要创建文章或其他内容文件。

```sh
# 例如已经放入 ZesBlog/io-theme/flysea/
pnpm flysea in
pnpm flysea dev
```

直接接入会迁移原目录。需要保留独立原件时使用 io-theme/ 方式。若交换区存在与有效主题同名的副本，in 仍拒绝覆盖，需使用 --name 新名称。若是把已接入的主题移入交换区、原登记位置已经空缺，in 会保留原组件映射与选择，重新接入 Blog/<主题>/，并重建路径包装；旧归档继续保留。

导入会执行以下操作：

1. 检查标准 Astro 项目与目标名称，拒绝覆盖主题、命令或归档。
2. 复制源码到 Blog/<登记名>/，跳过依赖、构建产物、缓存和 Git 元数据；交换区原件保留。
3. 合并 src/content/ 到唯一的 content/；将 posts → post、projects → project、picture → album，并更新内容路径、集合名和查询。已有公共内容优先，差异文件归档。
4. 将组件加入公共 components/ 的并集，更新源码引用与 componentMap；相同组件复用，同名不同实现保留独立版本。主题内不创建 src/content 或 src/components。
5. 集中顶层 scripts/、cli/、tools/ 到 scripts/themes/<登记名>/，保留工具调用所需的相对链接。前端 src/scripts、样式和 public/ 继续跟随主题。
6. 将 file:*.tgz 集中到 vendor/，复用相同包，避让同名不同包，更新依赖。原工作流和独立 pnpm 配置归档，使用根部署流与锁文件。
7. 默认安装依赖并构建到临时位置，验证后清理；不选择新主题、不覆盖正式 dist/。

准备阶段失败会回滚本次登记和新增公共对象。安装或构建失败时保留已接入源码，修复后执行 pnpm install 和 pnpm <主题> build。--prepare-only 也需要在推送前完成这两步并更新根锁文件。

io-theme/ 中的输入、输出副本均不提交到工作区仓库。确认导入完成后，可自行移走或清理交换副本。

## 公共区与主题的边界

```text
ZesBlog/
├── blog.config.json                 # 唯一总配置
├── .pnpmfile.mjs                    # pnpm 入口；实现仍在 scripts/ 中
├── content/                         # 内容的唯一实际目录
│   ├── post/                        # 文章与任意深度章节
│   ├── album/
│   ├── project/
│   ├── welcome-site/
│   └── friends.json 等数据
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
│   ├── register-theme-commands.mjs  # pnpm 启动时自动登记主题命令
│   ├── import-theme.mjs             # in 的实现
│   ├── export-theme.mjs             # out 的实现
│   ├── share-theme-sources.mjs      # 组件合并、源码路径与类型别名
│   ├── configure-astro.mjs          # 站点、组件解析与内容别名
│   ├── resolve-theme-paths.mjs      # 工具的共享/独立路径解析
│   ├── create-content.ts           # 新建文章和项目
│   ├── sync-album-metadata.mjs      # 相册元数据和 EXIF
│   ├── sync-photo-index.mjs         # 照片索引
│   ├── sync-music-index.mjs         # 主题自己的音乐索引
│   ├── prepare-public-images.mjs   # 主题 public 图片预览
│   ├── run-command.mjs             # 子进程与 Ctrl+C
│   ├── check-player.mjs
│   ├── themes/<登记名>/             # 导入主题的开发工具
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
| `projects.<主题>.content`、`tools`、`toolDirectories`、`astroConfig` | 内容对象选择、集中工具和原主题配置的位置 | out 携带所需的当前共享内容、工具与主题配置，并调整路径 |
| `.theme-workspace/original-workflows/<主题>/` | 该主题被抽离的原始工作流完整文件 | 作为历史归档，不在工作区执行 |
| `.theme-workspace/original-dependency-configs/<原项目路径>/` | 被集中前的 pnpm 锁文件和 workspace 设置 | 保留原依赖设置供追溯；out 从当前根锁文件提取独立依赖图 |

例如，`SmoothScroll.astro` 在组件迁移记录中分别属于 Zes4U 和 flysea；两者的 componentMap 都指向同一份公共文件。Aitai 的逻辑 `Hero.astro` 映射到公共库的 `Hero.Aitai.astro`，因此 out 时仍还原为该主题自己的 `src/components/Hero.astro`。

后续组件迁移事件还会明确写入 `logical`（主题内部逻辑路径）和 `originalSource`（迁移时主题中的源码路径），已有历史通过 project/source/target 连接此前的移动过程。本次无入口引用的 Folder 三个文件使用 `removed-unused-component` 记录，保留来源主题、原逻辑路径、大小、SHA-256 与清理原因，并从当前 componentMap 移除；未来 out 不再输出这些已清理文件。

out 生成使用当前共享内容和依赖的独立 Astro 项目。部署采用新生成的独立 GitHub Pages 工作流；旧项目的原始工作流继续保存在上述归档中。若需要检查最初输入中的差异内容，可依据 migration.json 的 preserved 路径查阅 conflicts/。

## 公共内容与递归章节

内容只保留 content/post、album、project 等唯一对象，不生成 posts/projects 兼容目录。优先使用 shared.contentPriority 指定的来源；已有公共文件不被其他主题覆盖，差异归档在 .theme-workspace/conflicts/，以 migration.json 为准。

共享加载器与路径函数位于 scripts/content/：

- `**/*.md` 支持任意深度的文章和章节。
- `书名/zh.md` 是顶层文章，`书名/章节/小节/zh.md` 是子文章，标识为 `zh/书名/章节/小节`。
- 普通 .md、index.md、语言目录、日期和标签按公共规则兼容。
- 章节相对路径、../、{lang}、查询和锚点由公共函数处理，解析不得越过 content/post/。
- isSubpage 区分章节与顶层文章，主题自行将内容标识转换成自己的 URL 和布局。

Zes4U 继续生成独立章节页；Aitai 在文章中展开章节；haruya 继续通过 Astro Markdown 渲染中文章节。Zes4U 相册工具保留 Aitai 使用的 portfolio.md。播放器使用 vendor/zsplayer-0.1.0.tgz。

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
| projects.<主题>.toolDirectories | 导入项目的 scripts/cli/tools 开发工具目录 |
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
pnpm Aitai build             # 选择主题并本地验证
# 或 pnpm Aitai select，只保存选择，交给 CI 构建
pnpm status
git add blog.config.json
git commit -m "Switch blog theme to Aitai"
git push origin main
```

仅切换主题时提交配置即可；新增主题、修改公共区或工具时需一并提交源码与更新后的根锁文件。io-theme/ 副本不提交。

仓库 Settings → Pages → Build and deployment → Source 选择 GitHub Actions。Actions 手动运行可填写 theme 临时指定部署主题，不写回配置。site.url/base 控制正式地址，主题自己写死的外部链接由其 SiteConfig 管理。

ZesBlog 是唯一仓库根目录，保留原 Zes4U 的提交历史。整个工作区更换电脑后从根运行 pnpm install；若要独立维护某个主题，先使用 pnpm <主题> out。
