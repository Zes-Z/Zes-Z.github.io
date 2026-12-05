# funiki 独立 Astro 项目

本目录包含真实内容、组件和必要工具，不依赖原 ZesBlog 工作区。

Node.js >=24，使用 pnpm@12.11.2。

```sh
pnpm install --frozen-lockfile
pnpm dev
# 发布前验证
pnpm build
pnpm preview
```

在 astro.config.mjs 修改默认 site/base；ASTRO_SITE 和 ASTRO_BASE 可覆盖部署地址。
将本目录作为新仓库根目录推送到 main，Pages Source 选择 GitHub Actions。
原主题说明保留在 README.md。此独立副本不会自动同步原工作区以后的修改。
