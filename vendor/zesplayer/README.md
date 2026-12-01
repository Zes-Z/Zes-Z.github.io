# ZesPlayer

无框架、无运行时依赖的原生 Web Component 音乐播放器。音频放在使用者网站的 `public/music` 中，播放器不包含音乐资源。

## 命令行

在博客项目根目录执行（本地安装后使用 `pnpm exec`）：

```sh
pnpm exec zsply init  # 创建 public/music、setting.json 和 data.json
pnpm exec zsply cre   # 扫描音频并更新 data.json
pnpm exec zsply dele  # 确认后删除整个 public/music，包括音频和配置
```

`init` 不覆盖已有文件。`setting.json` 是预留的用户配置文件，目前为空，播放器尚未读取其中的设置。`cre` 根据根目录及歌单文件夹生成索引，不会修改配置文件。`dele` 会永久删除音乐目录及其中所有内容；非交互环境可使用 `pnpm exec zsply dele --yes`。删除后可再次运行 `init`。

## 在博客中使用

```sh
pnpm add zesplayer
```

此命令需要先将 `zesplayer` 发布到 npm；本地开发可使用 `pnpm add /组件目录/zesplayer-0.1.0.tgz` 安装打包文件。

在项目入口导入组件，然后在页面中放置标签：

```js
import 'zesplayer';
```

在服务端渲染项目中，请仅在浏览器端加载（例如 `if (typeof window !== 'undefined') await import('zesplayer')`）。

```html
<zes-player src="/music/data.json" lang="zh"></zes-player>
```

浏览器不能读取服务器上的目录列表，因此需要在宿主项目的开发和构建命令前扫描一次。将扫描命令放到博客自身的开发和构建命令之前。例如，使用 Vite 的项目可以这样配置（其他项目请替换为原有命令）：

```json
{
  "scripts": {
    "dev": "zsply cre && vite",
    "build": "zsply cre && vite build"
  }
}
```

配置上述脚本后，运行 `pnpm dev` 或 `pnpm build` 时会扫描 `public/music` 并生成 `public/music/data.json`。添加或删除歌曲后需重新运行扫描命令，或者重启开发服务器。安装包本身不会修改宿主文件；pnpm 的依赖安装脚本也可能被禁用，因此不能依赖安装时扫描。也可手动运行 `pnpm exec zsply cre`。使用非根路径部署时，将 `src` 设置为正确的歌单地址。

根目录音频归入默认歌单，子文件夹各自成为歌单，支持嵌套目录。支持 mp3、m4a、aac、ogg、opus、wav、flac、webm；实际可播放格式取决于浏览器。同名 `.lrc` 和同名或文件夹内的 `cover.jpg/png/webp/svg` 会自动关联。文件名作为默认曲名。现有歌单中相同 URL 的标题、艺术家、版权等元数据会保留；目录内容决定最终曲目列表。

`lang` 支持 `zh`、`en`、`ja`，`theme` 支持 `light`、`dark`。可通过 `--zp-accent`、`--zp-bg`、`--zp-text`、`--zp-muted`、`--zp-border` 自定义颜色，使用 CSS 的 `right`、`bottom` 定位。播放器使用 Shadow DOM 和原生 Audio。

## 本地展示

```sh
pnpm dev
pnpm check
pnpm build
pnpm preview
```

Node >= 22。开发服务器读取本项目 `public/music`，并动态扫描，无需生成文件；默认地址为 http://localhost:5178。可使用 `PORT` 和 `MUSIC_DIR` 环境变量。仅 `pnpm build` 创建 `dist`，用于静态部署。

点击圆盘播放或暂停，悬停展开信息；右键圆盘锁定外观，右键信息区打开歌单和播放模式菜单；上一首、下一首按钮位于进度条旁。播放器使用浏览器的默认音量，由系统或浏览器控制。手机上可滑动展开、收起，长按打开菜单或锁定。支持歌词同步和键盘操作。

播放器代码及默认封面采用 MIT 许可。示例音频的许可与署名见 `public/music/CREDITS.md`。
