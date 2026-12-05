import type { ImageMetadata } from 'astro';
import { getImage } from 'astro:assets';
import { posix } from 'node:path';
import { normalizeContentGlob } from '@tools/content/normalize-content-glob.ts';
import { postSourcePath, resolvePostLink } from '@tools/content/resolve-content-paths.ts';
import { renderMarkdown } from './markdown';
import { assetUrl } from './assetUrl';
import { homePath } from './paths';
import { readerHash } from './reader-links';
import { t } from '../i18n';
import type { Lang } from '../types';

interface Entry { id: string; collection: string; filePath?: string; body?: string }
const images = normalizeContentGlob(import.meta.glob<ImageMetadata>(
  '@content/{post,project}/**/*.{jpg,jpeg,png,webp,avif,gif,svg,JPG,JPEG,PNG,WEBP,AVIF,GIF,SVG}',
  { eager: true, import: 'default' },
));
const assets = normalizeContentGlob(import.meta.glob<string>(
  '@content/{post,project}/**/*.{jpg,jpeg,png,webp,avif,gif,svg,mp4,webm,mov,m4v,JPG,JPEG,PNG,WEBP,AVIF,GIF,SVG,MP4,WEBM,MOV,M4V}',
  { eager: true, query: '?url', import: 'default' },
));

function sourcePath(entry: Entry) {
  const path = '/' + (entry.filePath ?? '').replaceAll('\\', '/');
  const index = path.lastIndexOf('/content/');
  return index >= 0 ? path.slice(index + '/content/'.length) : `${entry.collection}/${entry.id}.md`;
}

/** Retain funiki's sheet navigation while using Zes4U's Markdown pipeline. */
export function createEntryRenderer(entries: Entry[], lang: Lang) {
  const sheets = new Map(entries.map(entry => [sourcePath(entry), `${entry.collection}:${entry.id}`]));
  const postIds = new Set(entries.filter(entry => entry.collection === 'post').map(entry => entry.id));
  return async (entry: Entry) => {
    const directory = posix.dirname(sourcePath(entry));
    const resolve = (url: string) => {
      if (/^(?:[a-z][\w+.-]*:|\/|#)/i.test(url)) return undefined;
      let clean = url.split(/[?#]/, 1)[0];
      try { clean = decodeURIComponent(clean); } catch {}
      clean = clean.replaceAll('{lang}', lang);
      const path = posix.normalize(posix.join(directory, clean));
      return path.startsWith('../') ? undefined : path;
    };
    return renderMarkdown(entry.body ?? '', {
      resolveImage: async url => {
        const path = resolve(url);
        const image = path ? images['@content/' + path] : undefined;
        if (!image) return undefined;
        const original = assetUrl(image.src);
        if (image.format === 'svg') return { src: original, original, width: image.width, height: image.height, openLabel: t('original', lang) };
        const preview = await getImage({ src: image, width: Math.min(image.width, 1400), format: 'avif', quality: 68 });
        return { src: assetUrl(preview.src), original, width: preview.attributes.width, height: preview.attributes.height, openLabel: t('original', lang) };
      },
      resolveMedia: url => {
        const path = resolve(url);
        const source = path ? assets['@content/' + path] : undefined;
        return source ? { src: assetUrl(source), kind: /\.(mp4|webm|mov|m4v)$/i.test(path!) ? 'video' : 'photo' } : undefined;
      },
      resolveLink: url => {
        if (entry.collection === 'post') {
          const source = postSourcePath(entry.filePath) ?? `${entry.id.slice(lang.length + 1)}/${lang}.md`;
          const target = resolvePostLink(source, url, lang);
          if (target && postIds.has(target.id)) {
            const hash = readerHash('post', target.id, target.suffix);
            return target.language === lang ? hash : homePath(target.language as Lang) + hash;
          }
          return undefined;
        }
        const path = resolve(url);
        if (!path) return undefined;
        const target = [path, path + '.md', path + '/index.md', `${path}/${lang}.md`].map(candidate => sheets.get(candidate)).find(Boolean);
        const split = url.search(/[?#]/);
        return target ? readerHash('project', target.slice('project:'.length), split < 0 ? '' : url.slice(split)) : undefined;
      },
    });
  };
}
