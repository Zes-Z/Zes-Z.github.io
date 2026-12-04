// Themes supply runtime dependencies and their types; this module imports no packages at runtime.
import type { Image, Root, MarkdownDependencies } from '@theme/utils/markdown';

export interface MarkdownHeading {
  depth: number;
  slug: string;
  text: string;
  html?: string;
}
interface MarkdownResult {
  html: string;
  headings: MarkdownHeading[];
}
interface ResolvedMarkdownImage {
  src: string;
  original: string;
  openLabel: string;
  width?: number;
  height?: number;
}
interface RenderOptions {
  resolveMedia?: (url: string) =>
    | {
        src: string;
        kind?: string;
        width?: number;
        height?: number;
      }
    | undefined;
  resolveImage?: (url: string) => Promise<ResolvedMarkdownImage | undefined>;
  resolveLink?: (url: string) => string | undefined;
}
export function createMarkdownRenderer({
  unified,
  remarkParse,
  remarkGfm,
  remarkMath,
  remarkDirective,
  remarkDirectiveRehype,
  remarkAlert,
  remarkDeflist,
  remarkRehype,
  rehypeRaw,
  rehypeKatex,
  rehypeSlug,
  rehypeShiki,
  rehypeStringify,
  visit,
  toString,
  toHtml,
  Slugger,
}: MarkdownDependencies) {
  function rehypeResolveMedia(resolveMedia?: RenderOptions['resolveMedia']) {
    return (tree: any) => {
      if (!resolveMedia) return;
      visit(tree, 'element', (node: any) => {
        if (!['img', 'video', 'source'].includes(node.tagName)) return;
        const properties = (node.properties ??= {});
        for (const key of node.tagName === 'video'
          ? ['src', 'poster']
          : ['src']) {
          const ref = properties[key];
          if (typeof ref !== 'string' || /^(?:[a-z][\w+.-]*:|\/|#)/i.test(ref))
            continue;
          const media = resolveMedia(ref);
          if (!media) continue;
          properties[key] = media.src;
          if (
            key === 'src' &&
            node.tagName === 'img' &&
            media.kind === 'video'
          ) {
            node.tagName = 'video';
            properties.controls = true;
            properties.playsInline = true;
            properties.preload = 'metadata';
            if (properties.alt) properties.ariaLabel = properties.alt;
            delete properties.alt;
          } else if (node.tagName === 'img') {
            properties.width = media.width;
            properties.height = media.height;
            properties.loading = 'lazy';
            properties.decoding = 'async';
          }
        }
      });
    };
  }
  function remarkResolveImages(
    resolveImage?: (url: string) => Promise<ResolvedMarkdownImage | undefined>,
  ) {
    return async (tree: Root) => {
      if (!resolveImage) return;
      const images: Image[] = [];
      visit(tree, 'image', (node) => {
        const url = node.url ?? '';
        if (!/^(https?:|\/|#|data:|mailto:)/.test(url)) {
          images.push(node);
        }
      });
      await Promise.all(
        images.map(async (node) => {
          const resolved = await resolveImage(node.url);
          if (resolved) {
            node.url = resolved.src;
            node.data ??= {};
            node.data.hProperties = {
              ...node.data.hProperties,
              dataPostOriginal: resolved.original,
              dataFallback: resolved.original,
              role: 'button',
              tabIndex: 0,
              ariaLabel: node.alt
                ? `${resolved.openLabel}: ${node.alt}`
                : resolved.openLabel,
              loading: 'lazy',
              decoding: 'async',
              width: resolved.width,
              height: resolved.height,
            };
          }
        }),
      );
    };
  }
  function remarkResolveLinks(
    resolveLink?: (url: string) => string | undefined,
  ) {
    return (tree: Root) => {
      if (!resolveLink) return;
      visit(tree, 'link', (node) => {
        const url = node.url ?? '';
        if (/^(https?:|mailto:|#|\/|data:)/.test(url)) {
          return;
        }
        const resolved = resolveLink(url);
        if (resolved) {
          node.url = resolved;
        }
      });
    };
  }
  // Keep original Markdown text; fill rendered math and actual heading IDs after KaTeX and rehypeSlug.
  function remarkCollectHeadings() {
    return (
      tree: Root,
      file: {
        data: Record<string, unknown>;
      },
    ) => {
      const slugger = new Slugger();
      const headings: MarkdownHeading[] = [];
      visit(tree, 'heading', (node) => {
        if (node.depth < 2 || node.depth > 4) {
          return;
        }
        const text = toString(node);
        headings.push({
          depth: node.depth,
          slug: slugger.slug(text),
          text,
        });
      });
      file.data.headings = headings;
    };
  }
  function rehypeCollectHeadings() {
    function removeLinks(node: any): any {
      if (!node) return node;
      if (node.type === 'element' && node.tagName === 'a') {
        return (node.children ?? []).map(removeLinks).flat();
      }
      if (Array.isArray(node.children)) {
        return {
          ...node,
          children: node.children.map(removeLinks).flat(),
        };
      }
      return node;
    }
    return (
      tree: any,
      file: {
        data: Record<string, unknown>;
      },
    ) => {
      const headings = (file.data.headings ?? []) as MarkdownHeading[];
      if (headings.length === 0) {
        return;
      }
      let headingIndex = 0;
      visit(tree, 'element', (node: any) => {
        if (
          node.tagName !== 'h2' &&
          node.tagName !== 'h3' &&
          node.tagName !== 'h4'
        ) {
          return;
        }
        const heading = headings[headingIndex];
        if (!heading) {
          return;
        }
        const actualId = node.properties?.id;
        if (typeof actualId === 'string' && actualId.length > 0) {
          heading.slug = actualId;
        }
        const children = (node.children ?? []).map(removeLinks).flat();
        heading.html = children.map((child: any) => toHtml(child)).join('');
        headingIndex += 1;
      });
    };
  }
  function remarkCodeMeta() {
    return (tree: Root) => {
      visit(tree, 'code', (node) => {
        const meta = node.meta ?? '';
        const match = /title\s*=\s*["']([^"']+)["']/.exec(meta);
        if (!match) {
          return;
        }
        node.data ??= {};
        node.data.hProperties ??= {};
        node.data.hProperties.dataFilename = match[1];
      });
    };
  }
  // Only an explicit :::type[Title] label is a title; ordinary first paragraphs stay in the body.
  function remarkDirectiveTitles() {
    return (tree: Root) => {
      visit(tree, 'containerDirective', (node: any) => {
        const first = node.children?.[0];
        if (
          !first ||
          first.type !== 'paragraph' ||
          first.data?.directiveLabel !== true
        ) {
          return;
        }
        first.data ??= {};
        first.data.hName = 'div';
        first.data.hProperties = {
          className: ['directive-title'],
        };
      });
    };
  }
  function rehypeNormalizeDirectives() {
    const types = [
      'note',
      'tip',
      'vital',
      'warning',
      'caution',
      'defi',
      'theorem',
      'lemma',
      'proof',
      'example',
      'formula',
      'question',
      'remark',
    ];
    return (tree: any) => {
      visit(tree, 'element', (node: any) => {
        if (!types.includes(node.tagName)) {
          return;
        }
        const name = node.tagName;
        node.tagName = 'div';
        node.properties = {
          ...(node.properties ?? {}),
          className: ['directive', `directive-${name}`],
        };
      });
    };
  }
  function codeElement(
    tagName: string,
    className: string,
    children: any[],
    properties: Record<string, unknown> = {},
  ) {
    return {
      type: 'element',
      tagName,
      properties: { className: [className], ...properties },
      children,
    };
  }

  function rehypeCodeBlocks() {
    function wrap(pre: any) {
      const code = pre.children[0];
      const classes = Array.isArray(code.properties?.className)
        ? code.properties.className
        : [];
      const language =
        classes
          .map(String)
          .find((name: string) => name.startsWith('language-'))
          ?.slice('language-'.length) ?? '';
      const filename =
        typeof code.properties?.dataFilename === 'string'
          ? code.properties.dataFilename
          : '';
      const copyButton = codeElement(
        'button',
        'code-block-copy',
        [{ type: 'text', value: '⧉' }],
        {
          type: 'button',
          'data-copy-code': '',
          'aria-label': 'Copy code',
          title: 'Copy code',
        },
      );
      if (!language && !filename) {
        copyButton.properties.className = ['code-block-copy--float'];
        return codeElement('div', 'code-block', [pre, copyButton]);
      }
      const labels = [];
      if (language)
        labels.push(
          codeElement('span', 'code-block-lang', [
            { type: 'text', value: language },
          ]),
        );
      if (filename)
        labels.push(
          codeElement('span', 'code-block-filename', [
            { type: 'text', value: filename },
          ]),
        );
      labels.push(codeElement('span', 'code-block-spacer', []), copyButton);
      return codeElement('div', 'code-block', [
        codeElement('div', 'code-block-bar', labels),
        pre,
      ]);
    }

    return (tree: any) => {
      function walk(parent: any) {
        const children = parent?.children ?? [];
        for (let index = 0; index < children.length; index++) {
          const node = children[index];
          if (node?.type !== 'element') continue;
          if (node.tagName === 'pre' && node.children?.[0]?.tagName === 'code')
            children[index] = wrap(node);
          else if (node.children) walk(node);
        }
      }
      walk(tree);
    };
  }

  async function renderMarkdown(
    md: string,
    options: RenderOptions = {},
  ): Promise<MarkdownResult> {
    const processor = unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(remarkMath)
      .use(remarkDirective)
      .use(remarkDirectiveTitles)
      .use(remarkDeflist)
      .use(remarkResolveImages, options.resolveImage)
      .use(remarkResolveLinks, options.resolveLink)
      .use(remarkCollectHeadings)
      .use(remarkCodeMeta)
      .use(remarkAlert, {
        legacyTitle: true,
      })
      .use(remarkDirectiveRehype)
      .use(remarkRehype, {
        allowDangerousHtml: true,
      })
      .use(rehypeRaw)
      .use(rehypeResolveMedia, options.resolveMedia)
      // Render math before collecting the final TOC HTML.
      .use(rehypeKatex)
      .use(rehypeSlug)
      .use(rehypeCollectHeadings)
      .use(rehypeNormalizeDirectives)
      .use(rehypeCodeBlocks)
      .use(rehypeShiki, {
        themes: {
          light: 'github-light',
          dark: 'github-dark',
        },
        defaultColor: false,
      })
      .use(rehypeStringify, {
        allowDangerousHtml: true,
      });
    const file = await processor.process(md);
    return {
      html: String(file),
      headings: (file.data.headings ?? []) as MarkdownHeading[],
    };
  }

  return { renderMarkdown, markdownToText };
}

export function markdownToText(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*([-*_])\s*(\1\s*){2,}$/gm, ' ')
    .replace(/^\s*\|?[\s:|-]+\|?\s*$/gm, ' ')
    .replace(/[*_~>|]+/g, ' ')
    .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
    .replace(/\$([^$\n]+?)\$/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}
