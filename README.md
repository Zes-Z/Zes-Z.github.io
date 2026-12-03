# ZesBlog

正式博客工作区，对应仓库 [Zes-Z/Zes-Z.github.io](https://github.com/Zes-Z/Zes-Z.github.io)，统一发布到 [zes-z.github.io](https://zes-z.github.io/)。所有主题、共享内容、组件包和部署工作流均由此仓库管理。

Zes4U、Aitai 和 Haruya 共用内容目录；各主题保留自己的内容 schema、布局、样式和站点配置，按需要读取公共内容。公共内容加载器位于根目录 `scripts/content/`；`vendor/` 只保存 `.tgz` 组件包。

总配置是 `blog.config.json`：`activeTheme` 选择主题，`projects` 登记目录和类型，`shared` 管理内容规范，`dependencies` 管理缓存位置。

共享范围包括博客内容、可复用组件、共同的部署工作流和组件包。每个主题的 `public/` 独立维护，其中的头像、壁纸、简历、音乐等资源不迁移、不去重，即使文件与公共内容相同也保留。

## 日常使用

在此目录执行：

```sh
# 查看主题与组件包登记
pnpm status

# 选择主题并构建，统一输出到 ZesBlog/dist
pnpm Aitai build
pnpm Zes4U build
pnpm haruya build

# 预览已构建的主题：http://localhost:4327
pnpm preview

# 选择主题并启动开发服务器：http://localhost:4327
pnpm Aitai dev

# 仅更新选择，不构建
pnpm Zes4U select
pnpm dev

# 校验公共目录链接、冲突归档与迁移脚本
pnpm verify
pnpm test
```

同一端口只运行一个预览或开发服务。开发预览用 `pnpm Aitai dev`；换主题时先按 Ctrl-C，再运行 `pnpm Zes4U dev` 或 `pnpm haruya dev`，网址均为 `http://localhost:4327`。主题简写省略操作时默认启动开发服务；这些本地命令不自动推送或发布。

`pnpm <主题名> dev` 选择主题并启动开发服务，`pnpm <主题名> build` 选择并构建主题，`pnpm <主题名> select` 只更新下次推送部署的主题。入口由 `pnpm prepare:themes` 自动生成，主题名对应 `projects` 的键。旧版 `pnpm theme <主题名> --dev` 命令仍然兼容。

## 完整命令表与源码入口

根目录 `package.json` 有 15 个脚本入口：3 个主题别名、10 个通用命令、1 个兼容入口和 1 个自动安装钩子。

| 入口 | 用途 |
| --- | --- |
| `pnpm Zes4U dev / build / select` | 选择 Zes4U 并预览、构建或仅保存选择；每次填一个操作 |
| `pnpm Aitai dev / build / select` | 同上，选择 Aitai |
| `pnpm haruya dev / build / select` | 同上，选择 haruya |
| `pnpm dev` | 开发预览 `activeTheme` |
| `pnpm build` | 构建 `activeTheme` 到根目录 `dist/` |
| `pnpm preview` | 预览当前主题已经成功构建的 `dist/` |
| `pnpm status` | 查看当前主题、目录和项目类型 |
| `pnpm scan` | 查看自动发现结果，不执行迁移 |
| `pnpm prepare:themes` | 登记新主题，合并内容，修复共享链接并生成主题命令 |
| `pnpm verify` | 校验共享目录和差异归档 |
| `pnpm check` | 调用当前主题的检查脚本；主题需提供 `check` |
| `pnpm check:player` | 校验从本地 tgz 安装的播放器脚本 |
| `pnpm test` | 运行工作区、内容路径和进程退出的回归检查 |
| `pnpm theme <主题> --dev / --no-build` | 旧版兼容入口；省略选项时选择并构建 |
| `postinstall` | 安装完成后自动记录依赖状态，一般不手动调用 |

`package.json` 负责命令名称，`scripts/theme.mjs` 负责切换、迁移和构建，`scripts/process.mjs` 负责子进程与 Ctrl+C，`blog.config.json` 负责保存选择和路径；部署逻辑在 `.github/workflows/deploy.yml`。

启动服务后按一次 Ctrl+C 即可停止。修改启动脚本前已经运行的旧进程仍使用旧逻辑，重启后才会生效。

## 选择本次推送部署的主题

推送到 `main` 时，部署工作流读取已提交的 `blog.config.json` 中的 `activeTheme`。例如，本次希望发布 Aitai：

```sh
pnpm Aitai select
git add blog.config.json
git commit -m "Switch blog theme to Aitai"
git push origin main
```

`dev` 和 `build` 也会更新 `activeTheme`。推送前可用 `select` 明确指定发布主题，再用 `pnpm status` 确认。`select` 仅更新主题选择，构建由 GitHub Actions 完成；如果希望推送前先在本地构建验证，使用 `pnpm Aitai build`。首次迁移到此工作区时，需要将完整工作区源码一起提交，后续只切换主题时才只需提交配置。

也可以直接编辑 `activeTheme` 为 `Zes4U`、`Aitai` 或 `haruya` 后提交。Actions 页面的手动运行可填写 `theme` 临时指定单次部署主题；不填写时仍使用配置里的主题，该次临时选择不会写回仓库。

## 目录与编辑位置

```text
ZesBlog/
├── blog.config.json                 # 当前主题、统一网址、目录分类与共享规则
├── content/                         # 编辑文章、图片、相册、友链的唯一入口
│   ├── post/                        # 文章的唯一实际目录
│   ├── album/                       # 相册、图片、视频
│   ├── project/                     # 实践项目的唯一实际目录
│   ├── welcome-site/                # 共享欢迎页
│   └── friends.json                 # 共享数据对象
├── components/
│   ├── Zes4U/src/components/        # Zes4U 的组件源码
│   ├── Aitai/src/components/        # Aitai 的组件源码
│   └── haruya/src/components/       # Haruya 的组件源码
├── Blog/
│   ├── Zes4U/
│   │   ├── src/content -> ../../../content
│   │   ├── src/components -> ../../../components/Zes4U/src/components
│   │   ├── astro.config.mjs         # 自动生成的薄包装
│   │   └── astro.theme.config.mjs   # 原来的 Astro 配置，继续在这里修改
│   ├── Aitai/
│   └── haruya/
├── vendor/
│   └── zsplayer-0.1.0.tgz          # 本地播放器依赖；不保留解压源码
├── node_modules/.pnpm/              # 所有主题共用的依赖实例
├── .pnpm-store/                     # 统一依赖缓存
├── dist/                            # 当前成功构建的唯一部署输出
├── scripts/
│   ├── content/                    # 共享递归、元数据与章节路径解析
│   ├── theme.mjs                   # 主题切换和工作区准备
│   └── process.mjs                 # Ctrl+C 与子进程退出
├── .github/workflows/deploy.yml      # 所有主题共用的唯一 Pages 部署流
└── .theme-workspace/
    ├── conflicts/                   # 同路径不同内容的原文件，暂不要删除
    ├── original-dependency-configs/ # 各项目原有的锁文件与 workspace 配置
    ├── original-workflows/          # 原项目的部署流归档，不会执行
    ├── git-backups/                 # 其他项目 .git 的本地备份，不提交
    ├── migration.json               # 迁移、去重和差异文件记录
    └── last-build.json              # 当前 dist 对应的主题
```

主题原来的组件路径仍然可用，所以现有页面中的 import 无需逐一修改。`components/<主题>/` 里还包含指向原主题其他文件的链接，用来维持相对引用；这些链接不复制文件。主题之间同名但不同内容的组件分开保留，完全相同且同名的组件文件使用硬链接共享存储。

主题的 `src/content` 都指向同一个目录，因此通过任何主题的原路径修改内容，也会修改公共内容。请优先从 `content/` 编辑。

各项目的 `node_modules` 仍保留包管理器所需的引用入口，包文件统一位于根目录的依赖存储中。不要手动搬动这些引用。

## 本次内容合并规则

公共内容优先采用 Zes4U，再补充 Aitai 独有的文件。内容相同的副本去重；同路径不同内容的文件保存在 `.theme-workspace/conflicts/`。原文件的字段不做自动改写。

内容目录统一使用单数 `post`、`project`。`shared.directoryMap` 只用于把新主题带来的 `posts`、`projects` 合并到规范目录，不生成复数目录或兼容链接。脚本同时更新内容路径、Astro 集合名和集合查询；三个主题的文章集合均使用 `post`，Aitai 的项目集合使用 `project`。主题自身的文章 URL、展示文案和复数列表变量按主题原有设计保留。

本次有 4 个内容冲突：相册 `photo-video.json`、`friends.json`、欢迎页的英文与日文版本；播放器原副本另有 4 个差异文件。播放器使用 `vendor/zsplayer-0.1.0.tgz` 中的版本。详细原路径、归档路径与 SHA-256 见 `migration.json`。

Zes4U 的相册同步脚本在共享内容模式下会保留 Aitai 仍在使用的 `portfolio.md`，同时继续执行原有的 EXIF 和相册索引处理。Haruya 原来的 `picture` 目录已归入 `album`；它按自己的格式读取相册索引，首页列出中文顶层文章，所有层级的中文章节均可打开。缺少封面的文章使用该主题的头像占位。

`scripts/content/` 统一处理多语言文章、`index.md` 文章、日期和标签的兼容读取。播放器以 `vendor/zsplayer-0.1.0.tgz` 提供的版本接入。

## 公共文章递归与章节链接

公共实现位于 `scripts/content/loader.ts` 与 `paths.ts`，同属 ZesBlog 根工作区；主题不各自复制递归代码。单语文章没有对应译文时，Zes4U 的语言切换回到目标语言首页。

- 读取规则统一为 `**/*.md`，支持任意深度的章节目录。
- `书名/zh.md` 是顶层文章，`书名/章节/小节/zh.md` 是子文章；内容标识为 `zh/书名/章节/小节`。
- `书名/index.md` 与普通 `.md` 文件也支持；省略语言时按中文处理。
- 相对章节链接、`../`、`{lang}`、查询参数和锚点由公共函数解析；链接不能越过 `content/post/`。
- `isSubpage` 区分文章和章节，首页不把所有章节混为独立文章。

Zes4U 继续生成独立章节页面；Aitai 继续把章节放进文章展开页；Haruya 使用自己的 Astro Markdown 渲染器生成中文章节页面。各主题保留自己的 URL 和布局，只共享读取与解析规则。新主题需要在自己的内容配置中引用公共加载器，再把公共目标标识适配到该主题的 URL；自动识别目录无法推断任意新主题的页面设计。

## 加入新主题

将新 Astro 项目解压到 `ZesBlog/Blog/`，组件包以 `.tgz` 文件放入 `ZesBlog/vendor/`，然后执行：

```sh
pnpm prepare:themes
pnpm 新目录名 dev
```

脚本会识别并登记新主题、合并内容、抽出组件、包装原 Astro 配置，并生成简写命令。首次启动时按需统一安装依赖。`dev` 启动预览，`build` 构建成功后更新当前主题和 `dist/`。也可以先用 `pnpm scan` 查看识别结果，或用 `pnpm prepare:themes` 只处理共享目录。

`blog.config.json` 的 `projects` 明确区分 `theme`、`package`、`custom`。例如，将非博客目录登记为 `custom`，脚本便不会迁移其文件。组件压缩包记录为 `type: "package"`、`format: "tgz"`，不会作为 workspace 源码项目处理。主题的 `package.json` 通过 `file:../../vendor/包名.tgz` 声明依赖；pnpm 将运行文件安装到统一依赖存储。更新组件时替换压缩包并重新安装，无需解压到 vendor。

`discovery.roots` 指定自动扫描的位置，目前为根目录、`Blog/` 和 `vendor/`。修改已登记项目的目录后，需要同步 `projects.<名称>.path`，再运行 `pnpm prepare:themes` 修复链接。

## 依赖和缓存

每个主题的 `node_modules` 保留引用入口，实际依赖统一安装在根目录。不同主题要求不兼容的 Astro 或 sharp 版本时，包管理器保留必要的版本，不强行合并。

`.pnpm-store/` 是全工作区共用的下载缓存，由 `blog.config.json` 中的 `dependencies.storeDir` 指定，已被 Git 忽略。可以清理该缓存而不删除博客内容，但下次安装需要重新下载，并且会再次生成。不要将它当成每个主题的一份重复源码。

如果希望使用 pnpm 的默认全局缓存，将 `dependencies.storeDir` 改为 `null`，执行 `pnpm prepare:themes` 后再运行 `pnpm install`。`pnpm-workspace.yaml` 由脚本生成，不应只手工修改其中的 `storeDir`。

不熟悉的主题仍可能需要配置内容目录映射、组件包挂载或其专属依赖构建许可。脚本不自动推断文章字段含义，也不覆盖已经存在的公共文件；不一致的文件会归档。

依赖下载源由 `dependencies.registry` 指定，本项目使用 `https://registry.npmmirror.com`，只作用于 ZesBlog，不修改全局配置。GitHub Actions 通过 `BLOG_NPM_REGISTRY` 在准备工作区时覆盖为官方源。包管理器始终是 pnpm。

## 重新安装与部署

更换电脑或重新安装依赖时，从根目录执行 `pnpm install`。共享目录采用相对链接，整个工作区需要一同保留。不要将单个主题目录独立上传后期待链接仍然有效。

部署统一使用 `pnpm build`，发布 `ZesBlog/dist/`。`blog.config.json` 的 `site.url` 与 `site.base` 控制 Astro 的构建网址和前缀；主题自己写死的外部链接仍由对应的 SiteConfig 管理。

`ZesBlog/` 是唯一 Git 仓库根目录，延续原 Zes4U 的提交历史，`origin` 为 `https://github.com/Zes-Z/Zes-Z.github.io.git`。主题放在 `Blog/`，组件包放在 `vendor/`。其他项目原有的 Git 元数据保存在本地 `git-backups/`，该备份目录已忽略，不会随源码上传。

仓库的 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。推送到 `main` 后，根目录的工作流统一安装依赖、验证、构建所选主题并部署。也可以在 Actions 页面手动运行，并临时填写主题名称；此选择只影响该次部署，不修改远端配置文件。

该仓库是用户主页仓库，正式站点使用 `https://zes-z.github.io/`，`site.base` 为 `/`，所有主题共用此网址。工作流通过 GitHub Pages 元数据确认部署地址，也兼容后续配置自定义域名。

日常持久切换方式是：运行 `pnpm Aitai build`，提交更新后的 `blog.config.json` 并推送。源码仓库、部署工作流、部署输出和网址均保持统一。
