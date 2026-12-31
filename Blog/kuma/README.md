# kuma

单页学术主页，初次访问跟随系统配色，之后记住手动选择的明暗主题。默认中文，支持中文、英文和日文。三种语言在构建时生成，点击语言链接即可在当前页切换，保留所选栏目、展开的项目和滚动位置。

六个栏目可以用鼠标、左右方向键、Home 和 End 切换。链接如 `/en#projects` 可直接打开英文项目栏。

## 在 ZesBlog 工作区使用

从工作区根目录运行。

```sh
pnpm --dir Blog/kuma dev   # 仅本地试览，保留默认主题
pnpm check kuma           # 检查主题
pnpm dev kuma             # 设为默认主题并预览
pnpm build kuma           # 构建成功后设为默认主题，输出到工作区 dist/
pnpm select kuma          # 仅切换默认主题
pnpm out kuma             # 导出并验证独立站点
```

## 编辑内容

工作区的内容根目录是 `content/`。独立导出后使用 `src/content/`，启动和构建命令见导出目录中的 `EXPORT.md`。

- `academic/zh.json`、`academic/en.json`、`academic/ja.json` 各维护一种语言，栏目条目按数组顺序展示。
- 三语共用的自学课程只需修改 `academic/zh.json` 中的 `courses`，教师姓名和课程名保留原文。英文和日文省略此字段时沿用这份列表，填写数组可单独覆盖，填写 `[]` 则该语言显示空栏目。
- `profile` 存放当前语种的姓名、学校及专业、简介。`timeline`、`research`、`publications`、`courses`、`skills` 分别对应学术经历、研究方向、发表论文、自学课程和掌握技能。未录入的栏目保留空数组。
- 每条记录的 `label` 放日期或分类，`title` 放名称，可选 `description` 和 `link`。例如在 `publications` 中添加一项时可以使用以下结构。

```json
{
  "label": "年份",
  "title": "论文题目",
  "description": "作者、刊物及卷期",
  "link": "https://example.org/paper"
}
```

- 项目沿用 `project/<项目目录>/{zh,en,ja}.md` 和目录内封面。按语言选取、按 `index` 排序、跳过 `draft: true`。点击条目就地展开封面、标签、正文和链接。优先使用 `website` 指向展示网站，缺省时使用 `link` 和 `linkLabel`。无需在学术资料里重复填写项目。
- 站点署名、联系方式和默认语言在 `SiteConfig.ts`。`src/components/AcademicProfile.astro` 引入头像 `avatar/bear sun.jpg`，并预留空扩展区。`src/pages/[...lang].astro` 引入站点图标 `avatar/favicon.ico`。

kuma 声明的内容依赖只有 `academic`、`project` 和 `avatar`。独立导出不带文章、相册、友链或简历。
