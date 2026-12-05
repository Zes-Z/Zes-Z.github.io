import { posix } from 'node:path';

const languages = new Set(['zh', 'en', 'ja']);
export const POST_PATTERN = '**/*.md';

/** One content identity, independent of the theme's URL or layout. */
export function describePostPath(file: string) {
  const clean = file.replaceAll('\\', '/').replace(/^(\.\/)+/, '');
  const parts = clean.replace(/\.md$/i, '').split('/').filter(Boolean);
  const last = parts.at(-1) ?? '';
  const localized = languages.has(last);
  const language = localized ? last : 'zh';
  const slug = (localized || (last === 'index' && parts.length > 1) ? parts.slice(0, -1) : parts).join('/');
  return { id: slug ? `${language}/${slug}` : language, language, slug, isSubpage: slug.includes('/') };
}

/** Projects use a language suffix; repeated folder/file names describe one project. */
export function describeProjectPath(file: string) {
  const { language, slug } = describePostPath(file);
  const parts = slug.split('/');
  if (parts.length > 1 && parts.at(-1) === parts.at(-2)) parts.pop();
  return { id: parts.join('/') + '/' + language, language, slug: parts.join('/') };
}

export function postSourcePath(filePath: string | undefined): string | undefined {
  return filePath?.replaceAll('\\', '/').match(/(?:^|\/)content\/post\/(.+)$/)?.[1];
}

/** Resolve Markdown targets without allowing links to escape content/post. */
export function resolvePostLink(source: string, url: string, language = 'zh') {
  const split = url.search(/[?#]/);
  const suffix = split < 0 ? '' : url.slice(split);
  let path = split < 0 ? url : url.slice(0, split);
  try { path = decodeURIComponent(path); } catch { return; }
  path = path.replaceAll('\\', '/').replaceAll('{lang}', language);
  if (!path || /^(?:[a-z][\w+.-]*:|[/#?])/i.test(path) || !/\.md$/i.test(path)) return;
  const target = posix.normalize(posix.join(posix.dirname(source.replaceAll('\\', '/')), path));
  if (target === '..' || target.startsWith('../')) return;
  return { ...describePostPath(target), suffix };
}

interface MarkdownNode {
  type?: string;
  url?: string;
  children?: MarkdownNode[];
}

/** For themes using Astro's Markdown renderer, adapt links at the AST stage. */
export function remarkPostLinks(options: { href: (id: string) => string; base?: string }) {
  return (tree: MarkdownNode, file: { path?: string; history?: string[] }) => {
    const source = postSourcePath(file.path ?? file.history?.at(-1));
    if (!source) return;
    const { language } = describePostPath(source);
    const walk = (node: MarkdownNode) => {
      if ((node.type === 'link' || node.type === 'definition') && node.url) {
        const target = resolvePostLink(source, node.url, language);
        if (target) node.url = (options.base ?? '').replace(/\/$/, '') + options.href(target.id) + target.suffix;
      }
      node.children?.forEach(walk);
    };
    walk(tree);
  };
}
