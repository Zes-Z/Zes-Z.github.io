# Kimura

Astro 单页个人博客。首页依次为自定义图片或视频、Journey 影像环形轮播、Margin Notes 可撕票根文章墙与联系尾幅；随想保留独立 Markdown 详情页。

## 启动

```sh
pnpm install
pnpm dev
pnpm build
```

## 更换内容

- `src/siteconfig.ts`：修改姓名、链接和 `heroMedia`。默认首页图来自 `src/content/album/50f0086ed4e87e1f8f728d5ff4f78f18.jpg`；替换图片时把 `type` 设为 `image`，视频设为 `video`。视频推荐 MP4 或 WebM，并设置同目录下的 `poster` 静帧。可用 `objectPosition` 调整裁切焦点，`heroImageRatio` 调整首幅上下区比例。
- 工作区根 `content/album/` 保存共享媒体，标题、日期、草稿状态等统一读取 `photo-video.json`。首页媒体和 Journey 按原图比例展示并可点击查看大图；不再生成主题专用 photometa.json，也无需执行 sync:photos。主题自己的 public/ 资源和站点展示配置继续随主题维护。
- `src/content/post/<slug>/`：每篇随想的 `index.md` 与封面放在同一文件夹，`cover` 使用相对路径。文章数量增加后，票根墙自动换行，并在窄屏改成两列或一列。
- `public/`：仅放头像、PDF 简历、CSS 和浏览器脚本等需要固定 URL 的文件。头像和简历路径也在 `src/siteconfig.ts` 中设置。

仓库中的人物信息、文章和画面均为示例，请在发布前替换。

Journey 轮播参考 [React Bits Circular Carousel](https://reactbits.dev/components/circular-carousel) 的圆环几何与拖动惯性，并按 Astro 与不同图片宽度改写。许可与署名见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
